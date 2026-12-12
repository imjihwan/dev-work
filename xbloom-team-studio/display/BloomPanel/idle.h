#pragma once
// December • 640 x 180 RGB565, 10 s. Shared photograph with dynamic, live BLE state.
extern const unsigned char december[];
static void winterStatus(){
 const int state=session?0:connected?1:(neverPaired||firstSearch)?2:3;
 const uint8_t* src=december+state*120*24*2;
 for(int x=0;x<120;x++)memcpy(pixels+(260+x)*180+6,src+x*48,48);
}
static void halo(int cx,int cy,int radius,uint16_t color,int opacity){
 if(opacity<=0)return;
 int r2=radius*radius;
 for(int x=-radius+1;x<radius;x++)for(int y=-radius+1;y<radius;y++){
   int n=r2-x*x-y*y;
   if(n>0)blend(cx+x,cy+y,color,opacity*n*n/(r2*r2));
 }
}
static int steamSample(const uint8_t* f,int i){
 return (f[i/2]>>((i&1)*4))&15;
}
static void coffeeMist(uint32_t ms){
 // 125 half-resolution 4-bit density fields. Linear interpolation in space and time.
 const uint8_t* start=december+23040;
 const uint8_t* a=start+1008*(ms/80);
 const uint8_t* b=(ms>=9920)?start:a+1008;
 const int t=ms%80;
 const uint16_t light=rgb(0xfaedd8);
 int prev[56]={},cur[56];
 for(int y=0;y<36;y++){
   for(int x=0;x<56;x++){
     int i=y*56+x;
     cur[x]=((80-t)*steamSample(a,i)+t*steamSample(b,i))*7;
   }
   for(int x=0;x<55;x++){
     int u=76+x*2,v=13+y*2;
     if(!(cur[x]|cur[x+1]|prev[x]|prev[x+1]))continue;
     blend(u,v,light,(cur[x]+prev[x]+160)/320);
     blend(u+1,v,light,(cur[x]+cur[x+1]+prev[x]+prev[x+1]+320)/640);
     blend(u,v+1,light,(cur[x]+80)/160);
     blend(u+1,v+1,light,(cur[x]+cur[x+1]+160)/320);
   }
   memcpy(prev,cur,sizeof(cur));
 }
}
static float winterFade(float x){
 if(x<=0)return 0;
 if(x>=1)return 1;
 return x*x*(3.f-2.f*x);
}
static void snow(uint32_t ms){
 const uint16_t ice=rgb(0xfffcf4);
 const float turn=6.283185307f,t=ms*.0001f;
 for(int layer=0;layer<3;layer++){
   uint32_t seed=165+65*layer;
   auto rnd=[&seed](){seed=seed*1664525u+1013904223u;return float(seed>>8)/16777216.f;};
   const int count[]={141,60,21};
   const float radius[]={1.42f,2.45f,4.8f},brightness[]={.62f,.60f,.40f};
   for(int j=0;j<count[layer];j++){
     float phase=rnd(),angle=turn*rnd(),b=rnd(),u=phase+(layer+1)*t;
     u-=int(u);
     float y=-14+u*208+sinf(turn*t*2+angle);
     float x=184+rnd()*523;
     x+=-u*(19+31*rnd())+(3+layer*2)*sinf(turn*t*(layer+1)+angle)+sinf(turn*t*3+phase*turn)*1.7f;
     float r=radius[layer]*(.65f+rnd()*.72f);
     if(x<197||x>645||y<-6||y>174)continue;
     float v=(.4f+.6f*b)*winterFade((x-197)/36)*(.14f+.86f*winterFade((fabsf(x-320)-70)/64))*winterFade((129+x*.075f-y)/20);
     if(layer==0){
       v*=winterFade((135-y)/29);
       if(x>447&&y>36+fabsf(x-487)*.6f)v*=.18f;
       if(fabsf(x-578)<y*.37f)v*=.22f;
     }
     if(v<.022f)continue;
     float a=255*v*brightness[layer]*(.88f+.12f*sinf(turn*t*2+angle)),inv=1.f/(r*r);
     for(int i=int(x-r);i<=int(x+r);i++)for(int k=int(y-r);k<=int(y+r);k++){
       float q=1-((x-i)*(x-i)+(y-k)*(y-k))*inv;
       if(q>0)blend(i,k,ice,int(a*q*q));
     }
   }
 }
}
static void idleMotion(uint32_t ms){
 ms%=10000;
 const float p=ms*.00062831853f;
 coffeeMist(ms);
 const uint8_t* lights=december+23040+126000;
 const int count=*lights++;
 for(int i=0;i<count;i++,lights+=5){
   float z=.5f+.5f*cosf(p*lights[2]+lights[3]*.025f);z*=z;
   int x=500+lights[0],y=lights[1];
   halo(x,y,7+lights[4],rgb(0xffd297),int(8+59*z));
   halo(x,y,4,rgb(0xffebbd),int(43*z));
 }
 const int room[][2]={{27,14},{43,11},{51,6},{66,-3},{33,1}};
 for(int j=0;j<5;j++){
   float z=.5f+.5f*sinf((1+j%3)*p+j*2.2f);
   halo(room[j][0],room[j][1],11+int(4*z),rgb(0xffb55c),int(12+48*z));
 }
 float w=.5f+.16f*sinf(p*5)+.13f*sinf(p*7+.32f)+.12f*sinf(p*11+.1f);
 halo(479,93,19,rgb(0xffb551),int(44*w));halo(507,93,18,rgb(0xff992d),int(46*w));
 winterStatus();
 snow(ms);
}
