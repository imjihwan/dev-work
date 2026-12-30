#pragma once
#include "polling_model.h"

// An integrated experiment: real scheduler -> one busy transport -> real
// interpolation -> integer display. Identical latency streams for both runs.
// Synthetic samples are taken at request time, not when the reply arrives.
namespace drive_check {
using esphome::tesla_ble_vehicle::moving_check_due;
struct Metrics {
  unsigned drives = 0, aux = 0, max_gap = 0, pauses = 0, draws = 0, expired = 0, max_status = 0, max_aux = 0;
  double sum = 0, worst = 0;
  double mean() const { return sum / draws; }
};
inline float reference(unsigned ms) {
  float phase = (ms % 30000) / 1000.f;
  return phase < 18.f ? 10 + phase * 4 : 82 - (phase - 18) * 6;
}
inline Metrics simulate(bool probe, int scenario) {
  Metrics result;
  for (unsigned seed = 1; seed <= 40; ++seed) {
    PollingModel car;
    car.dash_want_tpms = car.dash_want_temperature = true;
    auto& ble = *car.vehicle_;
    dashboard_ui::SpeedMotion animation;
    int previous = -1;
    unsigned last_change = 0, ready = 0, last_request = 0, last_probe = 0, last_rx = 0, start = 10000;
    unsigned last_aux[4] = {start, start, start, start};
    unsigned sched_rng = seed, schedule = start, drive = seed + 300, aux = seed + 600;
    auto random = [](unsigned& rng, unsigned n) {
      rng = rng * 1664525U + 1013904223U;
      return (rng >> 8) % n;
    };
    bool lost = false;
    for (tick = start; tick < start + 180000; ++tick) {
      if (ble.pending && tick == ready) {
        ble.pending = 0;
        if (ble.calls.back() == 'D' && !lost) {
          car.dash_speed = reference(last_request - start);
          car.dash_speed_at = tick;
          if (last_rx) result.max_gap = std::max(result.max_gap, tick - last_rx);
          last_rx = tick;
        }
      }
      bool periodic = schedule <= tick;
      if (periodic) schedule = tick + 100 + random(sched_rng, 41);
      const bool extra = probe && tick % 10 == 0 && tick - last_probe >= 20 && moving_check_due(car, tick);
      if (extra) last_probe = tick;
      if (periodic || extra) {
        auto n = ble.calls.size();
        car.dashboard_update();
        if (ble.calls.size() != n) {
          assert(!ble.pending);
          ble.pending = 1;
          char kind = ble.calls.back();
          if (kind == 'D') {
            ++result.drives;
            assert(!last_request || tick - last_request >= 500);
            last_request = tick;
            unsigned latency = 150 + random(drive, 151);
            if (scenario == 1) latency += 200;
            if (scenario == 2 && (tick - start) % 15000 < 5000) latency += 600;
            lost = scenario == 3 && car.dash_drive_requests % 65 < 2 && car.dash_drive_requests >= 65;
            ready = tick + (lost ? 1000 : latency);
          } else {
            auto index = std::string("VCTP").find(kind);
            assert(index < 4);
            auto& maximum = index == 0 ? result.max_status : result.max_aux;
            maximum = std::max(maximum, tick - last_aux[index]);
            last_aux[index] = tick;
            ++result.aux;
            ready = tick + 100 + random(aux, 701);
          }
        }
      }
      if (tick % 100 == 0) {
        bool live = car.dash_speed_at && tick - car.dash_speed_at < 2000;
        float shown = animation.update(car.dash_speed, live, tick, car.dash_speed_at);
        if (!live) {
          assert(!std::isfinite(shown));
          if (last_rx) ++result.expired;
          previous = -1;
          continue;
        }
        const int digit = dashboard_ui::speed_digit(shown);
        if (digit != previous) {
          if (previous >= 0 && tick - last_change >= 400) ++result.pauses;
          previous = digit;
          last_change = tick;
        }
        double error = std::abs(digit - reference(tick - start));
        result.sum += error;
        result.worst = std::max(result.worst, error);
        ++result.draws;
      }
    }
    assert(tick - last_aux[0] <= 10000);
    for (int i = 1; i < 4; ++i) assert(tick - last_aux[i] < 65000);
  }
  return result;
}
inline void check() {
  PollingModel s;
  s.dash_speed_at = s.dash_drive_poll_at = 0xffffff00U;
  s.dash_speed = 22;
  assert(!moving_check_due(s, 343) && moving_check_due(s, 344));
  s.dash_gear = "R";
  assert(moving_check_due(s, 344));
  s.dash_gear = "P";
  assert(!moving_check_due(s, 344));
  s.dash_gear = "D";
  s.dash_asleep = true;
  assert(!moving_check_due(s, 344));
  s.dash_asleep = false;
  s.dash_speed_present = false;
  assert(!moving_check_due(s, 344));
  s.dash_speed_present = true;
  s.dash_speed = 0;
  assert(!moving_check_due(s, 344));
  s.dash_speed = 3;
  assert(!moving_check_due(s, 744));
  for (int i = 0; i < 4; ++i) {
    auto old = simulate(false, i), now = simulate(true, i);
    for (auto& m : {old, now})
      std::printf(
          "Integrated %d: D/min=%.1f aux/min=%.1f pauses/min=%.1f mean=%.3f worst=%.2f gap=%u expired=%u "
          "status=%u aux=%u\n",
          i, m.drives / 120., m.aux / 120., m.pauses / 120., m.mean(), m.worst, m.max_gap, m.expired, m.max_status,
          m.max_aux);
    assert(now.drives <= 120 * 120 && now.drives <= old.drives * 1.05 && now.max_aux < 65000 &&
           now.max_status <= 10000);
    if (i == 3)
      assert(now.expired > 0);
    else {
      assert(now.max_gap < 2000 && !now.expired);
      assert(now.pauses < old.pauses && now.mean() <= old.mean());
    }
  }
}
}  // namespace drive_check
