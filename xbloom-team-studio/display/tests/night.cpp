#include "../BloomPanel/night.h"
#include <assert.h>
#include <stdio.h>
int main(){
 const int64_t midnight=1767193200LL; // 2026-01-01 00:00 KST
 assert(Night::hour(midnight)==0);
 for(int t=0;t<2*86400;++t){
  int h=t%86400/3600;
  assert(Night::dark(midnight+t,true,false)==(h<6||h>=18));
  assert(!Night::dark(midnight+t,false,false));
  assert(!Night::dark(midnight+t,true,true));
  assert(!Night::dark(t,true,false));
 }
 assert(!Night::dark(-1,true,false));assert(!Night::dark(4102444800LL,true,false));
 puts("Night schedule, unset clock, awake and activity tests passed.");
}
