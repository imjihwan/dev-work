#pragma once
#include <stdint.h>
#include <string.h>
struct Pour{uint8_t ml,temp,flow,pattern,wait;};
struct Recipe {
 char name[121]; uint8_t mask,dose,grind,rpm,count;
 Pour p[6];
 uint16_t ice=0; // Cup preparation only. Never added to machine water.
 uint64_t key() const {
   uint64_t h=14695981039346656037ULL;
   auto mix=[&](uint8_t v){h=(h^v)*1099511628211ULL;};
   for(const char* s=name;*s;s++)mix(*s);
   mix(0);mix(ice);mix(ice>>8);mix(dose);mix(grind);mix(rpm);mix(count);
   for(int i=0;i<count;i++){
     auto v=p[i];mix(v.ml);mix(v.temp);mix(v.flow);mix(v.pattern);mix(v.wait);
   }
   return h?h:1;
 }
 int total() const {int v=0;for(int i=0;i<count;i++) v+=p[i].ml;return v;}
 bool valid()const{
   if(!*name||ice>300||mask<1||mask>7||dose<8||dose>18||grind<1||grind>80||
      rpm<60||rpm>120||rpm%10||count<2||count>6)return false;
   for(int i=0;i<count;i++){
     auto a=p[i];if(a.ml<5||a.ml>200||a.temp<40||a.temp>95||a.flow<30||a.flow>35||a.pattern>4||a.wait>120)return false;
   }
   return total()>=dose*6&&total()<=dose*20&&total()<=300;
 }
};
inline uint16_t checksum(const uint8_t *p,int n){
 uint16_t c=0;
 while(n--){c^=*p++;for(int i=0;i<8;i++)c=(c>>1)^((c&1)?0x8408:0);}
 return c;
}
struct Packet{
 uint8_t b[96]={0x58,1,1,0,0x1f,0,0,0,0,1};int n=10;
 void finish(uint8_t cmd){
   b[3]=cmd;b[5]=n+2;uint16_t c=checksum(b,n);b[n++]=c;b[n++]=c>>8;
 }
 static Packet control(uint8_t cmd){
   Packet f;if(cmd==0x47||cmd==0x46)f.b[4]=0x9e;
   f.finish(cmd);return f;
 }
 static Packet stage(int i,const Recipe &r){
   Packet f;
   if(!r.valid()) {f.n=0;return f;}
   switch(i){
    case 0:f.b[10]=185;f.b[14]=1;f.n=18;f.finish(0xa4);break;
    case 1:f.finish(0x56);break;
    case 2:f.b[18]=r.dose;f.n=22;f.finish(0xa6);break;
    case 3:f.b[12]=0xdc;f.b[13]=0x42;f.b[16]=0xb4;f.b[17]=0x42;f.n=18;f.finish(0xa8);break;
    case 4:{
     f.n=11;
     for(int k=0;k<r.count;k++){
       auto p=r.p[k];int left=p.ml;
       do {
         int v=left>127?127:left;left-=v;
         f.b[f.n++]=v;f.b[f.n++]=p.temp;
         f.b[f.n++]=p.pattern==4?1:(p.pattern==3?2:p.pattern);
         f.b[f.n++]=p.pattern==0?1:(p.pattern>=3?2:0);
       }while(left);
       f.b[f.n++]=-p.wait;f.b[f.n++]=0;f.b[f.n++]=k?0:r.rpm;f.b[f.n++]=p.flow;
     }
     f.b[10]=f.n-11;f.b[f.n++]=r.grind;
     f.b[f.n++]=(r.total()*10+r.dose-1)/r.dose;
     f.finish(0x41);break;
    }
    default:f.n=0;
   }
   return f;
 }
};
inline bool statusOK(const uint8_t *b,int n){
 return n>=13&&n<256&&b[0]==0x58&&b[1]==2&&b[2]==7&&b[5]==n&&
   !b[6]&&!b[7]&&!b[8]&&b[9]==0xc1&&checksum(b,n-2)==(b[n-2]|b[n-1]<<8);
}
