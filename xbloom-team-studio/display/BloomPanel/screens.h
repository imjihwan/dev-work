#pragma once
enum Page{WELCOME,HOME,MENUS,IDENTIFY,LOADING,ARMED,STARTING,BREWING,STOPPING,NOTICE,ADMIN,DRINK,SETTINGS,UNPAIR,REVIEW,POURS,VERIFY};
static Page page=WELCOME;
static int group=0,selected=0,offsetItem=0,items[24],itemN=0;
static uint32_t changed=0,activity=0,painted=0,lastTx=0,brewAt=0;
static int phase=0;static uint8_t stateCode=0;
static String notice,noticeLine,machine,known,linkHint;
static bool redraw=true,session=false,firstSearch=true;
static int firstX=-1;
static uint32_t downAt,ignoreUntil;
static bool invalidTap=false;

static int pageMotion=0,firstY=0,lastX=0,lastY=0;
static bool swiping=false;
static bool iced=false,mixed=false;
static uint64_t recent=0;
static int secondsLeft=0;
static bool returning=false;
static bool phoneMode=false,phoneReady=false,phoneConnected=false,phoneSaved=false;
static bool neverPaired=true;
static bool quickPick=false,pairFromReview=false,sendEnabledAtPress=false;
static int featuredIndex(){
 for(int i=0;i<qty;i++)if(menu[i].featured)return i;
 return -1;
}
static int recentIndex(){
 if(recent)for(int i=0;i<qty;i++)if(menu[i].key()==recent)return i;
 return -1;
}
static int drinkCount(bool cold){
 int count=0;
 for(int i=0;i<qty;i++)if((menu[i].mask&(group==3?7:1<<group))&&bool(menu[i].ice)==cold)count++;
 return count;
}
static const uint32_t bg=0x080c10,card=0x191d21,mint=0x9ddfc1,dim=0xc1c3c6,cream=0xfff8ec,
 gold=0xf4c48a,red=0xffa69c,blue=0xaddbfb,lineColor=0x383c40;
extern const unsigned char artwork[];
static const char* groups[]={"라이트","미디엄","다크","전체"};
static void baseArt(int index){memcpy(pixels,artwork+230400*index,230400);}
static void crop(int n,int sx,int sy,int w,int h,int x,int y){
 for(int j=0;j<w;j++)
   memcpy(pixels+(639-x-j)*180+y,artwork+230400*n+2*((639-sx-j)*180+sy),2*h);
}
static void iconAt(int sx,int sy,int x,int y,int r=19){
 crop(3,sx-r,sy-r,2*r,2*r,x-r,y-r);
}
static void statusBadge(){
 const char *s=session?"연결됨":connected?"등록 필요":(neverPaired||firstSearch)?"머신 찾는 중":"재연결 중";
 int w=textWidth(s,18);
 box(609-w,19,7,7,session?mint:gold,4);leftText(624-w,22,s,18,session?mint:gold);
}
static void nav(const char* back){
 iconAt(497,22,24,23,12);leftText(43,22,back,20,gold,60);
 box(100,14,1,18,lineColor);
}
static void tile(int x,int y,int w,int h,uint32_t fill=card,uint32_t edge=lineColor,int r=15){
 box(x,y,w,h,edge,r);box(x+1,y+1,w-2,h-2,fill,r-1);
}
static void side(int x,int w,const String &s,uint32_t fill=card){
 tile(x,10,w,160,fill,fill==card?lineColor:fill);
 label(x+w/2,90,s,23,fill==gold?0x241a11:cream,w-14);
}
static void rule(int x,int y,int w,uint32_t col=lineColor){box(x,y,w,1,col);}
static void arrow(int x,int y,int dir,uint32_t color){
 for(int j=-7;j<=7;j++)box(x+dir*(3-abs(j)),y+j,3,2,color,1);
}
static void progress(int x,int y,int width,int elapsed,int duration,uint32_t track,uint32_t col){
 box(x,y,width,5,track,2);int n=width*min(elapsed,duration)/duration;
 if(n>0)box(x,y,n,5,col,2);
}
static String grinding(const Recipe& a){return a.grind?String("분쇄 ")+a.grind:String("외부 분쇄");}
static String temperature(int t){return t==20?String("RT"):t==98?String("BP"):String(t)+"도";}
static String temps(const Recipe& r){
 int lo=100,hi=0;
 for(int i=0;i<r.count;i++){lo=min(lo,int(r.p[i].temp));hi=max(hi,int(r.p[i].temp));}
 if(lo==hi)return temperature(lo);
 if(lo==20||hi==98)return temperature(lo)+"-"+temperature(hi);
 String span(lo);if(lo!=hi)span=span+"-"+hi;
 return span+"도";
}
// Measure UTF-8 at glyph boundaries. Show the full name in the pour details header.
struct RecipeTitle {
 char text[128];
 int offset[41]={},advance[41]={},n=0;
 explicit RecipeTitle(const Recipe& r){
   strcpy(text,r.name);
   const char* p=text;
   while(*p&&n<40){
     int i=letter(p);if(i<0)break;
     advance[n+1]=advance[n]+stepOf(i);offset[++n]=int(p-text);
   }
 }
 int span(int l,int r)const{return advance[r]-advance[l];}
 void draw(int x,int cy,int w,int maxSize,bool two=true,bool full=false)const{
   const int units=32*w;
   int one=units/max(1,advance[n]);
   if(one>=min(22,maxSize)||(!two&&one>=18)){
     leftText(x,cy,text,maxSize,cream,w);return;
   }
   char first[128]={},second[128]={};
   if(two){
     int split=0,best=100000,other=0;
     // Prefer a word boundary when it leaves enough room on both lines.
     for(int i=1;i<n;i++){
       const char c=text[offset[i]];
       int j=i;while(j<n&&text[offset[j]]==' ')j++;
       if(j==n||text[offset[i-1]]==' ')continue;
       int m=max(advance[i],span(j,n));
       if(m*18>units&&!full)continue;
       int cost=m+(c==' '?0:90);
       if(cost<best){split=i;other=j;best=cost;}
     }
     if(split){
       memcpy(first,text,offset[split]);strcpy(second,text+offset[other]);
     }else{
       int end=0;while(end<n&&advance[end+1]*18<=units)end++;
       memcpy(first,text,offset[end]);
       int j=n;while(j>end&&(span(j-1,n)+widthText("..."))*18<=units)j--;
       snprintf(second,sizeof second,"...%s",text+offset[j]);
     }
     int size=min(20,units/max(1,max(widthText(first),widthText(second))));
     leftText(x,cy-11,first,size,cream,w);leftText(x,cy+10,second,size,cream,w);
   }else{
     int a=0,b=n,room=units/18-widthText("...");
     while(a<b&&span(b-1,n)<room*2/5)b--;
     while(a<b&&advance[a+1]+span(b,n)<=room)a++;
     snprintf(first,sizeof first,"%.*s...%s",offset[a],text,text+offset[b]);
     leftText(x,cy,first,18,cream,w);
   }
 }
};

static void headerHome(){
 baseArt(1);int last=recentIndex();
 if(featuredIndex()>=0){
   box(98,0,155,44,bg);
   tile(104,4,143,37,0x35291e,0x805e39,12);
   label(166,22,"오늘의 추천",19,gold);arrow(229,22,1,gold);
 }
 if(last>=0){
   Recipe& a=menu[last];
   tile(254,4,376,37,0x24201b,0x46392c,12);
   leftText(269,22,"최근",17,gold);
   leftText(316,22,a.ice?"ICE":"HOT",17,a.ice?blue:gold);
   RecipeTitle(a).draw(363,22,227,20,false);arrow(609,22,1,gold);
 }else statusBadge();

}
static void menuContent(){
 int n=min(2,itemN-offsetItem);bool paged=itemN>2;
 if(n==2&&paged)baseArt(2);else box(0,0,640,180,bg);
 nav(mixed?"음료":"배전");leftText(118,22,groups[group],20,cream);
 if(n)leftText(193,22,iced?"ICE":"HOT",19,iced?blue:gold);
 statusBadge();
 if(!itemN){
   label(320,85,"아직 등록된 레시피가 없어요",24,cream);
   tile(172,115,296,55,0x27231d,0x5b4932);
   label(320,142,"모든 배전에서 찾기",21,gold);return;
 }
 if(paged){
   int pages=(itemN+1)/2;
   label(320,22,String(offsetItem/2+1)+" / "+pages,20,dim);
   crop(3,365,0,54,106,7,56);crop(3,421,0,54,106,579,56);
 }
 for(int i=0;i<n;i++){
   Recipe& a=menu[items[offsetItem+i]];
   bool last=recent&&a.key()==recent;
   int x=paged?70+254*i:10+314*i;
   int w=(paged?246:306);if(n==1)w=2*w+8;
   if(n==1||!paged){
     // Expand the same card background for single-page lists.
     crop(2,70,47,122,128,x,47);
     for(int k=122;k<w-124;k++)crop(2,142,47,1,128,x+k,47);
     crop(2,192,47,124,128,x+w-124,47);
     // Clear the original icon strip when stretching it.
     for(int k=12;k<w-12;k++)crop(2,132,105,1,32,x+k,105);
   }
   if(n==1){
     int mid=x+w/2;
     box(mid,65,1,89,lineColor);
     RecipeTitle(a).draw(x+24,73,w/2-43,28);
     if(*a.taste)leftText(x+24,134,a.taste,20,mint,w/2-36);
     else leftText(x+24,134,String(a.featured?"추천   ":last?"최근   ":"")+a.count+"회 주입",20,last?gold:dim);
     leftText(mid+20,76,String("원두 ")+a.dose+" g    물 "+a.total()+" ml",22,cream,w/2-33);
     leftText(mid+20,131,a.ice?String("얼음 ")+int(a.ice)+" g    "+temps(a):grinding(a)+"    "+temps(a),20,a.ice?blue:dim,w/2-33);
     continue;
   }
   int pad=paged?16:20;
   int available=w-2*pad;
   RecipeTitle title(a);bool badge=(last||a.featured)&&textWidth(title.text,22)<available-53;
   title.draw(x+pad,73,available-(badge?53:0),27);
   if(badge){
     tile(x+w-pad-43,60,45,26,0x3c3023,0x614a30,8);
     label(x+w-pad-21,73,a.featured?"추천":"최근",17,gold);
   }else if(last)box(x+1,62,4,23,gold,2);
   if(paged){
     leftText(x+44,119,String(a.dose)+" g",22,cream,62);
     leftText(x+137,119,String(a.total())+" ml",22,cream,94);
   }else{

     crop(2,85,108,21,24,x+pad,108);
     crop(2,179,108,21,24,x+149,108);
     leftText(x+pad+31,119,String(a.dose)+" g",22,cream);
     leftText(x+181,119,String(a.total())+" ml",22,cream);
   }
   if(*a.taste){leftText(x+pad,151,a.taste,19,mint,available);continue;}
   leftText(x+pad,151,a.ice?String("얼음 ")+int(a.ice)+" g":grinding(a),19,a.ice?blue:dim);
   leftText(x+(paged?108:w/2),151,temps(a),19,dim,w/2-8);
 }
}
static void recipeInfo(const Recipe& r){
 leftText(103,29,r.ice?"ICE":"HOT",20,r.ice?blue:gold);
 RecipeTitle(r).draw(157,28,271,26);
 leftText(103,75,String("원두  ")+r.dose+" g",25,cream,146);
 leftText(268,75,(r.bypass?String("물 ")+r.total()+" + "+r.bypass+" ml":String("물  ")+r.total()+" ml"),r.bypass?19:25,cream,162);
 leftText(104,106,grinding(r)+"   "+temps(r)+"   "+r.count+"회 주입",20,dim,324);
 if(page==REVIEW){
   if(*r.taste&&!r.ice)leftText(104,150,r.taste,18,mint,153);
   else leftText(104,150,r.ice?String("얼음 ")+int(r.ice)+" g":String("1 : ")+((r.total()*10+r.dose-1)/r.dose/10)+"."+((r.total()*10+r.dose-1)/r.dose%10),19,r.ice?blue:dim,136);
   leftText(267,150,r.bypass?String("가수 ")+r.bypass+" ml":String("단계별 보기"),19,gold);arrow(418,150,1,gold);
 }else{
   String prep=r.grind?"필터와 컵 준비":"드리퍼에 분쇄 원두";
   if(r.ice)prep=prep+" / 컵에 얼음 "+int(r.ice)+" g";
   if(r.bypass)prep=prep+" / 자동 가수";
   label(266,151,prep,21,r.ice?blue:gold,328);
 }
}
static void reviewButton(){
 bool ready=session;
 uint32_t accent=ready?gold:dim;
 tile(458,8,174,164,ready?0x35291e:card,ready?0x936b44:lineColor,19);
 if(ready){
    arrow(545,45,1,gold);box(526,45,22,2,gold);
    label(545,87,"추출 준비",27,cream,153);
    label(545,128,"머신에 레시피 전송",17,accent,152);
 }else{
    label(545,53,connected?"머신 발견":"머신 연결",20,dim);
    label(545,93,connected?"등록하기":"대기 중",25,connected?gold:cream);
    label(545,132,connected?"주소 확인":"전원과 앱 확인",17,dim);
 }
}
static void pourDetails(const Recipe& r){
 nav("뒤로");RecipeTitle(r).draw(116,23,406,21,true,true);
 label(574,13,grinding(r),16,dim,98);label(574,33,r.bypass?String("가수 ")+temperature(r.bypassTemp==96?98:r.bypassTemp):r.grind?String(r.rpm)+" RPM":String("OFF"),16,dim,98);
 rule(12,45,616);
 const char *rows[]={"주입 순서","물 ml","온도","대기 초"};
 int w=523/r.count;
 for(int i=0;i<4;i++)leftText(16,64+32*i,rows[i],18,dim,88);
 for(int j=0;j<r.count;j++){
   auto a=r.p[j];int x=106+w*j;
   box(x,57,1,108,lineColor);
   label(x+w/2,64,String(j+1)+"회",18,gold);
   label(x+w/2,96,String(a.ml),23,cream);
   label(x+w/2,128,temperature(a.temp),19,cream);
   label(x+w/2,160,String(a.wait),19,dim);
 }
}
static void dial(int percent){
 int cx=92,cy=90;
 const float tau=6.283185307f;
 float fraction=percent<0?0.f:percent*.01f;
 uint16_t ring=rgb(0x313539),hot=rgb(menu[selected].ice?blue:gold);
 for(int i=-73;i<=73;i++)for(int j=-73;j<=73;j++){
   int d=i*i+j*j;if(d>73*73||d<64*64)continue;
   float r=sqrtf(d),a=atan2f(float(i),float(-j));if(a<0)a+=tau;
   float edge=min(1.f,min(r-64,73-r));
   blend(cx+i,cy+j,a<tau*fraction?hot:ring,int(255*edge));
 }
 label(cx,78,percent<0?String("--"):String(percent)+"%",38,cream,111);
 label(cx,116,"물 주입량",17,dim);
}
static void countdown(){
 box(0,0,640,46,0x182127);
 box(19,7,31,31,0xf4c48a,15);label(34,22,String(secondsLeft),22,0x271d16);
 leftText(64,22,"초 후 대기 화면으로 이동",20,cream);
 label(541,22,"터치하면 계속",19,gold);
 box(0,43,640,3,0x3d4243);box(0,43,128*secondsLeft,3,gold);
}
static void highlightPress(){
 if(firstX<0||invalidTap||swiping||secondsLeft)return;
 int x=firstX,y=firstY,left=-1,right=0;
 if(page==HOME&&y>=46){left=x/160*160;right=left+160;}
 if(page==DRINK&&y>=46){left=x<320?8:325;right=left+306;}
 if(page==SETTINGS&&y>=47){left=x<215?10:x<425?220:430;right=left+200;}
 if(page==MENUS&&y>=46&&itemN){
   int l=itemN>2?70:10;
   if(x>=l&&x<640-l){
     bool two=itemN-offsetItem>=2;
     left=two&&x>=324?324:l;right=two&&x<324?316:640-l;
   }
 }
 if(page==REVIEW&&x>=453&&(session||connected)){
   for(int u=467;u<624;u++)for(int v=21;v<159;v++)blend(u,v,rgb(0xffebca),18);
 }
 if(left>=0){
   for(int u=left+5;u<right-5;u++)for(int v=51;v<=170;v++)blend(u,v,rgb(0xffecd0),19);
   box(left+22,171,right-left-44,3,gold,1);
 }
}

static void slideCards(int dir){
#ifdef ARDUINO
 // Only the central band moves. The page title and navigation stay fixed.
 static uint16_t* next=nullptr;
 if(!priorFrame)return;
 if(!next)next=(uint16_t*)ps_malloc(230400);
 if(!next)return;
 memcpy(next,pixels,230400);
 const int steps[]={122,333,471};
 for(int d:steps){
    for(int x=68;x<572;x++){
      int u=x+dir*d;
      bool old=u>=68&&u<572;
      if(!old)u-=dir*504;
      memcpy(pixels+(639-x)*180+45,(old?priorFrame:next)+(639-u)*180+45,134*2);
    }
    flushLCD();
 }
 memcpy(pixels,next,230400);
#endif
}
#include "idle.h"
static uint32_t lastFrameMs=0;
static void showScreen(){
 Recipe& r=menu[selected];redraw=false;painted=millis();
 int slide=page==MENUS?pageMotion:0;pageMotion=0;
#ifdef ARDUINO
 if(slide&&priorFrame)memcpy(priorFrame,pixels,230400);
#endif
 if(page!=WELCOME&&page!=HOME&&page!=MENUS&&page!=ARMED&&page!=LOADING)box(0,0,640,180,bg);
 switch(page){
 case WELCOME:baseArt(0);idleMotion(painted-changed);
   if(firstX>=0&&!invalidTap&&painted-downAt>450){
     box(205,115,230,54,0x17191b,10);
     int t=int(painted-downAt);
     label(320,134,t>=3000?"손을 떼면 관리 열기":"관리 설정  3초 누르기",19,gold,216);
     box(225,154,190,4,card);box(225,154,min(190,t*190/3000),4,gold);
   }else if(!session&&connected){
     box(223,114,194,38,0x17191b,12);label(320,132,"터치해서 머신 등록",19,gold,184);
   }
   break;
 case HOME:headerHome();break;
 case DRINK:
   baseArt(8);label(320,22,String(groups[group])+"   /   음료 선택",21,cream);statusBadge();
   for(int i=0;i<2;i++)leftText(169+i*316,132,String("레시피 ")+drinkCount(i!=0)+"개",20,cream,118);
   break;
 case MENUS:menuContent();if(slide)slideCards(slide);break;
 case POURS:pourDetails(r);break;
 case REVIEW:case LOADING:case ARMED:{
   baseArt(4);recipeInfo(r);
   if(page==REVIEW){
     box(0,0,82,180,bg);iconAt(497,22,40,74,13);label(40,113,"뒤로",19,dim);
     box(452,0,188,180,bg);reviewButton();
   }else if(page==LOADING){
     crop(3,0,0,186,180,454,0);
     for(int j=0;j<4;j++)box(480+j*34,151,27,4,j<phase-1?gold:0x424549,2);
   }else{
     int t=firstX>=453&&!invalidTap?int(millis()-downAt):0;
     label(545,127,t>5500?"다시 누르세요":t>=1500?"손을 떼세요":"1.5초 누르기",20,0x382619);
     progress(479,149,132,t,1500,0xd59d62,0x35271d);
   }
   break;}
 case STARTING:case BREWING:case STOPPING:{
   baseArt(6);
   const char* s=page==STOPPING?"중지 확인 중":page==STARTING?"시작 확인 중":"추출 중";
   if(page==STOPPING){box(507,0,133,180,bg);label(571,90,"확인 중",20,dim);}
   else if(stateCode==0x1e)s="본체 확인 필요";
   else if(stateCode==0x22)s="분쇄 준비 중";
   else if(stateCode==0x0f)s="원두 확인 필요";
   else if(stateCode==0x0c)s="물 확인 필요";
   int g=water;dial(g<0?-1:min(100,(g*100)/r.total()));
   RecipeTitle(r).draw(193,34,294,25);
   unsigned long elapsed=(millis()-brewAt)/1000;
   char time[24];snprintf(time,sizeof time,"%02lu:%02lu",elapsed/60,elapsed%60);
   leftText(233,88,time,28,gold,90);
   leftText(332,88,s,24,cream,158);
   leftText(194,146,String("물 ")+(g<0?String("--"):String(g))+" g   /   목표 "+r.total()+" ml",21,dim,295);
   break;}
 case VERIFY:
   leftText(24,32,"머신 상태 확인 필요",19,red);
   leftText(24,82,notice,28,cream,446);
   leftText(24,135,noticeLine,20,gold,446);
   side(488,144,session?"다시 확인":"재연결 중");break;
 case NOTICE:
   if(!strcmp(notice.c_str(),"추출 완료")){
     baseArt(7);
     if(r.ice)crop(3,188,0,168,180,7,0);
   }else{
     leftText(28,78,notice,28,cream,442);leftText(28,128,noticeLine,21,dim,445);side(498,133,"처음으로");
   }
   break;
 case SETTINGS:baseArt(5);label(530,149,neverPaired?"등록 안내":"변경 / 해제",18,mint);statusBadge();break;
 case IDENTIFY:
   side(6,87,"취소");label(282,58,"머신 등록",24,cream);
   label(282,101,machine,26,gold,342);label(282,143,"우리 머신의 주소를 확인하세요",20,dim,345);
   side(473,158,"등록",gold);break;
 case UNPAIR:
   side(6,87,"뒤로");
   if(neverPaired){
     leftText(119,60,"머신 등록 방법",24,gold);
     leftText(119,102,"머신 전원을 켜고 앱 연결을 끊으세요",21,cream,500);
     leftText(119,141,"홈에 등록 안내가 뜨면 화면을 누르세요",21,cream,500);
   }else{
     label(278,58,"머신 등록 해제",24,cream);
     label(278,102,known,26,gold,340);
     label(278,143,"레시피는 유지됩니다",20,dim);
     int held=firstX>=463&&!invalidTap?int(millis()-downAt):0;
     tile(467,10,163,160,0x351e1e,0x763938);
     label(548,67,"등록 해제",24,red);
     label(548,111,held>=3000?"손을 떼세요":"3초 누르기",19,cream);
     progress(487,142,123,held,3000,0x603738,red);
   }break;
 case ADMIN:
   if(phoneMode&&!phoneReady){label(320,90,"휴대폰 연결 준비 중",25,blue);break;}
   iconAt(phoneMode?386:432,139,37,36,19);
   leftText(71,35,phoneMode?"휴대폰 관리":"패널 Wi-Fi",22,phoneMode?blue:gold);
   leftText(240,35,ssid,22,cream,248);
   rule(21,61,456);
   leftText(26,99,phoneMode?"연결 코드":"비밀번호",20,dim);
   if(phoneMode)for(int i=0;i<4;i++){
     int x=165+i*71;tile(x,70,60,58,0x1a2834,0x354a5c,10);
     label(x+30,99,pass.substring(i,i+1),35,cream);
   }
   else leftText(165,99,pass,24,cream,310);
   leftText(25,153,phoneMode?(phoneConnected?(phoneSaved?"저장 완료":"휴대폰 연결됨"):"앱에서 패널을 선택하세요"):"http://192.168.4.1",20,phoneMode&&phoneConnected?mint:dim,458);
   side(505,126,"종료");break;
 }
 highlightPress();
 if(secondsLeft)countdown();
 flushLCD();lastFrameMs=millis()-painted;
}
