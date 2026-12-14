#pragma once
#include <stdint.h>
#include <string.h>
struct Pour{uint8_t ml,temp,flow,pattern,wait;};
struct Recipe {
 char name[121]; uint8_t mask,dose,grind,rpm,count;
 Pour p[9];
 uint16_t ice=0; // Cup preparation only. Never added to machine water.
 uint8_t cup=0,bypass=0,bypassTemp=0;
 float cupMax=110.0f,cupMin=90.0f;
 bool featured=false; char taste[37]={}; // Display only, excluded from key and machine packets.
 int ratio10() const {return dose?(total()*10+dose-1)/dose:0;}
 uint64_t key() const {
   uint64_t h=14695981039346656037ULL;
   auto mix=[&](uint8_t v){h=(h^v)*1099511628211ULL;};
   for(const char* s=name;*s;s++)mix(*s);
   mix(0);mix(ice);mix(ice>>8);mix(dose);mix(grind);mix(rpm);mix(count);
   for(int i=0;i<count;i++){
     auto v=p[i];mix(v.ml);mix(v.temp);mix(v.flow);mix(v.pattern);mix(v.wait);
   }
   if(cup||bypass){mix(cup);mix(bypass);mix(bypassTemp);}
   return h?h:1;
 }
 int total() const {int v=0;for(int i=0;i<count;i++) v+=p[i].ml;return v;}
 bool valid()const{
   if(!*name||ice>300||mask<1||mask>7||cup>3||count<1||count>9||grind>80||
      dose<(cup==1?1:5)||dose>(cup==1?15:cup==2?18:25)||
      ((grind||rpm)&&(rpm<60||rpm>120||rpm%10)))return false;
   if(!(cupMin>=0&&cupMax>cupMin&&cupMax<=2000))return false;
   if(bypass&&(bypass<5||bypass>100||(bypassTemp!=20&&(bypassTemp<40||bypassTemp>96))))return false;
   for(int i=0;i<count;i++){
     auto a=p[i];
     // Earlier Studio OTHER recipes can contain the paired 96 / 4.0 preset.
     const bool legacy=cup==3&&a.temp==96&&a.flow==40;
     if(!a.ml||a.ml>240||a.pattern>11||a.wait>(cup?59:120))return false;
     if(!legacy&&((a.temp!=20&&a.temp!=98&&(a.temp<40||a.temp>95))||
        a.flow<30||a.flow>35))return false;
   }
   return total()>=dose*5&&total()<=dose*25;
 }
};
inline uint16_t checksum(const uint8_t *p,int n){
 uint16_t c=0;
 while(n--){c^=*p++;for(int i=0;i<8;i++)c=(c>>1)^((c&1)?0x8408:0);}
 return c;
}
struct Packet{
 uint8_t b[128]={0x58,1,1,0,0x1f,0,0,0,0,1};int n=10;
 void finish(uint8_t cmd){
   b[3]=cmd;b[5]=n+2;uint16_t c=checksum(b,n);b[n++]=c;b[n++]=c>>8;
 }
 static Packet control(uint8_t cmd){
   Packet f;if(cmd==0x47||cmd==0x46)f.b[4]=0x9e;
   else if(cmd==0x9b)f.b[4]=0x11; // Active stop 4507, distinct from prepared cancel 40519.
   f.finish(cmd);return f;
 }
 static Packet handshake(){
   Packet f;f.b[10]=185;f.b[14]=1;f.n=18;f.finish(0xa4);return f;
 }
 // Type 2, command 11511. These four bytes select the interface only.
 // Never send the preset-writing commands to switch modes.
 static Packet setAuto(bool enable){
   Packet f;f.b[2]=2;f.b[4]=0x2c;
   const uint8_t selector[]={0x91,0x32,0x78,0x56};
   if(enable)memcpy(f.b+10,selector,4);
   f.n=14;f.finish(0xf7);return f;
 }
 static Packet stage(int i,const Recipe &r){
   Packet f;
   // Persisted indices 0..4 retain their v3 wire meaning. Pattern and agitation are separate bytes.
   static constexpr uint8_t path[]={0,1,2,2,1,0,0,1,2,0,1,2};
   static constexpr uint8_t vibration[]={1,0,0,2,2,0,2,1,1,3,3,3};
   static_assert(sizeof(f.b)>=15+9*12,"all pours with lead segments");
   if(!r.valid()) {f.n=0;return f;}
   switch(i){
    case 0:return handshake();
    case 1:f.finish(0x56);break;
    case 2:{float vol=r.bypass,t=r.bypass?r.bypassTemp*10:0;memcpy(f.b+10,&vol,4);memcpy(f.b+14,&t,4);}f.b[18]=r.dose;f.n=22;f.finish(0xa6);break;
    case 3:memcpy(f.b+10,&r.cupMax,4);memcpy(f.b+14,&r.cupMin,4);f.n=18;f.finish(0xa8);break;
    case 4:{
     f.n=11;
     for(int k=0;k<r.count;k++){
       auto p=r.p[k];int left=p.ml;
       do {
         int v=left>127?127:left;left-=v;
         f.b[f.n++]=v;f.b[f.n++]=p.temp;
         f.b[f.n++]=path[p.pattern];
         f.b[f.n++]=vibration[p.pattern];
       }while(left);
       f.b[f.n++]=-p.wait;f.b[f.n++]=0;f.b[f.n++]=k?0:r.rpm;f.b[f.n++]=p.flow;
     }
     f.b[10]=f.n-11;f.b[f.n++]=r.grind?r.grind:0xfe;
     f.b[f.n++]=r.ratio10();
     f.finish(r.grind?0x41:0x44);break;
    }
    default:f.n=0;
   }
   return f;
 }
};
inline bool notificationOK(const uint8_t *b,int n){
 return n>=12&&n<256&&b[0]==0x58&&b[1]==2&&b[2]==7&&b[5]==n&&
   !b[6]&&!b[7]&&!b[8]&&
   (b[9]==0xc1||(b[9]==0xc2&&((b[3]==0xa4&&b[4]==0x1f)||(b[3]==0x49&&b[4]==0x9e))))&&
   checksum(b,n-2)==(b[n-2]|b[n-1]<<8);
}
inline bool statusOK(const uint8_t *b,int n){return n>=13&&notificationOK(b,n);}
enum MachineMode : uint8_t { ModeUnknown,ModePro,ModeAuto };
// Mode is at offset 51 in the validated 40521 payload, before the CRC.
inline MachineMode readMachineMode(const uint8_t *b,int n){
 if(n<67||b[3]!=0x49||b[4]!=0x9e)return ModeUnknown;
 const uint8_t* p=b+10+51;
 if(!memcmp(p,"\x91\x32\x78\x56",4)||(n>=71&&!memcmp(p,"91327856",8)))return ModeAuto;
 if(!memcmp(p,"\0\0\0\0",4)||(n>=71&&!memcmp(p,"00000000",8)))return ModePro;
 return ModeUnknown;
}
