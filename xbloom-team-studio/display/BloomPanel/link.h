#pragma once
#include "recipe.h"
#include <atomic>
// Keep the controller's RAM reserved before initArduino() on ESP32 core 3.3.7.
// The external NimBLE library only starts the controller after setup.
#if __has_include("esp32-hal-bt-mem.h")
#include "esp32-hal-bt-mem.h"
#endif
// Discovery and GATT setup can block for seconds. A worker owns the client
// until its result is received by the UI. Only the session greeting is
// written here. The UI owns all subsequent commands.
static NimBLEClient* peer=nullptr;
static NimBLERemoteCharacteristic* tx=nullptr;
static const NimBLEUUID svc("0000e0ff-3c17-d293-8e48-14fe2e4da212");
static QueueHandle_t states,requests,results;
static std::atomic<int> water{-1};
static std::atomic<uint32_t> meterSeq{0};
static std::atomic<bool> overrun{false};
static std::atomic<int> greeting{0}; // 0 closed, 1 sent, 2 confirmed
static std::atomic<uint32_t> modeReportedAt{0};
static std::atomic<MachineMode> reportedMode{ModeUnknown};
struct Receiver {
 uint8_t scratch[256];int used=0;
 void feed(uint8_t* bytes,size_t n){
 for(size_t i=0;i<n;i++){
   uint8_t c=bytes[i];if(!used&&c!=0x58)continue;
   scratch[used++]=c;
   if(used<9)continue;
   int size=scratch[5];
   if(size<12||scratch[6]||scratch[7]||scratch[8]){used=0;continue;}
   if(used<size)continue;
   used=0;
   if(!notificationOK(scratch,size))continue;
   const uint16_t cmd=scratch[3]|(scratch[4]<<8);
   if(cmd==40521){
     modeReportedAt=millis();
     reportedMode=readMachineMode(scratch,size);
   }
   // 8100 is often an empty 12-byte ACK. 40521 is pushed after login on
   // Studio firmware. A scale reading or an unsolicited idle status is not an ACK.
   if(cmd==8100||(cmd==40521&&size>=67)){
     int pending=1;greeting.compare_exchange_strong(pending,2);
   }
   if(size<13)continue;
   if(cmd==8023){
     if(xQueueSend(states,scratch+10,0)!=pdTRUE)overrun=true;
   }else if(scratch[3]==0x4b&&size==16){
     float v;memcpy(&v,scratch+10,4);if(v>=0&&v<=1000000){water=(int)(v/1000);++meterSeq;}
   }
 }
 }
};
static Receiver primaryRx,auxRx;
static void eventBLE(NimBLERemoteCharacteristic*,uint8_t* b,size_t n,bool){primaryRx.feed(b,n);}
static void eventAux(NimBLERemoteCharacteristic*,uint8_t* b,size_t n,bool){auxRx.feed(b,n);}
struct Search { char mac[18]; uint8_t type; bool direct; };
struct Found { char mac[18]; const char *error; int seen,matches; uint8_t type; bool verified; };
static std::atomic<int> radioStep{0};
// A later advertisement can overwrite a scan response before getResults()
// returns. Keep positive matches from both events, never arbitrary BLE names.
class MachineScan : public NimBLEScanCallbacks {
 public:
 Search target{};
 NimBLEAddress address{};
 int count=0;
 void reset(const Search& q){target=q;count=0;}
 void consider(const NimBLEAdvertisedDevice *a){
   if(count>=2)return;
   const auto addr=a->getAddress();
   if(count&&addr==address)return;
   if(*target.mac){
     if(strcasecmp(target.mac,addr.toString().c_str()))return;
   }else if(!a->isAdvertisingService(svc)){
     String name=a->getName().c_str();name.trim();name.toUpperCase();
     if(!name.startsWith("XBLOOM"))return;
   }
   address=addr;++count;
 }
 void onDiscovered(const NimBLEAdvertisedDevice *a) override {consider(a);}
 void onResult(const NimBLEAdvertisedDevice *a) override {consider(a);}
};
static MachineScan candidates;
static void dropPeer(){
 greeting=0;
 tx=nullptr;
 if(peer&&peer->isConnected())peer->disconnect();
}
static const char* scanForMachine(const Search &q,Found &found,NimBLEAddress &address){
 auto scan=NimBLEDevice::getScan();
 candidates.reset(q);
 scan->setScanCallbacks(&candidates,true);
 scan->setLimitedOnly(false);scan->setActiveScan(true);
 scan->setInterval(80);scan->setWindow(80);
 radioStep=2;
 const uint32_t started=millis();
 auto hits=scan->getResults(5500);
 found.seen=hits.getCount();
 if(!found.seen&&millis()-started<5000){scan->clearResults();return "S1  검색 시작 실패";}
 for(int i=0;i<hits.getCount();i++)candidates.consider(hits.getDevice(i));
 const int count=candidates.count;
 address=candidates.address;
 scan->clearResults();
 found.matches=count;
 if(!found.seen)return "S2  주변 기기 감지 안 됨";
 if(!count)return *q.mac?"S3  등록한 머신 신호 없음":"S3  xBloom 신호 없음";
 if(count!=1)return "S4  머신 한 대만 켜 주세요";
 return nullptr;
}
static const char* discover(const Search &q,Found &found){
 radioStep=1;
 if(!peer){
   if(!NimBLEDevice::init("NC AX Coffee"))return "BLE 초기화 실패";
   NimBLEDevice::setMTU(185);
   peer=NimBLEDevice::createClient();if(!peer)return "BLE 초기화 실패";
   peer->setConnectTimeout(9000);
   peer->setConnectionParams(6,12,0,400);
 }
 if(peer->isConnected())return "연결 정리 중";
 NimBLEAddress address{};
 if(q.direct&&*q.mac){
   found.seen=-1;
   address=NimBLEAddress(std::string(q.mac),q.type);
 }else if(auto error=scanForMachine(q,found,address))return error;
 snprintf(found.mac,sizeof found.mac,"%s",address.toString().c_str());
 found.type=address.getType();
 // Never occupy the machine while waiting for someone to confirm its address.
 if(!*q.mac)return nullptr;
 if(strcasecmp(q.mac,found.mac))return "등록 주소 확인 필요";
 radioStep=3;
 if(!peer->connect(address)){
   Serial.printf("BLE connect error=%d\n",peer->getLastError());
   return "C1  머신 연결 실패";
 }
 radioStep=4;
 const uint32_t connectedAt=millis();
 auto service=peer->getService(svc);
 // Some peripherals only respond to full GATT discovery. Still require the
 // exact vendor service and both characteristics before allowing registration.
 if(!service&&peer->isConnected()){
   for(auto s:peer->getServices(true))if(s->getUUID()==svc){service=s;break;}
 }
 if(!service)return "C2  머신 서비스 확인 실패";
 tx=nullptr;
 NimBLERemoteCharacteristic *rx=nullptr,*aux=nullptr;
 for(auto c:service->getCharacteristics(true)){
   if(c->getUUID()==NimBLEUUID((uint16_t)0xffe1))tx=c;
   if(c->getUUID()==NimBLEUUID((uint16_t)0xffe2))rx=c;
   if(c->getUUID()==NimBLEUUID((uint16_t)0xffe3))aux=c;
 }
 if(!tx)tx=service->getCharacteristic(NimBLEUUID((uint16_t)0xffe1));
 if(!rx)rx=service->getCharacteristic(NimBLEUUID((uint16_t)0xffe2));
 if(!tx||(!tx->canWriteNoResponse()&&!tx->canWrite()))return "C3  명령 전송 채널 확인 실패";
 if(!rx||!rx->canNotify())return "C4  상태 수신 채널 확인 실패";
 radioStep=5;
 primaryRx.used=auxRx.used=0;greeting=0;reportedMode=ModeUnknown;water=-1;overrun=false;xQueueReset(states);
 if(!rx->subscribe(true,eventBLE))return "C5  상태 알림 설정 실패";
 radioStep=6;
 const Packet hello=Packet::handshake();
 const uint32_t sent=millis();
 greeting=1;
 if(!peer->isConnected()||peer->getMTU()<hello.n+3||
    !tx->writeValue(hello.b,hello.n,!tx->canWriteNoResponse()))return "C6  등록 요청 전송 실패";
 Serial.printf("BLE greeting after GATT connect: %lu ms\n",(unsigned long)(sent-connectedAt));
 if(aux&&aux->canNotify()&&peer->isConnected())aux->subscribe(true,eventAux);
 while(peer->isConnected()&&greeting!=2&&millis()-sent<3500)delay(10);
 if(!peer->isConnected()||greeting!=2)return "C7  머신 응답 없음";
 found.verified=true;
 return nullptr;
}
static void connectWorker(void*){
 Search req;
 for(;;){
   if(xQueueReceive(requests,&req,portMAX_DELAY)!=pdTRUE)continue;
   Found result={};result.error=discover(req,result);
   radioStep=0;
   Serial.printf("BLE seen=%d matches=%d result=%s\n",result.seen,result.matches,result.error?result.error:"ready");
   if(result.error)dropPeer();
   xQueueSend(results,&result,portMAX_DELAY);
 }
}
static void initRadio(){
 states=xQueueCreate(48,1);requests=xQueueCreate(1,sizeof(Search));results=xQueueCreate(1,sizeof(Found));
 if(!states||!requests||!results||xTaskCreate(connectWorker,"panel-ble",8192,nullptr,1,nullptr)!=pdPASS)abort();
}
static bool searching=false,connected=false;
static bool linked(){return !searching&&connected&&tx&&peer&&peer->isConnected();}
static bool sendPacket(const Packet& f){
 if(!linked()||!f.n||peer->getMTU()<f.n+3||overrun)return false;
 Serial.printf("TX %02X\n",f.b[3]);
 return tx->writeValue(f.b,f.n,!tx->canWriteNoResponse());
}
