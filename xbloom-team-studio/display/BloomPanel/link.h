#pragma once
#include "recipe.h"
#include <atomic>
// Keep the controller's RAM reserved before initArduino() on ESP32 core 3.3.7.
// The external NimBLE library only starts the controller after setup.
#if __has_include("esp32-hal-bt-mem.h")
#include "esp32-hal-bt-mem.h"
#endif
// Discovery and GATT setup can block for seconds. A worker owns the client
// until its result is received by the UI. Only the UI writes commands.
static NimBLEClient* peer=nullptr;
static NimBLERemoteCharacteristic* tx=nullptr;
static const NimBLEUUID svc("0000e0ff-3c17-d293-8e48-14fe2e4da212");
static QueueHandle_t states,requests,results;
static std::atomic<int> water{-1};
static std::atomic<uint32_t> meterSeq{0};
static std::atomic<bool> overrun{false};
static uint8_t scratch[256];static int used=0;
static void eventBLE(NimBLERemoteCharacteristic*,uint8_t* bytes,size_t n,bool){
 for(size_t i=0;i<n;i++){
   uint8_t c=bytes[i];if(!used&&c!=0x58)continue;
   scratch[used++]=c;
   if(used<9)continue;
   int size=scratch[5];
   if(size<12||scratch[6]||scratch[7]||scratch[8]){used=0;continue;}
   if(used<size)continue;
   used=0;
   if(!statusOK(scratch,size))continue;
   if(scratch[3]==0x57){
     if(xQueueSend(states,scratch+10,0)!=pdTRUE)overrun=true;
   }else if(scratch[3]==0x4b&&size==16){
     float v;memcpy(&v,scratch+10,4);if(v>=0&&v<=1000000){water=(int)(v/1000);++meterSeq;}
   }
 }
}
struct Search { char mac[18]; };
struct Found { char mac[18]; const char *error; };
static void dropPeer(){
 tx=nullptr;
 if(peer&&peer->isConnected())peer->disconnect();
}
static const char* discover(const Search &q,Found &found){
 if(!peer){
   if(!NimBLEDevice::init("NC AX Coffee"))return "BLE 초기화 실패";
   NimBLEDevice::setMTU(247);
   peer=NimBLEDevice::createClient();if(!peer)return "BLE 초기화 실패";
   peer->setConnectTimeout(6000);
 }
 if(peer->isConnected())return "연결 정리 중";
 auto scan=NimBLEDevice::getScan();scan->setActiveScan(true);
 scan->setInterval(80);scan->setWindow(60);
 auto hits=scan->getResults(3500);int count=0;NimBLEAddress address;
 for(int i=0;i<hits.getCount();i++){
   auto a=hits.getDevice(i);auto addr=a->getAddress();
   if(*q.mac){
     if(strcasecmp(q.mac,addr.toString().c_str()))continue;
   }else{
     String name=a->getName().c_str();name.toUpperCase();
     if(!a->isAdvertisingService(svc)&&!name.startsWith("XBLOOM"))continue;
   }
   if(count&&addr==address)continue;
   address=addr;count++;
 }
 scan->clearResults();
 if(!count)return "머신 전원과 앱 연결 확인";
 if(count!=1)return "다른 머신을 잠시 꺼 주세요";
 if(!peer->connect(address))return "재연결 대기";
 auto service=peer->getService(svc);
 if(!service)return "서비스 불일치";
 tx=service->getCharacteristic(NimBLEUUID((uint16_t)0xffe1));
 auto rx=service->getCharacteristic(NimBLEUUID((uint16_t)0xffe2));
 used=0;water=-1;overrun=false;xQueueReset(states);
 if(!tx||!tx->canWriteNoResponse()||!rx||!rx->canNotify()||!rx->subscribe(true,eventBLE))return "통신 규격 불일치";
 snprintf(found.mac,sizeof found.mac,"%s",address.toString().c_str());
 return nullptr;
}
static void connectWorker(void*){
 Search req;
 for(;;){
   if(xQueueReceive(requests,&req,portMAX_DELAY)!=pdTRUE)continue;
   Found result={};result.error=discover(req,result);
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
 return tx->writeValue(f.b,f.n,false);
}
