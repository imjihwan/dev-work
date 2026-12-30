from pathlib import Path
import os,subprocess,sys,tempfile
build=Path(os.environ.get("TESLA_DASH_BUILD_PATH", "C:/cyldash"))
nanopb=Path(os.environ.get("NANOPB_DIR", build/"build/_deps/nanopb-src"))
root=Path(__file__).resolve().parents[1]
src=(root/'components/tesla_ble_vehicle/tesla_ble_vehicle.cpp').read_text(encoding='utf-8')
hdr=(root/'components/tesla_ble_vehicle/tesla_ble_vehicle.h').read_text(encoding='utf-8')
def function(signature):
 start=src.index(signature); end=src.index('\n}\n',start)+3
 return src[start:end]
def callback(name):
 start=src.index('{',src.index('vehicle_->set_'+name+'_state_callback'))+1
 return src[start:src.index('\n  });',start)]
disconnect_event=src.split('  case ESP_GATTC_DISCONNECT_EVT:')[1].split('    break;')[0]
close_event=src.split('  case ESP_GATTC_CLOSE_EVT:')[1].split('    break;')[0]
fields=hdr[hdr.index('    float dash_speed'):hdr.index('    void dashboard_update();')]
code=r'''
#include <cassert>
#include <cmath>
#include <functional>
#include <map>
#include <memory>
#include <string>
#include <vehicle.pb.h>
#include <vcsec.pb.h>
#include <keys.pb.h>
#include <state_text.h>
#define ESP_LOGI(...) ((void)0)
#define ESP_LOGE(...) ((void)0)
#define ESP_LOGW(...) ((void)0)
uint32_t tick=100; uint32_t millis(){return tick;}
namespace espbt {enum class ClientState {IDLE,DISCONNECTING,ESTABLISHED};}
namespace TeslaBLE {enum class WakePolicy {NO_WAKE_SKIP};}
struct Sensor{void publish_state(bool){}};
struct Parent{int disconnects=0;void disconnect(){++disconnects;}};
struct Adapter{int clears=0;void clear_queues(){++clears;}};
struct Vehicle{int charging_power(){return 0;} bool connected=true;int pending=0,pairs=0,resets=0;std::string calls;std::function<void(bool)> done;
bool is_connected(){return connected;}void set_connected(bool value){connected=value;if(!value){++resets;pending=0;if(done){auto cb=std::move(done);cb(false);}}}
int pending_command_count(){return pending;}
void pair(Keys_Role,std::function<void(bool)>cb){++pairs;++pending;done=cb;}
void finish(bool ok){pending=0;auto cb=std::move(done);cb(ok);}
void vcsec_poll(TeslaBLE::WakePolicy){calls+='V';}void drive_state_poll(TeslaBLE::WakePolicy){calls+='D';}void charge_state_poll(TeslaBLE::WakePolicy){calls+='C';}
};
struct Manager{void update_charging_power(int){} void update_charge_state(const CarServer_ChargeState&){} void update_drive_state(const CarServer_DriveState&){} };
struct TeslaBLEVehicle{
'''+fields+r'''
espbt::ClientState node_state=espbt::ClientState::IDLE;bool linked=true,key_rejected_=false,notify_pending_=false;std::string role_="DRIVER";uint16_t read_handle_=11,write_handle_=12;uint32_t last_vcsec_poll_=0;
std::shared_ptr<Vehicle>vehicle_=std::make_shared<Vehicle>();std::shared_ptr<Adapter>ble_adapter_=std::make_shared<Adapter>();
Sensor *pairing_required_sensor_=nullptr;Parent parent_;Manager state_manager_;
std::map<std::string,std::function<void()>>timers;
Parent*parent(){return &parent_;}bool is_connected(){return linked;}
void cancel_timeout(const char*n){timers.erase(n);}void set_timeout(const char*n,uint32_t,std::function<void()>f){timers[n]=f;}
void status_clear_warning(){}void status_set_warning(const char*){}void handle_key_not_paired(){key_rejected_=true;}
template<class F,class C> void track(const char*,F send,C callback){send(callback);}
int start_pairing();void handle_connection_established();void handle_connection_lost();
void disconnect_event(){
'''+disconnect_event+r'''}
void close_event(){
'''+close_event+r'''}
void charge(const CarServer_ChargeState&s){
'''+callback('charge')+r'''
}
void drive(const CarServer_DriveState&s){
'''+callback('drive')+r'''}
};
'''+function('int TeslaBLEVehicle::start_pairing()')+function('void TeslaBLEVehicle::handle_connection_established()')+function('void TeslaBLEVehicle::handle_connection_lost()')+r'''
int main(){
 TeslaBLEVehicle c;assert(std::isnan(c.dash_speed)&&std::isnan(c.dash_battery)&&std::isnan(c.dash_range));assert(!c.dash_speed_at&&!c.dash_charge_at);
 CarServer_DriveState d=CarServer_DriveState_init_zero;
 assert(c.dash_utc_seconds==0);
 d.has_timestamp=true;d.timestamp.seconds=1704067200LL;c.drive(d);
 assert(c.dash_utc_seconds==1704067200LL&&c.dash_clock_at==tick);
 d.timestamp.seconds=0;c.drive(d);assert(c.dash_utc_seconds==1704067200LL);
 d.has_timestamp=false;
 c.drive(d);assert(std::isnan(c.dash_speed)&&!c.dash_speed_present);
 d.which_optional_speed=CarServer_DriveState_speed_tag;d.optional_speed.speed=0;c.drive(d);assert(c.dash_speed==0&&c.dash_speed_present);
 d.optional_speed.speed=50;c.drive(d);assert(std::fabs(c.dash_speed-80.4672)<0.001);
 d.which_optional_speed_float=CarServer_DriveState_speed_float_tag;d.optional_speed_float.speed_float=10.5;c.drive(d);assert(std::fabs(c.dash_speed-16.898112)<0.001);
 for(float bad:{NAN,INFINITY,-1.f,300.f}){d.optional_speed_float.speed_float=bad;c.drive(d);assert(std::isnan(c.dash_speed));}
 assert(c.dash_invalid_speed==4 && c.dash_speed_at==0);
 d.optional_speed_float.speed_float=10;tick=1000;c.drive(d);
 CarServer_DriveState partial=CarServer_DriveState_init_zero;
 tick=1500;c.drive(partial);assert(!c.dash_speed_present && c.dash_speed_at==1000 && c.dash_drive_rx_at==1500);
 assert(c.dash_speed>16 && c.dash_speed<17);
 tick=2999;c.drive(partial);assert(c.dash_speed_at==1000);
 tick=3000;c.drive(partial);assert(!c.dash_speed_at && std::isnan(c.dash_speed));
 tick=3500;c.drive(d);partial.has_shift_state=true;partial.shift_state.which_type=CarServer_ShiftState_P_tag;
 tick=3600;c.drive(partial);assert(!c.dash_speed_at && std::isnan(c.dash_speed));
 assert(c.dash_missing_in_park==1 && c.dash_missing_in_drive==0);
 partial.shift_state.which_type=CarServer_ShiftState_D_tag;
 tick=3700;c.drive(partial);assert(c.dash_missing_in_drive==1);
 d.optional_speed_float.speed_float=0;tick=3800;c.drive(d);assert(c.dash_speed==0 && c.dash_speed_at==tick);
 d.has_timestamp=true;d.timestamp.seconds=1800000000;d.timestamp.nanos=100000000;
 c.drive(d);c.drive(d);d.timestamp.nanos=600000000;c.drive(d);
 assert(c.dash_vehicle_steps==1 && c.dash_vehicle_repeats==1 && c.dash_vehicle_fractions==3);
 assert(c.dash_vehicle_min==500 && c.dash_vehicle_max==500);
 d.timestamp.nanos=-1;c.drive(d);assert(!c.dash_vehicle_ms);
 CarServer_ChargeState q=CarServer_ChargeState_init_zero;c.charge(q);assert(std::isnan(c.dash_battery)&&std::isnan(c.dash_range));
 q.which_optional_battery_level=CarServer_ChargeState_battery_level_tag;q.which_optional_battery_range=CarServer_ChargeState_battery_range_tag;
 for(int level:{0,40,80,100}){q.optional_battery_level.battery_level=level;q.optional_battery_range.battery_range=200;c.charge(q);assert(c.dash_battery==level&&std::fabs(c.dash_range-321.8688)<0.001);}
 for(int bad:{-1,101}){q.optional_battery_level.battery_level=bad;c.charge(q);assert(std::isnan(c.dash_battery));}
 c.dash_pair_result=2;c.notify_pending_=true;
 c.dash_speed=30;c.dash_battery=80;c.dash_range=300;c.dash_speed_at=c.dash_charge_at=100;c.linked=false;c.handle_connection_lost();
 assert(std::isnan(c.dash_speed)&&std::isnan(c.dash_battery)&&std::isnan(c.dash_range));assert(!c.dash_speed_at&&!c.dash_charge_at&&!c.read_handle_&&!c.write_handle_);
 assert(!c.notify_pending_ && c.dash_pair_result==0 && !c.dash_drive_rx_at);
 c.close_event();c.disconnect_event();assert(c.node_state==espbt::ClientState::IDLE);assert(c.vehicle_->resets==1);assert(c.start_pairing()==-1);
 c.linked=true;c.key_rejected_=c.dash_key_rejected=true;c.handle_connection_established();assert(!c.key_rejected_&&!c.dash_key_rejected&&c.vehicle_->calls=="VDC");
 assert(c.start_pairing()==0);assert(c.start_pairing()==-1);assert(c.vehicle_->pairs==1);
 c.vehicle_->finish(false);assert(c.timers.count("pair-verify"));c.charge(q);assert(c.dash_pair_result==2&&!c.timers.count("pair-verify"));
 assert(c.start_pairing()==0);c.vehicle_->finish(false);auto delayed=c.timers.at("pair-verify");c.dash_pair_result=2;delayed();assert(!c.parent_.disconnects);
 c.dash_pair_result=3;delayed();assert(c.parent_.disconnects==1);
 c.start_pairing();c.linked=false;c.handle_connection_lost();assert(!c.timers.count("pair-verify"));
 c.linked=true;c.handle_connection_established();c.start_pairing();c.vehicle_->finish(true);assert(c.dash_pair_result==2&&!c.key_rejected_);
}
'''
with tempfile.TemporaryDirectory() as tmp:
 p=Path(tmp);(p/'test.cpp').write_text(code,encoding='utf-8')
 subprocess.run([sys.executable,'-m','ziglang','c++','-std=c++17','-I'+str(root/'protocol/tesla-ble/generated/include'),'-I'+str(root/'protocol/tesla-ble/include'),'-I'+str(nanopb),str(p/'test.cpp'),str(root/'protocol/tesla-ble/src/state_text.cpp'),'-o',str(p/'test.exe')],check=True)
 subprocess.run([str(p/'test.exe')],check=True)
print('Production callback/lifecycle checks passed: missing/zero/float/integer/invalid values, units, key retention, duplicate pairing, delayed success, disconnect order, initial polls.')
