"""Exercise the production event cases against a fake ESPHome client."""
from pathlib import Path
import subprocess
import sys
import tempfile

root = Path(__file__).resolve().parents[1] / 'components/tesla_ble_vehicle'
src = (root / 'tesla_ble_vehicle.cpp').read_text(encoding='utf-8')
cases = src[src.index('case ESP_GATTC_SEARCH_CMPL_EVT:'):src.index('case ESP_GATTC_NOTIFY_EVT:')]
code = r'''
#include <cassert>
#include "connection_reset_policy.h"
#define ESP_LOGE(...) ((void)0)
#define ESP_LOGI(...) ((void)0)
enum { ESP_GATTC_SEARCH_CMPL_EVT, ESP_GATTC_REG_FOR_NOTIFY_EVT, ESP_GATT_OK=0, ESP_OK=0 };
namespace espbt {enum class ClientState {CONNECTED, DISCONNECTING, ESTABLISHED};}
struct Params {
  struct { int conn_id=1, status=0; } search_cmpl;
  struct { int handle=11, status=0; } reg_for_notify;
};
struct Client {
  struct Char { int handle; } read{11}, write{12};
  bool no_read=false, no_write=false;
  int requested=0, error=0;
  int get_conn_id(){return 1;}
  Char *get_characteristic(int, int uuid) {
    if(uuid==1) return no_read ? nullptr : &read;
    return no_write ? nullptr : &write;
  }
  int register_for_notify(int handle){assert(handle==11);++requested;return error;}
};
struct Test {
  Client client;
  Params p;
  int service_uuid_=0, read_uuid_=1, write_uuid_=2, read_handle_=0, write_handle_=0, started=0;
  bool notify_pending_=false;
  Client *parent(){return &client;}
  espbt::ClientState node_state=espbt::ClientState::CONNECTED;
  void handle_connection_established(){assert(read_handle_==11 && write_handle_==12);++started;}
  void event(int event){
    auto *param=&p;
    switch(event) {
''' + cases + r'''
    }
  }
  void search(){event(ESP_GATTC_SEARCH_CMPL_EVT);}
  void notify(){event(ESP_GATTC_REG_FOR_NOTIFY_EVT);}
};
int main(){
  for (int failure=0;failure<7;++failure) {
    Test t;
    if(failure==0)t.client.no_write=true;
    if(failure==1)t.client.no_read=true;
    if(failure==2)t.client.write.handle=0;
    if(failure==3)t.client.read.handle=0;
    if(failure==4)t.p.search_cmpl.status=1;
    if(failure==5)t.p.search_cmpl.conn_id=2;
    if(failure==6)t.client.error=1;
    t.search();
    t.notify();
    assert(t.client.requested==(failure==6) && !t.notify_pending_ && !t.started);
    assert(!t.read_handle_ && !t.write_handle_ && t.node_state==espbt::ClientState::CONNECTED);
  }
  Test failed;
  failed.search();
  failed.p.reg_for_notify.status=1;
  failed.notify();
  failed.p.reg_for_notify.status=0;
  failed.notify();
  assert(!failed.started && !failed.read_handle_ && !failed.write_handle_);
  Test late;
  late.search();
  late.node_state=espbt::ClientState::DISCONNECTING;
  late.notify();
  assert(!late.started);
  Test normal;
  normal.notify();
  normal.search();
  normal.search();
  normal.p.reg_for_notify.handle=33;
  normal.notify();
  assert(!normal.started && normal.client.requested==1);
  normal.p.reg_for_notify.handle=11;
  normal.notify();
  normal.notify();
  assert(!normal.notify_pending_ && normal.started==1);
  esphome::tesla_ble_vehicle::ConnectionResetPolicy policy;
  assert(!policy.should_force_reconnect(100,true,false));
  assert(!policy.should_force_reconnect(20099,true,false));
  assert(policy.should_force_reconnect(20100,true,false));
  policy.on_force_reconnect(20100);
  assert(!policy.should_force_reconnect(80099,true,false));
  assert(!policy.should_force_reconnect(80100,true,false));
  assert(policy.should_force_reconnect(100100,true,false));
  assert(!policy.should_force_reconnect(100101,true,true));
}
'''
with tempfile.TemporaryDirectory() as tmp:
    source = Path(tmp) / 'event.cpp'
    exe = source.with_suffix('.exe')
    source.write_text(code, encoding='utf-8')
    subprocess.run([sys.executable, '-m', 'ziglang', 'c++', '-std=c++17',
                    '-I' + str(root), str(source), '-o', str(exe)], check=True)
    subprocess.run([str(exe)], check=True)
print('GATT discovery, notification registration and reconnect timing tests passed.')
