package dev.yldash.naver;
import android.app.Notification;
import android.graphics.*;
import android.graphics.drawable.*;
import android.os.*;
import android.service.notification.*;
import android.util.Log;
import android.content.ComponentName;
import java.util.concurrent.*;
import java.util.regex.*;

public class NaverListener extends NotificationListenerService {
  public static volatile NaverListener instance;
  public static volatile String summary = "네이버지도 알림 접근 권한을 허용해 주세요";
  public static volatile byte[] iconPacket = null;
  byte[] lastMask = null;
  // Keep IDs unique across listener recreation while the same GATT service survives.
  static int iconSerial = 0;
  final Handler main = new Handler(Looper.getMainLooper());
  final ThreadPoolExecutor icons = new ThreadPoolExecutor(0, 1, 10, TimeUnit.SECONDS,
      new ArrayBlockingQueue<>(1), new ThreadPoolExecutor.DiscardOldestPolicy());
  final TurnGate turns = new TurnGate();
  boolean deadlineScheduled, clearing;
  static final int ARTWORK_DEADLINE_MS = 250;
  final Runnable parseTimeout = () -> {
    if (instance == this && clearing)
      clear();
  };
  final Runnable textDeadline = () -> {
    deadlineScheduled = false;
    byte[] text = turns.deadline();
    if (text != null && this == instance)
      BridgeService.offer(text);
  };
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
    if (instance != this)
      return;
    instance = null;
    clear();
    summary = "알림 연결 끊김 · 알림 접근 설정을 확인해 주세요";
    try {
      requestRebind(new ComponentName(this, NaverListener.class));
    } catch (RuntimeException denied) {
      Log.w("NaverBridge", "Notification rebind unavailable");
    }
  }
  @Override
  public void onDestroy() {
    if (instance == this) {
      instance = null;
      clear();
    }
    icons.shutdownNow();
    main.removeCallbacksAndMessages(null);
    super.onDestroy();
  }
  public void refresh() {
    try {
      if (!activeKey.isEmpty()) {
        StatusBarNotification[] selected = getActiveNotifications(new String[]{activeKey});
        if (selected != null && selected.length == 1 && read(selected[0], true))
          return;
      }
      StatusBarNotification[] all = getActiveNotifications();
      boolean found = false;
      if (all != null)
        for (StatusBarNotification n : all)
          if (read(n, true)) {
            found = true;
            break;
          }
      if (!found && !clearing)
        clear();
    } catch (Exception e) {
      Log.w("NaverBridge", "notification refresh failed", e);
    }
  }
  @Override
  public void onNotificationPosted(StatusBarNotification n) {
    if (instance == this && !read(n, false) && n.getKey().equals(activeKey) && !clearing) {
      // Allow a short gap in distance formatting, without renewing old data.
      cancelArtwork();
      clearing = true;
      main.postDelayed(parseTimeout, 1500);
      Log.i("NaverBridge", "Current navigation update has no usable distance");
    }
  }
  @Override
  public void onNotificationRemoved(StatusBarNotification n) {
    if (instance == this && n.getKey().equals(activeKey)) {
      clear();
    }
  }
  void cancelArtwork() {
    turns.reset();
    icons.getQueue().clear();
    stopWaiting();
  }
  void clear() {
    activeKey = "";
    lastResource = null;
    cancelArtwork();
    main.removeCallbacks(parseTimeout);
    clearing = false;
    lastMask = iconPacket = null;
    summary = "네이버지도 길안내 대기";
    BridgeService.offer(NavPacket.stop());
  }
  static String clean(CharSequence value) {
    return value == null ? "" : value.toString().replaceAll("[\\p{Cntrl}\\p{Cf}]", " ").trim();
  }
  boolean read(StatusBarNotification n, boolean refresh) {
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
      main.removeCallbacks(parseTimeout);
      clearing = false;
      boolean sameKey = activeKey.equals(n.getKey());
      activeKey = n.getKey();
      byte[] text = NavPacket.metadata(true, distance, road, total, remain, eta, 0);
      sendTurn(text, icon, sameKey && refresh);
      summary = "안내 수신 · " + distance + "\n" + road + "\n" + total + " · " + remain + " · " + eta
          + (icon == null ? "\n방향 아이콘 없음" : "");
      return true;
    } catch (Exception ex) {
      Log.w("NaverBridge", "nav parse failed");
      return false;
    }
  }
  void stopWaiting() {
    main.removeCallbacks(textDeadline);
    deadlineScheduled = false;
  }

  // All state changes and BLE writes stay on the main looper. The worker only
  // draws an icon. Keep at most one pending draw and reject obsolete results.
  void sendTurn(byte[] text, Icon icon, boolean refresh) {
    BridgeService service = BridgeService.instance;
    if (service == null || !service.ready || icon == null) {
      cancelArtwork();
      BridgeService.offer(text);
      return;
    }
    long token = turns.begin(text, refresh);
    if (token == 0)
      return;
    icons.getQueue().clear();
    boolean resource = Build.VERSION.SDK_INT >= 28 && icon.getType() == Icon.TYPE_RESOURCE;
    if (resource && lastResource != null && icon.getResId() == lastResource.getResId()
        && java.util.Objects.equals(icon.getResPackage(), lastResource.getResPackage())) {
      stopWaiting();
      turns.complete(token);
      BridgeService.offer(NavPacket.withIcon(text, iconSerial));
      return;
    }
    // Do not indefinitely postpone directions when notifications arrive faster
    // than drawing. The deadline belongs to the first outstanding request.
    if (!deadlineScheduled) {
      deadlineScheduled = true;
      main.postDelayed(textDeadline, ARTWORK_DEADLINE_MS);
    }
    long queued = SystemClock.elapsedRealtime();
    icons.execute(() -> {
      long started = SystemClock.elapsedRealtime();
      byte[] mask;
      try {
        mask = bitmap(icon);
      } catch (RuntimeException unavailable) {
        mask = null;
      }
      long finished = SystemClock.elapsedRealtime();
      if (finished - queued >= ARTWORK_DEADLINE_MS && Log.isLoggable("NaverBridge", Log.DEBUG)) {
        Log.d("NaverBridge", "Slow icon queue_ms=" + (started - queued) + " draw_ms=" + (finished - started));
      }
      final byte[] result = mask;
      main.post(() -> {
        if (instance != this || service != BridgeService.instance || !service.ready || !turns.complete(token))
          return;
        stopWaiting();
        if (result == null) {
          BridgeService.offer(text);
          return;
        }
        lastResource = resource ? icon : null;
        if (!java.util.Arrays.equals(result, lastMask)) {
          lastMask = result;
          iconSerial = iconSerial % 65535 + 1;
          iconPacket = NavPacket.image(result, iconSerial);
        }
        BridgeService.offer(NavPacket.withIcon(text, iconSerial));
      });
    });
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
    int[] argb = new int[72 * 72];
    b.getPixels(argb, 0, 72, 0, 0, 72, 72);
    b.recycle();
    int count = 0;
    for (int y = 0; y < 72; y++)
      for (int x = 0; x < 72; x++) {
        int p = argb[y * 72 + x];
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
    return count > 12 && count < 4900 ? out : null;
  }
}
