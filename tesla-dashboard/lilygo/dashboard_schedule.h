#pragma once
#include <cstdint>
#include <algorithm>

namespace dashboard_ui {
struct ScheduleClock {
  bool valid=false, vehicle=false;
  uint32_t tick=0, remainder=0, source_tick=0;
  int seconds=0;
  void advance(uint32_t now) {
    if(!valid)return;
    uint64_t elapsed=uint64_t(uint32_t(now-tick))+remainder;
    seconds=(seconds+elapsed/1000)%86400;
    remainder=elapsed%1000;tick=now;
  }
  void manual(int minute,uint32_t now){valid=true;vehicle=false;seconds=((minute%1440+1440)%1440)*60;tick=now;remainder=0;}
  bool sync(int64_t utc,uint32_t at,uint32_t now){
    advance(now);
    if(utc<1704067200LL||utc>=4102444800LL||uint32_t(now-at)>10000||(vehicle&&source_tick==at))return false;
    seconds=int((utc+9*3600+uint32_t(now-at)/1000)%86400);
    valid=vehicle=true;source_tick=at;tick=now;remainder=0;return true;
  }
  int minute()const{return valid?seconds/60:-1;}
};
inline ScheduleClock schedule_clock;
inline int schedule_level(bool enabled,int minute,int day,int night,int day_level,int night_level,int fallback){
  if(!enabled||minute<0||day==night)return fallback;
  bool daytime=day<night?(minute>=day&&minute<night):(minute>=day||minute<night);
  return std::clamp(daytime?day_level:night_level,10,100);
}
}
