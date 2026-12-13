/* Generate a native test from the production state machine, replacing the radio
   and millisecond clock. From project root: node tests/session.cjs > session.cpp */
const fs=require('fs'),read=f=>fs.readFileSync('BloomPanel/'+f,'utf8');
const ui=read('ui.h'),screens=read('screens.h'),recipe=read('recipe.h');
console.log(`
#include <stdio.h>
#include <stdint.h>
#include <string.h>
#include <assert.h>
#include <stdlib.h>
#define min(a,b) ((a)<(b)?(a):(b))
struct String {
 char b[160]={};
 String(const char* s=""){snprintf(b,sizeof b,"%s",s);}
 bool isEmpty()const{return !*b;}
 unsigned length()const{return strlen(b);}
 const char* c_str()const{return b;}
 bool operator!=(const String &v) const{return strcmp(b,v.b)!=0;}
};
${recipe.replace('#pragma once','')}
static uint32_t now=100;
uint32_t millis(){return now;}
struct Search {char mac[18];};
struct Found {char mac[18]; const char *error;};
Search sent={}; Found found={};
int states=1,results=2,requests=3,pdTRUE=1;
int nowState=-1,water=0;
bool done=false,connected=false,searching=false,physical=false,overrun=false,storageOK=true;
bool linked(){return connected&&physical&&!searching;}
void dropPeer(){physical=false;}
int xQueueReceive(int q,void*p,int){
 if(q==results&&done){done=false;*(Found*)p=found;return 1;}
 if(q==states&&nowState>=0){*(uint8_t*)p=nowState;nowState=-1;return 1;}
 return 0;
}
int xQueueSend(int,Search *q,int){sent=*q;return 1;}
int uxQueueMessagesWaiting(int){return nowState>=0;}
void xQueueReset(int){nowState=-1;}
struct {void println(const char*){} void printf(const char*,...){} } Serial;
bool openDesk(){return true;}
struct {void restart(){}} ESP;
struct {uint64_t saved=0;bool remove(const char*){return true;}int putULong64(const char*,uint64_t k){saved=k;return 8;}int putString(const char*,const String& v){return v.length();}} nv;
int op[500],nw=0;
bool sendPacket(const Packet &p){if(!linked())return false;op[nw++]=p.b[3];return true;}
int qty=1;Recipe menu[24]={{"House",7,15,62,100,3,{{45,93,30,2,35},{95,93,30,2,10},{100,91,30,2,0}}}};
${screens.slice(screens.indexOf('enum Page'),screens.indexOf('static const uint32_t bg'))}
${ui.slice(ui.indexOf('static uint32_t retryDue'),ui.indexOf('static void panelSetup'))}
void rx(int s){nowState=s;tickLink();}
void elapse(int n){now+=n;tickLink();}
void foundPeer(const char* addr){
 assert(searching);found={};strcpy(found.mac,addr);physical=done=true;tickLink();
}
void selectCoffee(){
 go(WELCOME);tapPanel(320,60);assert(page==HOME);
 int pre=nw;tapPanel(200,60);assert(page==REVIEW&&nw==pre);tapPanel(550,75);assert(page==LOADING);
}
void arm(){
 selectCoffee();int start=nw;
 elapse(600);rx(1);elapse(2000);elapse(400);elapse(400);
 assert(nw==start+4&&op[start]==0x56&&op[start+1]==0xa6&&op[start+2]==0xa8&&op[start+3]==0x41);
 rx(0x1f);assert(page==ARMED);
}
int main(){
 const char* mac="12:34:56:78:90:ab";
 tickLink();foundPeer(mac);assert(connected&&!session&&nw==0);
 tapPanel(300,80);assert(page==IDENTIFY);tapPanel(520,80);
 assert(page==WELCOME&&session&&op[0]==0xa4&&nw==1);
 tapPanel(581,85,28);assert(page==SETTINGS&&nw==1);tapPanel(40,60,20);assert(page==WELCOME);
 tapPanel(320,3150);assert(page==SETTINGS);
 tapPanel(510,90);assert(page==UNPAIR);tapPanel(44,60);assert(page==SETTINGS);
 tapPanel(57,90,20);assert(page==WELCOME&&nw==1);
 qty=5;for(int i=1;i<qty;i++)menu[i]=menu[0];
 tapPanel(300,50);tapPanel(530,90);assert(page==MENUS&&itemN==5);
 tapPanel(600,70);assert(offsetItem==2);
 firstX=410;firstY=110;dragPanel(225,108);releasePanel(410,300);assert(offsetItem==4);
 firstX=190;firstY=105;dragPanel(335,107);releasePanel(190,310);assert(offsetItem==2);
 firstX=190;firstY=105;dragPanel(229,107);releasePanel(190,110);assert(page==MENUS&&offsetItem==2);
 tapPanel(30,90);tapPanel(30,90);assert(offsetItem==4);
 tapPanel(50,100,20);assert(page==HOME&&nw==1);
 for(int n=1;n<=24;n++){
   qty=n;menu[n-1]=menu[0];tapPanel(560,55);
   int pages=(n+1)/2;
   for(int p=0;p<pages;p++){
     assert(offsetItem==2*p&&itemN==n);
     if(n>2)tapPanel(600,60);
   }
   assert(offsetItem==0&&page==(n==1?REVIEW:MENUS));
   if(n>2)tapPanel(35,90);assert(offsetItem==2*(pages-1));
   if(n>1)tapPanel(435,80);assert(page==REVIEW&&selected==n-1&&nw==1);tapPanel(285,100,153);assert(page==POURS&&nw==1);tapPanel(40,100);assert(page==REVIEW&&nw==1);
   tapPanel(25,60);if(n>1){assert(page==MENUS);tapPanel(42,40,12);}
   assert(page==HOME&&nw==1);
 }
 qty=2;menu[1].ice=90;tapPanel(560,60);assert(page==DRINK&&drinkCount(false)==1&&drinkCount(true)==1);
 tapPanel(450,60);assert(page==REVIEW&&iced&&itemN==1&&items[0]==1);
 tapPanel(45,50,22);assert(page==DRINK);tapPanel(130,60);assert(!iced&&itemN==1);
 now+=4999;expireScreen(now);assert(!secondsLeft);
 for(int i=5;i>0;i--){now+=i==5?1:1000;expireScreen(now);assert(secondsLeft==i);}
 activity=now;beginTouch(550,25,now);releasePanel(550,120);assert(!secondsLeft&&page==REVIEW&&nw==1);
 now+=5000;expireScreen(now);assert(secondsLeft==5);
 activity=now;beginTouch(200,155,now);releasePanel(200,120);assert(!secondsLeft&&page==POURS&&nw==1);
 tapPanel(30,50,22);tapPanel(30,50);assert(page==DRINK);
 tapPanel(45,60,22);tapPanel(540,60);tapPanel(120,60);assert(page==REVIEW);
 now+=10000;expireScreen(now);assert(page==WELCOME);
 qty=1;menu[0].ice=90;go(HOME);tapPanel(360,50);assert(!drinkCount(false)&&drinkCount(true)==1);
 assert(page==REVIEW&&iced&&!mixed&&itemN==1);menu[0].ice=0;go(WELCOME);
 assert(!recent);
 for(int i=0;i<500;i++)rx(1);
 assert(nw==1&&nowState==-1);arm();tapPanel(550,1000);assert(page==ARMED&&shortHold&&op[nw-1]==0x41);
 tapPanel(550,1700);assert(page==STARTING&&op[nw-1]==0x42);
 rx(0x22);rx(0x10);now+=30000;expireScreen(now);assert(page==BREWING&&!recent&&!secondsLeft);
 rx(0x24);assert(page==NOTICE&&linked()&&session&&recent==menu[0].key()&&nv.saved==recent);
 assert(strstr(noticeLine.c_str(),"드리퍼"));
 now+=9100;expireScreen(now);assert(page==NOTICE);
 activity=now;now+=9999;expireScreen(now);assert(page==NOTICE);
 now++;expireScreen(now);assert(page==WELCOME&&session);
 int prevSend=nw;
 go(HOME);tapPanel(384,90,22);assert(page==REVIEW&&selected==0&&quickPick&&nw==prevSend);
 tapPanel(20,100);assert(page==HOME);
 menu[0].mask=1;tapPanel(380,90);assert(page==MENUS&&!itemN);
 tapPanel(320,60,134);assert(page==REVIEW&&group==3&&itemN==1);
 tapPanel(230,90);assert(page==REVIEW&&nw==prevSend);
 physical=false;tickLink();assert(page==REVIEW&&!session&&!connected&&nw==prevSend);
 tapPanel(500,50);assert(page==REVIEW&&nw==prevSend);
 elapse(3000);beginTouch(546,80,now);foundPeer(mac);assert(session&&page==REVIEW&&nw==prevSend+1);
 releasePanel(546,90);assert(page==REVIEW&&nw==prevSend+1);
 tapPanel(510,100);assert(page==LOADING);tapPanel(12,60);assert(page==REVIEW);
 assert(nw==prevSend+1);menu[0].mask=7;go(WELCOME);
 puts("PASS: detail, quick pick, empty filter, link loss, no transmit on reconnect, cancel to review");
 rx(1);arm();now=activity+5000;expireScreen(now);assert(secondsLeft==5);
 now+=5000;expireScreen(now);assert(page==STOPPING&&op[nw-1]==0x47);
 rx(1);assert(page==WELCOME&&session);
 rx(1);arm();tapPanel(22,200);assert(page==STOPPING&&op[nw-1]==0x47);rx(1);
 assert(page==NOTICE&&linked()&&session);
 menu[0].featured=true;go(HOME);tapPanel(310,60,22);assert(page==REVIEW&&quickPick&&selected==0);
 menu[0].featured=false;rx(36);selectCoffee();elapse(600);assert(op[nw-1]==0x56);
 int queried=nw;elapse(8600);assert(page==NOTICE&&nw==queried);
 rx(1);selectCoffee();elapse(600);elapse(8600);assert(page==NOTICE&&op[nw-1]==0x56);
 rx(1);selectCoffee();elapse(600);rx(1);elapse(2000);elapse(400);elapse(400);elapse(7000);
 expireScreen(now);assert(page==LOADING&&!secondsLeft);
 rx(31);assert(page==ARMED&&activity==now);now+=4999;expireScreen(now);assert(!secondsLeft);
 now++;expireScreen(now);assert(secondsLeft==5);beginTouch(546,70,now);now+=1600;releasePanel(546,1600);
 assert(page==STARTING&&op[nw-1]==0x42);
 rx(16);tapPanel(554,90);assert(page==STOPPING&&op[nw-1]==0x9b);
 elapse(5001);assert(page==VERIFY);elapse(20000);expireScreen(now);
 assert(page==VERIFY&&op[nw-1]==0x56);tapPanel(530,50);assert(page==VERIFY);rx(1);assert(page==NOTICE);
 for(int code=0;code<4;code++){
   rx(1);arm();tapPanel(550,1700);int started=nw;
   if(code)rx(code==1?30:code==2?12:15);
   elapse(8100);expireScreen(now);assert(page==VERIFY);
   for(int j=started;j<nw;j++)assert(op[j]==0x56);
   rx(1);assert(page==NOTICE);
 }
 puts("PASS: featured, fresh idle only, load timer, hold, active stop, sticky alerts, errors without restart");
 for(int target=0;target<4;target++){
   rx(1);if(!target)go(WELCOME);
   if(target==1)selectCoffee();
   if(target>1)arm();
   if(target==3){tapPanel(480,2000);rx(0x10);assert(page==BREWING);}
   int before=nw;physical=false;tickLink();assert(!connected&&!session);
   if(target)assert(page==(target==1?NOTICE:VERIFY));
   elapse(20000);assert(searching&&!strcmp(sent.mac,mac));foundPeer(mac);
   assert(connected&&session);rx(1);elapse(25000);
   assert(nw==before+1&&op[nw-1]==0xa4&&!flow());
 }
 physical=false;tickLink();elapse(18000);int prev=nw;
 foundPeer("11:22:33:44:55:66");assert(!session&&nw==prev);
 elapse(30000);assert(searching);go(ADMIN);foundPeer(mac);
 elapse(60000);assert(!session&&!searching&&!physical&&nw==prev);
 puts("PASS: pairing, swipe, arrows, 1-24 recipes, idle drain, held session, load, short press, brew, cancel, 4 reconnects, no replay, peer mismatch, admin");
}
`)
