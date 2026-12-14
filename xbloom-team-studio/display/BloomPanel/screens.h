#pragma once
enum Page{WELCOME,HOME,MENUS,IDENTIFY,LOADING,ARMED,STARTING,BREWING,STOPPING,NOTICE,ADMIN,DRINK,SETTINGS,UNPAIR,REVIEW,POURS,VERIFY,MACHINE_BUSY,CLEAN};
static Page page=WELCOME;
static int group=0,selected=0,offsetItem=0,items[24],itemN=0;
static uint32_t changed=0,activity=0,painted=0,lastTx=0,brewAt=0;
static int phase=0;static uint8_t stateCode=0;
enum ModeStep{ModeNormal,ModeChecking,ModeEntering,ModeFinishing,ModeReturning};
static ModeStep modeStep=ModeNormal;
static String notice,noticeLine,machine,known,linkHint;
static String deviceName,deviceLabel;
static bool registrationNotice=false;
static bool candidateReady=false;
static String pendingPeer;
static bool redraw=true,session=false,firstSearch=true;
static int scanSeen=0,scanMatches=0,scanStep=0;
static int scanRssi=0;
static uint32_t lastConnectMs=0;
static const char* scanLabel(){
 switch(scanStep){
   case 1:return "블루투스 준비 중";
   case 2:return "주변 기기 검색 중";
   case 3:return "머신 연결 중";
   case 4:return "통신 규격 확인 중";
   case 5:return "상태 알림 설정 중";
   case 6:return "머신 응답 확인 중";
   default:return "자동 재시도 대기";
 }
}
static int firstX=-1;
static uint32_t downAt,ignoreUntil;
static bool invalidTap=false,slidePassed=false;
static constexpr uint32_t logoHintMs=500,logoHoldMs=3000;
static bool onLogo(int x,int y){return x>=224&&x<416&&y>=26&&y<114;}

static int pageMotion=0,firstY=0,lastX=0,lastY=0;
static bool swiping=false;
static bool iced=false,mixed=false;
static uint64_t recent=0;
static int secondsLeft=0;
static bool occupied=false,checkingSignal=false,cleanContact=false;
static constexpr uint32_t cleanMs=30000;
// Only a contact beginning on the thumb can traverse the start track.
static bool slideOrigin(int x,int y){return x>=96&&x<=197&&y>=78&&y<=174;}
static bool slideReady(){return slidePassed&&!invalidTap&&lastX>=535;}
static bool completed(){return page==NOTICE&&!strcmp(notice.c_str(),"추출 완료");}
static int pourNumber(const Recipe& r,int g){
 if(g<=0||!r.count)return 0;
 int sum=0;
 for(int j=0;j<r.count;j++){sum+=r.p[j].ml;if(g<=sum)return j+1;}
 return r.count;
}
static int ringShown=-1,ringTarget=-1,ringFrom=-1;
static uint32_t ringAt=0;
// Only animate the arc between two reported readings. Never extrapolate water.
static int arcPercent(int target,uint32_t now){
 if(target<0||ringShown<0||target<ringShown){
   ringShown=ringTarget=ringFrom=target;ringAt=now;return target;
 }
 if(target!=ringTarget){ringFrom=ringShown;ringTarget=target;ringAt=now;}
 int t=min(uint32_t(240),now-ringAt);
 ringShown=ringFrom+(ringTarget-ringFrom)*t*(480-t)/57600;
 return ringShown;
}
static constexpr uint32_t prepLimit=180000;
static constexpr int prepButtonY=60;
static int prepSeconds=prepLimit/1000;
// Pages with an active machine operation rely on machine status, not a touch timer.
static uint32_t idleLimit(Page p){
 switch(p){
   case REVIEW:return prepLimit;
   case MENUS:case POURS:case ARMED:return 30000;
   case UNPAIR:case IDENTIFY:return 60000;
   case HOME:case DRINK:case NOTICE:case SETTINGS:return 10000;
   default:return 0;
 }
}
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
// Only the countdown is consumed. Uncovered controls keep their own actions.
static bool timerHit(int x,int y){
 if(page==NOTICE)return false;
 if(page==REVIEW||page==ARMED)return x>=442&&y<prepButtonY;
 if(y>=46)return false;
 if(page==IDENTIFY||page==UNPAIR)return x>=145&&x<415;
 if(page==HOME&&(featuredIndex()>=0||recentIndex()>=0))return x<244;
 return x>=370;
}
static const uint32_t bg=0x0b0d10,card=0x191c20,mint=0x99e2c2,dim=0xbec0bd,cream=0xfffaf2,
 gold=0xffc881,red=0xffa69c,blue=0xaddbfb,lineColor=0x393d41,ink=0x291b0e;
extern const unsigned char artwork[];
static const char* groups[]={"라이트","미디엄","다크","전체"};
static void baseArt(int index){memcpy(pixels,artwork+230400*index,230400);}
static void crop(int n,int sx,int sy,int w,int h,int x,int y){
 for(int j=0;j<w;j++)
   memcpy(pixels+(639-x-j)*180+y,artwork+230400*n+2*((639-sx-j)*180+sy),2*h);
}
static void iconAt(int sx,int sy,int x,int y,int r=19){
 crop(2,sx-r,sy-r,2*r,2*r,x-r,y-r);
}
static void statusBadge(){
 const char *s=session?"연결됨":candidateReady?"등록 필요":firstSearch?"머신 찾는 중":neverPaired?"미등록":"재연결 중";
 int w=textWidth(s,18);
 box(609-w,19,7,7,session?mint:gold,4);leftText(624-w,22,s,18,session?mint:gold);
}
// Antialiased strokes for the small control and ingredient icons.
static void stroke(int x,int y,int u,int v,uint32_t c,float radius=1.0f){
 float dx=u-x,dy=v-y,inv=1.f/(dx*dx+dy*dy+.0001f);
 uint16_t color=rgb(c);
 for(int a=min(x,u)-2;a<=max(x,u)+2;a++)for(int b=min(y,v)-2;b<=max(y,v)+2;b++){
   float t=((a-x)*dx+(b-y)*dy)*inv;t=t<0?0:t>1?1:t;
   float xx=a-x-dx*t,yy=b-y-dy*t;
   blend(a,b,color,int((radius+.5f-sqrtf(xx*xx+yy*yy))*255));
 }
}
static void arcIcon(int x,int y,int r,int width,uint32_t color,int pct=100){
 uint16_t c=rgb(color);
 for(int a=-r-width;a<=r+width;a++)for(int b=-r-width;b<=r+width;b++){
   float d=fabsf(sqrtf(float(a*a+b*b))-r);
   if(d>width*.5f+.5f)continue;
   if(pct<100){float angle=atan2f(float(a),float(-b));if(angle<0)angle+=6.2831853f;if(angle>pct*.062831853f)continue;}
   blend(x+a,y+b,c,int((width*.5f+.5f-d)*255));
 }
}
static void arrow(int x,int y,int dir,uint32_t color){
 stroke(x-dir*3,y-6,x+dir*3,y,color,1.1f);
 stroke(x+dir*3,y,x-dir*3,y+6,color,1.1f);
}
static void nav(const char* back){
 arrow(20,23,-1,gold);leftText(36,23,back,18,dim,58);
 box(94,14,1,18,lineColor);
}
static void tintTile(int x,int y,int w,int h,int r,uint32_t top,uint32_t bottom){
 for(int j=0;j<h;j++){
   int d=max(0,r-min(j,h-1-j));
   int inset=r-int(sqrtf(float(r*r-d*d))+.5f);
   uint32_t c=0;
   for(int shift=0;shift<=16;shift+=8){
     int a=(top>>shift)&255,b=(bottom>>shift)&255;
     c|=uint32_t(a+(b-a)*j/(h-1))<<shift;
   }
   // Diffuse RGB565 quantisation without a separate framebuffer.
   for(int i=inset;i<w-inset;i++){
     unsigned noise=((unsigned(i)*0x9e3779b9u^unsigned(j)*0x8da6b343u^unsigned(i*j)*0x3a81c6bbu)>>29);
     int r=min(255,int(c>>16)+int(noise));
     int g=min(255,int((c>>8)&255)+int(noise>>1));
     int b=min(255,int(c&255)+int(noise));
     dot(x+i,y+j,rgb((r<<16)|(g<<8)|b));
   }
 }
}
static void primary(int x,int y,int w,int h,bool pressed){
 int p=pressed?2:0;
 tintTile(x+p,y+p,w-2*p,h-2*p,15,pressed?0xe2a456:0xffda9e,pressed?0xfcc680:0xf6ba70);
}
static void beanMark(int x,int y){
 for(int i=-11;i<=11;i++)for(int j=-11;j<=11;j++){
   float a=(i*.819f+j*.574f)/6.6f,b=(j*.819f-i*.574f)/9.4f;
   float v=sqrtf(a*a+b*b);
   float border=fabsf(v-1.f)*7.6f,cut=v<1?fabsf(a+.47f*b*(1.f-b*b))*6.6f:10.f;
   blend(x+i,y+j,rgb(gold),int((1.37f-min(border,cut))*255));
 }
}
static void waterMark(int x,int y){
 for(int i=-9;i<=9;i++)for(int j=-11;j<=10;j++){
   float d=j>=-1?fabsf(sqrtf(float(i*i+(j-2)*(j-2)))-6.6f):fabsf(abs(i)-(j+10)*.66f)*.84f;
   if(j>=-10)blend(x+i,y+j,rgb(0xb7cede),int((1.32f-d)*255));
 }
}
static void cupMark(int x,int y){
 uint32_t c=dim;
 stroke(x-9,y-6,x+7,y-6,c);stroke(x-9,y-6,x-7,y+4,c);stroke(x-7,y+4,x-4,y+7,c);
 stroke(x-4,y+7,x+2,y+7,c);stroke(x+2,y+7,x+5,y+4,c);stroke(x+5,y+4,x+7,y-6,c);
 stroke(x+7,y-4,x+11,y-4,c);stroke(x+11,y-4,x+11,y+1,c);stroke(x+11,y+1,x+6,y+3,c);
 stroke(x-10,y+10,x+9,y+10,c,.7f);
}
static void badge(int x,int y,bool cold){
 box(x,y-13,52,26,cold?0x182d3c:0x362619,8);label(x+26,y,cold?"ICE":"HOT",16,cold?blue:gold,48,BoldFace);
}
static void tile(int x,int y,int w,int h,uint32_t fill=card,uint32_t edge=lineColor,int r=15){
 box(x,y,w,h,edge,r);box(x+1,y+1,w-2,h-2,fill,r-1);
}
static void side(int x,int w,const String &s,uint32_t fill=card){
 tile(x,10,w,160,fill,fill==card?lineColor:fill);
 label(x+w/2,90,s,23,fill==gold?0x241a11:cream,w-14);
}
static void rule(int x,int y,int w,uint32_t col=lineColor){box(x,y,w,1,col);}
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
     leftText(x,cy,text,maxSize,cream,w,BoldFace);return;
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
     leftText(x,cy-11,first,size,cream,w,BoldFace);leftText(x,cy+10,second,size,cream,w,BoldFace);
   }else{
     int a=0,b=n,room=units/18-widthText("...");
     while(a<b&&span(b-1,n)<room*2/5)b--;
     while(a<b&&advance[a+1]+span(b,n)<=room)a++;
     snprintf(first,sizeof first,"%.*s...%s",offset[a],text,text+offset[b]);
     leftText(x,cy,first,18,cream,w,BoldFace);
   }
 }
};

static void headerHome(){
 baseArt(1);
 box(0,0,640,45,bg);nav("처음");
 const int last=recentIndex(),pick=featuredIndex();
 leftText(115,22,pick<0&&last<0?"원두의 볶음 정도를 고르세요":"원두 선택",21,cream, pick<0&&last<0?340:126);
 if(pick>=0){
   tile(246,3,138,39,0x35291e,0x805e39,12);
   label(308,22,"오늘의 추천",19,gold);arrow(366,22,1,gold);
 }
 if(last>=0){
   Recipe& a=menu[last];
   int x=pick>=0?391:263;
   tile(x,3,632-x,39,0x192521,0x36554a,12);
   leftText(x+12,22,"최근",17,mint);
   leftText(x+56,22,a.ice?"ICE":"HOT",17,a.ice?blue:gold);
   RecipeTitle(a).draw(x+101,22,499-x,19,false);arrow(614,22,1,mint);
 }else statusBadge();
}
static void amounts(const Recipe &a,int x,int y){
 beanMark(x+8,y);leftText(x+24,y,String(a.dose)+" g",21,cream,66,SemiFace);
 waterMark(x+103,y);leftText(x+119,y,String(a.total())+" ml",21,cream,88,SemiFace);
}
static void menuContent(){
 int n=min(2,itemN-offsetItem);bool paged=itemN>2;
 box(0,0,640,180,bg);
 nav("뒤로");leftText(110,23,"레시피 선택",22,cream,120,BoldFace);
 if(secondsLeft&&paged)label(274,23,String(offsetItem/2+1)+" / "+((itemN+1)/2),17,dim,69,SemiFace);
 else leftText(246,23,groups[group],18,dim,60);
 if(n)badge(311,23,iced);
 if(!paged)statusBadge();
 if(!itemN){
   label(320,85,"아직 등록된 레시피가 없어요",24,cream);
   primary(172,115,296,55,firstX>=158&&firstX<482&&firstY>=110&&!invalidTap);
   label(320,142,"모든 배전에서 찾기",21,ink,270,SemiFace);return;
 }
 if(paged){
   label(467,23,"좌우로 밀기",16,dim);
   label(582,23,String(offsetItem/2+1)+" / "+((itemN+1)/2),19,cream,93,SemiFace);
   for(int side=0;side<2;side++){
     int x=side?608:32;
     bool down=firstY>=46&&firstX>=0&&!invalidTap&&!swiping&&(side?firstX>=572:firstX<68);
     tile(x-24,62,48,96,down?0x393b3f:0x1c1f23,lineColor,16);
     arrow(x,110,side?1:-1,cream);
   }
 }
 for(int i=0;i<n;i++){
   Recipe& a=menu[items[offsetItem+i]];
   bool last=recent&&a.key()==recent;
   int x=paged?70+254*i:10+314*i,w=paged?246:306;
   if(n==1)w=2*w+8;
   bool down=firstX>=x&&firstX<x+w&&firstY>=46&&!swiping&&!invalidTap;
   bool flagged=a.featured||last;
   // A solid RGB565 surface keeps small type and transparent icon edges clean.
   tile(x,48,w,126,down?0x383430:0x202428,down?gold:flagged?0x88623d:0x404448,16);
   String extra=a.ice?String("얼음 ")+int(a.ice)+" g":String("");
   if(a.bypass)extra=extra+(a.ice?"  ":"")+"가수 "+a.bypass+" ml";
   if(n==1){
     int bx=x+w-162;
     RecipeTitle(a).draw(x+20,76,w-198,26);
     amounts(a,x+20,112);
     bool stacked=paged&&a.ice&&a.bypass;
     if(stacked){
       leftText(x+226,112,String("얼음 ")+int(a.ice)+" g",18,blue,102);
       leftText(x+226,148,String("가수 ")+int(a.bypass)+" ml",18,gold,102);
     }else leftText(x+226,112,extra,18,a.ice?blue:gold,w-398);
     String note=*a.taste?String(a.taste):grinding(a)+"    "+temps(a)+"    "+a.count+"회 주입";
     leftText(x+20,148,String(a.featured?"추천    ":last?"최근    ":"")+note,18,*a.taste?mint:dim,stacked?200:w-199);
     primary(bx,61,148,98,down);
     label(bx+60,110,"선택",25,ink);arrow(bx+116,110,1,ink);
     continue;
   }
   int pad=paged?15:18,available=w-pad*2;
   RecipeTitle(a).draw(x+pad,75,available-20,23);
   arrow(x+w-pad-6,75,1,gold);
   bool both=*a.taste&&extra.length();
   amounts(a,x+pad,both?104:111);
   if(both)leftText(x+pad,128,extra,16,a.ice?blue:dim,available);
   else rule(x+pad,132,available);
   String note=*a.taste?String(a.taste):extra.length()?extra:grinding(a)+"   "+temps(a);
   leftText(x+pad,152,note,18,*a.taste?mint:a.ice?blue:dim,available-(flagged?44:0));
   if(flagged)label(x+w-pad-17,152,a.featured?"추천":"최근",17,gold,36,SemiFace);
 }
}
static void startSlider(const Recipe& r){
 const bool moving=slideOrigin(firstX,firstY)&&!invalidTap;
 const bool ready=moving&&slideReady();
 int x=ready?584:moving?min(530,max(143,lastX)):143;
 badge(96,23,r.ice>0);
 RecipeTitle(r).draw(159,23,secondsLeft?278:468,24);
 beanMark(108,59);
 leftText(130,59,String(r.dose)+" g",21,cream,78,SemiFace);
 waterMark(224,59);
 String waterText=String(r.total())+" ml";
 if(r.bypass)waterText=waterText+String(" + ")+r.bypass+" ml";
 leftText(245,59,waterText,21,cream,192,SemiFace);
 if(r.ice)leftText(460,secondsLeft?65:59,String("얼음 ")+r.ice+" g",20,blue,160,SemiFace);
 tile(96,82,535,90,ready?0x133329:0x241f1b,ready?0x558f78:0x715637,44);
 if(!ready){
   if(x>155)box(103,89,x-65,76,0x4a3621,37);
   arcIcon(584,127,32,2,0x796044);
   arrow(578,127,1,0xad8353);arrow(589,127,1,gold);
   if(x<235)label(365,127,"밀어서 추출 시작",26,cream,260);
   else if(x>=363)label(217,127,"끝까지",22,gold,100,SemiFace);
 }else label(324,127,"손을 떼면 추출 시작",25,mint,350);
 tintTile(x-38,89,76,76,37,ready?0xb3f5d6:0xffdfa7,ready?0x74d2ae:0xf4b369);
 if(ready){
   stroke(x-13,126,x-4,135,0x123a2d,2.1f);stroke(x-4,135,x+14,117,0x123a2d,2.1f);
 }else{
   stroke(x-14,127,x+13,127,ink,1.8f);
   stroke(x+2,116,x+13,127,ink,1.8f);stroke(x+2,138,x+13,127,ink,1.8f);
 }
}
static void preparation(const Recipe& r){
 box(0,0,640,180,bg);
 const bool checking=page==REVIEW;
 bool pressed=firstX>=0&&!invalidTap;
 tile(9,9,68,162,pressed&&firstX<83?0x303338:0x171a1e,0x34373a,16);
 if(checking)arrow(43,73,-1,cream);
 else{stroke(35,65,51,81,dim,1.15f);stroke(35,81,51,65,dim,1.15f);}
 label(43,108,checking?"뒤로":"취소",18,dim);
 if(page==ARMED){startSlider(r);return;}
 badge(96,26,r.ice>0);
 RecipeTitle(r).draw(157,26,281,23);
 rule(96,51,340);
 beanMark(108,77);
 const String before=r.grind?"원두":"필터에 분쇄 원두";
 leftText(131,77,before,22,cream,157,MediumFace);
 int valueX=131+textWidth(before,22)+12;
 const String dose=String(r.dose)+" g";
 leftText(valueX,76,dose,26,gold,78,BoldFace);
 leftText(valueX+textWidth(dose,26)+11,77,"넣기",22,cream,52,MediumFace);
 cupMark(108,111);
 leftText(131,111,String(r.grind?"필터 끼우고 ":"")+(r.ice?String("컵에 얼음 ")+int(r.ice)+" g 넣기":String("컵 놓기")),22,cream,305,MediumFace);
 rule(96,136,340);
 {
   waterMark(108,156);
   leftText(131,156,String("물 ")+r.total()+" ml"+(r.bypass?String(" + 자동 가수 ")+r.bypass+" ml":String("")),18,dim,checking?191:303);
 }
 if(checking){
   leftText(333,156,"상세 보기",18,dim,81);arrow(423,156,1,dim);
   char remaining[12];snprintf(remaining,sizeof remaining,"%d:%02d",prepSeconds/60,prepSeconds%60);
   bool right=pressed&&firstX>=453;
   if(!secondsLeft){
     tile(454,8,177,44,right&&firstY<prepButtonY?0x294038:0x171b1e,0x393d40,13);
     arcIcon(475,30,8,2,dim);stroke(475,25,475,30,dim,.8f);stroke(475,30,479,32,dim,.8f);
     leftText(491,30,remaining,20,cream,60,SemiFace);box(558,20,1,20,lineColor);
     leftText(568,30,"연장",18,dim);stroke(607,30,617,30,dim);stroke(612,25,612,35,dim);
   }
   if(session){
     primary(454,prepButtonY,177,112,right&&firstY>=prepButtonY);
     label(542,104,"준비 완료",27,ink);
     label(542,141,"다음은 추출 시작",18,0x593814,158,MediumFace);
   }else{
     tile(454,prepButtonY,177,112,card,lineColor,16);
     label(542,99,candidateReady?"머신 등록":"연결 확인",23,gold);
     label(542,138,candidateReady?"머신 연결하기":"검색 상태 보기",17,cream,157);
   }
 }else if(page==LOADING){
   tile(454,8,177,164);
   label(542,68,modeStep==ModeEntering?"Pro 전환 중":modeStep==ModeChecking?"모드 확인 중":"머신 준비 중",23,cream,159);
   label(542,108,modeStep==ModeEntering?"추출 후 Auto 복귀":"잠시만 기다리세요",18,dim,154);
   for(int j=0;j<4;j++)box(478+j*34,142,27,4,j<phase-1?gold:0x424549,2);
 }
}
static void pourDetails(const Recipe& r){
 nav("뒤로");RecipeTitle(r).draw(116,23,secondsLeft?246:406,21,true,!secondsLeft);
 label(574,13,grinding(r),16,dim,98);label(574,33,r.grind?String(r.rpm)+" RPM":String("OFF"),16,dim,98);
 rule(12,45,616);
 const char *rows[]={"주입 순서","물 ml","온도","대기 초"};
 int w=523/r.count;
 for(int i=0;i<4;i++)leftText(16,59+25*i,rows[i],17,dim,88);
 for(int j=0;j<r.count;j++){
   auto a=r.p[j];int x=106+w*j;
   box(x,51,1,91,lineColor);
   label(x+w/2,59,String(j+1)+"회",18,gold);
   label(x+w/2,84,String(a.ml),21,cream);
   label(x+w/2,109,temperature(a.temp),18,cream);
   label(x+w/2,134,String(a.wait),18,dim);
 }
 rule(12,148,616);
 int ratio=r.ratio10();
 leftText(16,164,String("비율  1 : ")+(ratio/10)+"."+(ratio%10),17,gold,139);
 leftText(164,164,String("주입 ")+r.total()+" ml"+(r.bypass?String("   가수 ")+r.bypass+" ml "+temperature(r.bypassTemp==96?98:r.bypassTemp):String("")),17,dim,263);
 if(*r.taste)leftText(434,164,r.taste,17,mint,190);
}
static void dial(int percent){
 int cx=92,cy=90;
 const float tau=6.283185307f;
 int arc=arcPercent(percent,painted);
 float fraction=arc<0?0.f:arc*.01f;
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
// Same clock as expireScreen. Direct captures can supply a fixed secondsLeft.
static void timeRing(int x,int y,int radius){
 uint32_t idle=painted-activity,limit=idleLimit(page);
 int ms=idle<limit?int(limit-idle):0;
 if((ms+999)/1000!=secondsLeft)ms=1000*secondsLeft;
 int pct=(ms+49)/50;
 uint32_t tint=gold;
 arcIcon(x,y,radius,3,0x524332);
 if(pct)arcIcon(x,y,radius,3,tint,pct);
 if(radius>18)label(x,y,String(secondsLeft)+"초",21,cream,40,SemiFace);
 else label(x,y,String(secondsLeft),19,cream,28,SemiFace);
}
static void timerPill(int x,int y,int w,int h,uint32_t color){
 int r=h/2;
 box(x+r,y,w-h,h,color);
 uint16_t c=rgb(color);
 for(int j=0;j<r;j++)for(int i=0;i<r;i++){
   float dx=i+.5f-r,dy=j+.5f-r;
   int alpha=int((r+.5f-sqrtf(dx*dx+dy*dy))*255);
   blend(x+i,y+j,c,alpha);blend(x+w-1-i,y+j,c,alpha);
   blend(x+i,y+h-1-j,c,alpha);blend(x+w-1-i,y+h-1-j,c,alpha);
 }
}
static void countdown(){
 if(page==NOTICE){
   // Keep the cleanup instructions and the entire home button hit area in place.
   tile(498,10,133,160,0x242526,0x53493d,18);
   timeRing(564,65,26);
   label(564,117,"처음으로",22,cream,115,SemiFace);
   return;
 }
 bool small=page==REVIEW||page==ARMED;
 bool quick=page==HOME&&(featuredIndex()>=0||recentIndex()>=0);
 bool middle=page==IDENTIFY||page==UNPAIR;
 int w=small?177:quick?230:250;
 int x=small?454:quick?7:middle?154:381;
 int y=small?30:22;
 const char* action=page==REVIEW?"3분 연장":"계속";
 const char* hint=page==ARMED?"초 후 취소":page==REVIEW?"초 후 대기":page==POURS?"초 후 준비 화면":"초 후 대기 화면";
 if(!small&&!middle){
   if(quick)box(0,0,241,45,bg);
   else box(373,0,267,45,bg);
 }
 // A single inset control with a shrinking ring and one affirmative action.
 int aw=small?66:quick?62:73;
 timerPill(x,y-20,w,40,0x282521);
 timeRing(x+21,y,15);
 leftText(x+(small?42:48),y,hint,small?16:18,cream,w-aw-(small?47:54),MediumFace);
 timerPill(x+w-aw-4,y-16,aw,32,0xffce8c);
 label(x+w-aw/2-4,y,action,small?16:18,ink,aw-6,SemiFace);
}
static void highlightPress(){
 if(firstX<0||invalidTap||swiping||secondsLeft)return;
 int x=firstX,y=firstY,left=-1,right=0;
 if(page==HOME&&y>=46){left=x/160*160;right=left+160;}
 if(page==DRINK&&y>=46){left=x<320?8:325;right=left+306;}
 if(page==SETTINGS&&y>=47){left=x/160*160+6;right=left+148;}
 if(page==REVIEW&&x>=83&&x<453&&y>=128)box(118,171,299,2,gold);
 if(left>=0){
   for(int u=left+5;u<right-5;u++)for(int v=51;v<=170;v++)blend(u,v,rgb(0xffecd0),19);
   box(left+22,171,right-left-44,3,gold,1);
 }
}

// Navigation takes at most 140 ms. Each frame returns to touch and BLE processing.
static int navLevel(Page p){
 switch(p){
  case HOME:return 1;case DRINK:return 2;case MENUS:return 3;
  case REVIEW:return 4;case POURS:return 5;default:return 0;
 }
}
static int motionDir=0;
static bool cardsOnly=false;
static Page previousPage=WELCOME;
static void startMotion(){
 if(previousPage!=page||pageMotion){
   int from=navLevel(previousPage),to=navLevel(page);
   cardsOnly=page==MENUS&&pageMotion;
   motionDir=cardsOnly?pageMotion:from&&to?(from<to?1:-1):0;
   if(motionDir&&priorFrame)memcpy(priorFrame,pixels,230400);
   previousPage=page;pageMotion=0;
 }
}
static void slideFrame(){
 if(!motionDir||!priorFrame)return;
 uint32_t elapsed=painted-changed;
 if(elapsed>=140||firstX>=0){motionDir=0;return;}
 int span=cardsOnly?504:640,lo=cardsOnly?68:0;
 int y=cardsOnly?45:0,h=cardsOnly?134:180;
 int rest=140-int(elapsed);
 int shift=span*rest*rest/19600;
 if(!shift){motionDir=0;return;}
 // Visit in source-preserving order so the destination needs no third buffer.
 for(int k=0;k<span;k++){
   int x=motionDir>0?span-1-k:k;
   int src=x-motionDir*shift;
   bool prev=src<0||src>=span;
   if(prev)src+=motionDir*span;
   if(src!=x||prev)memcpy(pixels+(639-lo-x)*180+y,(prev?priorFrame:pixels)+(639-lo-src)*180+y,2*h);
 }
 redraw=true;
}
#include "idle.h"
static void finishMark(){
 // Trace once over the baked icon, without blocking touch or the status loop.
 uint32_t age=painted-changed;
 box(179,15,33,34,bg);
 int sweep=min(100,int(min(age,uint32_t(360))*100/360));
 arcIcon(195,32,12,2,0x294437);
 if(sweep)arcIcon(195,32,12,2,mint,sweep);
 if(age>240){
   int a=min(120,int(age-240));
   stroke(189,32,189+5*a/120,32+5*a/120,mint,1.35f);
 }
 if(age>360){
   int b=min(240,int(age-360));
   stroke(194,37,194+8*b/240,37-10*b/240,mint,1.35f);
 }
 if(age>380&&age<820){
   float t=(age-380)/440.f;
   halo(195,32,16,rgb(mint),int(42*sinf(3.14159f*t)));
 }
}
static void showSettings(){
 box(0,0,640,180,bg);
 nav("닫기");leftText(114,23,"관리 설정",21,cream);
 leftText(229,23,String("레시피  ")+qty+" / 24",17,dim,133);
 if(!secondsLeft)statusBadge();
 for(int i=0;i<4;i++){
   int x=i*160+80;
   uint32_t color=i==0?blue:i==1?gold:i==2?mint:dim;
   tile(x-74,49,148,123,card,0x3b4145,16);
   if(i==0){
     box(x-9,64,19,29,color,4);box(x-7,66,15,25,card,2);box(x-3,87,7,2,color);
   }else if(i==1){
     for(int r=7;r<22;r+=6)for(int u=-r;u<=r;u++){
       if(abs(u)*4>r*3)continue;
       int v=int(sqrtf(float(r*r-u*u))+.5f);box(x+u,88-v,1,2,color);
     }
     box(x-2,86,5,5,color,2);
   }else if(i==2){
     box(x-16,68,32,22,color,4);box(x-14,70,28,18,card,2);
     box(x+3,64,16,14,card);stroke(x+11,62,x+11,76,color);stroke(x+5,69,x+17,69,color);
     stroke(x-9,95,x+9,95,color);
   }else cupMark(x,78);
   label(x,114,i==0?"레시피 관리":i==1?"직접 편집":i==2?"화면 청소":"머신",21,cream,137,SemiFace);
   label(x,146,i==0?"블루투스":i==1?"패널 Wi-Fi":i==2?"30초 잠금":neverPaired?"검색 / 등록":"변경 / 해제",17,color,136);
 }
}
static void showCleaning(){
 uint32_t elapsed=min(cleanMs,painted-changed);
 int remaining=(cleanMs-elapsed+999)/1000;
 arcIcon(93,90,61,6,0x233634);
 if(remaining)arcIcon(93,90,61,6,mint,int((cleanMs-elapsed+299)/300));
 label(93,88,String(remaining)+"초",32,cream,110);
 leftText(186,43,"화면 청소",21,mint);
 leftText(186,90,remaining?"터치가 잠겨 있어요":"화면에서 손을 떼세요",30,cream,438);
 leftText(186,138,remaining?"화면을 닦아 주세요. 잠금은 자동으로 풀려요":"손을 떼면 대기 화면으로 돌아갑니다",19,dim,436);
}
static void liveBrew(const Recipe &r){
 baseArt(4);
 bool stop=page==STOPPING;
 int g=water;
 if(stop){box(507,0,133,180,bg);label(571,90,"확인 중",20,dim);}
 bool starting=page==STARTING;
 bool grinding=stateCode==0x22&&r.grind;
 int portion=pourNumber(r,g);
 bool measured=page==BREWING&&portion&&!checkingSignal&&stateCode!=0x22;
 String step=stop?"중지 확인 중":starting?"시작 확인 중":checkingSignal?"응답 확인 중":
    stateCode==0x22?(grinding?"분쇄 단계":"추출 준비 중"):"추출 중";
 if(!stop&&stateCode==0x1e)step="본체 확인 필요";
 else if(measured){
   if(g>=r.total())step="마무리 중";
   else if(portion==1&&r.count>1&&r.p[0].wait)step="뜸 들이기";
   else step=String("주입 ")+portion+" / "+r.count;
 }
 dial(checkingSignal||g<0?-1:min(100,(g*100)/r.total()));
 RecipeTitle(r).draw(193,34,294,25);
 unsigned long elapsed=(millis()-brewAt)/1000;
 char time[24];snprintf(time,sizeof time,"%02lu:%02lu",elapsed/60,elapsed%60);
 leftText(233,88,time,28,gold,90);
 leftText(332,88,step,23,checkingSignal?gold:cream,158);
 if(checkingSignal){leftText(194,146,"머신 본체를 확인하세요",20,gold,295);return;}
 if(measured){
   // Each segment represents one programmed pour. Do not interpolate missing readings.
   int gap=4,span=294-gap*(r.count-1),prior=0;
   for(int j=0;j<r.count;j++){
     int left=194+span*j/r.count+gap*j,w=span*(j+1)/r.count-span*j/r.count;
     progress(left,115,w,max(0,g-prior),int(r.p[j].ml),0x353a40,r.ice?blue:gold);
     prior+=r.p[j].ml;
   }
 }
 String line=String("물 ")+(g<0?String("--"):String(g))+" g   /   목표 "+r.total()+" ml";
 if(measured&&g<r.total())line=String("물 ")+g+" g / "+r.total()+" ml    단계 추정";
 leftText(194,146,line,20,dim,295);
}
static uint32_t lastFrameMs=0;
static void showScreen(){
 Recipe& r=menu[selected];redraw=false;painted=millis();
 startMotion();
 if(page!=WELCOME&&page!=HOME&&page!=MENUS&&page!=ARMED&&page!=LOADING)box(0,0,640,180,bg);
 switch(page){
 case WELCOME:baseArt(0);idleMotion(painted-changed);
   if(onLogo(firstX,firstY)&&!invalidTap&&painted-downAt>=logoHintMs){
     box(205,115,230,54,0x17191b,10);
     uint32_t t=painted-downAt;
     label(320,134,t>=logoHoldMs?"손을 떼면 관리 열기":"관리 설정  3초 누르기",19,gold,216);
     progress(225,154,190,t>=logoHoldMs?logoHoldMs:t,logoHoldMs,card,gold);
   }
   break;
 case HOME:headerHome();break;
 case DRINK:
   baseArt(6);box(0,0,640,45,bg);nav("뒤로");if(secondsLeft)leftText(116,22,String(groups[group])+"   /   음료 선택",21,cream,247);
   else{label(320,22,String(groups[group])+"   /   음료를 고르세요",21,cream);statusBadge();}
   for(int i=0;i<2;i++)leftText(169+i*316,132,i?"아이스 커피":"따뜻한 커피",20,cream,118);
   break;
 case MENUS:menuContent();break;
 case POURS:pourDetails(r);break;
 case REVIEW:case LOADING:case ARMED:preparation(r);break;
 case STARTING:case BREWING:case STOPPING:liveBrew(r);break;
 case MACHINE_BUSY:
   side(8,91,"처음");
   cupMark(150,40);leftText(177,40,"공용 머신",19,gold);
   leftText(139,89,session?"머신 사용 중":"머신 상태 확인 중",30,cream,475);
   leftText(139,136,session?"사용이 끝나면 대기 화면으로 돌아갑니다":"연결이 복구될 때까지 기다려 주세요",20,dim,480);
   break;
 case CLEAN:showCleaning();break;
 case VERIFY:
   leftText(24,32,"머신 상태 확인 필요",19,red);
   leftText(24,82,notice,28,cream,446);
   leftText(24,135,noticeLine,20,gold,446);
   side(488,144,session?"다시 확인":"재연결 중");break;
 case NOTICE:
   if(completed()){
     baseArt(5);
     if(r.ice)crop(2,188,0,168,180,7,0);
     finishMark();
   }else{
     leftText(28,78,notice,28,cream,442);leftText(28,128,noticeLine,21,dim,445);side(498,133,"처음으로");
   }
   break;
 case SETTINGS:showSettings();break;
 case IDENTIFY:
   side(6,87,"취소");label(282,51,"xBloom 후보 1대 발견",19,dim,343);
   label(282,92,deviceName,27,cream,340);
   label(282,136,"연결 후 기종을 자동 확인합니다",18,gold,345);
   side(473,158,"연결",gold);break;
 case UNPAIR:
   side(6,87,"뒤로");
   if(neverPaired||pairFromReview){
     leftText(115,55,scanLabel(),23,gold,341);
     leftText(115,97,linkHint.length()?linkHint:pendingPeer.length()?(deviceName.length()?deviceName:String("xBloom 기기 확인 중")):String("머신 전원과 앱 연결을 확인하세요"),20,cream,342);
     char info[96];
     if(scanMatches==1&&scanRssi<0){
       if(lastConnectMs)snprintf(info,sizeof info,"신호 %d dBm   /   시도 %lu ms",scanRssi,(unsigned long)lastConnectMs);
       else snprintf(info,sizeof info,"후보 1대   /   신호 %d dBm",scanRssi);
     }else snprintf(info,sizeof info,"최근 검색   주변 기기 %d%s   /   %s %d%s",scanSeen,scanSeen>=256?"+":"",neverPaired?"후보":"등록 머신",scanMatches,scanMatches>=2?"+":"");
     leftText(115,139,firstSearch?"검색 결과를 기다리고 있습니다":info,17,dim,343);
     side(467,164,scanStep?"확인 중":"다시 검색",scanStep?card:gold);
   }else{
     label(278,58,"머신 등록 해제",24,cream);
     label(278,102,deviceLabel.length()?deviceLabel:String("등록된 xBloom"),24,gold,340);
     label(278,143,session||!linkHint.length()?String("레시피는 유지됩니다"):linkHint,19,dim,343);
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
   leftText(25,153,phoneMode?(phoneConnected?(phoneSaved?"저장 완료   종료를 눌러 머신에 연결하세요":"연결됨   휴대폰에서 메뉴를 편집하세요"):"팀스튜디오 > 디스플레이 관리에 코드 입력"):"http://192.168.4.1",20,phoneMode&&phoneConnected?mint:dim,458);
   side(505,126,"종료");break;
 }
 highlightPress();
 if(secondsLeft)countdown();
 slideFrame();
 flushLCD();lastFrameMs=millis()-painted;
}
