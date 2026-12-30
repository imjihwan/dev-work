package dev.yldash.naver;

import java.nio.charset.StandardCharsets;
import java.util.Arrays;

final class NavPacket {
  private NavPacket() {}

  static byte[] utf8(String text, int max) {
    // No UTF-16 suffix beyond max can fit, even with ASCII-only input.
    int end = Math.min(text.length(), max);
    if (end > 0 && Character.isHighSurrogate(text.charAt(end - 1)))
      --end;
    byte[] data = text.substring(0, end).getBytes(StandardCharsets.UTF_8);
    if (data.length <= max)
      return data;
    while (max > 0 && (data[max] & 0xc0) == 0x80)
      --max;
    return Arrays.copyOf(data, max);
  }

  static byte[] stop() {
    return metadata(false, "", "", "", "", "", 0);
  }

  static byte[] withIcon(byte[] text, int id) {
    byte[] frame = text.clone();
    frame[5] |= 2;
    frame[11] = (byte) id;
    frame[12] = (byte) (id >> 8);
    return frame;
  }

  static boolean shouldSendImage(byte[] text, byte[] image, byte[] sent) {
    return text.length >= 13 && text[2] == 3 && (text[5] & 2) != 0 && image != null
        && text[11] == image[5] && text[12] == image[6] && !Arrays.equals(image, sent);
  }

  static byte[] image(byte[] pixels, int id) {
    if (pixels.length != 2592 || id < 1 || id > 65535)
      throw new IllegalArgumentException();
    byte[] frame = new byte[2599];
    frame[0] = 'N';
    frame[1] = 'V';
    frame[2] = 4;
    frame[3] = (byte) frame.length;
    frame[4] = (byte) (frame.length >> 8);
    frame[5] = (byte) id;
    frame[6] = (byte) (id >> 8);
    System.arraycopy(pixels, 0, frame, 7, 2592);
    return frame;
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
