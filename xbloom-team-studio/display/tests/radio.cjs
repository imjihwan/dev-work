// Generate a host test with the real discovery and send functions, mocking only
// NimBLE / Arduino. Run from project root, redirect to a .cpp and compile as C++17.
const src=require('fs').readFileSync('BloomPanel/link.h','utf8');
console.log(`
#include <cstdio>
#include <cassert>
#include <cstring>
#include <cstdint>
#include <cctype>
#include <initializer_list>
#include <atomic>
#include <string>
${require('fs').readFileSync('BloomPanel/recipe.h','utf8').replace('#pragma once','')}
#ifdef _WIN32
#define strcasecmp _stricmp
#endif
struct String{
 char s[64];
 String(const char* p){snprintf(s,sizeof s,"%s",p);}
 const char* c_str()const{return s;}
 void trim(){while(*s==' ')memmove(s,s+1,strlen(s));}
 void toUpperCase(){for(char* p=s;*p;p++)*p=toupper(*p);}
 bool startsWith(const char* p){return !strncmp(s,p,strlen(p));}
};
struct NimBLEAddress{
 char s[18]={}; int type=0;
 NimBLEAddress()=default;
 NimBLEAddress(const std::string& v,int t):type(t){snprintf(s,sizeof s,"%s",v.c_str());}
 uint8_t getType()const{return type;}
 String toString()const{return s;}
 bool operator==(NimBLEAddress b)const{return type==b.type&&!strcmp(s,b.s);}
};
using NimBLEUUID=uint16_t;
const NimBLEUUID svc=777;
struct NimBLEAdvertisedDevice{
 NimBLEAddress a; const char *name;bool service;
 NimBLEAddress getAddress()const{return a;}
 String getName()const{return name;}
 bool isAdvertisingService(int u)const{return service&&u==svc;}
};
struct NimBLEScanCallbacks{
 virtual void onDiscovered(const NimBLEAdvertisedDevice*)=0;
 virtual void onResult(const NimBLEAdvertisedDevice*)=0;
};
static int now=0,connects=0,writes=0;bool started=true,wrong=false,full=false,refuse=false,reply=false;
uint32_t millis(){return now;}
struct Scan{
 NimBLEScanCallbacks *cb;NimBLEAdvertisedDevice ads[4];int n=0;
 void setScanCallbacks(NimBLEScanCallbacks *c,bool duplicates){cb=c;assert(duplicates);}
 void setLimitedOnly(bool b){assert(!b);}
 void setActiveScan(bool b){assert(b);}
 void setInterval(int){} void setWindow(int){}
 Scan getResults(int ms){
   if(started)now+=ms;
   for(int i=0;i<n;i++){
     cb->onDiscovered(&ads[i]);cb->onResult(&ads[i]);
     // Model a later advertisement replacing the name and service data.
     ads[i].name="";ads[i].service=false;
   }
   return *this;
 }
 int getCount(){return n;}
 NimBLEAdvertisedDevice* getDevice(int i){return &ads[i];}
 void clearResults(){n=0;}
} scanner;
int states,pdTRUE=1;
int xQueueSend(int,uint8_t* v,int){states=*v;return 1;}
void delay(int ms){now+=ms;}
void xQueueReset(int){}
struct {void printf(const char*,...){} } Serial;
using Callback=void(*)(struct NimBLERemoteCharacteristic*,uint8_t*,size_t,bool);
int mode=0;
Callback mainCallback=nullptr,extraCallback=nullptr;
struct NimBLERemoteCharacteristic{
 int id;bool fast,write,notify,accept;
 int getUUID(){return id;}
 bool canWriteNoResponse(){return fast;}
 bool canWrite(){return write;}
 bool canNotify(){return notify;}
 bool subscribe(bool,Callback cb){
   if(id==0xffe2)mainCallback=cb;
   else {extraCallback=cb;if(mode==5){
     uint8_t info[67]={0x58,2,7,0x49,0x9e,67,0,0,0,0xc1};
     uint16_t crc=checksum(info,65);info[65]=crc;info[66]=crc>>8;
     cb(this,info,19,true);cb(this,info+19,48,true);
   }}
   return accept;
 }
 bool writeValue(const uint8_t* b,int len,bool response){
   writes++;reply=response;
   if(b[3]!=0xa4)return true;
   const uint8_t expected[]={0x58,1,1,0xa4,0x1f,20,0,0,0,1,185,0,0,0,1,0,0,0,0xbd,0xd1};
   assert(len==20&&!memcmp(expected,b,20)&&mainCallback);
   if(mode==1)return false;
   uint8_t ack[]={0x58,2,7,0xa4,0x1f,12,0,0,0,0xc1,0x90,0xb8,
                  0x58,2,7,0x57,0x1f,16,0,0,0,0xc1,1,0,0,0,0x2d,0x33};
   if(mode==2)return true;
   if(mode==3)ack[10]^=1;
   if(mode==4){mainCallback(this,ack+12,16,true);return true;}
   mainCallback(this,ack,7,true);
   if(mode!=5)mainCallback(this,ack+7,sizeof ack-7,true);
   return true;
 }
} outCh{0xffe1,true,true,false,false},inCh{0xffe2,false,false,true,true},extra{0xffe3,false,false,true,true},*tx=nullptr;
struct Service{
 int getUUID(){return wrong?0:svc;}
 NimBLERemoteCharacteristic *chars[3]={&outCh,&inCh,&extra};
 NimBLERemoteCharacteristic* getCharacteristic(int id){return full?nullptr:id==0xffe1?&outCh:&inCh;}
 auto& getCharacteristics(bool){return chars;}
} vendor;
struct Client{
 bool up=false;int mtu=185;NimBLEAddress target;Service *services[1]={&vendor};
 void setConnectTimeout(int){}
 void setConnectionParams(int,int,int,int){}
 bool connect(NimBLEAddress a){connects++;target=a;return up=!refuse;}
 bool isConnected(){return up;}
 void disconnect(){up=false;}
 int getLastError(){return 0;}
 int getMTU(){return mtu;}
 Service* getService(int){return (wrong||full)?nullptr:&vendor;}
 auto& getServices(bool){return services;}
} device,*peer=nullptr;
namespace NimBLEDevice{
 bool init(const char*){return true;}
 void setMTU(int){}
 Client* createClient(){return &device;}
 Scan* getScan(){return &scanner;}
}
${src.slice(src.indexOf('static std::atomic<int> water'),src.indexOf('static void connectWorker'))}
${src.slice(src.indexOf('static bool searching='))}
int main(){
 Search q={};Found f={};
 NimBLEAddress a{"ab:12:34:56:78:90",1}, b{"0a:12:34:56:78:91",0};
 NimBLEAdvertisedDevice named{a," xBloom 123456",false}, serviceOnly{b,"",true}, other{a,"Desk",false};
 auto check=[&](const char *code,std::initializer_list<NimBLEAdvertisedDevice> ads){
   dropPeer();f={};writes=0;mainCallback=extraCallback=nullptr;
   for(auto v:ads)scanner.ads[scanner.n++]=v;
   auto err=discover(q,f);
   if(code){assert(err&&!strncmp(err,code,2)&&!f.verified);}
   else if(!*q.mac){assert(!err&&!device.up&&!writes&&!f.verified);}
   else assert(!err&&device.up&&f.verified&&writes==1);
 };
 started=false;check("S1",{});started=true;check("S2",{});check("S3",{other});
 check("S4",{named,serviceOnly});assert(!connects);
 check(nullptr,{named,named});assert(f.matches==1&&!strcmp(f.mac,a.s)&&f.type==1);
 check(nullptr,{serviceOnly});assert(!strcmp(f.mac,b.s)&&!connects);
 strcpy(q.mac,a.s);check("S3",{serviceOnly});check(nullptr,{serviceOnly,other});assert(device.target==a);
 refuse=true;check("C1",{named});refuse=false;
 wrong=true;check("C2",{named});wrong=false;
 full=true;outCh.fast=outCh.write=false;check("C3",{named});outCh.write=true;
 inCh.notify=false;check("C4",{named});inCh.notify=true;
 inCh.accept=false;check("C5",{named});inCh.accept=true;
 q.direct=true;q.type=1;
 mode=1;check("C6",{});assert(writes==1);
 for(mode=2;mode<=4;mode++){check("C7",{});assert(writes==1);}
 mode=5;check(nullptr,{});assert(extraCallback&&device.target==a);
 mode=0;states=0;check(nullptr,{});assert(states==1&&device.target==a);
 // Real payload offset. No update on a truncated or damaged notification.
 uint8_t autoInfo[67]={0x58,2,7,0x49,0x9e,67,0,0,0,0xc1};
 autoInfo[61]=0x91;autoInfo[62]=0x32;autoInfo[63]=0x78;autoInfo[64]=0x56;
 auto crc=checksum(autoInfo,65);autoInfo[65]=crc;autoInfo[66]=(crc>>8)^1;
 mainCallback(&inCh,autoInfo,67,true);assert(reportedMode==ModeUnknown);
 autoInfo[66]^=1;mainCallback(&inCh,autoInfo,64,true);assert(reportedMode==ModeUnknown);
 mainCallback(&inCh,autoInfo+64,3,true);assert(reportedMode==ModeAuto&&modeReportedAt==millis());
 connected=true;Packet p=Packet::control(0x56);
 assert(sendPacket(p)&&reply&&writes==2);
 outCh.fast=true;assert(sendPacket(p)&&!reply&&writes==3);
 p.n=24;device.mtu=23;assert(!sendPacket(p)&&writes==3);
 puts("PASS: scan-only discovery, saved address and type, S1-S4/C1-C7, exact greeting, silent/wrong/CRC errors, split ACK + idle, FFE3 info, writes, MTU guard");
}
`)
