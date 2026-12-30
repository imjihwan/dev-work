package dev.yldash.naver;

import android.Manifest;
import java.text.Normalizer;
import java.util.Arrays;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

final class BridgePolicy {
  private BridgePolicy() {}

  static String[] required(int api) {
    if (api < 31)
      return new String[] {Manifest.permission.ACCESS_FINE_LOCATION};
    return new String[] {Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_CONNECT};
  }

  static boolean askForNotifications(int api, boolean alreadyAsked, boolean granted) {
    return api >= 33 && !alreadyAsked && !granted;
  }

  // Rate-limit repeated manual starts as well as automatic retries.
  static final class ScanWindow {
    private final long[] starts = new long[5];
    private int count, cursor;

    long waitMs(long now) {
      if (count == starts.length) {
        long remaining = 30001 - (now - starts[cursor]);
        if (remaining > 0)
          return remaining;
      } else {
        count++;
      }
      starts[cursor] = now;
      cursor = (cursor + 1) % starts.length;
      return 0;
    }
  }

  static long retryDelayMs(int failures) {
    return Math.min(60000L, 3000L << Math.min(5, Math.max(0, failures)));
  }

  // One pending update is enough. Returning to the active frame cancels an
  // obsolete queued turn. A previous frame must still follow a different write.
  static byte[] pending(byte[] update, byte[] current, byte[] last, long elapsedMs) {
    if (Arrays.equals(update, current))
      return null;
    if (current == null && elapsedMs < 2000 && Arrays.equals(update, last))
      return null;
    return update.clone();
  }

  private static final Pattern DISTANCE = Pattern.compile(
      "(?<![0-9.,])([0-9]+(?:,[0-9]{3})*(?:[.,][0-9]+)?)\\s*(km|m|킬로미터|미터)(?![a-zA-Z]|\\s*/)",
      Pattern.CASE_INSENSITIVE);

  static String tripDistance(String text) {
    String normalized = distance(text);
    return normalized.isEmpty() ? text : normalized;
  }

  static String distance(String text) {
    Matcher m = DISTANCE.matcher(Normalizer.normalize(text, Normalizer.Form.NFKC));
    if (!m.find())
      return "";
    boolean km = "km".equalsIgnoreCase(m.group(2)) || "킬로미터".equals(m.group(2));
    return m.group(1) + (km ? " km" : " m");
  }
}
