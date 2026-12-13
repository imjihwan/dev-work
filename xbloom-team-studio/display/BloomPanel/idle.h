#pragma once
// December • 640 x 180 RGB565, 10 s. Standby is independent of machine connection state.
extern const unsigned char december[];
// The packed asset retains four legacy badge tiles before the steam masks.
static constexpr int mistOffset=4*120*24*2;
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
 const uint8_t* start=december+mistOffset;
 const uint8_t* a=start+1008*(ms/80);
 const uint8_t* b=(ms>=9920)?start:a+1008;
 const int t=ms%80;
 // Keep the wispy edges transparent and let only the densest curls catch the light.
 const uint16_t light=rgb(0xfaedd8);
 int prev[56]={},cur[56];
 for(int y=0;y<36;y++){
   for(int x=0;x<56;x++){
     int i=y*56+x;
     cur[x]=((80-t)*steamSample(a,i)+t*steamSample(b,i))*17;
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
// Drift a mixture of fine flakes and softly defocused foreground snow.
// Each layer completes an integer number of passes per 10-second loop.
static void snow(uint32_t ms){
 const uint16_t ice=rgb(0xfffcf4);
 const float turn=6.283185307f,t=ms*.0001f,p=turn*t;
 const float breeze=7.f*sinf(p)+3.f*sinf(2*p+.4f);
 for(int layer=0;layer<3;layer++){
   uint32_t seed=165+65*layer;
   auto rnd=[&seed](){seed=seed*1664525u+1013904223u;return float(seed>>8)/16777216.f;};
   const int count[]={212,108,35};
   const float radius[]={1.66f,2.94f,5.30f},brightness[]={.94f,.87f,.56f};
   for(int j=0;j<count[layer];j++){
     float phase=rnd(),angle=turn*rnd(),b=rnd(),u=phase+(layer+1)*t;
     u-=int(u);
     float y=-14+u*208+1.7f*sinf(p*2+angle)+3.f*sinf(turn*u+angle);
     float x=68+rnd()*647;
     x+=breeze-u*(25+34*rnd())+(4+layer*2)*sinf(p*(layer+1)+angle)+sinf(p*3+phase*turn)*2.f;
     float r=radius[layer]*(.67f+rnd()*.66f);
     if(x<82||x>648||y<-8||y>177)continue;
     // Camera-side objects cover the outdoor snow. Allow for the full blur radius.
     float v=(.49f+.51f*b)*winterFade((x-r-81)/19);
     v*=winterFade((110.f+x*.094f-y-r)/14.f);
     if(x<226.f){
       float rim=64.f+.006f*(x-132.f)*(x-132.f);
       float cup=winterFade((x-r-182.f)/10.f);
       v*=cup+(1.f-cup)*winterFade((rim-y-r)/9.f);
       v*=1.f-winterFade((y+r-101.f)/10.f)*(1.f-winterFade((x-r-205.f)/10.f));
     }
     // Keep the open sky moving above the logo. Only the type needs clearance.
     if(x>195.f && x<445.f){
       float dx=fabsf(x-320.f);
       float logo=winterFade((dx-80.f-r)/14.f);
       float group=winterFade((dx-58.f-r)/12.f);
       float hint=winterFade((dx-64.f-r)/12.f);
       v*=logo+(1.f-logo)*winterFade((fabsf(y-57.f)-21.f-r)/8.f);
       v*=group+(1.f-group)*winterFade((fabsf(y-98.f)-12.f-r)/6.f);
       v*=hint+(1.f-hint)*winterFade((fabsf(y-132.f)-9.f-r)/6.f);
     }
     if(layer==0){
       v*=winterFade((155-y)/34);
       if(x>447&&y>36+fabsf(x-487)*.6f)v*=.28f;
       if(fabsf(x-578)<y*.37f)v*=.36f;
     }
     if(v<.02f)continue;
     float a=255*v*brightness[layer]*(.91f+.09f*sinf(p*2+angle)),inv=1.f/(r*r);
     for(int i=int(x-r);i<=int(x+r);i++)for(int k=int(y-r);k<=int(y+r);k++){
       float q=1-((x-i)*(x-i)+(y-k)*(y-k))*inv;
       if(q>0)blend(i,k,ice,int(a*q*(.3f+.7f*q)));
     }
   }
 }
}
// A small number of photographed bulbs catch a soft lens glint at a time.
static void glint(int x,int y,float z){
 if(z<.035f)return;
 const uint16_t c=rgb(0xfff7cd);
 for(int d=1;d<=11;d++){
   int a=int((12-d)*(12-d)*1.44f*z);
   blend(x,y+d,c,a);blend(x,y-d,c,a);
   if(d<=8){
     int h=int((9-d)*(9-d)*1.74f*z);
     blend(x+d,y,c,h);blend(x-d,y,c,h);
   }
 }
}
// Coverage maps come from the same supersampled lettering as the winter scene.
// They keep warm reflections off the trees, even on a lighter background.
static float winterBand(float d,float width){return winterFade(1.f-fabsf(d)/width);}
static void brandMotion(uint32_t ms,const uint8_t* mask){
 const float t=ms%5000;
 if(t<1900.f){
   const float k=190+262*winterFade((t-40)/1810.f);
   for(int x=0;x<160;x++){
     if(fabsf(x+240-k)>49)continue;
     for(int y=0;y<42;y++){
       const int a=steamSample(mask,x*42+y);
       if(!a)continue;
       float d=x+240+(y-20)*.46f-k;
       if(fabsf(d)>=38.f)continue;
       blend(240+x,36+y,rgb(0xffad45),int(14*a*winterBand(d,38.f)));
       blend(240+x,36+y,rgb(0xfffee8),int(17*a*winterBand(d,10.f)));
     }
   }
   float z=winterBand(t-1350,410);
   halo(394,40,16,rgb(0xffb856),int(101*z));
   glint(394,40,z);
 }
 if(onLogo(firstX,firstY)&&!invalidTap&&painted-downAt>=logoHintMs)return;
 // A restrained amber pulse. The caption stays readable even at the trough.
 mask+=160*42/2;
 float pulse=.5f-.5f*cosf(6.283185307f*(ms%2500)/2500.f);
 int dimAlpha=int(165*(1-pulse)),goldAlpha=int(225*pulse);
 for(int x=0;x<128;x++)for(int y=0;y<18;y++){
   int a=steamSample(mask,x*18+y);
   if(!a)continue;
   blend(x+256,y+123,rgb(0xbbb8b2),(a*dimAlpha+7)/15);
   blend(x+256,y+123,rgb(0xffca78),(a*goldAlpha+7)/15);
 }
 for(int x=242;x<398;x++){
   float intensity=18.f*pulse*winterFade((78-abs(x-320))/32.f);
   for(int y=115;y<=149;y++){
     blend(x,y,rgb(0xffaf50),int(intensity*winterBand(y-132,18)));
   }
 }
}
static void idleMotion(uint32_t ms){
 ms%=10000;
 const float p=ms*.00062831853f;

 const uint8_t* lights=december+mistOffset+126000;
 const int count=*lights++;
 for(int i=0;i<count;i++,lights+=5){
   int x=500+lights[0],y=lights[1];
   float phase=lights[3]*.025f;
   float z=.5f+.5f*cosf(p*(lights[2]+1)+phase);
   float twinkle=z*z;
   // Restore contrast before blooming each light, keeping the photograph visible.
   if(z<.42f)halo(x,y,6,rgb(0x6a350e),int((.42f-z)*250));
   halo(x,y,8+lights[4],rgb(0xffc269),int(108*twinkle));
   halo(x,y,5,rgb(0xfff4ce),int(166*twinkle));
   if(i%5==0)glint(x,y,twinkle*twinkle*twinkle*twinkle);
 }
 const int room[][2]={{27,14},{43,11},{51,6},{66,-3},{33,1}};
 for(int j=0;j<5;j++){
   float z=.5f+.5f*sinf((2+j%3)*p+j*2.2f);
   halo(room[j][0],room[j][1],17,rgb(0xffb55c),int(105*z*z));
   halo(room[j][0],room[j][1],5,rgb(0xffefbd),int(160*z));
 }
 float w=.51f+.2f*sinf(p*4)+.13f*sinf(p*7+.32f)+.12f*sinf(p*11+.1f);
 halo(479,93,21,rgb(0xffb551),int(83*w));halo(507,93,20,rgb(0xff992d),int(76*w));
 snow(ms);
 coffeeMist(ms);
 brandMotion(ms,lights);
}
