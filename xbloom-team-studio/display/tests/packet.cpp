#include "../BloomPanel/recipe.h"
#include <assert.h>
#include <stdio.h>
void expect(Packet a,const char* hex){
 char txt[200]={};for(int i=0;i<a.n;i++)sprintf(txt+2*i,"%02x",a.b[i]);
 if(strcmp(txt,hex))printf("bad %s\n",txt);
 assert(!strcmp(txt,hex));
}
int main(){
 expect(Packet::setAuto(false),"580102f72c1000000001000000002a90");
 expect(Packet::setAuto(true), "580102f72c100000000191327856ff58");
 uint8_t info[75]={0x58,2,7,0x49,0x9e,75,0,0,0,0xc1};
 assert(readMachineMode(info,66)==ModeUnknown&&readMachineMode(info,67)==ModePro);
 memcpy(info+61,"\x91\x32\x78\x56",4);assert(readMachineMode(info,67)==ModeAuto);
 memcpy(info+61,"91327856",8);assert(readMachineMode(info,75)==ModeAuto);
 memcpy(info+61,"00000000",8);assert(readMachineMode(info,75)==ModePro);
 info[61]=0xff;assert(readMachineMode(info,75)==ModeUnknown);
 Recipe r={"Classic",7,15,62,100,3,{{45,93,30,2,35},{95,93,30,2,10},{100,91,30,2,0}}};
 assert(r.valid());
 const char* frames[]={"580101a41f1400000001b900000001000000bdd1","580101561f0c00000001c015","580101a61f180000000100000000000000000f00000050fd","580101a81f14000000010000dc420000b44221a1","580101411f2700000001182d5d0200dd00641e5f5d0200f600001e645b02000000001e3ea04f34"};
 for(int i=0;i<5;i++)expect(Packet::stage(i,r),frames[i]);
 Recipe decorated=r;decorated.featured=true;strcpy(decorated.taste,"단맛 / 산미");
 assert(decorated.valid()&&decorated.key()==r.key());
 for(int i=0;i<5;i++)expect(Packet::stage(i,decorated),frames[i]);
 Recipe light={"Default Light Roast",1,15,63,120,4,{{50,93,30,4,11},{65,95,35,2,10},{65,94,35,2,8},{60,93,35,1,5}}};
 auto shot=Packet::stage(4,light);
 assert(shot.n==47&&shot.b[13]==1&&shot.b[14]==2&&shot.b[15]==245&&shot.b[17]==120);
 assert(shot.b[21]==2&&shot.b[22]==0&&shot.b[37]==1&&shot.b[38]==0&&shot.b[43]==63&&shot.b[44]==160);
 Recipe iced=r;iced.ice=100;assert(iced.valid()&&iced.key()!=r.key());
 for(int i=0;i<5;i++)expect(Packet::stage(i,iced),frames[i]);
 iced.ice=301;assert(!iced.valid());
 expect(Packet::control(0x42),"580101421f0c000000017fcf");
 expect(Packet::control(0x9b),"5801019b110c000000013643");
 expect(Packet::control(0x47),"580101479e0c00000001553e");
 uint8_t s[]={0x58,2,7,0x57,0x1f,16,0,0,0,0xc1,0x1f,0,0,0,0xce,0x5e};
 assert(statusOK(s,16));s[10]=1;assert(!statusOK(s,16));
 r.dose=0;assert(!r.valid()&&!Packet::stage(4,r).n);
 r.dose=15;r.p[1].ml=155;assert(r.valid());auto f=Packet::stage(4,r);assert(f.n==43&&f.b[19]==127&&f.b[23]==28);
 r.p[1].ml++;assert(r.valid());r.p[1].ml=241;assert(!r.valid());r.p[1].ml=95;r.p[2].temp=96;assert(!r.valid());
 // Legacy 0 is center with pre-vibration. New 5 is center without it.
 Recipe v={"paths",7,15,62,100,1,{{150,93,30,5,35}}};
 int index[3][4]={{5,0,6,9},{1,7,4,10},{2,8,3,11}};
 for(int path=0;path<3;++path)for(int flags=0;flags<4;++flags){
  v.p[0].pattern=index[path][flags];auto p=Packet::stage(4,v);
  assert(p.n==27&&p.b[13]==path&&p.b[14]==flags&&p.b[17]==path&&p.b[18]==flags);
  assert(p.b[11]==127&&p.b[15]==23);
 }
 v.cup=3;v.dose=25;v.count=9;v.grind=0;v.cupMax=200;v.cupMin=80;
 for(int i=0;i<9;i++)v.p[i]={uint8_t(i<4?128:20),uint8_t(i?20:98),35,11,59};
 assert(v.valid());auto nine=Packet::stage(4,v);
 assert(nine.n==103&&nine.b[3]==0x44&&nine.b[10]==88&&nine.b[nine.n-4]==0xfe);
 v.bypass=80;v.bypassTemp=96;auto by=Packet::stage(2,v);auto cup=Packet::stage(3,v);
 float ml,temp,maxWt,minWt;
 memcpy(&ml,by.b+10,4);memcpy(&temp,by.b+14,4);memcpy(&maxWt,cup.b+10,4);memcpy(&minWt,cup.b+14,4);
 assert(ml==80&&temp==960&&by.b[18]==25&&maxWt==200&&minWt==80);
 v.bypass=101;assert(!v.valid());v.bypass=0;v.cup=2;assert(!v.valid());
 v.cup=3;v.p[0].wait=60;assert(!v.valid());v.p[0].wait=0;v.count=10;assert(!v.valid());
 Recipe earlier={"legacy",4,15,53,60,3,{{40,96,40,3,50},{80,96,40,2,40},{40,96,40,2,40}}};
 assert(!earlier.valid());earlier.cup=3;assert(earlier.valid());
 auto old=Packet::stage(4,earlier);
 assert(old.n==39&&old.b[12]==96&&old.b[14]==2&&old.b[18]==40&&old.b[36]==107);
 earlier.p[0].temp=95;assert(!earlier.valid());earlier.p[0].temp=96;
 earlier.p[0].flow=35;assert(!earlier.valid());
 puts("packet tests passed");
}
