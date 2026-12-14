#pragma once
#include "recipe.h"
#include <atomic>
#if !defined(NIMBLE_CPP_VERSION_MAJOR) || NIMBLE_CPP_VERSION_MAJOR != 2 || NIMBLE_CPP_VERSION_MINOR < 6
#error "CoffeeDesk requires NimBLE-Arduino 2.6.0 (connection establishment retry and MTU handling)"
#endif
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
static std::atomic<bool> setupCanceled{false};
// Only keep the model code and a short display suffix from validated info.
static std::atomic<int> machineModel{0};
static std::atomic<uint32_t> serialTail{0};
static std::atomic<uint32_t> modeReportedAt{0};
static std::atomic<MachineMode> reportedMode{ModeUnknown};
// The 28-byte 8022 reply can carry the home state by itself. Only an
// outstanding preparation query may consume it. Never put it in the
// general status queue (where it could be mistaken for a brew event).
static constexpr uint8_t waitingHome=0xff;
static std::atomic<uint8_t> homeReply{0};
static std::atomic<uint32_t> homeReplyAt{0};
struct Receiver {
 uint8_t scratch[256];int used=0;
 void feed(uint8_t* bytes,size_t n){
 // A truncated notification must not swallow the following intact reply.
 // Only discard the partial frame for a new, independently verified frame.
 if(used&&n>=12&&bytes[5]<=n&&notificationOK(bytes,bytes[5]))used=0;
 for(size_t i=0;i<n;i++){
   uint8_t c=bytes[i];if(!used&&c!=0x58)continue;
   scratch[used++]=c;
   if((used==2&&c!=2)||(used==3&&c!=7)){used=c==0x58?1:0;continue;}
   if(used<9)continue;
   int size=scratch[5];
   if(size<12||scratch[6]||scratch[7]||scratch[8]){used=0;continue;}
   if(used<size)continue;
   used=0;
   if(!notificationOK(scratch,size))continue;
   const uint16_t cmd=scratch[3]|(scratch[4]<<8);
   if(cmd==40521){
     if(size>=25&&greeting!=0){
       const uint8_t *sn=scratch+10;
       if(!memcmp(sn,"J20",3))machineModel=20;
       if(!memcmp(sn,"J15",3)&&machineModel!=20){
         int len=3;
         while(len<13&&((sn[len]>='0'&&sn[len]<='9')||(sn[len]>='A'&&sn[len]<='Z')))len++;
         if(len==13||(size>=67&&len>=7&&(!sn[len]||sn[len]==' '))){
           uint32_t tail=0;memcpy(&tail,sn+len-4,4);
           serialTail=tail;machineModel=15;
         }
       }
     }
     modeReportedAt=millis();
     reportedMode=readMachineMode(scratch,size);
   }
   // 8100 is often an empty 12-byte ACK. 40521 is pushed after login on
   // Studio firmware. A scale reading or an unsolicited idle status is not an ACK.
   if(cmd==8100||(cmd==40521&&size>=25&&machineModel!=0)){
     int pending=1;greeting.compare_exchange_strong(pending,2);
   }
   if(size<13)continue;
   if(cmd==8022&&size==28){
     const uint8_t state=scratch[25];
     uint8_t pending=homeReply.load();
     if(pending==waitingHome&&(state==1||state==0x41)){
       homeReplyAt=millis();
       homeReply.compare_exchange_strong(pending,state);
     }else if(pending&&pending!=state)homeReply.compare_exchange_strong(pending,0);
   }else if(cmd==8023){
     homeReply=0;
     // Do not truncate a wider activity value to a known idle/armed code.
     uint8_t state=scratch[10];
     if(size==16&&(scratch[11]||scratch[12]||scratch[13]))state=0xff;
     if(xQueueSend(states,&state,0)!=pdTRUE)overrun=true;
   }else if(cmd==40523&&size==16){
     float v;memcpy(&v,scratch+10,4);if(v>=0&&v<=1000000){water=(int)(v/1000);++meterSeq;}
   }
 }
 }
};
static Receiver primaryRx,auxRx;
static void eventBLE(NimBLERemoteCharacteristic*,uint8_t* b,size_t n,bool){primaryRx.feed(b,n);}
static void eventAux(NimBLERemoteCharacteristic*,uint8_t* b,size_t n,bool){auxRx.feed(b,n);}
struct Search { char mac[18]; uint8_t type; bool direct,alternate; };
struct Found { char mac[18]; const char *error; int seen,matches; uint8_t type; bool verified; int rssi,reason; uint32_t connectMs; bool failedConnect; char name[32],suffix[5]; bool studio,retrySetup; };
static std::atomic<int> radioStep{0};
// A later advertisement can overwrite a scan response before getResults()
// returns. Keep positive matches from both events, never arbitrary BLE names.
class MachineScan : public NimBLEScanCallbacks {
 public:
 Search target{};
 NimBLEAddress address{};
 int count=0,seen=0,rssi=0;
 char name[32]{};
 bool unavailable=false,unnamed=false;
 // Count the surroundings without retaining hundreds of advertising payloads.
 // Only the display count is capped; every advertisement can still match.
 uint64_t observed[256]{};
 void reset(const Search& q){target=q;count=seen=rssi=0;unavailable=unnamed=false;name[0]=0;}
 static bool brandName(const char *s){
   // The E0FF service UUID is shared by unrelated peripherals.
   if(strncasecmp(s,"XBLOOM",6)||strchr(s,':'))return false;
   if(s[6]&&s[6]!=' '&&s[6]!='-'&&s[6]!='_')return false;
   for(const unsigned char *p=(const unsigned char*)s;*p;p++)if(*p<32||*p>126)return false;
   return true;
 }
 void tally(const NimBLEAddress& a){
   if(seen>=256)return;
   uint64_t id=uint64_t(a);
   for(int i=0;i<seen;i++)if(observed[i]==id)return;
   observed[seen++]=id;
 }
 void consider(const NimBLEAdvertisedDevice *a){
   if(count>=2)return;
   const auto addr=a->getAddress();
   if(*target.mac&&strcasecmp(target.mac,addr.toString().c_str()))return;
   String label=a->getName().c_str();label.trim();
   if(!brandName(label.c_str())){
     if(!*label.c_str()&&a->isAdvertisingService(svc))unnamed=true;
     return;
   }
   if(!a->isConnectable()){unavailable=true;return;}
   if(count&&addr==address){rssi=a->getRSSI();return;}
   snprintf(name,sizeof name,"%s",label.c_str());
   address=addr;rssi=a->getRSSI();++count;
 }
 void onDiscovered(const NimBLEAdvertisedDevice *a) override {tally(a->getAddress());consider(a);}
 void onResult(const NimBLEAdvertisedDevice *a) override {consider(a);}
};
static MachineScan candidates;
static void dropPeer(){
 homeReply=0;
 greeting=0;
 tx=nullptr;
 if(peer&&peer->isConnected())peer->disconnect();
}
static const char* scanForMachine(const Search &q,Found &found,NimBLEAddress &address){
 auto scan=NimBLEDevice::getScan();
 candidates.reset(q);
 const bool targeted=*q.mac;
 scan->setMaxResults(0);
 scan->setScanCallbacks(&candidates,false);
 scan->setLimitedOnly(false);scan->setActiveScan(true);
 scan->setInterval(80);scan->setWindow(64);
 radioStep=2;
 const uint32_t started=millis();
 const uint32_t duration=targeted?2200:5500;
 scan->getResults(duration);
 found.seen=candidates.seen;found.rssi=candidates.rssi;
 memset(candidates.observed,0,sizeof candidates.observed);
 if(!found.seen&&millis()-started+250<duration){scan->clearResults();return "S1  검색 시작 실패";}
 const int count=candidates.count;
 address=candidates.address;
 scan->clearResults();
 found.matches=count;
 if(!found.seen)return "S2  주변 기기 감지 안 됨";
 if(!count&&candidates.unavailable)return "S5  머신 연결 대기 중";
 if(!count&&candidates.unnamed)return "S6  xBloom 이름 미확인";
 if(!count)return *q.mac?"S3  등록한 머신 신호 없음":"S3  xBloom 신호 없음";
 if(count!=1)return "S4  머신 한 대만 켜 주세요";
 snprintf(found.name,sizeof found.name,"%s",candidates.name);
 return nullptr;
}
// NimBLE 2.6 subscribe() also returns true when it installed a local
// callback but failed to find 0x2902. Require a descriptor on FFE2 and
// an acknowledged enable write. Retry discovery once without a UUID filter.
static bool listenStudio(NimBLERemoteCharacteristic* rx){
 const NimBLEUUID cccd((uint16_t)0x2902);
 if(!rx->getDescriptor(cccd)){
   rx->getDescriptors(true);
   if(!rx->getDescriptor(cccd))return false;
 }
 return rx->subscribe(true,eventBLE,true);
}
static bool sendGreeting(const Packet& hello,bool confirmed){
 if(setupCanceled||!peer->isConnected()||peer->getMTU()<hello.n+3)return false;
 return tx->writeValue(hello.b,hello.n,!tx->canWriteNoResponse()||(confirmed&&tx->canWrite()));
}
static bool waitingForStudio(){
 return !setupCanceled&&peer->isConnected()&&(greeting!=2||!machineModel);
}
static void waitForStudio(uint32_t from,uint32_t timeout){
 while(waitingForStudio()&&millis()-from<timeout)delay(10);
}
static const char* discover(const Search &q,Found &found){
 // Only the immediately following recovery on the same address AND address
 // type may reuse discovery. Subscriptions and identity are always renewed.
 static NimBLEAddress lastSetup;
 static bool warm=false;
 const bool recovering=warm&&q.direct&&q.alternate;
 warm=false;
 radioStep=1;
 if(!peer){
   if(!NimBLEDevice::init("NC AX Coffee"))return "BLE 초기화 실패";
   NimBLEDevice::setMTU(185);
   NimBLEDevice::setPower(9);
   peer=NimBLEDevice::createClient();if(!peer)return "BLE 초기화 실패";
   peer->setConnectTimeout(4000);
   peer->setConnectRetries(2);
 }
 if(peer->isConnected())return "연결 정리 중";
 NimBLEAddress address{};
 if(q.direct&&*q.mac){
   found.seen=-1;
   address=NimBLEAddress(std::string(q.mac),q.type);
 }else if(auto error=scanForMachine(q,found,address))return error;
 snprintf(found.mac,sizeof found.mac,"%s",address.toString().c_str());
 found.type=address.getType();
 // A candidate alone never authorizes a connection.
 if(!*q.mac)return nullptr;
 if(strcasecmp(q.mac,found.mac))return "머신 다시 찾는 중";
 radioStep=3;
 const bool fastSetup=recovering&&lastSetup==address;
 // NimBLE 2.6 waits seven connection events to establish the link.
 // Keep this short so the Studio gets its first write promptly.
 if(q.alternate&&!fastSetup)peer->setConnectionParams(12,16,0,500,48,48);
 else peer->setConnectionParams(6,8,0,400,24,24);
 const uint32_t attemptAt=millis();
 // On 2.6 the MTU event is independent of link completion. Start early
 // for the 67/75-byte Studio response. Alternate path defers it until GATT.
 if(!peer->connect(address,!fastSetup,false,!q.alternate)){
   found.failedConnect=true;found.reason=peer->getLastError();found.connectMs=millis()-attemptAt;
   Serial.printf("BLE connect rc=%d ms=%lu type=%u alt=%d\n",found.reason,(unsigned long)found.connectMs,found.type,q.alternate);
   return "C1  머신 연결 실패";
 }
 radioStep=4;
 const uint32_t connectedAt=millis();
 if(q.alternate&&peer->getMTU()<=23)peer->exchangeMTU();
 auto service=peer->getService(svc);
 // Some peripherals only respond to full GATT discovery. Still require the
 // exact vendor service and both characteristics before allowing registration.
 if(!service&&peer->isConnected()){
   for(auto s:peer->getServices(true))if(s->getUUID()==svc){service=s;break;}
 }
 if(!service)return "C2  머신 서비스 확인 실패";
 tx=nullptr;
 NimBLERemoteCharacteristic *rx=nullptr,*aux=nullptr;
 for(auto c:service->getCharacteristics(!fastSetup)){
   if(c->getUUID()==NimBLEUUID((uint16_t)0xffe1))tx=c;
   if(c->getUUID()==NimBLEUUID((uint16_t)0xffe2))rx=c;
   if(c->getUUID()==NimBLEUUID((uint16_t)0xffe3))aux=c;
 }
 if(!tx)tx=service->getCharacteristic(NimBLEUUID((uint16_t)0xffe1));
 if(!rx)rx=service->getCharacteristic(NimBLEUUID((uint16_t)0xffe2));
 if(!tx||(!tx->canWriteNoResponse()&&!tx->canWrite()))return "C3  명령 전송 채널 확인 실패";
 if(!rx||!rx->canNotify())return "C4  상태 수신 채널 확인 실패";
 radioStep=5;
 primaryRx.used=auxRx.used=0;greeting=0;machineModel=0;serialTail=0;reportedMode=ModeUnknown;water=-1;overrun=false;xQueueReset(states);
 if(!listenStudio(rx))return "C5  상태 알림 설정 실패";
 // Start with the app's FFE2-only path. On a fresh recovery connection
 // listen to both channels from the outset using the cached discovery.
 if(fastSetup&&aux&&aux->canNotify()&&peer->isConnected())aux->subscribe(true,eventAux);
 radioStep=6;
 const Packet hello=Packet::handshake();
 const uint32_t sent=millis();
 greeting=1;
 if(!sendGreeting(hello,false))return "C6  등록 요청 전송 실패";
 Serial.printf("BLE greeting after GATT connect: %lu ms\n",(unsigned long)(sent-connectedAt));
 // Some Studios consume the first write after GATT discovery. Do not
 // disconnect or change ATT opcode before retrying 8100 on that same link.
 // An 8100 receipt alone is not a 40521 identity response.
 waitForStudio(sent,5000);
 if(waitingForStudio()){
   if(greeting==1){
     auto config=rx->getDescriptor(NimBLEUUID((uint16_t)0x2902));
     if(!config)return "C5  상태 알림 설정 실패";
     const auto flags=config->readValue();
     if(waitingForStudio()&&(flags.size()<2||!(flags.data()[0]&1))&&!listenStudio(rx))
       return "C5  상태 알림 설정 실패";
   }
   if(!fastSetup&&waitingForStudio()&&aux&&aux->canNotify())aux->subscribe(true,eventAux);
   if(waitingForStudio()){
     uint32_t retryAt=millis();
     if(sendGreeting(hello,false)){
       waitForStudio(retryAt,1200);
       // Keep compatibility with peripherals requiring Write Request,
       // but do not issue an extra greeting once a receipt has arrived.
       if(!fastSetup&&waitingForStudio()&&greeting==1&&tx->canWriteNoResponse()&&tx->canWrite()){
         if(sendGreeting(hello,true))retryAt=millis();
       }
       waitForStudio(retryAt,5000);
     }
   }
 }
 if(setupCanceled)return "등록 취소";
 if(machineModel==20)return "C8  Studio 모델이 아닙니다";
 if(!peer->isConnected()||greeting!=2||machineModel!=15){
   if(!q.alternate){lastSetup=address;warm=found.retrySetup=true;}
   return peer->isConnected()&&greeting==2?"C9  Studio 기종 미확인":"C7  머신 응답 없음";
 }
 found.studio=true;
 const uint32_t tail=serialTail.load();
 memcpy(found.suffix,&tail,4);found.suffix[4]=0;
 Serial.printf("BLE verified MTU=%u\n",peer->getMTU());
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
static bool recipeFitsLink(const Recipe& r){
 if(!linked())return false;
 const int mtu=peer->getMTU();
 for(int stage=2;stage<=4;++stage){
   const Packet packet=Packet::stage(stage,r);
   if(!packet.n||mtu<packet.n+3)return false;
 }
 return true;
}
static bool sendPacket(const Packet& f){
 if(!linked()||!f.n||peer->getMTU()<f.n+3||overrun)return false;
 Serial.printf("TX %02X\n",f.b[3]);
 return tx->writeValue(f.b,f.n,!tx->canWriteNoResponse());
}
