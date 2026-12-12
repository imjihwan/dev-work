#pragma once
#include <mbedtls/gcm.h>
#include <mbedtls/sha256.h>
// Recipe administration only. No machine commands on this GATT service.
// A freshly displayed code derives a temporary key. Each list has an
// independent nonce, a revision and a direction-specific authenticated tag.
namespace Phone {
static const char* svcId="f5238ada-3496-4678-914a-cd9403fea503";
static const char* charId="f5238adb-3496-4678-914a-cd9403fea503";
static constexpr int cap=24576+44;
static uint8_t *in=nullptr,*out=nullptr,*plain=nullptr,key[32];
static int wanted=0,got=0,outLen=0;
static std::atomic<int> commit{0}; // 1 pending, 2 accepted, -1 refused
static std::atomic<uint32_t> seen{0};
static std::atomic<bool> attached{false};
static bool started=false;
static std::atomic<int> failures{0};
static bool authorized=false,challengeReady=false;
static uint8_t challenge[20];
static NimBLECharacteristic* pipeChar=nullptr;
static bool crypt(bool seal,uint8_t* frame,uint8_t* data,int len){
 mbedtls_gcm_context c;mbedtls_gcm_init(&c);
 int err=mbedtls_gcm_setkey(&c,MBEDTLS_CIPHER_ID_AES,key,256);
 uint8_t dir=seal?'R':'W';
 if(!err&&seal){
    esp_fill_random(frame,12);
    err=mbedtls_gcm_crypt_and_tag(&c,MBEDTLS_GCM_ENCRYPT,len,frame,12,&dir,1,data,frame+12,16,frame+12+len);
 }else if(!err)err=mbedtls_gcm_auth_decrypt(&c,len,frame,12,&dir,1,frame+12+len,16,frame+12,data);
 mbedtls_gcm_free(&c);return !err;
}
static bool pack(const String& json){
 int len=json.length();if(len<2||len>24576)return false;
 memcpy(plain,rev.c_str(),16);memcpy(plain+16,json.c_str(),len);
 outLen=len+44;return crypt(true,out,plain,len+16);
}
static bool save(){
 int len=wanted-28;
 if(len<18||len>24592||!crypt(false,in,plain,len)||memcmp(plain,rev.c_str(),16))return false;
 plain[len]=0;
 String raw((char*)plain+16);if((int)raw.length()!=len-16)return false;
 int n=decodeMenu(raw);
 if(n<0||nv.putBytes("recipes",raw.c_str(),raw.length())!=raw.length())return false;
 assignMenu(n);rev=token();return pack(raw);
}
static void answer(NimBLECharacteristic* c,char ch){c->setValue((uint8_t*)&ch,1);}
class Channel: public NimBLECharacteristicCallbacks {
 bool polling=false;
 void onRead(NimBLECharacteristic* c,NimBLEConnInfo&) override{
   if(polling){int v=commit.load();answer(c,v==2?'K':v==1?'W':'E');}
 }
 void onWrite(NimBLECharacteristic* c,NimBLEConnInfo&) override{
   auto a=c->getValue();int n=a.size();const uint8_t* b=a.data();
   if(commit.load()==1){polling=true;answer(c,'W');return;}
   polling=false;
   if(failures>=5){answer(c,'E');return;}
   if(n==1&&b[0]=='H'){
     esp_fill_random(challenge,16);challengeReady=true;authorized=false;
     c->setValue(challenge,16);return;
   }
   if(n==17&&b[0]=='A'&&challengeReady){
     challengeReady=false;
     uint8_t hash[32];memcpy(challenge+16,pass.c_str(),4);
     int diff=mbedtls_sha256(challenge,sizeof challenge,hash,0);
     if(!diff)for(int j=0;j<16;j++)diff|=int(hash[j]^b[1+j]);
     authorized=diff==0;
     if(!authorized)failures++;
     answer(c,authorized?'Y':'E');return;
   }
   if(!authorized){answer(c,'E');return;}
   seen=millis();
   if(n==1&&b[0]=='V'){answer(c,'4');return;}
   if(n==1&&b[0]=='K'){answer(c,'K');return;}
   if(n==5&&b[0]=='T'){
     uint32_t epoch=uint32_t(b[1])|(uint32_t(b[2])<<8)|(uint32_t(b[3])<<16)|(uint32_t(b[4])<<24);
     answer(c,syncClock(epoch)?'T':'E');return;
   }
   int off=n>=3?int(b[1])+(int(b[2])<<8):-1;
   if(n==4&&b[0]=='R'&&off<outLen&&b[3]>0){
     uint8_t chunk[183]={'D',uint8_t(outLen),uint8_t(outLen>>8)};
     int k=min(min(int(b[3]),180),outLen-off);memcpy(chunk+3,out+off,k);c->setValue(chunk,k+3);return;
   }
   if(n==3&&b[0]=='B'&&off>=46&&off<=cap){wanted=off;got=0;commit=0;answer(c,'B');return;}
   if(n>3&&b[0]=='P'&&off==got&&got+n-3<=wanted){
     memcpy(in+got,b+3,n-3);got+=n-3;answer(c,'P');return;
   }
   if(n==1&&b[0]=='C'&&wanted>=46&&got==wanted&&commit.load()==0){
     polling=true;answer(c,'W');commit=1;return;
   }
   answer(c,'E');
 }
};
class Peer: public NimBLEServerCallbacks {
 void onConnect(NimBLEServer*,NimBLEConnInfo&) override{
   authorized=false;challengeReady=false;answer(pipeChar,'E');attached=true;
 }
 void onDisconnect(NimBLEServer*,NimBLEConnInfo&,int) override{
   authorized=false;challengeReady=false;answer(pipeChar,'E');attached=false;NimBLEDevice::getAdvertising()->start();
 }
};
static Peer listener;
static Channel channel;
static bool begin(){
 if(!NimBLEDevice::init("NC AX Coffee"))return false;
 in=(uint8_t*)ps_malloc(cap);out=(uint8_t*)ps_malloc(cap);plain=(uint8_t*)ps_malloc(cap);
 if(!in||!out||!plain)return false;
 char digits[5];snprintf(digits,sizeof digits,"%04lu",(unsigned long)(esp_random()%10000));
 pass=digits;ssid="NCAX-"+token().substring(0,4);rev=token();
 if(mbedtls_sha256((const uint8_t*)digits,4,key,0)||!pack(readMenu()))return false;
 auto s=NimBLEDevice::createServer();if(!s)return false;
 s->setCallbacks(&listener,false);s->advertiseOnDisconnect(false);
 auto service=s->createService(svcId);if(!service)return false;
 auto c=service->createCharacteristic(charId,NIMBLE_PROPERTY::READ|NIMBLE_PROPERTY::WRITE,200);
 if(!c)return false;
 pipeChar=c;c->setCallbacks(&channel);service->start();s->start();
 auto ad=NimBLEDevice::getAdvertising();ad->enableScanResponse(true);
 ad->addServiceUUID(svcId);ad->setName(ssid.c_str());seen=millis();
 return started=ad->start();
}
static void tick(){
 if(commit.load()==1){
   bool ok=save();if(!ok)failures++;commit=ok?2:-1;seen=millis();
   if(failures>=5)ESP.restart();
 }
 uint32_t last=seen.load();
 if(failures>=5||millis()-last>600000)ESP.restart();
}
}
