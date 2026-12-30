#include <algorithm>
#include <cassert>
#include <cstdint>
#include <cstdio>
#include <memory>
#include <string>

#include "dashboard_poll_policy.h"
namespace TeslaBLE {
enum class WakePolicy { NO_WAKE_SKIP };
}
uint32_t tick;
uint32_t millis() { return tick; }
struct Fake {
  bool key = true;
  int pending = 0;
  std::string calls;
  bool has_private_key() { return key; }
  int pending_command_count() { return pending; }
  void vcsec_poll(TeslaBLE::WakePolicy) { calls += 'V'; }
  void drive_state_poll(TeslaBLE::WakePolicy) { calls += 'D'; }
  void charge_state_poll(TeslaBLE::WakePolicy) { calls += 'C'; }
  void climate_state_poll(TeslaBLE::WakePolicy) { calls += 'T'; }
  void tire_pressure_poll(TeslaBLE::WakePolicy) { calls += 'P'; }
};
struct TeslaBLEVehicle {
  std::shared_ptr<Fake> vehicle_ = std::make_shared<Fake>();
  uint32_t dash_drive_responses = 0, dash_speed_at = 0;
  uint32_t dash_update_count = 0, dash_update_log_at = 0, dash_update_prev_ms = 0,
           dash_update_min_ms = 0xffffffffU, dash_update_max_ms = 0;
  bool linked = true, dash_key_rejected = false, dash_asleep = false, dash_last_poll_status = false,
       dash_last_poll_drive = false;
  bool dash_want_temperature = false, dash_want_tpms = false;
  uint32_t dash_status_poll_at = 0, dash_drive_poll_at = 0, dash_charge_poll_at = 0, dash_temp_poll_at = 0,
           dash_tpms_poll_at = 0, dash_drive_requests = 0;
  bool is_connected() { return linked; }
  void dashboard_update() {
    esphome::tesla_ble_vehicle::poll_dashboard(*this, vehicle_.get(), TeslaBLE::WakePolicy::NO_WAKE_SKIP, tick);
  }
};

void regression() {
  TeslaBLEVehicle c;
  tick = 1000;
  c.dashboard_update();
  assert(c.vehicle_->calls == "D");
  c.vehicle_->pending = 1;
  tick = 9000;
  c.dashboard_update();
  assert(c.vehicle_->calls == "D");
  c.vehicle_->pending = 0;
  c.dashboard_update();
  assert(c.vehicle_->calls == "DD");
  tick = 15000;
  c.dashboard_update();
  assert(c.vehicle_->calls == "DDD");
  c.dash_key_rejected = true;
  tick = 22000;
  c.dashboard_update();
  assert(c.vehicle_->calls == "DDD");
  c.dash_key_rejected = false;
  c.linked = false;
  c.dashboard_update();
  assert(c.vehicle_->calls == "DDD");
  TeslaBLEVehicle normal;
  for (tick = 100; tick < 70000; tick += 100) normal.dashboard_update();
  assert(normal.vehicle_->calls.find('C') != std::string::npos);
  assert(normal.dash_drive_requests > 100);
  TeslaBLEVehicle slow;
  for (tick = 6000; tick < 70000; tick += 6000) slow.dashboard_update();
  assert(slow.dash_drive_requests >= 5);
  for (uint32_t scheduler_ms : {100U, 120U})
    for (uint32_t response_ms : {100U, 300U, 700U}) {
      TeslaBLEVehicle timed;
      timed.dash_want_temperature = true;
      timed.dash_want_tpms = true;
      uint32_t ready_at = 0, last_drive = 0, max_gap = 0;
      for (tick = scheduler_ms; tick < 180000; tick += scheduler_ms) {
        if (tick >= ready_at) {
          if (timed.vehicle_->pending && timed.vehicle_->calls.back() == 'D') timed.dash_speed_at = ready_at;
          timed.vehicle_->pending = 0;
        }
        auto count = timed.vehicle_->calls.size();
        timed.dashboard_update();
        if (timed.vehicle_->calls.size() != count) {
          assert(timed.vehicle_->calls.size() == count + 1);
          timed.vehicle_->pending = 1;
          ready_at = tick + response_ms;
          if (timed.vehicle_->calls.back() == 'D') {
            if (last_drive) max_gap = std::max(max_gap, tick - last_drive);
            last_drive = tick;
          }
        }
      }
      assert(timed.vehicle_->calls.find('C') != std::string::npos);
      assert(timed.vehicle_->calls.find('T') != std::string::npos);
      assert(timed.vehicle_->calls.find('P') != std::string::npos);
      std::printf("Scheduler %u ms, response %u ms: maximum drive-request gap %u ms\n", unsigned(scheduler_ms),
                  unsigned(response_ms), unsigned(max_gap));
      assert(max_gap < 2000);
    }
  for (uint32_t aux_ms : {100U, 700U, 5000U}) {
    TeslaBLEVehicle t;
    t.dash_want_temperature = true;
    t.dash_want_tpms = true;
    uint32_t ready = 0, last = 0, maxgap = 0;
    for (tick = 100; tick < 180000; tick += 100) {
      if (tick >= ready) {
        if (t.vehicle_->pending && t.vehicle_->calls.back() == 'D') t.dash_speed_at = ready;
        t.vehicle_->pending = 0;
      }
      auto n = t.vehicle_->calls.size();
      t.dashboard_update();
      if (t.vehicle_->calls.size() != n) {
        bool drive = t.vehicle_->calls.back() == 'D';
        t.vehicle_->pending = 1;
        ready = tick + (drive ? 100 : std::min(aux_ms, 800U));
        if (drive) {
          if (last) maxgap = std::max(maxgap, tick - last);
          last = tick;
        }
      }
    }
    // This request-gap bound is specific to the fast 100 ms drive response.
    assert(maxgap <= 1200);
    assert(t.vehicle_->calls.find('C') != std::string::npos);
    assert(t.vehicle_->calls.find('T') != std::string::npos);
    assert(t.vehicle_->calls.find('P') != std::string::npos);
    std::printf("Aux response %u ms, deadline 800 ms: max speed request gap %u ms\n", aux_ms, maxgap);
  }
  TeslaBLEVehicle outage;
  tick = 1000;
  outage.dashboard_update();
  outage.vehicle_->pending = 1;
  for (tick = 1100; tick < 10000; tick += 100) outage.dashboard_update();
  assert(outage.vehicle_->calls == "D");
  outage.vehicle_->pending = 0;
  outage.dashboard_update();
  tick += 100;
  outage.dashboard_update();
  assert(outage.vehicle_->calls == "DDV");
}

struct Results {
  int n[5] = {};
  uint32_t gap[5] = {}, rxgap = 0, stale = 0;
  bool aux_ok() const { return gap[1] <= 10000 && n[1] > 0 && std::max({gap[2], gap[3], gap[4]}) < 65000; }
  bool ok() const { return aux_ok() && rxgap < 2000; }
};
template <class Car>
Results simulate(const char* name, uint32_t period, uint32_t drive, uint32_t aux, unsigned seed = 0,
                 bool print = true, unsigned tick_span = 41, unsigned loss_pct = 0, bool no_speed = false) {
  Car c;
  c.dash_want_temperature = c.dash_want_tpms = true;
  const uint32_t start = 1000, end = start + 180000;
  c.dash_drive_poll_at = c.dash_status_poll_at = c.dash_charge_poll_at = c.dash_temp_poll_at =
      c.dash_tpms_poll_at = start;
  uint32_t ready = start, lastRx = start, last[5] = {start, start, start, start, start};
  auto& v = *c.vehicle_;
  const unsigned initial_seed = seed;
  auto rnd = [&](uint32_t limit) {
    seed = 1664525U * seed + 1013904223U;
    return (seed >> 8) % limit;
  };
  Results r;
  const std::string names = "DVCTP";
  const bool jitter = seed != 0;
  int current = -1;
  bool lost = false;
  for (tick = start + period; tick <= end; tick += (jitter ? 100 + rnd(tick_span) : period)) {
    v.pending = tick < ready;
    if (!no_speed && !lost && !v.pending && current == 0) c.dash_speed_at = ready;
    auto before = v.calls.size();
    c.dashboard_update();
    if (v.calls.size() == before) continue;
    if (v.pending || v.calls.size() != before + 1) std::abort();
    current = names.find(v.calls.back());
    if (current < 0 || current >= 5) std::abort();
    ++r.n[current];
    r.gap[current] = std::max(r.gap[current], tick - last[current]);
    last[current] = tick;
    uint32_t latency = current ? aux : drive;
    if (jitter) latency = current ? 100 + rnd(700) : 100 + rnd(900);
    lost = !current && loss_pct && rnd(100) < loss_pct;
    ready = tick + (lost ? 1000 : latency);
    if (!lost && !current && ready <= end) {
      r.rxgap = std::max(r.rxgap, ready - lastRx);
      if (ready - lastRx >= 2000) ++r.stale;
      lastRx = ready;
    }
  }
  for (int i = 0; i < 5; i++) r.gap[i] = std::max(r.gap[i], end - last[i]);
  r.rxgap = std::max(r.rxgap, end - lastRx);
  if (print || (!no_speed && !loss_pct && tick_span == 41 && !r.ok()))
    printf("%-6s %u/%u/%u seed=%u n=%d,%d,%d,%d,%d gaps=%u,%u,%u,%u,%u rx=%u stale=%u %s\n", name, period, drive,
           aux, initial_seed, r.n[0], r.n[1], r.n[2], r.n[3], r.n[4], r.gap[0], r.gap[1], r.gap[2], r.gap[3],
           r.gap[4], r.rxgap, r.stale, r.ok() ? "OK" : "FAIL");
  return r;
}
int main() {
  regression();
  TeslaBLEVehicle missing;
  missing.vehicle_->key = false;
  tick = 6000;
  missing.dashboard_update();
  assert(missing.vehicle_->calls.empty());
  TeslaBLEVehicle wrap;
  tick = 50;
  wrap.dash_drive_poll_at = tick - 500;
  wrap.dashboard_update();
  tick += 100;
  wrap.dash_speed_at = tick;
  wrap.dash_charge_poll_at = tick - 30000;
  wrap.dashboard_update();
  assert(wrap.vehicle_->calls == "DC");
  TeslaBLEVehicle asleep;
  asleep.dash_asleep = true;
  asleep.dash_speed_at = 1000;
  asleep.dash_status_poll_at = asleep.dash_drive_poll_at = 1000;
  for (tick = 1100; tick <= 26000; tick += 100) {
    asleep.dashboard_update();
    if ((tick - 1000) % 5000 == 0) assert(asleep.dash_status_poll_at == tick);
  }
  for (unsigned span : {41U, 81U, 151U}) {
    unsigned missed = 0, aux_missed = 0;
    for (unsigned seed = 1; seed <= 300; seed++) {
      auto r = simulate<TeslaBLEVehicle>("stress", 100, 0, 0, seed, false, span, span == 41 ? 5 : 0);
      if (r.rxgap >= 2000) ++missed;
      if (!r.aux_ok()) ++aux_missed;
    }
    printf("Stress only: tick 100-%ums loss=%u%% stale traces=%u/300 aux misses=%u\n", 99 + span,
           span == 41 ? 5 : 0, missed, aux_missed);
    if (span == 41) assert(aux_missed == 0);
  }
  int cases = 0, failed = 0;
  uint32_t drive_gap = 0, status_gap = 0, aux_gap = 0;
  auto check = [&](Results r) {
    ++cases;
    failed += !r.ok();
    drive_gap = std::max(drive_gap, r.rxgap);
    status_gap = std::max(status_gap, r.gap[1]);
    aux_gap = std::max({aux_gap, r.gap[2], r.gap[3], r.gap[4]});
  };
  unsigned no_speed_failures = 0;
  auto both = [&](const char* name, unsigned period, unsigned drive, unsigned aux, unsigned seed) {
    check(simulate<TeslaBLEVehicle>(name, period, drive, aux, seed, false));
    const auto partial = simulate<TeslaBLEVehicle>(name, period, drive, aux, seed, false, 41, 0, true);
    if (!partial.aux_ok()) ++no_speed_failures;
  };
  for (auto period : {100U, 110U, 120U, 130U, 140U}) {
    for (unsigned d = 100; d <= 1000; d += 10)
      for (auto a : {100U, 400U, 700U, 750U, 799U, 800U}) both("fixed", period, d, a, 0);
    for (auto d : {401U, 601U}) both("edge", period, d, 100, 0);
  }
  for (unsigned seed = 1; seed <= 1000; seed++) both("jitter", 100, 0, 0, seed);
  printf("cases=%d failed=%d max_drive_rx=%u max_status=%u max_aux=%u\n", cases, failed, drive_gap, status_gap,
         aux_gap);
  printf("Without speed fields: %u auxiliary failures in %d cases\n", no_speed_failures, cases);
  return failed != 0 || no_speed_failures != 0;
}
