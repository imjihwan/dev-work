#pragma once
#include <cstdint>
namespace device_power_ui {
struct State {
  bool valid=false,battery=false,usb=false,charging=false;
  int percent=-1;
  uint32_t sampled=0;
  bool fresh(uint32_t now)const{return valid&&uint32_t(now-sampled)<15000;}
};
inline State decode(uint8_t status0,uint8_t status1,uint8_t percent,bool gauge,uint32_t now){
  State s;s.valid=true;s.sampled=now;s.battery=status0&0x08;s.usb=status0&0x20;
  s.charging=s.battery&&((status1>>5)==1);
  s.percent=s.battery&&gauge&&percent<=100?percent:-1;
  return s;
}
}
