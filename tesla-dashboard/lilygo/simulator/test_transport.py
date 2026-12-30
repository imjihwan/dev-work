from pathlib import Path
import subprocess,sys,tempfile
root=Path(__file__).resolve().parents[1]
src=(root/'components/tesla_ble_vehicle/adapters.cpp').read_text(encoding='utf-8')
def function(signature):
 start=src.index(signature);return src[start:src.index('\n}\n',start)+3]
code=r'''
#include <cassert>
#include <cstdint>
#include <vector>
#include <queue>
#include <string>
#include <algorithm>
#include "write_retry_policy.h"
#include "connection_reset_policy.h"
using namespace esphome::tesla_ble_vehicle;
#define ESP_LOGI(...) ((void)0)
#define ESP_LOGV(...) ((void)0)
#define ESP_LOGW(...) ((void)0)
#define ESP_LOGE(...) ((void)0)
uint32_t tick=1;uint32_t millis(){return tick;}
using esp_err_t=int;constexpr int ESP_OK=0,ESP_GATT_WRITE_TYPE_NO_RSP=0,ESP_GATT_AUTH_REQ_NONE=0;
int write_error=0;std::vector<uint8_t> sent;
int esp_ble_gattc_write_char(int,int,uint16_t,int len,uint8_t*data,int,int){if(!write_error)sent.insert(sent.end(),data,data+len);return write_error;}
struct Client{int disconnects=0;int get_gattc_if(){return 0;}int get_conn_id(){return 1;}void disconnect(){++disconnects;}};
struct Parent{bool linked=true;uint16_t handle=3;Client client;bool is_connected(){return linked;}Client*parent(){return &client;}uint16_t get_write_handle(){return handle;}};
struct BLETXChunk{std::vector<uint8_t>data;int write_type,auth_req;BLETXChunk(std::vector<uint8_t>d,int w,int a):data(d),write_type(w),auth_req(a){}};
struct BleAdapterImpl{Parent*parent_;std::queue<BLETXChunk>write_queue_;WriteRetryPolicy write_retry_policy_;static constexpr size_t MAX_TX_BACKLOG_CHUNKS=256,BLOCK_LENGTH=18;
bool write(const std::vector<uint8_t>&);void process_write_queue();void clear_queues();};
int init_result=0,open_result=0;constexpr int ESP_ERR_NVS_NO_FREE_PAGES=1,ESP_ERR_NVS_NEW_VERSION_FOUND=2,NVS_READWRITE=0;
int nvs_flash_init(){return init_result;}int nvs_open(const char*,int,int*handle){*handle=1;return open_result;}
struct StorageAdapterImpl{bool initialized_=false;int storage_handle_=0;bool initialize();};
'''+function('bool BleAdapterImpl::write(')+function('void BleAdapterImpl::process_write_queue()')+function('void BleAdapterImpl::clear_queues()')+function('bool StorageAdapterImpl::initialize()')+r'''
int main(){
 Parent p;BleAdapterImpl a{&p};std::vector<uint8_t>data(101);for(int i=0;i<101;i++)data[i]=i;
 assert(a.write(data));assert(a.write_queue_.size()==6);while(!a.write_queue_.empty())a.process_write_queue();assert(sent==data);
 sent.clear();write_error=1;assert(a.write(data));a.process_write_queue();write_error=0;tick+=99;a.process_write_queue();assert(sent.empty());++tick;while(!a.write_queue_.empty())a.process_write_queue();assert(sent==data);
 sent.clear();write_error=1;assert(a.write(data));for(int i=0;i<9;++i){tick+=2001;a.process_write_queue();}assert(a.write_queue_.empty()&&p.client.disconnects==1&&sent.empty());
 write_error=0;assert(a.write(std::vector<uint8_t>(256*18)));assert(!a.write(data));a.clear_queues();assert(a.write_queue_.empty());
 p.linked=false;assert(!a.write(data));p.linked=true;p.handle=0;assert(a.write(data));a.process_write_queue();assert(a.write_queue_.size()==6);a.clear_queues();
 for(int error:{1,2,3}){init_result=error;StorageAdapterImpl s;assert(!s.initialize()&&!s.initialized_);}
 init_result=0;open_result=1;StorageAdapterImpl fail;assert(!fail.initialize());open_result=0;StorageAdapterImpl ok;assert(ok.initialize()&&ok.initialized_);
 WriteRetryPolicy policy;policy.on_failure(0xfffffff0U);assert(policy.next_action(0x53U)==WriteAttemptDecision::WAIT);assert(policy.next_action(0x54U)==WriteAttemptDecision::ATTEMPT);
 ConnectionResetPolicy reset;
}
'''
code=code.replace(' ConnectionResetPolicy reset;', r"""
 ConnectionResetPolicy reset;
 assert(!reset.should_force_reconnect(100,true,false));assert(!reset.should_force_reconnect(20099,true,false));assert(reset.should_force_reconnect(20100,true,false));
 reset.on_force_reconnect(20100);assert(!reset.should_force_reconnect(80099,true,false));assert(!reset.should_force_reconnect(80100,true,false));assert(reset.should_force_reconnect(100100,true,false));
 assert(!reset.should_force_reconnect(100101,true,true));assert(!reset.should_force_reconnect(110000,true,false));
 reset.reset();assert(!reset.should_force_reconnect(0xfffffff0U,true,false));assert(reset.should_force_reconnect(20000,true,false));
 """)
with tempfile.TemporaryDirectory() as tmp:
 p=Path(tmp);(p/'test.cpp').write_text(code,encoding='utf-8')
 subprocess.run([sys.executable,'-m','ziglang','c++','-std=c++17','-I'+str(root/'components/tesla_ble_vehicle'),str(p/'test.cpp'),'-o',str(p/'test.exe')],check=True)
 subprocess.run([str(p/'test.exe')],check=True)
print('Production transport/storage checks passed: byte-exact fragmentation, transient retry, exhausted retry reset, queue bound, missing handle, offline, NVS failures without erase, timer wrap.')
