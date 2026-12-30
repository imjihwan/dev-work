package dev.yldash.naver;
import android.app.Notification;
import android.graphics.*;
import android.graphics.drawable.*;
import android.os.*;
import android.service.notification.*;
import android.util.Log;
import java.nio.charset.StandardCharsets;
import java.util.regex.*;

public class NaverListener extends NotificationListenerService {
  public static volatile NaverListener instance;
  public static volatile String summary = "네이버지도 알림 접근 권한을 허용해 주세요";
  public static volatile byte[] latest = packet(false, "", "", null);
  public static volatile byte[] iconPacket = null;
  byte[] lastMask = null;
  int iconSerial = 0;
  String activeKey = "";
  Icon lastResource;
  static final String PREFIX = "android.ongoingActivityNoti.";
  @Override
  public void onListenerConnected() {
    instance = this;
    summary = "네이버지도 길안내 대기";
    refresh();
  }
  @Override
  public void onListenerDisconnected() {
    instance = null;
    clear();
    summary = "알림 연결 끊김 · 알림 접근 설정을 확인해 주세요";
  }
  public void refresh() {
    try {
      StatusBarNotification[] all = getActiveNotifications();
      boolean found = false;
      if (all != null)
        for (StatusBarNotification n : all)
          if (read(n)) {
            found = true;
            break;
          }
      if (!found)
        clear();
    } catch (Exception e) {
      Log.w("NaverBridge", "notification refresh failed", e);
    }
  }
  @Override
  public void onNotificationPosted(StatusBarNotification n) {
    read(n);
  }
  @Override
  public void onNotificationRemoved(StatusBarNotification n) {
    if (n.getKey().equals(activeKey)) {
      clear();
    }
  }
  void clear() {
    activeKey = "";
    lastResource = null;
    latest = packet(false, "", "", null);
    summary = "네이버지도 길안내 대기";
    BridgeService.offer(latest);
  }
  static String clean(CharSequence value) {
    return value == null ? "" : value.toString().replaceAll("[\\p{Cntrl}\\p{Cf}]", " ").trim();
  }
  boolean read(StatusBarNotification n) {
    if (!n.getPackageName().equals("com.nhn.android.nmap"))
      return false;
    try {
      Bundle e = n.getNotification().extras;
      String primary = clean(e.getCharSequence(PREFIX + "primaryInfo"));
      String secondary = e.getCharSequence(PREFIX + "secondaryInfo", "").toString();
      String fallback = clean(e.getCharSequence(Notification.EXTRA_TEXT));
      String distance = BridgePolicy.distance(primary);
      if (distance.isEmpty())
        distance = BridgePolicy.distance(fallback);
      if (distance.isEmpty())
        return false;
      String road = clean(secondary.split("\n", -1)[0]);
      if (road.isEmpty())
        road = clean(e.getCharSequence(Notification.EXTRA_TITLE));
      Icon icon = null;
      Object raw = e.get(PREFIX + "chipIcon");
      if (raw instanceof Icon)
        icon = (Icon) raw;
      if (icon == null) {
        raw = e.get(PREFIX + "secondIcon");
        if (raw instanceof Icon)
          icon = (Icon) raw;
      }
      // A notification can be replaced under the same key and post time.
      // Re-read the text every time. Only reuse immutable resource artwork.
      byte[] pixels = null;
      if (icon != null && Build.VERSION.SDK_INT >= 28 && icon.getType() == Icon.TYPE_RESOURCE) {
        if (lastResource != null && icon.getResId() == lastResource.getResId()
            && java.util.Objects.equals(icon.getResPackage(), lastResource.getResPackage()))
          pixels = lastMask;
        else
          pixels = bitmap(icon);
        lastResource = pixels == null ? null : icon;
      } else {
        lastResource = null;
        if (icon != null)
          pixels = bitmap(icon);
      }
      if (pixels != null && !java.util.Arrays.equals(pixels, lastMask)) {
        lastMask = pixels;
        iconSerial = iconSerial % 65535 + 1;
        byte[] frame = new byte[2599];
        frame[0] = 'N';
        frame[1] = 'V';
        frame[2] = 4;
        frame[3] = (byte) frame.length;
        frame[4] = (byte) (frame.length >> 8);
        frame[5] = (byte) iconSerial;
        frame[6] = (byte) (iconSerial >> 8);
        System.arraycopy(pixels, 0, frame, 7, 2592);
        iconPacket = frame;
        if ((getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0)
          try (java.io.FileOutputStream out = openFileOutput("nav-icon.bin", MODE_PRIVATE)) {
            out.write(frame);
          }
      }
      String total = "", remain = "", eta = "";
      String[] lines = secondary.split("\n");
      if (lines.length > 1) {
        String[] parts = lines[1].split("·");
        if (parts.length >= 3) {
          total = BridgePolicy.tripDistance(clean(parts[0]));
          eta = arrival(clean(parts[1]));
          remain = clean(parts[2]);
        }
      }
      activeKey = n.getKey();
      latest = metadata(true, distance, road, total, remain, eta, pixels == null ? 0 : iconSerial);
      summary = "안내 수신 · " + distance + "\n" + road + "\n" + total + " · " + remain + " · " + eta
          + (pixels == null ? "\n방향 아이콘 없음" : "");
      BridgeService.offer(latest);
      return true;
    } catch (Exception ex) {
      Log.w("NaverBridge", "nav parse failed", ex);
      return false;
    }
  }
  static String arrival(String value) {
    Matcher m = Pattern.compile("(오전|오후)\\s*(\\d{1,2}):(\\d{2})").matcher(value);
    if (!m.matches())
      return value;
    int hour = Integer.parseInt(m.group(2)), minute = Integer.parseInt(m.group(3));
    if (hour < 1 || hour > 12 || minute > 59)
      return value;
    hour = hour % 12 + (m.group(1).equals("오후") ? 12 : 0);
    return String.format(java.util.Locale.ROOT, "%02d:%02d", hour, minute);
  }
  byte[] bitmap(Icon icon) {
    Drawable d = icon.loadDrawable(this);
    if (d == null)
      return null;
    Bitmap high = Bitmap.createBitmap(216, 216, Bitmap.Config.ARGB_8888);
    Canvas canvas = new Canvas(high);
    d.setBounds(0, 0, 216, 216);
    d.draw(canvas);
    Bitmap b = Bitmap.createScaledBitmap(high, 72, 72, true);
    high.recycle();
    int[] corners = {b.getPixel(0, 0), b.getPixel(71, 0), b.getPixel(0, 71), b.getPixel(71, 71)};
    int alpha = 0, lum = 0;
    for (int p : corners) {
      alpha += Color.alpha(p);
      lum += (Color.red(p) + Color.green(p) + Color.blue(p)) / 3;
    }
    boolean transparent = alpha < 512;
    lum /= 4;
    byte[] out = new byte[2592];
    int count = 0;
    for (int y = 0; y < 72; y++)
      for (int x = 0; x < 72; x++) {
        int p = b.getPixel(x, y);
        float coverage = Color.alpha(p) / 255f;
        if (!transparent)
          coverage *=
              Math.min(1f, Math.abs((Color.red(p) + Color.green(p) + Color.blue(p)) / 3 - lum) / 200f);
        int v = Math.round(coverage * 15);
        int bit = y * 72 + x;
        out[bit / 2] |= (byte) (bit % 2 == 0 ? v << 4 : v);
        if (v > 7)
          count++;
      }
    b.recycle();
    return count > 12 && count < 4900 ? out : null;
  }
  static byte[] utf8(String text, int max) {
    while (text.getBytes(StandardCharsets.UTF_8).length > max)
      text = text.substring(0, text.offsetByCodePoints(text.length(), -1));
    return text.getBytes(StandardCharsets.UTF_8);
  }
  static byte[] packet(boolean active, String dist, String road, byte[] icon) {
    return metadata(active, dist, road, "", "", "", 0);
  }
  static byte[] metadata(
      boolean active, String dist, String road, String total, String remain, String eta, int iconId) {
    byte[][] strings = {utf8(dist, 24), utf8(road, 96), utf8(total, 24), utf8(remain, 32), utf8(eta, 24)};
    int size = 13;
    for (byte[] s : strings) size += s.length;
    byte[] p = new byte[size];
    p[0] = 'N';
    p[1] = 'V';
    p[2] = 3;
    p[3] = (byte) size;
    p[4] = (byte) (size >> 8);
    p[5] = (byte) ((active ? 1 : 0) | (iconId == 0 ? 0 : 2));
    p[11] = (byte) iconId;
    p[12] = (byte) (iconId >> 8);
    int pos = 13;
    for (int i = 0; i < 5; i++) {
      p[6 + i] = (byte) strings[i].length;
      System.arraycopy(strings[i], 0, p, pos, strings[i].length);
      pos += strings[i].length;
    }
    return p;
  }
}
