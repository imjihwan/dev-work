/* Generate a native test from the production state machine, replacing the radio
   and millisecond clock. From project root: node tests/session.cjs > session.cpp */
const fs=require('fs'),read=f=>fs.readFileSync('BloomPanel/'+f,'utf8');
const ui=read('ui.h'),screens=read('screens.h'),recipe=read('recipe.h');
console.log(`
#include <stdio.h>
#include <initializer_list>
#include <stdint.h>
#include <string.h>
#include <assert.h>
#include <stdlib.h>
#include <atomic>
#define max(a,b) ((a)>(b)?(a):(b))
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
${read('link.h').match(/struct Search [^\n]+\r?\nstruct Found [^\n]+/)[0]}
struct {int value=0;int load()const{return value;}} radioStep;
Search sent={}; Found found={};
int states=1,results=2,requests=3,pdTRUE=1;
uint8_t fifo[48];int depth=0,head=0;
int xQueueSend(int q,uint8_t *p,int){
 assert(q==states);if(depth==48)return 0;
 fifo[(head+depth++)%48]=*p;return pdTRUE;
}
${read('link.h').slice(read('link.h').indexOf('static std::atomic<int> water'),read('link.h').indexOf('static void eventBLE'))}
bool done=false,connected=false,searching=false,physical=false,storageOK=true;
bool linked(){return connected&&physical&&!searching;}
bool fits=true;
bool recipeFitsLink(const Recipe&){return fits;}
void dropPeer(){physical=false;}
int xQueueReceive(int q,void*p,int){
 if(q==results&&done){done=false;*(Found*)p=found;return 1;}
 if(q==states&&depth){*(uint8_t*)p=fifo[head];head=(head+1)%48;--depth;return 1;}
 return 0;
}
int xQueueSend(int,Search *q,int){sent=*q;return 1;}
int uxQueueMessagesWaiting(int){return depth;}
void xQueueReset(int){head=depth=0;}
struct {void println(const char*){} void printf(const char*,...){} } Serial;
bool openDesk(){return true;}
struct {void restart(){}} ESP;
struct {uint64_t saved=0;bool remove(const char*){return true;}int putULong64(const char*,uint64_t k){saved=k;return 8;}int putString(const char*,const String& v){return v.length();}} nv;
int op[500],nw=0;bool toAuto[500]={};
bool sendPacket(const Packet &p){
 if(!linked()||overrun)return false;
 assert(nw<500&&p.n>=12&&p.b[3]!=0x46);
 assert(p.b[3]!=0xf6&&p.b[3]!=0x4e);
 toAuto[nw]=p.b[3]==0xf7&&p.b[10]==0x91;
 op[nw++]=p.b[3];return true;
}
int qty=1;Recipe menu[24]={{"House",7,15,62,100,3,{{45,93,30,2,35},{95,93,30,2,10},{100,91,30,2,0}}}};
${screens.slice(screens.indexOf('enum Page'),screens.indexOf('static const uint32_t bg'))}
${ui.slice(ui.indexOf('static uint32_t retryDue'),ui.indexOf('static void panelSetup'))}
// Feed real, fragmented activity notifications, including multiple per UI tick.
void enqueue(uint8_t s,int split=8,uint8_t high=0){
 uint8_t b[]={0x58,2,7,0x57,0x1f,16,0,0,0,0xc1,s,high,0,0,0,0};
 auto crc=checksum(b,14);b[14]=crc;b[15]=crc>>8;
 primaryRx.feed(b,split);primaryRx.feed(b+split,16-split);
}
void rx(int s){enqueue(s);tickLink();}
void elapse(int n){now+=n;tickLink();}
// XBRW studio-qualification-latest.json, sections.info.statusProbeFrames,
// 28-byte reply with its original checksum. No separate 8023 is required.
void homeResponse(uint8_t code=0x41,bool corrupt=false){
 uint8_t b[]={0x58,2,7,0x56,0x1f,28,0,0,0,0xc1,0,0,0,0,0,0,0,0,0,0,0,0,0,0x10,0,0x41,3,0x73};
 if(code!=0x41){b[25]=code;auto crc=checksum(b,26);b[26]=crc;b[27]=crc>>8;}
 assert(notificationOK(b,sizeof b));
 if(corrupt)b[27]^=1;
 primaryRx.feed(b,13);primaryRx.feed(b+13,15);tickLink();
}
void foundPeer(const char* addr){
 assert(searching);found={};strcpy(found.mac,addr);found.type=1;found.matches=1;
 found.verified=*sent.mac!=0;
 strcpy(found.name,"XBLOOM CAFE");
 if(found.verified){found.studio=true;strcpy(found.suffix,"1234");}
 physical=found.verified;
 if(physical&&!strcmp(sent.mac,addr)&&page!=ADMIN)op[nw++]=0xa4;
 done=true;tickLink();
}
void touchAt(int x,int y,int wait,int held=80,int dy=0){
 now+=wait;activity=now;beginTouch(x,y,now);dragPanel(x,y+dy);
 now+=held;activity=now;firstX=-1;releasePanel(x,held);expireScreen(now);
}
void tapStart(){touchAt(363,127,500,90);}
void selectCoffee(){
 go(WELCOME);tapPanel(320,60);assert(page==HOME);
 int pre=nw;tapPanel(200,60);assert(page==MENUS&&itemN==1&&nw==pre);tapPanel(556,100);assert(page==REVIEW&&nw==pre);tapPanel(550,75);assert(page==LOADING);
}
void arm(){
 selectCoffee();int start=nw;
 elapse(600);rx(1);elapse(2000);elapse(400);elapse(400);
 assert(nw==start+4&&op[start]==0x56&&op[start+1]==0xa6&&op[start+2]==0xa8&&op[start+3]==0x41);
 rx(0x1f);assert(page==ARMED);
}
int main(){
 assert(arcPercent(-1,0)==-1);
 assert(arcPercent(10,10)==10);
 assert(arcPercent(60,20)==10);
 assert(arcPercent(60,140)==47);
 assert(arcPercent(60,260)==60);
 assert(arcPercent(1,300)==1);
 assert(arcPercent(-1,350)==-1);
 puts("PASS: progress interpolation, downward corrections and unknown water");
 const char* mac="12:34:56:78:90:ab";
 tickLink();assert(searching);radioStep.value=2;tickLink();assert(scanStep==2);
 found={};found.error="S3";found.seen=23;done=true;tickLink();
 assert(!searching&&!session&&scanSeen==23&&!scanMatches&&!strcmp(linkHint.c_str(),"S3"));
 go(SETTINGS);tapPanel(530,80);assert(page==UNPAIR&&idleLimit(page)>=30000);
 tickLink();assert(searching);found={};found.error="C1";found.seen=12;found.matches=1;done=true;tickLink();
 assert(!connected&&!searching&&page==UNPAIR&&!strcmp(linkHint.c_str(),"C1"));
 tapPanel(550,80);tickLink();assert(searching);beginTouch(540,90,now+500);
 foundPeer(mac);assert(page==IDENTIFY&&firstX==-1&&!session&&nw==0);
 tapPanel(40,80);assert(page==WELCOME&&!connected);
 go(REVIEW);tapPanel(540,80);assert(page==UNPAIR&&pairFromReview);
 tapPanel(40,80);assert(page==REVIEW&&!pairFromReview);
 tapPanel(540,80);tickLink();foundPeer(mac);assert(page==IDENTIFY&&pairFromReview&&nw==0);
 tapPanel(40,80);assert(page==REVIEW&&!connected&&!pairFromReview);
 go(HOME);elapse(20000);foundPeer(mac);assert(page==IDENTIFY&&!session&&nw==0);
 tapPanel(40,80);go(REVIEW);elapse(20000);foundPeer(mac);
 assert(page==IDENTIFY&&pairFromReview&&!session&&nw==0);
 tapPanel(40,80);assert(page==REVIEW);
 go(WELCOME);elapse(20000);foundPeer(mac);assert(candidateReady&&!physical&&!session&&nw==0);
 puts("PASS: failed scan and link, manual retry, no automatic registration, review and cancel");
 tapPanel(300,80);assert(page==IDENTIFY);tapPanel(520,80);
 assert(page==UNPAIR&&!candidateReady&&known.isEmpty()&&!session);
 tickLink();assert(searching&&sent.direct&&sent.type==1&&!strcmp(sent.mac,mac));
 for(int i=0;i<2;i++){
   found={};found.error="C1";found.failedConnect=true;found.reason=574;found.connectMs=123;
   found.seen=-1;strcpy(found.mac,mac);found.type=1;done=true;tickLink();
   assert(!session&&!nw&&known.isEmpty()&&strstr(linkHint.c_str(),"C1-574"));
   if(!i){elapse(649);assert(!searching);elapse(1);assert(sent.direct&&sent.alternate);}
   else {elapse(2999);assert(!searching);elapse(1);assert(!sent.direct&&!sent.alternate);}
   assert(searching&&sent.type==1&&!strcmp(sent.mac,mac));
 }
 found={};found.error="C7";found.seen=-1;done=true;tickLink();
 assert(!session&&known.isEmpty()&&!pendingPeer.isEmpty()&&page==UNPAIR);
 elapse(3100);assert(searching&&!sent.direct&&!strcmp(sent.mac,mac));
 tapPanel(40,80);assert(page==SETTINGS&&pendingPeer.isEmpty()&&setupCanceled);
 foundPeer(mac);assert(!session&&!physical&&known.isEmpty());nw=0;
 go(WELCOME);elapse(20000);foundPeer(mac);tapPanel(300,80);tapPanel(520,80);tickLink();
 assert(searching&&!pendingPeer.isEmpty()&&!setupCanceled);
 found={};found.error="C9  Studio";found.seen=-1;found.retrySetup=true;strcpy(found.mac,mac);found.type=1;done=true;tickLink();
 assert(!session&&known.isEmpty()&&!pendingPeer.isEmpty()&&page==UNPAIR&&!nw);
 elapse(650);assert(searching&&sent.direct&&sent.alternate&&sent.type==1&&!strcmp(sent.mac,mac));
 found.retrySetup=false;done=true;tickLink();
 assert(!session&&known.isEmpty()&&pendingPeer.isEmpty()&&page==NOTICE&&!nw);
 go(WELCOME);elapse(20000);foundPeer(mac);assert(!physical&&candidateReady);
 tapPanel(300,80);elapse(15000);assert(page==IDENTIFY&&!searching&&!physical&&!nw);
 tapPanel(520,80);tickLink();assert(searching&&!session&&known.isEmpty());
 foundPeer(mac);assert(!strcmp(known.c_str(),mac));
 puts("PASS: no open BLE during human delay, direct connect after approval, silent peer retry, cancelled late result, verified save");
 assert(page==NOTICE&&registrationNotice&&session&&op[0]==0xa4&&nw==1);
 assert(strstr(notice.c_str(),"Studio")&&strstr(noticeLine.c_str(),"1234")&&!strstr(deviceLabel.c_str(),mac));
 now+=3000;expireScreen(now);assert(page==WELCOME&&!registrationNotice);
 fits=false;go(REVIEW);beginLoad();assert(page==NOTICE&&nw==1&&!borrowedAuto);
 fits=true;go(WELCOME);
 // Shared-machine interaction checks. Only this native harness can send to the mock.
 touchAt(320,132,550,650);assert(page==HOME&&nw==1);
 go(WELCOME);touchAt(320,63,550,3000);touchAt(385,108,300);assert(page==CLEAN);
 uint32_t lockAt=changed;
 for(int dt=0;dt<30000;dt+=500){now=lockAt+dt;cleanTouch(450,now);expireScreen(now);assert(page==CLEAN&&nw==1);}
 now=lockAt+30000;cleanTouch(222,now);expireScreen(now);assert(page==CLEAN);
 cleanTouch(-1,++now);expireScreen(now);assert(page==WELCOME);
 touchAt(320,132,110);assert(page==WELCOME);
 go(CLEAN);now+=29900;cleanTouch(-3,now);now+=2600;expireScreen(now);assert(page==WELCOME);
 now=0xffffff00u;go(CLEAN);now+=30000;expireScreen(now);assert(page==WELCOME);
 now=100000;go(WELCOME);
 puts("PASS: slow touch, cleaning lock, release, missing touch-up and wraparound");
 for(int state: {0x10,0x1d,0x1e,0x1f,0x22,0x23,0x3b}){
   int before=nw;rx(state);assert(page==WELCOME&&occupied);
   touchAt(320,130,800);assert(page==MACHINE_BUSY);
   tapPanel(550,2000);beginLoad();assert(page==MACHINE_BUSY&&nw==before);
   elapse(4100);elapse(30000);assert(nw==before);
   rx(1);assert(!occupied&&page==WELCOME);
 }
 go(REVIEW);rx(0x10);assert(page==MACHINE_BUSY);rx(0x24);assert(!recent&&page==WELCOME);
 selectCoffee();int prior=nw;rx(0x22);assert(page==MACHINE_BUSY&&nw==prior);rx(1);
 selectCoffee();elapse(600);int postQuery=nw;rx(0x23);elapse(5000);
 assert(page==MACHINE_BUSY&&op[postQuery-1]==0x56&&nw==postQuery);rx(1);
 puts("PASS: active machine before and during transfer, status only, no recipe takeover");
 arm();int countBefore=nw;
 auto dragStart=[&](int x,int y,int xx,int yy){
   now+=500;activity=now;beginTouch(x,y,now);dragPanel(xx,yy);dragPanel(x,y);firstX=-1;
   now+=1600;activity=now;releasePanel(x,1600);assert(page==ARMED&&nw==countBefore);
 };
 dragStart(458,108,436,108);dragStart(621,112,635,112);dragStart(542,13,542,2);
 dragStart(552,165,552,179);dragStart(455,9,455,9);
 tapStart();assert(page==STARTING&&nw==countBefore+1&&op[nw-1]==0x42);
 rx(0x22);elapse(22000);assert(page==BREWING&&!checkingSignal);
 meterSeq++;elapse(14500);elapse(34000);assert(!checkingSignal&&nw==countBefore+1);
 elapse(1010);assert(page==BREWING&&checkingSignal&&op[nw-1]==0x56&&nw==countBefore+2);
 elapse(7800);assert(nw==countBefore+2);
 elapse(250);assert(nw==countBefore+3&&op[nw-1]==0x56);
 meterSeq++;elapse(50);assert(!checkingSignal);
 elapse(35000);assert(checkingSignal);rx(0x10);assert(!checkingSignal);
 assert(pourNumber(menu[0],-1)==0&&pourNumber(menu[0],45)==1&&pourNumber(menu[0],46)==2&&pourNumber(menu[0],200)==3);
 for(int j=countBefore+1;j<nw;j++)assert(op[j]==0x56);
 rx(0x24);assert(completed());now+=10000;expireScreen(now);assert(page==WELCOME);
 puts("PASS: off-button abort, silent grinder, valid water stream, rate-limited checks, recovery, no replay");
 // Reset the simulated machine after the isolated checks.
 nw=1;recent=nv.saved=0;go(WELCOME);rx(1);water=0;
 touchAt(581,28,300);assert(page==HOME&&nw==1);tapPanel(40,60,20);assert(page==WELCOME);
 touchAt(581,28,300,3300);assert(page==WELCOME);
 touchAt(320,130,300,3300);assert(page==WELCOME);
 touchAt(320,65,300,2999);assert(page==WELCOME);
 touchAt(320,100,300,3100,22);assert(page==WELCOME);
 touchAt(320,60,300,3000);assert(page==SETTINGS&&nw==1);
 tapPanel(40,60,20);touchAt(320,65,300,6100);assert(page==SETTINGS);
 tapPanel(40,60,20);touchAt(320,65,300,120);assert(page==HOME);
 tapPanel(40,60,20);touchAt(320,65,300,3150);assert(page==SETTINGS&&nw==1);
 puts("PASS: hidden admin, short tap, former button, non-logo hold, early release, slide off, 3s and extended holds");
 tapPanel(510,90);assert(page==UNPAIR);tapPanel(44,60);assert(page==SETTINGS);
 tapPanel(57,90,20);assert(page==WELCOME&&nw==1);
 // Use the actual default menu masks and physical button positions.
 qty=3;for(int i=0;i<3;i++){menu[i]=menu[0];menu[i].mask=1<<i;}
 for(int i=0;i<3;i++){
   go(WELCOME);touchAt(320,125,300);touchAt(i*160+74,112,400);
   assert(page==MENUS&&itemN==1&&items[0]==i);
   touchAt(550,107,550);assert(page==REVIEW&&selected==i);
   touchAt(550,107,185);assert(page==REVIEW&&nw==1);
   touchAt(540,76,500,85,-32);assert(page==REVIEW&&nw==1);
   touchAt(540,36,122000);assert(page==REVIEW&&nw==1&&prepSeconds==180);
   touchAt(44,90,500);assert(page==MENUS&&items[0]==i);
   touchAt(53,21,500);assert(page==HOME);
 }
 touchAt(555,120,400);assert(page==MENUS&&itemN==3);
 touchAt(607,99,400);assert(offsetItem==2);touchAt(502,112,450);
 assert(page==REVIEW&&selected==2);touchAt(41,103,500);assert(page==MENUS&&offsetItem==2);
 touchAt(32,102,400);assert(offsetItem==0);touchAt(473,110,500);assert(page==REVIEW&&selected==1&&nw==1);
 touchAt(536,122,500);assert(page==LOADING&&nw==1);touchAt(42,103,350);assert(page==REVIEW);
 go(WELCOME);menu[0].mask=7;
 puts("PASS: default roast paths, all recipes, page retention, double-tap, timer button versus transfer button");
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
   assert(offsetItem==0&&page==MENUS);
   if(n>2)tapPanel(35,90);assert(offsetItem==2*(pages-1));
   tapPanel(435,80);assert(page==REVIEW&&selected==n-1&&nw==1);tapPanel(285,100,153);assert(page==POURS&&nw==1);tapPanel(40,100);assert(page==REVIEW&&nw==1);
   tapPanel(25,60);assert(page==MENUS&&offsetItem==2*(pages-1));tapPanel(42,40,12);
   assert(page==HOME&&nw==1);
 }
 qty=2;menu[1].ice=90;tapPanel(560,60);assert(page==DRINK&&drinkCount(false)==1&&drinkCount(true)==1);
 tapPanel(450,60);assert(page==MENUS&&iced&&itemN==1&&items[0]==1);
 tapPanel(526,80);assert(page==REVIEW&&selected==1&&nw==1);
 tapPanel(44,60);assert(page==MENUS&&iced);tapPanel(45,50,22);assert(page==DRINK);
 tapPanel(130,60);assert(page==MENUS&&!iced&&itemN==1);
 now+=25000;expireScreen(now);assert(secondsLeft==5);
 touchAt(40,23,270);assert(page==DRINK&&nw==1);
 tapPanel(130,60);assert(page==MENUS&&!iced&&itemN==1);
 now+=24999;expireScreen(now);assert(!secondsLeft&&page==MENUS);
 for(int i=5;i>0;i--){now+=i==5?1:1000;expireScreen(now);assert(secondsLeft==i);}
 activity=now;beginTouch(550,25,now);releasePanel(550,120);assert(!secondsLeft&&page==MENUS&&nw==1);
 now+=25000;expireScreen(now);assert(secondsLeft==5);
 activity=now;beginTouch(200,155,now);releasePanel(200,120);
 assert(!secondsLeft&&page==REVIEW&&selected==0&&nw==1);
 now+=10000;expireScreen(now);assert(page==REVIEW&&prepSeconds==170&&!secondsLeft);
 now+=110000;expireScreen(now);assert(page==REVIEW&&prepSeconds==60);
 tapPanel(545,75,30);expireScreen(now);assert(page==REVIEW&&prepSeconds==180&&nw==1);
 now+=174999;expireScreen(now);assert(page==REVIEW&&!secondsLeft&&prepSeconds==6);
 now++;expireScreen(now);assert(secondsLeft==5);
 now+=4999;expireScreen(now);assert(secondsLeft==1);
 activity=now;beginTouch(546,22,now);releasePanel(546,130);expireScreen(now);
 assert(page==REVIEW&&prepSeconds==180&&nw==1);
 tapPanel(369,100,155);assert(page==POURS);
 now+=25000;expireScreen(now);assert(page==POURS&&secondsLeft==5);
 now+=5000;expireScreen(now);assert(page==REVIEW&&prepSeconds==180&&nw==1);
 now+=180000;expireScreen(now);assert(page==WELCOME&&nw==1);
 go(HOME);now+=5000;expireScreen(now);assert(secondsLeft==5);
 now+=5000;expireScreen(now);assert(page==WELCOME);
 go(HOME);tapPanel(560,60);assert(page==DRINK);now+=10000;expireScreen(now);assert(page==WELCOME);
 go(HOME);tapPanel(560,60);tapPanel(120,60);now+=30000;expireScreen(now);assert(page==WELCOME);
 qty=1;menu[0].ice=90;go(HOME);tapPanel(360,50);assert(!drinkCount(false)&&drinkCount(true)==1);
 assert(page==MENUS&&iced&&!mixed&&itemN==1);tapPanel(520,70);assert(page==REVIEW&&nw==1);
 now=0xfffffff0u;go(REVIEW);now+=179999;expireScreen(now);assert(page==REVIEW&&secondsLeft==1);
 now++;expireScreen(now);assert(page==WELCOME&&nw==1);menu[0].ice=0;
 puts("PASS: 10s roast/drink, 30s list and details, 180s preparation, extension, rollover, no implicit transmission");
 assert(!recent);
 for(int i=0;i<500;i++)rx(1);
 assert(nw==1&&!depth);arm();tapPanel(550,1000);assert(page==ARMED&&op[nw-1]==0x41);
 tapStart();assert(page==STARTING&&op[nw-1]==0x42);
 rx(0x22);rx(0x10);now+=30000;expireScreen(now);assert(page==BREWING&&!recent&&!secondsLeft);
 rx(0x24);assert(page==NOTICE&&linked()&&session&&recent==menu[0].key()&&nv.saved==recent);
 assert(strstr(noticeLine.c_str(),"드리퍼")&&strstr(noticeLine.c_str(),"받침대")&&strstr(noticeLine.c_str(),"다음 분"));
 now+=9100;expireScreen(now);assert(page==NOTICE);
 activity=now;now+=9999;expireScreen(now);assert(page==NOTICE);
 now++;expireScreen(now);assert(page==WELCOME&&session);
 int prevSend=nw;
 go(HOME);tapPanel(384,90,22);assert(page==REVIEW&&selected==0&&quickPick&&nw==prevSend);
 tapPanel(20,100);assert(page==HOME);
 menu[0].mask=1;tapPanel(380,90);assert(page==MENUS&&!itemN);
 tapPanel(320,60,134);assert(page==MENUS&&group==3&&itemN==1);
 tapPanel(230,90);assert(page==REVIEW&&nw==prevSend);
 physical=false;tickLink();assert(page==REVIEW&&!session&&!connected&&nw==prevSend);
 tapPanel(500,50);assert(page==UNPAIR&&pairFromReview&&nw==prevSend);
 tapPanel(540,3100);assert(page==UNPAIR&&!neverPaired&&nw==prevSend&&!known.isEmpty());
 elapse(3000);beginTouch(546,80,now);foundPeer(mac);assert(session&&page==REVIEW&&nw==prevSend+1);
 releasePanel(546,90);assert(page==REVIEW&&nw==prevSend+1);
 tapPanel(510,100);assert(page==LOADING);tapPanel(12,60);assert(page==REVIEW);
 assert(nw==prevSend+1);menu[0].mask=7;go(WELCOME);
 puts("PASS: detail, quick pick, empty filter, link loss, no transmit on reconnect, cancel to review");
 rx(1);arm();int beforeCancel=nw;now=activity+24999;expireScreen(now);assert(!secondsLeft&&page==ARMED);
 now++;expireScreen(now);assert(secondsLeft==5);
 touchAt(535,23,1500);assert(page==ARMED&&!secondsLeft&&nw==beforeCancel);
 now=activity+25000;expireScreen(now);touchAt(581,51,500,1650);
 assert(page==ARMED&&!secondsLeft&&nw==beforeCancel);
 now=activity+25000;expireScreen(now);assert(secondsLeft==5);
 now+=5000;expireScreen(now);assert(page==STOPPING&&op[nw-1]==0x47&&nw==beforeCancel+1);
 now+=4000;expireScreen(now);assert(page==STOPPING&&nw==beforeCancel+1);
 rx(1);assert(page==WELCOME&&session);
 rx(1);arm();tapPanel(22,200);assert(page==STOPPING&&op[nw-1]==0x47);rx(1);
 assert(page==NOTICE&&linked()&&session);
 menu[0].featured=true;go(HOME);tapPanel(310,60,22);assert(page==REVIEW&&quickPick&&selected==0);
 menu[0].featured=false;rx(36);selectCoffee();elapse(600);assert(op[nw-1]==0x56);
 int queried=nw;elapse(8600);assert(page==NOTICE&&nw==queried);
 rx(1);selectCoffee();elapse(600);elapse(8600);assert(page==NOTICE&&op[nw-1]==0x56);
 rx(1);selectCoffee();elapse(600);rx(1);elapse(2000);elapse(400);elapse(400);elapse(7000);
 expireScreen(now);assert(page==LOADING&&!secondsLeft);
 rx(31);assert(page==ARMED&&activity==now);now+=24999;expireScreen(now);assert(!secondsLeft);
 now++;expireScreen(now);assert(secondsLeft==5);tapStart();
 assert(page==STARTING&&op[nw-1]==0x42);
 rx(16);tapPanel(554,90);assert(page==STOPPING&&op[nw-1]==0x9b);
 elapse(5001);assert(page==VERIFY);elapse(20000);expireScreen(now);
 assert(page==VERIFY&&op[nw-1]==0x56);tapPanel(530,50);assert(page==VERIFY);rx(1);assert(page==NOTICE);
 for(int code=0;code<4;code++){
   rx(1);arm();tapStart();int started=nw;
   if(code)rx(code==1?30:code==2?12:15);
   elapse(8100);expireScreen(now);assert(page==VERIFY);
   for(int j=started;j<nw;j++)assert(op[j]==0x56);
   rx(1);assert(page==NOTICE);
 }
 puts("PASS: featured, fresh idle only, load timer, tap, active stop, sticky alerts, errors without restart");
 // Reproduce the missing 0x57 on an already idle Studio. Exercise the
 // actual BLE frame decoder AND the preparation state machine together.
 rx(0x41);reportedMode=ModeAuto;modeReportedAt=now;
 int probeStart=nw;selectCoffee();elapse(600);
 assert(nw==probeStart+1&&op[probeStart]==0x56);
 homeResponse();elapse(2000);
 assert(page==LOADING&&borrowedAuto&&modeStep==ModeEntering&&op[nw-1]==0xf7);
 elapse(2000);assert(op[nw-1]==0x56);homeResponse(1);elapse(2000);
 assert(op[nw-1]==0xa6&&phase==3);
 elapse(400);elapse(400);rx(31);
 assert(page==ARMED&&nw==probeStart+6&&op[nw-1]==0x41);
 homeResponse(1);assert(page==ARMED&&nw==probeStart+6);
 tapPanel(22,90);rx(1);elapse(800);rx(0x41);assert(!borrowedAuto);
 puts("PASS: captured 28-byte 8022 alone confirms Auto home, Pro reply permits one load, no automatic start");

 // Do not use a stale, malformed or ambiguous reply. If the link has
 // gone quiet only one 8100 and a fresh 8022 are allowed before timeout.
 for(int bad=0;bad<3;bad++){
   rx(1);homeResponse(1);selectCoffee();int first=nw;elapse(600);
   if(bad==1)homeResponse(1,true);
   if(bad==2)homeResponse(0x24);
   elapse(2000);assert(op[nw-1]==0xa4);
   elapse(2000);assert(op[nw-1]==0x56);
   elapse(2100);elapse(2100);
   assert(page==NOTICE&&nw==first+3);
 }
 rx(1);selectCoffee();elapse(600);elapse(2000);assert(op[nw-1]==0xa4);
 rx(0x1d);elapse(2000);assert(op[nw-1]==0x56&&page==LOADING);
 homeResponse(1);elapse(2000);assert(op[nw-1]==0xa6);tapPanel(12,60);
 rx(1);selectCoffee();elapse(600);elapse(1850);homeResponse(1);
 int stillWaiting=nw;elapse(799);assert(nw==stillWaiting);
 rx(0x22);homeResponse(1);assert(page==MACHINE_BUSY&&nw==stillWaiting);rx(1);
 selectCoffee();elapse(600);homeResponse(1);rx(12);
 assert(page==NOTICE&&op[nw-1]==0x56);
 rx(1);selectCoffee();elapse(600);homeResponse(1);tapPanel(12,60);
 stillWaiting=nw;elapse(4000);assert(nw==stillWaiting&&page==REVIEW);
 puts("PASS: stale, damaged, complete, busy, fault, cancelled responses blocked; silent session refreshed once");
 {
   for(int fault:{12,15}){
     for(int stage=1;stage<=5;stage++){
       rx(1);selectCoffee();
       if(stage>=2)elapse(600);
       if(stage>=3){rx(1);elapse(2000);}
       if(stage>=4)elapse(400);
       if(stage>=5)elapse(400);
       assert(phase==stage);int count=nw;
       enqueue(fault);enqueue(1);tickLink();elapse(3000);
       assert(nw==count&&page==NOTICE&&!completed());
     }
   }
   for(int split=1;split<16;split++){
     rx(1);selectCoffee();elapse(600);int count=nw;
     enqueue(0x1d,split);enqueue(1,16-split);tickLink();
     elapse(1999);assert(page==LOADING&&nw==count);
     elapse(1);assert(nw==count+1&&op[count]==0xa6);tapPanel(22,90);
   }
   rx(1);selectCoffee();elapse(600);rx(0x1d);homeResponse(1);
   int count=nw;elapse(2000);assert(page==LOADING&&nw==count);
   rx(1);assert(nw==count+1&&op[count]==0xa6);tapPanel(22,90);
   rx(1);selectCoffee();elapse(600);rx(0x1d);count=nw;elapse(8600);
   assert(page==NOTICE&&nw==count);
   rx(1);selectCoffee();elapse(600);enqueue(1);enqueue(0x22);enqueue(1);
   count=nw;elapse(2000);assert(page==WELCOME&&nw==count);
   puts("PASS: water and bean faults at all 5 phases, 15 fragment boundaries, transitional and contradictory status bursts");
   rx(1);arm();recent=nv.saved=0;tapStart();rx(0x24);
   assert(page==NOTICE&&!completed()&&!recent&&!nv.saved);
   rx(1);arm();count=nw;enqueue(12);tapStart();tickLink();
   assert(page==VERIFY&&nw==count);rx(1);
   arm();tapStart();enqueue(0x22);enqueue(0x1e);tickLink();
   count=nw;tapPanel(540,80);tapPanel(540,80);
   assert(page==STOPPING&&nw==count+1&&op[count]==0x9b);rx(1);
   arm();rx(0x7e);count=nw;tapPanel(550,1800);
   assert(page==VERIFY&&nw==count);rx(1);
   uint8_t b[]={0x58,2,7,0x4b,0x1f,16,0,0,0,0xc1,0,0,0,0,0,0};
   auto meter=[&](){auto crc=checksum(b,14);b[14]=crc;b[15]=crc>>8;auxRx.feed(b,16);};
   auto seq=meterSeq.load();meter();assert(meterSeq==seq);
   b[4]=0x9e;meter();assert(meterSeq==seq+1);
   puts("PASS: no false completion or stale start, delayed confirmation, single stop, unknown state and exact meter opcode");
   arm();count=nw;for(int j=0;j<49;++j)enqueue(31);
   assert(depth==48&&overrun);tapStart();tickLink();
   assert(page==VERIFY&&!session&&!depth&&!overrun&&nw==count);
   elapse(20000);foundPeer(mac);rx(1);assert(nw==count+1&&op[count]==0xa4);
   puts("PASS: full 48-event queue and overflow disconnect without commit or replay");
   rx(1);selectCoffee();elapse(600);count=nw;
   homeResponse(1);homeResponse(0x24);elapse(2000);
   assert(nw==count+1&&op[count]==0xa4);tapPanel(22,90);
   rx(1);selectCoffee();elapse(600);count=nw;
   enqueue(1,8,1);elapse(2000);assert(page==NOTICE&&nw==count);
   // Exhaustive single-byte activity domain at the point of sending dose.
   int saved=nw;
   for(int code=0;code<256;++code){
     nw=0;rx(1);reportedMode=ModeUnknown;selectCoffee();elapse(600);
     enqueue(code);elapse(2000);
     assert(nw==1||(nw==2&&((code==1&&op[1]==0xa6)||(code==0x41&&op[1]==0xa4))));
     assert((phase==3)==(code==1));
     go(WELCOME);
   }
   nw=0;rx(1);arm();
   for(int held=0;held<=6001;++held){
     nw=0;go(ARMED);touchAt(363,127,500,held);
     assert(nw==int(held<=900)&&(!nw||(page==STARTING&&op[0]==0x42)));
   }
   for(int x=0;x<640;++x)for(int y=0;y<180;++y){
     nw=0;go(ARMED);touchAt(x,y,500,80);
     bool sent=nw&&op[0]==0x42;
     assert(nw<=1&&sent==startInside(x,y));
     if(sent)assert(x>=96&&x<=630&&y>=82&&y<=171);
     else assert(!nw||(x<83&&op[0]==0x47));
   }
   nw=0;go(ARMED);touchAt(363,127,40);assert(!nw);
   touchAt(360,90,500,125,-12);assert(!nw);
   now+=500;beginTouch(143,127,now);dragPanel(585,127);dragPanel(143,127);
   firstX=-1;releasePanel(143,250);assert(!nw);
   now+=500;beginTouch(363,127,now);dragPanel(370,132);
   assert(startTap&&!nw);physical=false;firstX=-1;releasePanel(363,100);physical=true;assert(!nw);
   go(ARMED);now+=500;beginTouch(363,127,now);dragPanel(373,129);enqueue(12);
   firstX=-1;releasePanel(363,100);tickLink();assert(!nw&&page==VERIFY);rx(1);
   arm();nw=0;touchAt(550,127,500,110,6);assert(page==STARTING&&nw==1&&op[0]==0x42);
   touchAt(550,127,80,90);assert(page==STARTING&&nw==1);
   puts("PASS: one tap on release, no swipe, edge escape, lost link, queued fault or duplicate action");
   elapse(1500);rx(0x1e);elapse(2000);
   assert(!pourStarted&&brewElapsed(now)==0);
   rx(0x22);water=87;meterSeq++;elapse(28000);rx(0x22);elapse(5000);
   assert(page==BREWING&&!pourStarted&&!brewElapsed(now));
   rx(0x10);assert(pourStarted&&brewAt==now&&!brewElapsed(now));
   elapse(9000);rx(0x23);elapse(21000);rx(0x10);
   assert(brewElapsed(now)==30000);
   rx(0x24);assert(completed());
   for(int pouring:{0x10,0x23,0x3b}){
     rx(1);arm();assert(!pourStarted&&!brewElapsed(now));tapStart();
     rx(pouring);assert(pourStarted&&!brewElapsed(now));elapse(3000);rx(pouring);
     assert(brewElapsed(now)==3000);rx(0x24);
   }
   rx(1);arm();now=0xfffffff0u;rx(0x10);elapse(2020);assert(brewElapsed(now)==2020);
   rx(0x24);rx(1);arm();now=0;rx(0x23);elapse(1500);rx(0x3b);assert(brewElapsed(now)==1500);
   rx(0x24);
   puts("PASS: zero during confirm and 33s grind, first pour only, bloom wait, repeated events, no grinder phase, new cup and clock wrap");
   nw=saved;go(WELCOME);rx(1);
   puts("PASS: conflicting home, wide status, 256 activity codes, 6002 hold times and 115200 single-contact positions");
 }
 auto startAuto=[&](){
   rx(0x41);reportedMode=ModeAuto;modeReportedAt=now;
   int i=nw;selectCoffee();elapse(600);rx(0x41);elapse(2000);
   assert(nw==i+2&&op[i]==0x56&&op[i+1]==0xf7&&!toAuto[i+1]&&borrowedAuto);
   assert(page==LOADING&&modeStep==ModeEntering&&phase==2);
 };
 auto armAuto=[&](){
   startAuto();int i=nw;
   rx(1);elapse(1999);assert(nw==i);elapse(1);elapse(400);elapse(400);
   assert(nw==i+3&&op[i]==0xa6&&op[i+1]==0xa8&&op[i+2]==0x41);
   rx(0x1f);assert(page==ARMED);
 };
 auto verifyAuto=[&](){
   int i=nw;elapse(800);assert(nw==i+1&&toAuto[i]&&modeStep==ModeReturning);
   rx(0x41);assert(!borrowedAuto&&modeStep==ModeNormal);
   elapse(5000);assert(nw==i+1);
 };
 armAuto();tapStart();rx(0x22);rx(0x10);rx(0x24);
 assert(completed()&&modeStep==ModeFinishing);verifyAuto();assert(completed());
 armAuto();tapPanel(22,90);assert(page==STOPPING);
 int stopped=nw;elapse(1000);assert(nw==stopped);rx(1);verifyAuto();
 armAuto();now+=30000;expireScreen(now);assert(page==STOPPING);rx(1);
 assert(page==WELCOME);verifyAuto();
 startAuto();tapPanel(12,90);assert(page==REVIEW);rx(1);verifyAuto();
 startAuto();rx(0x41);int beforeTimeout=nw;elapse(2100);elapse(6100);
 assert(page==NOTICE&&nw==beforeTimeout+1&&op[beforeTimeout]==0x56);
 rx(1);verifyAuto();
 rx(0x41);reportedMode=ModeUnknown;selectCoffee();elapse(600);rx(0x41);elapse(2000);
 assert(op[nw-1]==0xa4&&modeStep==ModeChecking);int waiting=nw;
 reportedMode=ModePro;modeReportedAt=now;elapse(4600);
 assert(page==NOTICE&&!borrowedAuto&&nw==waiting);
 rx(0x41);reportedMode=ModeAuto;modeReportedAt=now-11000;
 selectCoffee();elapse(600);rx(0x41);elapse(2000);assert(op[nw-1]==0xa4);
 reportedMode=ModeAuto;modeReportedAt=now;elapse(2000);assert(op[nw-1]==0xf7&&borrowedAuto);
 rx(3);assert(page==MACHINE_BUSY&&!borrowedAuto);waiting=nw;elapse(6000);rx(1);assert(nw==waiting);
 armAuto();tapPanel(22,90);rx(1);elapse(800);waiting=nw;elapse(2000);
 assert(nw==waiting+1&&op[waiting]==0xa4);
 reportedMode=ModeAuto;modeReportedAt=now;elapse(100);
 assert(!borrowedAuto&&page==NOTICE&&nw==waiting+1);
 armAuto();tapPanel(22,90);rx(1);elapse(800);waiting=nw;elapse(6600);
 assert(!borrowedAuto&&page==NOTICE&&nw==waiting);
 startAuto();physical=false;tickLink();assert(!borrowedAuto&&!session);
 waiting=nw;elapse(20000);foundPeer(mac);rx(1);elapse(10000);
 assert(nw==waiting+1&&op[waiting]==0xa4&&!borrowedAuto);
 puts("PASS: Auto to Pro after confirmed Auto, completion, back, stop, timeout, stale info, occupied machine, missing restore and no switch on reconnect");
 for(int target=0;target<4;target++){
   rx(1);if(!target)go(WELCOME);
   if(target==1)selectCoffee();
   if(target>1)arm();
   if(target==3){tapStart();rx(0x10);assert(page==BREWING);}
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
