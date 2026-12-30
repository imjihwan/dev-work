#pragma once
#include <algorithm>
#include <cassert>
#include <cstdint>
#include <cstdio>
#include <memory>
#include <string>

#include "../components/tesla_ble_vehicle/dashboard_poll_policy.h"
namespace TeslaBLE {
enum class WakePolicy { NO_WAKE_SKIP };
}
uint32_t tick;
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
struct PollingModel {
  std::string dash_gear = "D";
  bool dash_speed_present = true;
  float dash_speed = 0;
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
