package dev.yldash.naver;

import static org.junit.Assert.*;

import java.io.*;
import java.nio.charset.StandardCharsets;
import org.junit.Test;

public class NavPacketTest {
  @Test public void sharedReceiverVectors() throws Exception {
    int cases = 0;
    try (BufferedReader reader = new BufferedReader(new InputStreamReader(
        getClass().getResourceAsStream("/nav-v3.txt"), StandardCharsets.UTF_8))) {
      for (String line; (line = reader.readLine()) != null;) {
        String[] fields = line.split("\\|", -1);
        int id = Integer.parseInt(fields[1]);
        byte[] data = NavPacket.metadata(fields[0].equals("1"), fields[2], fields[3], fields[4],
            fields[5], fields[6], id);
        StringBuilder hex = new StringBuilder();
        for (byte b : data) hex.append(String.format("%02x", b & 255));
        assertEquals(fields[7], hex.toString());
        if (id != 0) {
          byte[] plain = NavPacket.metadata(true, fields[2], fields[3], fields[4], fields[5], fields[6], 0);
          assertArrayEquals(data, NavPacket.withIcon(plain, id));
          assertEquals(1, plain[5]);
        }
        ++cases;
      }
    }
    assertEquals(5, cases);
  }

  @Test public void imageIdentityIncludesContentAcrossListenerRestart() {
    byte[] text = NavPacket.metadata(true, "12 m", "A", "", "", "", 7);
    byte[] mask = new byte[2592];
    byte[] first = NavPacket.image(mask, 7);
    mask[25] = 10;
    byte[] next = NavPacket.image(mask, 7);
    assertTrue(NavPacket.shouldSendImage(text, first, null));
    assertFalse(NavPacket.shouldSendImage(text, first.clone(), first));
    assertTrue(NavPacket.shouldSendImage(text, next, first));
    assertFalse(NavPacket.shouldSendImage(text, NavPacket.image(mask, 8), first));
    assertFalse(NavPacket.shouldSendImage(NavPacket.stop(), next, null));
  }

  @Test public void boundedUtf8RetainsOnlyCompleteCharacters() {
    assertEquals("가나", new String(NavPacket.utf8("가나🚘", 9), StandardCharsets.UTF_8));
    assertEquals("🚘", new String(NavPacket.utf8("🚘나", 4), StandardCharsets.UTF_8));
    assertEquals(24, NavPacket.utf8("9".repeat(100000), 24).length);
    assertArrayEquals(new byte[0], NavPacket.utf8("🚘", 1));
  }
}
