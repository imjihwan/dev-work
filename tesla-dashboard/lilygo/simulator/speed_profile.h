#pragma once
#include <algorithm>
#include <cassert>
#include <cmath>
#include <cstdio>
#include <vector>

#include "../dashboard_render.h"

// Two 30 s cycles, +4/-6 km/h per second. Each trial starts at 1 s.
// Simulate uneven packet arrivals separately from the transport policy.
// Skip the first second of startup when counting repeated digits.

inline float reference_speed(uint32_t now) {
  float s = (now % 30000) / 1000.f;
  return (s < 18 ? 20 + 4 * s : 92 - 6 * (s - 18));
}
inline void speed_profile(unsigned lo, unsigned hi) {
  unsigned count = 0, stalls = 0;
  std::vector<int> intervals;
  float err = 0, maxErr = 0;
  int flat = 0;
  float last = -1;
  for (unsigned seed = 1; seed <= 40; seed++) {
    unsigned rng = seed;
    auto random = [&](unsigned span) {
      rng = 1664525U * rng + 1013904223U;
      return (rng >> 8) % span;
    };
    dashboard_ui::SpeedMotion m;
    unsigned sample = 1000, next = 1500, lastAux = 1000;
    int prev = -1, lastChange = 1000;
    float raw = reference_speed(1000);
    for (unsigned t = 1000; t <= 61000; t += 100) {
      if (t >= next) {
        sample = next;
        raw = reference_speed(sample);
        unsigned wait = std::max(500U, lo + random(hi - lo + 1));
        if (t - lastAux >= 5000) {
          lastAux = t;
          wait += 150 + random(301);
        }
        next = sample + wait;
      }
      float shown = m.update(raw, true, t, sample);
      if (t > 2000) {
        if (last == shown) flat++;
        last = shown;
        float error = std::abs(shown - reference_speed(t));
        err += error;
        maxErr = std::max(maxErr, error);
        ++count;
      }
      const int digit = dashboard_ui::speed_digit(shown);
      if (prev != digit) {
        if (t > 2000) {
          int elapsed = t - lastChange;
          intervals.push_back(elapsed);
          if (elapsed >= 400) ++stalls;
        }
        prev = digit;
        lastChange = t;
      }
    }
  }
  // Regression limits for these three deterministic profiles only (150-800 ms).
  // Re-evaluate the bounds for other traffic models, including 700-1000 ms links.
  // A regression must not trade an arbitrarily slow display for fewer pauses.
  assert(err / count < 4 && maxErr < 8 && stalls <= 40 * 20);
  std::sort(intervals.begin(), intervals.end());
  printf("Speed profile %3u-%3u ms pauses=%.1f med=%d max=%d mean=%.2f worst=%.2f flat=%d\n", lo, hi,
         stalls / 40.f, intervals[intervals.size() / 2], intervals.back(), err / count, maxErr, flat);
}
