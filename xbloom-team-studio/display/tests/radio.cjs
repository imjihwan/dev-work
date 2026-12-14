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
#define strncasecmp _strnicmp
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
 explicit operator uint64_t()const{uint64_t id=0;for(const char *p=s;*p;p++)id=id*131+*p;return id;}
 String toString()const{return s;}
 bool operator==(NimBLEAddress b)const{return type==b.type&&!strcmp(s,b.s);}
};
using NimBLEUUID=uint16_t;
const NimBLEUUID svc=777;
struct NimBLEAdvertisedDevice{
 NimBLEAddress a; const char *name;bool service;bool offers=true;
 bool isConnectable()const{return offers;}
 int getRSSI()const{return -56;}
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
 NimBLEScanCallbacks *cb;NimBLEAdvertisedDevice ads[4];int n=0,crowd=0;bool active=false;
 void setScanCallbacks(NimBLEScanCallbacks *c,bool duplicates){cb=c;assert(!duplicates);}
 void setMaxResults(int n){assert(!n);}
 void setLimitedOnly(bool b){assert(!b);}
 void setActiveScan(bool b){active=b;}
 void setInterval(int){} void setWindow(int){}
 void getResults(int ms){
   if(started)now+=ms;
   for(int i=0;i<crowd;i++){
     char mac[18];snprintf(mac,sizeof mac,"00:00:00:00:%02x:%02x",i>>8,i&255);
     NimBLEAdvertisedDevice d{{mac,0},"Desk",false};cb->onDiscovered(&d);cb->onResult(&d);
   }
   for(int i=0;i<n;i++){
     cb->onDiscovered(&ads[i]);cb->onResult(&ads[i]);
     // Model a later advertisement replacing the name and service data.
     ads[i].name="";ads[i].service=false;
   }
   n=0;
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
int enables=0,lookups=0,firstAt=0;
struct Descriptor{
 std::string readValue(){return std::string(2,mode==10?0:1);}
} cccd;
Callback mainCallback=nullptr,extraCallback=nullptr;
struct NimBLERemoteCharacteristic{
 int id;bool fast,write,notify,accept;
 int getUUID(){return id;}
 bool canWriteNoResponse(){return fast;}
 bool canWrite(){return write;}
 bool canNotify(){return notify;}
 Descriptor* getDescriptor(int uuid){
   assert(id==0xffe2&&uuid==0x2902);
   return mode==15||(mode==16&&!lookups)?nullptr:&cccd;
 }
 void getDescriptors(bool all){assert(all);++lookups;}
 bool subscribe(bool,Callback cb,bool confirm=true){
   if(id==0xffe2){assert(confirm);++enables;mainCallback=cb;}
   else extraCallback=cb;
   return accept;
 }
 bool writeValue(const uint8_t* b,int len,bool response){
   writes++;reply=response;
   if(b[3]!=0xa4)return true;
   const uint8_t expected[]={0x58,1,1,0xa4,0x1f,20,0,0,0,1,185,0,0,0,1,0,0,0,0xbd,0xd1};
   assert(len==20&&!memcmp(expected,b,20)&&mainCallback);
   if(writes==1)firstAt=now;
   if(writes==2)assert(now-firstAt>=5000);
   if(mode==18){
     assert(!response);
     if(writes==1)return true;
   }
   if(mode==5&&!extraCallback)return true;
   if(mode==10||mode==11){
     if(writes<=2){assert(!response);return true;}
     assert(response&&extraCallback&&enables==(mode==10?2:1));
   }
   if(mode==1)return false;
   uint8_t ack[]={0x58,2,7,0xa4,0x1f,12,0,0,0,0xc1,0x90,0xb8,
                  0x58,2,7,0x57,0x1f,16,0,0,0,0xc1,1,0,0,0,0x2d,0x33};
   if(mode==2)return true;
   if(mode==3)ack[10]^=1;
   if(mode==4){mainCallback(this,ack+12,16,true);return true;}
   if(mode==14){ack[9]=0xc2;auto sum=checksum(ack,10);ack[10]=sum;ack[11]=sum>>8;}
   mainCallback(this,ack,7,true);
   if(mode!=5)mainCallback(this,ack+7,sizeof ack-7,true);
   // A Studio can deliver its info synchronously, before the write returns.
   if(mode==0||mode==5||mode==6||mode==8||mode==9||(mode>=10&&mode<=13)||mode==16||mode==18){
     uint8_t info[67]={0x58,2,7,0x49,0x9e,67,0,0,0,0xc1};
     memcpy(info+10,mode==6?"J20ABCDEF5678":"J15ABCDEF1234",13);
     if(mode==8)memset(info+13,0,10);
     uint16_t crc=checksum(info,65);info[65]=crc;info[66]=crc>>8;
     if(mode==9)info[66]^=1;
     auto cb=mode==5?extraCallback:mainCallback;
     if(mode==12){
       info[5]=25;info[9]=0xc2;crc=checksum(info,23);info[23]=crc;info[24]=crc>>8;
       cb(this,info,25,true);
     }else if(mode==13){
       cb(this,info,18,true);cb(this,info,67,true);
     }else {cb(this,info,19,true);cb(this,info+19,48,true);}
   }
   return true;
 }
} outCh{0xffe1,true,true,false,false},inCh{0xffe2,false,false,true,true},extra{0xffe3,false,false,true,true},*tx=nullptr;
struct Service{
 int getUUID(){return wrong?0:svc;}
 NimBLERemoteCharacteristic *chars[3]={&outCh,&inCh,&extra};
 NimBLERemoteCharacteristic* getCharacteristic(int id){return full?nullptr:id==0xffe1?&outCh:&inCh;}
 bool refreshed=false;
 auto& getCharacteristics(bool refresh){refreshed=refresh;return chars;}
} vendor;
struct Client{
 bool up=false;int mtu=185;NimBLEAddress target;Service *services[1]={&vendor};
 void setConnectTimeout(int n){assert(n==4000);}
 void setConnectRetries(int n){assert(n==2);}
 int interval=0,negotiations=0;bool mtuRefused=false;
 bool autoExchange=false,cleared=false;
 void setConnectionParams(int interval,int high,int,int,int scan,int window){assert(scan==window&&high>=interval);this->interval=interval;}
 bool connect(NimBLEAddress a,bool clear,bool async,bool automaticMTU){
   assert(!async);cleared=clear;autoExchange=automaticMTU;connects++;target=a;now+=120;return up=!refuse;
 }
 bool exchangeMTU(){assert(up&&writes==0&&mtu==23);++negotiations;if(mtuRefused)return false;mtu=185;return true;}
 bool isConnected(){return up;}
 void disconnect(){up=false;}
 int getLastError(){return refuse?574:2;}
 int getMTU(){return mtu;}
 Service* getService(int){return (wrong||full)?nullptr:&vendor;}
 auto& getServices(bool){return services;}
} device,*peer=nullptr;
namespace NimBLEDevice{
 bool init(const char*){return true;}
 void setMTU(int){}
 void setPower(int dbm){assert(dbm==9);}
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
   dropPeer();f={};writes=enables=lookups=0;mainCallback=extraCallback=nullptr;
   for(auto v:ads)scanner.ads[scanner.n++]=v;
   auto err=discover(q,f);
   if(code){assert(err&&!strncmp(err,code,2)&&!f.verified);}
   else if(!*q.mac){assert(!err&&!device.up&&!writes&&!f.verified);}
   else assert(!err&&device.up&&f.verified&&writes>=1&&writes<=3);
 };
 started=false;check("S1",{});started=true;check("S2",{});check("S3",{other});
 auto second=serviceOnly;second.name="XBLOOM CAFE";
 check("S4",{named,second});assert(!connects);
 auto closed=named;closed.offers=false;check("S5",{closed});assert(!connects);
 scanner.crowd=184;check(nullptr,{named,named});
 assert(f.seen==185&&f.matches==1&&f.rssi==-56&&scanner.active&&!connects);
 scanner.crowd=300;check(nullptr,{named});assert(f.seen==256&&f.matches==1&&!connects);scanner.crowd=0;
 check(nullptr,{named,named});assert(f.matches==1&&!strcmp(f.mac,a.s)&&f.type==1&&!strcmp(f.name,"xBloom 123456"));
 check("S6",{serviceOnly});assert(!*f.mac&&!connects&&!*f.name);
 auto addrName=serviceOnly;addrName.name=b.s;check("S3",{addrName});assert(!*f.name);
 auto printer=serviceOnly;printer.name="Printer";check("S3",{printer});
 auto similar=serviceOnly;similar.name="XBLOOMER";check("S3",{similar});
 scanner.crowd=183;check(nullptr,{printer,named});scanner.crowd=0;
 assert(f.seen==185&&f.matches==1&&!strcmp(f.mac,a.s)&&!connects&&!writes);
 auto later=serviceOnly;later.name="XBLOOM CAFE";check(nullptr,{serviceOnly,later});assert(!strcmp(f.name,later.name));
 strcpy(q.mac,a.s);check("S3",{serviceOnly});check("S3",{other,second});assert(!connects);
 check(nullptr,{serviceOnly,named});assert(device.target==a);
 assert(scanner.active&&device.interval==6&&device.negotiations==0&&device.autoExchange&&device.cleared);
 refuse=true;check("C1",{named});refuse=false;
 assert(f.failedConnect&&f.reason==574&&f.connectMs==120&&!writes);
 q.direct=q.alternate=true;q.type=1;device.mtu=23;check(nullptr,{});
 assert(device.interval==12&&device.target==a&&device.negotiations==1&&device.mtu==185&&!device.autoExchange&&device.cleared);
 device.mtu=23;device.mtuRefused=true;check(nullptr,{});
 assert(f.verified&&device.mtu==23&&device.negotiations==2);
 connected=true;Recipe recipe={"House",7,15,62,100,3,{{45,93,30,2,35},{95,93,30,2,10},{100,91,30,2,0}}};
 assert(!recipeFitsLink(recipe));device.mtu=185;assert(recipeFitsLink(recipe));
 recipe.count=1;recipe.p[0].ml=100;
 assert(Packet::stage(4,recipe).n==23&&Packet::stage(2,recipe).n==24);
 device.mtu=26;assert(!recipeFitsLink(recipe));
 device.mtu=27;assert(recipeFitsLink(recipe));device.mtu=185;
 q.direct=q.alternate=false;device.mtuRefused=false;
 puts("PASS: 185/301 devices, no connect for nonconnectable beacon, C1 reason, alternate timing, deferred MTU, no unfit recipe");
 wrong=true;check("C2",{named});wrong=false;
 full=true;outCh.fast=outCh.write=false;check("C3",{named});outCh.write=true;
 inCh.notify=false;check("C4",{named});inCh.notify=true;
 inCh.accept=false;check("C5",{named});inCh.accept=true;
 q.direct=true;q.type=1;
 mode=1;check("C6",{});assert(writes==1);
 for(mode=2;mode<=4;mode++){check("C7",{});assert(writes==2);}
 mode=5;check(nullptr,{});assert(extraCallback&&device.target==a&&f.studio&&!strcmp(f.suffix,"1234"));
 mode=6;check("C8",{});assert(!f.studio&&!f.retrySetup);
 for(mode=7;mode<=9;mode++){check("C9",{});assert(!f.studio&&!*f.suffix&&writes==2);}
 assert(f.retrySetup);q.alternate=true;mode=5;check(nullptr,{});
 assert(!device.cleared&&!vendor.refreshed&&device.target==a&&f.studio);
 q.alternate=false;mode=2;check("C7",{});assert(f.retrySetup&&device.cleared);
 q.alternate=true;check("C7",{});assert(!f.retrySetup&&!device.cleared);
 q.alternate=false;check("C7",{});q.alternate=true;q.type=0;mode=5;check(nullptr,{});
 assert(device.cleared&&vendor.refreshed);
 q.type=1;q.alternate=false;
 outCh.fast=true;
 mode=18;int beforeRetry=connects;check(nullptr,{});
 assert(connects==beforeRetry+1&&writes==2&&f.studio&&!reply);
 puts("PASS: first command consumed on every fresh link, same ATT opcode retried after 5s without reconnect");
 for(mode=10;mode<=11;mode++){
   int before=connects;check(nullptr,{});assert(f.studio&&writes==3&&connects==before+1);
 }
 mode=12;check(nullptr,{});assert(f.studio&&writes==1&&reportedMode==ModeUnknown);
 mode=13;check(nullptr,{});assert(f.studio&&writes==1);
 mode=14;check("C9",{});assert(writes==2&&!f.studio);
 mode=15;check("C5",{});assert(!writes&&lookups==1);
 mode=16;check(nullptr,{});assert(f.studio&&lookups==1&&writes==1);
 outCh.fast=false;
 puts("PASS: missing CCCD recovery, silent write recovered on same connection, C2 receipt, compact and interrupted info");
 puts("PASS: immediate info on either channel, one warm retry, no cache across address types, fresh identity required");
 mode=0;states=0;check(nullptr,{});assert(states==1&&device.target==a&&f.studio&&!strcmp(f.suffix,"1234"));
 puts("PASS: shared UUID and lookalikes excluded, late name, J15 required, J20/ACK only/truncated serial/bad CRC rejected");
 reportedMode=ModeUnknown;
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
