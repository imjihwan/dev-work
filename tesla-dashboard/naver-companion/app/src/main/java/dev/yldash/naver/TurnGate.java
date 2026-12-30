package dev.yldash.naver;

import java.util.Arrays;

// Only the main looper owns this state. Packets are immutable.
final class TurnGate {
  private long generation;
  private byte[] running, displayed;
  private boolean repeat;

  long begin(byte[] text, boolean refresh) {
    // A routine refresh must not cancel an identical draw still in progress.
    // A posted notification can carry new artwork even when its text matches.
    if (refresh && Arrays.equals(text, running))
      return 0;
    repeat = refresh && Arrays.equals(text, displayed);
    running = text;
    return ++generation;
  }

  byte[] deadline() {
    if (repeat || running == null)
      return null;
    displayed = running;
    return running;
  }

  boolean complete(long token) {
    if (token != generation || running == null)
      return false;
    displayed = running;
    running = null;
    return true;
  }

  void reset() {
    ++generation;
    displayed = running = null;
    repeat = false;
  }
}
