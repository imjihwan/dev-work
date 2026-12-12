#include "../BloomPanel/recipe.h"
#include <assert.h>
#include <stdio.h>
void expect(Packet a,const char* hex){
 char txt[200]={};for(int i=0;i<a.n;i++)sprintf(txt+2*i,"%02x",a.b[i]);
 if(strcmp(txt,hex))printf("bad %s\n",txt);
 assert(!strcmp(txt,hex));
}
int main(){
 Recipe r={"Classic",7,15,62,100,3,{{45,93,30,2,35},{95,93,30,2,10},{100,91,30,2,0}}};
 assert(r.valid());
 const char* frames[]={"580101a41f1400000001b900000001000000bdd1","580101561f0c00000001c015","580101a61f180000000100000000000000000f00000050fd","580101a81f14000000010000dc420000b44221a1","580101411f2700000001182d5d0200dd00641e5f5d0200f600001e645b02000000001e3ea04f34"};
 for(int i=0;i<5;i++)expect(Packet::stage(i,r),frames[i]);
 Recipe light={"Default Light Roast",1,15,63,120,4,{{50,93,30,4,11},{65,95,35,2,10},{65,94,35,2,8},{60,93,35,1,5}}};
 auto shot=Packet::stage(4,light);
 assert(shot.n==47&&shot.b[13]==1&&shot.b[14]==2&&shot.b[15]==245&&shot.b[17]==120);
 assert(shot.b[21]==2&&shot.b[22]==0&&shot.b[37]==1&&shot.b[38]==0&&shot.b[43]==63&&shot.b[44]==160);
 Recipe iced=r;iced.ice=100;assert(iced.valid()&&iced.key()!=r.key());
 for(int i=0;i<5;i++)expect(Packet::stage(i,iced),frames[i]);
 iced.ice=301;assert(!iced.valid());
 expect(Packet::control(0x42),"580101421f0c000000017fcf");
 expect(Packet::control(0x47),"580101479e0c00000001553e");
 uint8_t s[]={0x58,2,7,0x57,0x1f,16,0,0,0,0xc1,0x1f,0,0,0,0xce,0x5e};
 assert(statusOK(s,16));s[10]=1;assert(!statusOK(s,16));
 r.dose=0;assert(!r.valid()&&!Packet::stage(4,r).n);
 r.dose=15;r.p[1].ml=155;assert(r.valid());auto f=Packet::stage(4,r);assert(f.n==43&&f.b[19]==127&&f.b[23]==28);
 r.p[1].ml++;assert(!r.valid());r.p[1].ml=95;r.p[2].temp=96;assert(!r.valid());
 puts("packet tests passed");
}
