#pragma once

#include <cstdint>

namespace esphome::tesla_ble_vehicle {

constexpr uint32_t DASHBOARD_AUX_TIMEOUT_MS = 800;
// The corresponding drive timeout is exercised by test_aux_deadline.py.
constexpr uint32_t DASHBOARD_DRIVE_TIMEOUT_MS = 1000;

// Supplement the normal 100 ms task only for a fresh moving sample and only
// once a drive request is due. Never issue from within a BLE callback.
constexpr uint32_t DRIVE_PERIOD_MS = 500;
// Give the regular scheduler one tick of slack. Probing immediately at
// 500 ms raised traffic and increased pauses on medium-latency traces.
constexpr uint32_t DRIVE_PROBE_MS = DRIVE_PERIOD_MS + 100;
template <class Dashboard>
bool moving_check_due(const Dashboard& s, uint32_t now) {
  return now - s.dash_drive_poll_at >= DRIVE_PROBE_MS && s.dash_speed_at && now - s.dash_speed_at < 1000 &&
         !s.dash_asleep && s.dash_speed_present && s.dash_speed > 0 && (s.dash_gear == "D" || s.dash_gear == "R");
}

// Run at most one poll. The vehicle's queue remains the sole owner of timeouts.
// State and transport are injected so host tests run the same decision and dispatch.
template <class Dashboard, class Vehicle, class WakePolicy>
void poll_dashboard(Dashboard& s, Vehicle* vehicle, WakePolicy wake, uint32_t now) {
  if (!s.is_connected() || !vehicle || s.dash_key_rejected || !vehicle->has_private_key() ||
      vehicle->pending_command_count())
    return;

  constexpr uint32_t status_priority_ms = 8000;
  constexpr uint32_t tick_budget_ms = 140;
  constexpr uint32_t speed_expiry_ms = 2000;
  constexpr uint32_t relax_after_ms = 1500;
  constexpr uint32_t force_after_ms = 4000;
  constexpr uint32_t stall_ms = 1200;
  enum class Poll { NONE, STATUS, TEMP, TIRES, CHARGE };
  Poll next = Poll::NONE;
  uint32_t lateness = 0;
  // Compare elapsed durations, including across millis() rollover. A five-second
  // status poll must not monopolize the queue when several readings are due.
  auto consider = [&](Poll kind, uint32_t at, uint32_t period) {
    const uint32_t age = now - at;
    if (age >= period && (next == Poll::NONE || age - period > lateness)) {
      next = kind;
      lateness = age - period;
    }
  };
  if (s.dash_last_poll_drive) {
    consider(Poll::STATUS, s.dash_status_poll_at, 5000);
    // Reserve the next slot after 8 s to keep status near its 5 s target.
    if (now - s.dash_status_poll_at < status_priority_ms) {
      if (s.dash_want_temperature) consider(Poll::TEMP, s.dash_temp_poll_at, 30000);
      if (s.dash_want_tpms) consider(Poll::TIRES, s.dash_tpms_poll_at, 30000);
      consider(Poll::CHARGE, s.dash_charge_poll_at, 30000);
    }
  }

  // Prefer a just-received drive sample: reserve 800 ms for the auxiliary,
  // 140 ms to schedule again and 1000 ms for the next drive response.
  // With a fixed tick the ideal phase may never occur. Bound deferral instead
  // of starving auxiliary data. The display's 2 s expiry always applies.
  // The 100-140 ms tick range is a simulation budget, not a realtime
  // guarantee. Late ticks and lost responses can still expire a sample.
  constexpr uint32_t window =
      speed_expiry_ms - DASHBOARD_AUX_TIMEOUT_MS - tick_budget_ms - DASHBOARD_DRIVE_TIMEOUT_MS;
  const uint32_t drive_age = now - s.dash_drive_poll_at;
  const bool fresh = s.dash_speed_at && now - s.dash_speed_at < window;
  const bool bootstrap = !s.dash_speed_at && (drive_age <= 400 || (lateness >= 1000 && drive_age <= stall_ms));
  const uint32_t rx_age = now - s.dash_speed_at;
  // Allow one tick of phase error after 1.5 s. After 4 s, prefer progress
  // even without a recent response, except when recovering from a long stall.
  const bool due = (s.dash_speed_at && lateness >= relax_after_ms && rx_age < tick_budget_ms) ||
                   (lateness >= force_after_ms && drive_age <= stall_ms);
  // A sleeping car may skip drive commands. No live sample needs protection.
  const bool expired = s.dash_asleep && s.dash_speed_at && rx_age >= speed_expiry_ms && drive_age <= stall_ms;
  if (next != Poll::NONE && (fresh || bootstrap || due || expired)) {
    switch (next) {
      case Poll::STATUS:
        vehicle->vcsec_poll(wake);
        s.dash_status_poll_at = now;
        break;
      case Poll::TEMP:
        vehicle->climate_state_poll(wake);
        s.dash_temp_poll_at = now;
        break;
      case Poll::TIRES:
        vehicle->tire_pressure_poll(wake);
        s.dash_tpms_poll_at = now;
        break;
      case Poll::CHARGE:
        vehicle->charge_state_poll(wake);
        s.dash_charge_poll_at = now;
        break;
      case Poll::NONE:
        break;
    }
    s.dash_last_poll_drive = false;
  } else if (drive_age >= DRIVE_PERIOD_MS) {
    vehicle->drive_state_poll(wake);
    ++s.dash_drive_requests;
    s.dash_drive_poll_at = now;
    s.dash_last_poll_drive = true;
  }
}

}  // namespace esphome::tesla_ble_vehicle
