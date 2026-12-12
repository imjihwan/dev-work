#pragma once
#include <stdint.h>
namespace Night {
constexpr bool valid(int64_t t){return t>=1704067200LL&&t<4102444800LL;}
constexpr int hour(int64_t t){return valid(t)?(int(t/3600%24)+9)%24:-1;}
constexpr bool dark(int64_t t,bool standby,bool wake){
 return standby&&!wake&&valid(t)&&(hour(t)>=18||hour(t)<6);
}
}
