#pragma once
#include "recipe.h"
#include "display.h"
extern const unsigned char web[];
extern const unsigned int webLen;
static Preferences nv;
static WebServer server(80);
static Recipe menu[24],pending[24];
static int qty=0;
static bool storageOK=false;
static String rev,ssid,pass;
static uint32_t lastWeb;
static String token(){char k[18];snprintf(k,sizeof k,"%08X%08X",esp_random(),esp_random());return k;}
static int decodeMenu(const String& raw){
 if(raw.length()>24576)return -1;
 JsonDocument doc;
 if(deserializeJson(doc,raw,DeserializationOption::NestingLimit(5))||!doc.is<JsonArray>()||doc.size()>24)return -1;
 int i=0;bool hasPick=false;
 for(JsonVariant x:doc.as<JsonArray>()){
   auto& a=pending[i];a={};
   if(!x.is<JsonObject>()||!x["n"].is<const char*>()||!x["src"].is<const char*>()||!x["p"].is<JsonArray>())return -1;
   const char* n=x["n"];const char* src=x["src"];
   if(strlen(n)>=sizeof a.name||widthText(n)<=0||strlen(src)>350||(*src&&strncmp(src,"https://",8)&&strncmp(src,"http://",7)))return -1;
   int letters=0;for(auto p=n;*p;){if(letter(p)<0||++letters>40)return -1;}
   for(int t=0;t<i;t++)if(!strcmp(n,pending[t].name))return -1;
   strcpy(a.name,n);
   if(!x["pick"].isUnbound()){
     if(!x["pick"].is<bool>())return -1;
     a.featured=x["pick"];
     if(a.featured&&hasPick)return -1;
     hasPick|=a.featured;
   }
   if(!x["taste"].isUnbound()){
     if(!x["taste"].is<const char*>())return -1;
     const char* t=x["taste"];int count=0;
     if(strlen(t)>=sizeof a.taste)return -1;
     for(auto p=t;*p;)if(letter(p)<0||++count>12)return -1;
     strcpy(a.taste,t);
   }
   for(auto field:{"m","d","g","r"})if(!x[field].is<uint8_t>())return -1;
   a.mask=x["m"];a.dose=x["d"];a.grind=x["g"];a.rpm=x["r"];
   if(!x["c"].isUnbound()){
     if(!x["c"].is<uint8_t>()||x["c"].as<int>()<1||x["c"].as<int>()>3)return -1;
     a.cup=x["c"];
   }
   if(!x["b"].isUnbound()){
     auto b=x["b"].as<JsonArray>();if(b.size()!=2||!b[0].is<uint8_t>()||!b[1].is<uint8_t>()||!b[0].as<int>())return -1;
     a.bypass=b[0];a.bypassTemp=b[1];
   }
   if(!x["w"].isUnbound()){
     auto w=x["w"].as<JsonArray>();if(w.size()!=2||!w[0].is<float>()||!w[1].is<float>())return -1;
     a.cupMax=w[0];a.cupMin=w[1];
   }
   JsonVariantConst ice=x["ice"];
   if(!ice.isUnbound()){
     if(!ice.is<uint16_t>())return -1;
     a.ice=ice.as<uint16_t>();
   }
   for(JsonVariant p:x["p"].as<JsonArray>()){
     if(!p.is<JsonArray>()||p.size()!=5||a.count>=9)return -1;
     for(auto v:p.as<JsonArray>())if(!v.is<uint8_t>())return -1;
     a.p[a.count++]={p[0].as<uint8_t>(),p[1].as<uint8_t>(),p[2].as<uint8_t>(),p[3].as<uint8_t>(),p[4].as<uint8_t>()};
   }
   if(!a.valid())return -1;i++;
 }
 return i;
}
static String readMenu(){
 size_t n=nv.getBytesLength("recipes");if(!n)return R"menu([{"n":"Default Light Roast","m":1,"d":15,"g":63,"r":120,"src":"https://share-h5.xbloom.com/?id=yt6qpBQfZwsB0100lMbbkQ%3D%3D","p":[[50,93,30,4,11],[65,95,35,2,10],[65,94,35,2,8],[60,93,35,1,5]]},{"n":"Default Medium Roast","m":2,"d":15,"g":65,"r":120,"src":"https://share-h5.xbloom.com/?id=BJvMmnDQ1wSW04sBNKjiDg%3D%3D","p":[[50,92,30,3,11],[70,91,35,2,11],[65,90,35,2,11],[55,90,35,1,6]]},{"n":"Default Dark Roast","m":4,"d":15,"g":68,"r":120,"src":"https://share-h5.xbloom.com/?id=Pb2cpZRS0buoBuAaQxPueQ%3D%3D","p":[[40,88,30,3,12],[90,90,35,2,12],[60,88,35,2,11],[50,88,35,1,5]]}])menu";
 if(n>24576)return "";
 char* buf=(char*)malloc(n+1);if(!buf)return "";
 if(nv.getBytes("recipes",buf,n)!=n){free(buf);return "";}
 buf[n]=0;String s(buf);free(buf);return s;
}
static void assignMenu(int n){qty=n;memcpy(menu,pending,n*sizeof(Recipe));}
static bool openDesk(){
 WiFi.mode(WIFI_AP);
 ssid="Coffee-"+token().substring(0,5);pass=token().substring(0,10);rev=token();
 if(!WiFi.softAP(ssid.c_str(),pass.c_str(),1,0,1))return false;
 const char* keys[]={"X-Panel-Revision"};server.collectHeaders(keys,1);
 server.on("/",HTTP_GET,[]{
   server.sendHeader("Content-Encoding","gzip");server.sendHeader("Cache-Control","no-store");
   server.send_P(200,"text/html; charset=utf-8",(const char*)web,webLen);
 });
 server.on("/menu",HTTP_GET,[]{
   if(server.hostHeader()!="192.168.4.1"){server.send(403);return;}
   server.sendHeader("X-Panel-Revision",rev);server.sendHeader("Cache-Control","no-store");
   server.send(200,"application/json",readMenu());lastWeb=millis();
 });
 server.on("/menu",HTTP_POST,[]{
   if(server.hostHeader()!="192.168.4.1"||server.header("X-Panel-Revision")!=rev){server.send(409);return;}
   String raw=server.arg("plain");int n=decodeMenu(raw);
   if(n<0){server.send(400);return;}
   if(nv.putBytes("recipes",raw.c_str(),raw.length())!=raw.length()){server.send(507);return;}
   assignMenu(n);rev=token();server.send(200,"text/plain",rev);lastWeb=millis();
 });
 server.begin();lastWeb=millis();return true;
}
