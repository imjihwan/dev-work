package dev.yldash.naver;

import static org.junit.Assert.*;

import android.Manifest;
import org.junit.Test;

public class BridgePolicyTest {
  @Test
  public void runtimePermissionBoundaries() {
    for (int api : new int[] {26, 28, 29, 30})
      assertArrayEquals(
          new String[] {Manifest.permission.ACCESS_FINE_LOCATION}, BridgePolicy.required(api));
    for (int api : new int[] {31, 32, 33, 35})
      assertArrayEquals(
          new String[] {Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_CONNECT},
          BridgePolicy.required(api));
    assertFalse(BridgePolicy.askForNotifications(32, false, false));
    assertTrue(BridgePolicy.askForNotifications(33, false, false));
    assertFalse(BridgePolicy.askForNotifications(33, true, false));
    assertFalse(BridgePolicy.askForNotifications(35, false, true));
  }

  @Test
  public void distanceUsesDisplayGlyphs() {
    assertEquals("300 m", BridgePolicy.distance("300미터 앞 우회전"));
    assertEquals("1.5 km", BridgePolicy.distance("약 1.5 킬로미터"));
    assertEquals("1,200 m", BridgePolicy.distance("1,200m"));
    assertEquals("1,200.5 km", BridgePolicy.distance("1,200.5KM"));
    assertEquals("300 m", BridgePolicy.distance("80 km/h · 300 m"));
    assertEquals("", BridgePolicy.distance("60km/h"));
    assertEquals("", BridgePolicy.distance("출발"));
    assertEquals("12 km", BridgePolicy.distance("１２㎞"));
    assertEquals("목적지 근처", BridgePolicy.tripDistance("목적지 근처"));
  }

  @Test
  public void onlyNewestTurnSurvives() {
    byte[] a = {1}, b = {2};
    assertArrayEquals(b, BridgePolicy.pending(b, a, null, 0));
    assertNull(BridgePolicy.pending(a, a, null, 0));
    assertArrayEquals(a, BridgePolicy.pending(a, b, a, 200));
    assertNull(BridgePolicy.pending(a, null, a, 1500));
    assertArrayEquals(a, BridgePolicy.pending(a, null, a, 3000));
  }

  @Test
  public void retryIsBounded() {
    long[] expected = {3000, 6000, 12000, 24000, 48000, 60000, 60000};
    for (int i = 0; i < expected.length; i++) assertEquals(expected[i], BridgePolicy.retryDelayMs(i));
    assertEquals(60000, BridgePolicy.retryDelayMs(100));
  }

  @Test
  public void rapidManualRestartsRespectScanWindow() {
    BridgePolicy.ScanWindow window = new BridgePolicy.ScanWindow();
    for (int i = 0; i < 5; i++) assertEquals(0, window.waitMs(i * 1000));
    assertEquals(25001, window.waitMs(5000));
    assertEquals(1, window.waitMs(30000));
    assertEquals(0, window.waitMs(30001));
    assertEquals(1000, window.waitMs(30001));
  }
}
