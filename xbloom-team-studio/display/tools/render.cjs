// Run from preview/build. Render the firmware against a host RGB framebuffer.
const fs=require('fs')
const base='../../'
const read=f=>fs.readFileSync(base+f,'utf8')
const display=read('BloomPanel/display.h'),ui=read('BloomPanel/screens.h').replace('#include "idle.h"',read('BloomPanel/idle.h'))
const menu=JSON.parse(read('demo.json'))
const src=`
#include <math.h>
#include <initializer_list>
#include <assert.h>
#include <stdlib.h>
#include <stdio.h>
#include <stdint.h>
#include <string.h>
#include "../../BloomPanel/recipe.h"
#include "../../BloomPanel/typefaces.cpp"
#define min(a,b) ((a)<(b)?(a):(b))
#define max(a,b) ((a)>(b)?(a):(b))
struct String{
 char data[256]={};
 String(const char *p=""){snprintf(data,256,"%s",p);}
 String(int i){snprintf(data,256,"%d",i);}
 String operator+(const String &b)const{String s(data);strncat(s.data,b.data,255-strlen(s.data));return s;}
 unsigned length()const{return strlen(data);}
 const char* c_str()const{return data;}
 String substring(int i,int j){String s(data+i);s.data[j-i]=0;return s;}
};
extern const unsigned char glyph[];
static uint16_t pixels[115200],beforeFrame[115200];
static uint16_t *priorFrame=beforeFrame;
static const char* frame;
void flushLCD(){
 static bool first=true,clipStart=true;bool film=!strcmp(frame,"idle.raw");bool clip=!strcmp(frame,"count.raw");
 FILE *f=fopen(frame,(film&&!first)||(clip&&!clipStart)?"ab":"wb");if(film)first=false;if(clip)clipStart=false;
 for(int y=0;y<180;y++)for(int x=0;x<640;x++){
   uint16_t v=__builtin_bswap16(pixels[(639-x)*180+y]);
   fputc((v>>11)*255/31,f);fputc(((v>>5)&63)*255/63,f);fputc((v&31)*255/31,f);
 }
 fclose(f);
}
static Recipe menu[24]={${menu.map(r=>'{'+JSON.stringify(r.n)+','+[r.m,r.d,r.g,r.r,r.p.length].join(',')+',{'+r.p.map(p=>'{'+p.join(',')+'}').join(',')+'},'+(r.ice||0)+'}').join(',')}};
static int qty=3,water=96;
bool storageOK=true;
String ssid,pass;bool connected=true;
static uint32_t clockMs=92000;uint32_t millis(){return clockMs;}
void unlinkBLE(){}
${display.slice(display.indexOf("static int letter"),display.indexOf('#include "paint.h"'))}
${read("BloomPanel/paint.h")}
${ui}
void snap(Page pg,const char *file){page=pg;frame=file;showScreen();}
int main(){
 // Check only the snow layer. The steam, lights, and text are drawn separately.
 bool coverage[6]={};
 for(int frame=0;frame<250;frame++){
   memset(pixels,0,sizeof pixels);snow(frame*40);
   for(int x=0;x<640;x++)for(int y=0;y<180;y++)if(pixels[(639-x)*180+y]){
     assert(x>80 && y<111+x*.094f);
     assert(!(x>=90&&x<=177&&y>=75));
     assert(!(x>=240&&x<=399&&y>=36&&y<=77));
     assert(!(x>=263&&x<=377&&y>=87&&y<=109));
     assert(!(x>=256&&x<=383&&y>=123&&y<=140));
     if(y<32)coverage[(x-81)/94]=true;
   }
 }
 for(bool reached:coverage)assert(reached);
 puts("PASS: snowfall across the window, with clear type, cup and sill");

 // The icon perimeter and transparent interior must match the exact card colour.
 const uint32_t surface=0x202428;
 box(0,0,640,180,surface);
 blend(4,4,rgb(0xffdd00),-512);assert(pixels[(639-4)*180+4]==rgb(surface));
 beanMark(30,30);waterMark(100,30);
 for(int dx=-11;dx<=11;dx++)for(int dy=-11;dy<=11;dy++){
   if(abs(dx)==11||abs(dy)==11)assert(pixels[(639-30-dx)*180+30+dy]==rgb(surface));
   if(abs(dx)>=9||dy>=10||dy< -10)assert(pixels[(639-100-dx)*180+30+dy]==rgb(surface));
 }
 assert(pixels[(639-100)*180+30]==rgb(surface));
 assert(pixels[(639-30)*180+30]==rgb(gold));
 puts("PASS: negative alpha, bean and water transparency");
 session=true;neverPaired=false;changed=clockMs-1200;
 snap(HOME,"nav-start.rgb");itemN=1;items[0]=0;changed=clockMs-60;snap(MENUS,"slide.rgb");changed=clockMs-1200;
 snap(SETTINGS,"settings.rgb");phoneMode=true;phoneReady=true;ssid="NCAX-A123";pass="0427";snap(ADMIN,"phone.rgb");
 // Check the full loop, including the protected logo and instruction area.
 uint16_t start[640*180];
 bool skyMoved=false; bool steamMoved=false,lightsMoved=false,shine=false,pulse=false;
 for(int i=0;i<250;i++){
   changed=clockMs-40*i;snap(WELCOME,"idle.raw");
   if(!i)memcpy(start,pixels,sizeof start);
   for(int x=240;x<400;x++){
     skyMoved|=memcmp(pixels+x*180+6,start+x*180+6,19*sizeof(uint16_t))!=0;
     if(x>=263&&x<=377)assert(!memcmp(pixels+x*180+87,start+x*180+87,23*sizeof(uint16_t)));
     bool logoChanged=memcmp(pixels+x*180+36,start+x*180+36,42*sizeof(uint16_t))!=0;
     bool promptChanged=x>=256&&x<384&&memcmp(pixels+x*180+123,start+x*180+123,18*sizeof(uint16_t))!=0;
     if(i==125)assert(!logoChanged&&!promptChanged);
     shine|=logoChanged;pulse|=promptChanged;
   }
   steamMoved|=memcmp(start+454*180,pixels+454*180,110*180*sizeof(uint16_t))!=0;
   lightsMoved|=memcmp(start,pixels,105*180*sizeof(uint16_t))!=0;
 }
 changed=clockMs-2500;snap(WELCOME,"pulse-repeat.rgb");
 for(int x=256;x<384;x++)assert(!memcmp(start+x*180+123,pixels+x*180+123,18*sizeof(uint16_t)));
 changed=clockMs-10000;snap(WELCOME,"loop.rgb");
 assert(skyMoved&&shine&&pulse&&steamMoved&&lightsMoved&&!memcmp(start,pixels,sizeof start));
 puts("PASS: moving steam and winter scene, 5s logo and 2.5s prompt motion, stable group name, seamless 10 s repeat");
 changed=clockMs-1200; snap(HOME,"home.rgb");recent=menu[1].key();snap(HOME,"again.rgb");recent=0;
 // Compare at the peak of the caption pulse, so a disabled pulse fails too.
 snap(WELCOME,"welcome.rgb");memcpy(start,pixels,sizeof start);
 session=false;connected=false;firstSearch=false;
 snap(WELCOME,"lost.rgb");assert(!memcmp(start,pixels,sizeof start));
 snap(REVIEW,"offline.rgb");
 phase=2;modeStep=ModeChecking;snap(LOADING,"mode-check.rgb");
 modeStep=ModeEntering;snap(LOADING,"mode-pro.rgb");modeStep=ModeNormal;phase=0;
 neverPaired=true;scanSeen=14;scanMatches=0;linkHint="S3  xBloom 신호 없음";snap(UNPAIR,"scan-empty.rgb");
 scanStep=2;scanMatches=1;linkHint="C3  명령 전송 채널 확인 실패";snap(UNPAIR,"scan-channel.rgb");
 scanRssi=-66;lastConnectMs=5510;linkHint="C1-13  연결 시간 초과";snap(UNPAIR,"scan-timeout.rgb");
 scanRssi=0;lastConnectMs=0;
 scanStep=0;linkHint="";neverPaired=false;firstSearch=true;
 snap(WELCOME,"search.rgb");assert(!memcmp(start,pixels,sizeof start));
 candidateReady=true;neverPaired=true;
 snap(WELCOME,"pair.rgb");assert(!memcmp(start,pixels,sizeof start));
 candidateReady=false;connected=true;
 puts("PASS: identical standby while connected, searching, reconnecting and awaiting registration");
 neverPaired=false;session=true;firstX=320;firstY=60;downAt=clockMs-1600;snap(WELCOME,"hold.rgb");
 downAt=clockMs-3100;snap(WELCOME,"hold-done.rgb");firstX=581;firstY=28;snap(WELCOME,"corner.rgb");firstX=-1;
 selected=0;items[0]=0;itemN=1;group=0;iced=false;
 snap(MENUS,"one.rgb");snap(REVIEW,"ready.rgb");
 prepSeconds=74;snap(REVIEW,"timed.rgb");prepSeconds=5;secondsLeft=5;snap(REVIEW,"extend.rgb");
 snap(POURS,"detail-return.rgb");prepSeconds=180;secondsLeft=0;
 Recipe orig0=menu[0],orig1=menu[1];
 strcpy(menu[0].name,"정인성 4664 V2");menu[0].dose=18;menu[0].ice=60;menu[0].grind=53;menu[0].rpm=60;
 menu[0].p[0].ml=40;menu[0].p[1].ml=60;menu[0].p[2].ml=60;menu[0].p[3].ml=40;
 strcpy(menu[0].taste,"화사한 산미 / 단맛");menu[0].featured=true;
 strcpy(menu[1].name,"가나다라마바사아자차카타파하가나다라마바사아자차카타파하가나다라마바사아자차카타");menu[1].ice=300;
 items[1]=1;itemN=24;iced=true;recent=menu[1].key();snap(MENUS,"many.rgb");
 menu[1].bypass=100;snap(MENUS,"both.rgb");items[2]=1;itemN=3;offsetItem=2;snap(MENUS,"odd.rgb");offsetItem=0;
 strcpy(menu[1].name,"모모스 네오");menu[1].dose=16;menu[0].ice=menu[1].ice=0;menu[0].taste[0]=0;
 menu[0].p[0].ml=48;menu[0].p[3].ml=48;menu[0].bypass=70;menu[1].bypass=48;recent=0;iced=false;itemN=3;snap(MENUS,"two-hot.rgb");
 menu[0]=orig0;menu[1]=orig1;iced=false;
 menu[0].featured=true;strcpy(menu[0].taste,"화사한 산미 / 단맛");recent=menu[1].key();
 snap(HOME,"featured.rgb");items[0]=0;items[1]=1;itemN=2;snap(MENUS,"taste.rgb");
 Recipe saved=menu[0];menu[0].ice=100;menu[0].grind=0;menu[0].bypass=60;menu[0].bypassTemp=90;snap(ARMED,"prep.rgb");snap(REVIEW,"iced-review.rgb");snap(POURS,"iced-pours.rgb");
 menu[0]=saved;menu[0].featured=false;menu[0].taste[0]=0;recent=0;
 snap(ARMED,"short.rgb");
 firstX=363;firstY=127;startTap=true;snap(ARMED,"pressed.rgb");firstX=-1;startTap=false;
 secondsLeft=4;snap(ARMED,"cancel-timer.rgb");secondsLeft=0;
 menu[1].ice=100;snap(DRINK,"drink.rgb");menu[1].ice=0;
 notice="중지 확인 불가";noticeLine="즉시 본체에서 정지하세요";snap(VERIFY,"verify.rgb");
 mixed=false;
 for(group=0;group<4;group++){
   int g=group==3?7:1<<group;
   char file[32];snprintf(file,32,"d%d.rgb",g);snap(DRINK,file);
   for(int mode=0;mode<2;mode++){
     iced=mode;itemN=0;
     for(int k=0;k<qty;k++)if((menu[k].mask&g)&&bool(menu[k].ice)==iced)items[itemN++]=k;
     for(offsetItem=0;offsetItem<itemN;offsetItem+=2){
       for(int z=-1;z<2;++z){
         recent=z<0||offsetItem+z>=itemN?0:menu[items[offsetItem+z]].key();
         snprintf(file,32,"%c%d%s.rgb",iced?'i':'m',g+offsetItem/2,z<0?"":z==0?"L":"R");snap(MENUS,file);
         if(group==3&&!mode&&!offsetItem&&z==1){secondsLeft=5;snap(MENUS,"countdown.rgb");secondsLeft=0;}
       }
     }
   }
 }
 ${menu.map((r,i)=>`selected=${i};snap(REVIEW,"r${i}.rgb");snap(POURS,"p${i}.rgb");phase=3;snap(LOADING,"c${i}.rgb");snap(ARMED,"a${i}.rgb");firstX=363;firstY=127;startTap=true;snap(ARMED,"press${i}.rgb");firstX=-1;startTap=false;recent=menu[${i}].key();snap(HOME,"recent${i}.rgb");recent=0;
 pourStarted=false;stateCode=0x22;water=-1;ringShown=ringTarget=ringFrom=-1;snap(BREWING,"grind${i}.rgb");
 pourStarted=true;stateCode=0x10;
 for(int sec=0;sec<4;sec++){
   char filename[24];snprintf(filename,sizeof filename,"pour${i}-%d.rgb",sec);
   brewAt=clockMs-1000*sec;water=sec*3;snap(BREWING,filename);
 }
 brewAt=clockMs-34000;water=96;snap(BREWING,"b${i}.rgb");`).join('\n')}
 selected=0;water=24;snap(BREWING,"low.rgb");water=144;snap(BREWING,"next.rgb");clockMs+=120;snap(BREWING,"gauge.rgb");clockMs+=120;snap(BREWING,"gauge-end.rgb");
 notice="추출 완료";noticeLine="다음 분을 위해 필터 버리기, 드리퍼 씻기, 받침대 가루 털기를 부탁드려요";activity=millis();selected=0;snap(NOTICE,"end.rgb");
 secondsLeft=3;activity=clockMs-7300;snap(NOTICE,"end-timer.rgb");
 group=0;recent=menu[1].key();snap(HOME,"home-timer.rgb");recent=0;snap(HOME,"roast-timer.rgb");snap(DRINK,"drink-timer.rgb");
 snap(SETTINGS,"settings-timer.rgb");snap(IDENTIFY,"register-timer.rgb");snap(UNPAIR,"unlink-timer.rgb");
 group=3;itemN=3;items[0]=0;items[1]=1;offsetItem=0;iced=false;
 for(Page pg:{MENUS,REVIEW,ARMED,NOTICE}){
   activity=clockMs-idleLimit(pg)+5500;changed=activity;
   for(int f=0;f<110;f++){
     int ms=5500-50*f;secondsLeft=ms<=5000?(ms+999)/1000:0;prepSeconds=(ms+999)/1000;
     snap(pg,"count.raw");clockMs+=50;
   }
 }
 secondsLeft=0;prepSeconds=180;changed=activity=clockMs-1200;
 selected=0;
 machine=known="A1:B2:C3:D4:E5:F6";deviceName="XBLOOM ABC123";deviceLabel="xBloom Studio  /  C123";
 snap(IDENTIFY,"machine.rgb");snap(UNPAIR,"unpair.rgb");
 notice="xBloom Studio 연결됨";noticeLine="기기 번호 끝 네 자리  C123";snap(NOTICE,"machine-verified.rgb");
 neverPaired=true;firstSearch=true;scanStep=2;snap(UNPAIR,"help.rgb");scanStep=0;neverPaired=false;
 phoneMode=false;ssid="NCAX-1234";pass="AB123456";snap(ADMIN,"wifi.rgb");
 notice="머신 상태 확인";noticeLine="본체를 Pro 모드로 전환하세요";snap(NOTICE,"error.rgb");
 session=true;firstX=-1;stateCode=0x22;water=-1;pourStarted=false;brewAt=clockMs-34000;
 snap(BREWING,"grind46.rgb");stateCode=0x10;pourStarted=true;brewAt=clockMs-8000;water=24;snap(BREWING,"bloom46.rgb");
 brewAt=clockMs-34000;water=105;ringShown=-1;snap(BREWING,"pour46.rgb");checkingSignal=true;snap(BREWING,"quiet46.rgb");checkingSignal=false;
 snap(MACHINE_BUSY,"busy46.rgb");changed=clockMs-7300;snap(CLEAN,"clean46.rgb");
 notice="추출 완료";changed=clockMs-220;snap(NOTICE,"mark46.rgb");changed=clockMs-1150;snap(NOTICE,"end.rgb");
 group=0;itemN=0;offsetItem=0;snap(MENUS,"empty.rgb");itemN=1;items[0]=0;iced=false;snap(MENUS,"single.rgb");return 0;

}`
fs.writeFileSync('screens.cpp',src)
