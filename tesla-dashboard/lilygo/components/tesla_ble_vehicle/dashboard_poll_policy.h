#pragma once

#include <cstdint>

namespace esphome::tesla_ble_vehicle {

// Run at most one poll. The vehicle's queue remains the sole owner of timeouts.
// State and transport are injected so host tests run the same decision and dispatch.
template <class Dashboard, class Vehicle, class WakePolicy>
void poll_dashboard(Dashboard& s, Vehicle* vehicle, WakePolicy wake, uint32_t now) {
  if (!s.is_connected() || !vehicle || s.dash_key_rejected || !vehicle->has_private_key() ||
      vehicle->pending_command_count())
    return;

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
    if (now - s.dash_status_poll_at < 8000) {
      if (s.dash_want_temperature) consider(Poll::TEMP, s.dash_temp_poll_at, 30000);
      if (s.dash_want_tpms) consider(Poll::TIRES, s.dash_tpms_poll_at, 30000);
      consider(Poll::CHARGE, s.dash_charge_poll_at, 30000);
    }
  }

  // Prefer a just-received drive sample: reserve 800 ms for the auxiliary,
  // 140 ms to schedule again and 1000 ms for the next drive response.
  // With a fixed tick the ideal phase may never occur. Bound deferral instead
  // of starving auxiliary data. The display's 2 s expiry always applies.
  constexpr uint32_t window = 2000 - 800 - 140 - 1000;
  const uint32_t drive_age = now - s.dash_drive_poll_at;
  const bool fresh = s.dash_speed_at && now - s.dash_speed_at < window;
  const bool bootstrap = !s.dash_speed_at && (drive_age <= 400 || (lateness >= 1000 && drive_age <= 1200));
  const uint32_t rx_age = now - s.dash_speed_at;
  // Allow one tick of phase error after 1.5 s. After 4 s, prefer progress
  // even without a recent response, except when recovering from a long stall.
  const bool due = (lateness >= 1500 && rx_age < 140) || (lateness >= 4000 && drive_age <= 1200);
  if (next != Poll::NONE && (fresh || bootstrap || due)) {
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
  } else if (drive_age >= 500) {
    vehicle->drive_state_poll(wake);
    ++s.dash_drive_requests;
    s.dash_drive_poll_at = now;
    s.dash_last_poll_drive = true;
  }
}

}  // namespace esphome::tesla_ble_vehicle
