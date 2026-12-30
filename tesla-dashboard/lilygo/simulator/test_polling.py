from pathlib import Path
import subprocess,sys,tempfile
root=Path(__file__).resolve().parents[1]
s=(root/'components/tesla_ble_vehicle/tesla_ble_vehicle.cpp').read_text(encoding='utf-8')
body=s[s.index('void TeslaBLEVehicle::dashboard_update()'):s.index('void TeslaBLEVehicle::dump_config()')]
source=r'''#define ESP_LOGI(...) ((void)0)
#include <cassert>
#include <cstdint>
#include <memory>
#include <string>
#include <algorithm>
#include <cstdio>
namespace TeslaBLE {enum class WakePolicy {NO_WAKE_SKIP};}
uint32_t tick; uint32_t millis(){return tick;}
struct Fake {bool key=true; int pending=0; std::string calls;
bool has_private_key(){return key;} int pending_command_count(){return pending;}
void vcsec_poll(TeslaBLE::WakePolicy){calls+='V';} void drive_state_poll(TeslaBLE::WakePolicy){calls+='D';}
void charge_state_poll(TeslaBLE::WakePolicy){calls+='C';} void climate_state_poll(TeslaBLE::WakePolicy){calls+='T';}
void tire_pressure_poll(TeslaBLE::WakePolicy){calls+='P';}};
struct TeslaBLEVehicle {std::shared_ptr<Fake> vehicle_=std::make_shared<Fake>();
uint32_t dash_drive_responses=0,dash_speed_at=0,dash_drive_streak=0;
uint32_t dash_update_count=0,dash_update_log_at=0,dash_update_prev_ms=0,dash_update_min_ms=0xffffffffU,dash_update_max_ms=0;
bool linked=true,key_rejected_=false,dash_awake=false,dash_last_poll_status=false,dash_last_poll_drive=false;
bool dash_want_temperature=false,dash_want_tpms=false;
uint32_t dash_status_poll_at=0,dash_drive_poll_at=0,dash_charge_poll_at=0,dash_temp_poll_at=0,dash_tpms_poll_at=0,dash_drive_requests=0;
bool is_connected(){return linked;} void dashboard_update();};
'''+body+r'''
int main(){
TeslaBLEVehicle c; tick=1000;c.dashboard_update();assert(c.vehicle_->calls=="D");
c.vehicle_->pending=1;tick=9000;c.dashboard_update();assert(c.vehicle_->calls=="D");
c.vehicle_->pending=0;c.dashboard_update();assert(c.vehicle_->calls=="DD");
tick=15000;c.dashboard_update();assert(c.vehicle_->calls=="DDD");
c.key_rejected_=true;tick=22000;c.dashboard_update();assert(c.vehicle_->calls=="DDD");
c.key_rejected_=false;c.linked=false;c.dashboard_update();assert(c.vehicle_->calls=="DDD");
TeslaBLEVehicle normal;for(tick=100;tick<70000;tick+=100)normal.dashboard_update();
assert(normal.vehicle_->calls.find('C')!=std::string::npos);assert(normal.dash_drive_requests>100);
TeslaBLEVehicle slow;for(tick=6000;tick<70000;tick+=6000)slow.dashboard_update();
assert(slow.dash_drive_requests>=5);
for(uint32_t scheduler_ms:{100U,120U})for(uint32_t response_ms:{100U,300U,700U}){
 TeslaBLEVehicle timed;timed.dash_want_temperature=true;timed.dash_want_tpms=true;uint32_t ready_at=0,last_drive=0,max_gap=0;
 for(tick=scheduler_ms;tick<180000;tick+=scheduler_ms){
  if(tick>=ready_at)timed.vehicle_->pending=0;
  auto count=timed.vehicle_->calls.size();timed.dashboard_update();
  if(timed.vehicle_->calls.size()!=count){
   assert(timed.vehicle_->calls.size()==count+1);timed.vehicle_->pending=1;ready_at=tick+response_ms;
   if(timed.vehicle_->calls.back()=='D'){if(last_drive)max_gap=std::max(max_gap,tick-last_drive);last_drive=tick;}
  }
 }
 assert(timed.vehicle_->calls.find('C')!=std::string::npos);
 assert(timed.vehicle_->calls.find('T')!=std::string::npos);
 assert(timed.vehicle_->calls.find('P')!=std::string::npos);
 std::printf("Scheduler %u ms, response %u ms: maximum drive-request gap %u ms\n",unsigned(scheduler_ms),unsigned(response_ms),unsigned(max_gap));
 assert(max_gap<2000);
}
for(uint32_t aux_ms:{100U,700U,5000U}){
 TeslaBLEVehicle t; t.dash_want_temperature=true;t.dash_want_tpms=true;
 uint32_t ready=0,last=0,maxgap=0;
 for(tick=100;tick<180000;tick+=100){
  if(tick>=ready)t.vehicle_->pending=0;
  auto n=t.vehicle_->calls.size();t.dashboard_update();
  if(t.vehicle_->calls.size()!=n){
   bool drive=t.vehicle_->calls.back()=='D';t.vehicle_->pending=1;
   ready=tick+(drive?100:std::min(aux_ms,800U));
   if(drive){if(last)maxgap=std::max(maxgap,tick-last);last=tick;}
  }
 }
 // An auxiliary query can start up to 400ms after the preceding speed request.
 // Its 800ms response budget then ends before the 2s stale threshold.
 assert(maxgap<=1200);assert(t.vehicle_->calls.find('C')!=std::string::npos);
 assert(t.vehicle_->calls.find('T')!=std::string::npos);assert(t.vehicle_->calls.find('P')!=std::string::npos);
 std::printf("Aux response %u ms, deadline 800 ms: max speed request gap %u ms\n",aux_ms,maxgap);
}
TeslaBLEVehicle outage;tick=1000;outage.dashboard_update();outage.vehicle_->pending=1;
for(tick=1100;tick<10000;tick+=100)outage.dashboard_update();assert(outage.vehicle_->calls=="D");
outage.vehicle_->pending=0;outage.dashboard_update();tick+=100;outage.dashboard_update();assert(outage.vehicle_->calls=="DDV");

}
'''
with tempfile.TemporaryDirectory() as tmp:
 p=Path(tmp);(p/'test.cpp').write_text(source)
 subprocess.run([sys.executable,'-m','ziglang','c++','-std=c++17',str(p/'test.cpp'),'-o',str(p/'test.exe')],check=True)
 subprocess.run([str(p/'test.exe')],check=True)
print('Production polling tests passed: unknown state, queue blocking, rejected key, disconnected, slow responses, charge fairness, 3-minute latency simulations (100/300/700 ms), 9-second outage recovery.')

import re
main=Path('C:/cyldash/src/main.cpp').read_text(encoding='utf-8')
intervals=re.findall(r'car->set_update_interval\((\d+)\)',main)
assert intervals == ['100'], f'Unexpected generated scheduler intervals: {intervals}'
print('Generated firmware scheduler regression: exactly one 100 ms initialization, no later override.')

assert 'screen->set_update_interval(100);' in main
assert 'screen->set_auto_clear(false);' in main
assert 'false, 1, 8>' in main
assert 'profile-off' not in main and 'profile-settings' not in main
print('Display scheduler/cache configuration: 100 ms, full frame buffer, no auto-clear, no temporary profiling actions.')
