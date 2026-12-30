#pragma once
#include "ui_helpers.h"
#include "device_power_state.h"
namespace amoled_ui {
using namespace dashboard_ui;
// Only the status corner opens a connection sheet; no driving widgets are selectable.
inline int hit_test(int x,int y,bool open){
  if(x<0||x>=480||y<0||y>=480)return 0;
  if(!open)return x>=384&&y>=384?1:0;
  if(x>=388&&y<100)return 2;
  return x>=56&&x<424&&y>=324&&y<388?3:0;
}
inline void power_status(Display&d,Fonts f,Palette p,const device_power_ui::State&s,uint32_t now){
  const bool known=s.fresh(now);Color c=known&&s.charging?p.green:known&&s.percent>=0&&s.percent<=20?p.red:p.secondary;
  if(known&&!s.battery&&s.usb){
    d.rectangle(338,46,14,11,c);d.line(341,42,341,46,c);d.line(349,42,349,46,c);d.line(345,57,345,63,c);
    center(d,396,42,f.caption,c,p.bg,"USB");return;
  }
  rounded(d,331,46,29,15,4,c,p.bg);rounded(d,333,48,25,11,2,p.bg,c);rounded(d,362,51,3,5,1,c,p.bg);
  if(known&&s.percent>=0){int w=std::clamp(int(s.percent*.21f),0,21);if(w)rounded(d,335,50,w,7,2,c,p.bg);dashboard_ui::number(d,398,42,f.caption,c,p.bg,"%d%%",s.percent);}
  else center(d,398,42,f.caption,p.quiet,p.bg,"--%");
  if(known&&s.charging){d.line(316,43,310,53,c);d.line(310,53,317,53,c);d.line(317,53,311,63,c);}
}
inline void render(Display&d,TeslaBLEVehicle*car,Fonts f,bool open,uint32_t notice,SpeedMotion&motion,const device_power_ui::State&power={}){
  auto p=palette(0);uint32_t now=esphome::millis();bool linked=car->is_connected();
  bool live=fresh(linked,car->dash_speed_at,now,2000)&&std::isfinite(car->dash_speed)&&car->dash_speed>=0;
  bool charge=fresh(linked,car->dash_charge_at,now,65000);
  float speed=motion.update(car->dash_speed,live,now);
  car->dash_want_temperature=false;car->dash_want_tpms=false;
  d.fill(p.bg);
  if(!open){
    power_status(d,f,p,power,now);
    if(live)speed_number(d,240,116,f.speed,p.text,p.bg,speed);
    else center(d,240,165,f.speed,p.quiet,p.bg,"--");
    center(d,240,270,f.body,p.secondary,p.bg,"km/h");
    Color battery=p.quiet;
    if(charge&&std::isfinite(car->dash_battery))battery=car->dash_battery<40?p.red:car->dash_battery<80?Color(255,179,64):p.green;
    rounded(d,68,352,30,16,4,p.secondary,p.bg);rounded(d,70,354,26,12,2,p.bg,p.secondary);rounded(d,100,357,3,6,1,p.secondary,p.bg);
    if(charge&&std::isfinite(car->dash_battery)){int w=std::clamp(int(car->dash_battery*.22f),0,22);if(w)rounded(d,72,356,w,8,2,battery,p.bg);dashboard_ui::number(d,153,343,f.value,battery,p.bg,"%.0f%%",car->dash_battery);}
    else center(d,153,343,f.value,p.quiet,p.bg,"--%");
    if(charge&&std::isfinite(car->dash_range))dashboard_ui::number(d,327,346,f.heading,p.secondary,p.bg,"%.0f km",car->dash_range);
    else center(d,327,346,f.heading,p.quiet,p.bg,"-- km");
    rounded(d,427,427,10,10,5,!linked?p.red:live?p.green:p.accent,p.bg);
    return;
  }
  text(d,56,58,f.heading,p.text,p.bg,"차량 연결");
  rounded(d,395,47,38,38,19,p.surface,p.bg);d.line(407,59,421,73,p.secondary);d.line(421,59,407,73,p.secondary);
  bool pending=linked&&car->dash_pair_result==1;
  bool cooldown=linked&&notice&&now-notice<60000;
  bool moving=live&&car->dash_speed>0;
  const char*title=!linked?"차량을 찾고 있어요":live?"연결되었습니다":"주행 정보 수신 대기";
  if(pending)title="차량에서 승인해 주세요";
  else if(linked&&car->dash_pair_result==2)title="등록 완료";
  else if(linked&&car->dash_pair_result==3)title="등록을 다시 시도하세요";
  center(d,240,164,f.heading,p.text,p.bg,title);
  center(d,240,222,f.body,p.secondary,p.bg,pending?"키카드를 대고 승인해 주세요":!linked?"차량 가까이에서 연결하세요":"등록한 차량에 자동 연결됩니다");
  dashboard_ui::number(d,240,270,f.caption,p.secondary,p.bg,"D %u/%u   C %u   S %u   K %u",
      unsigned(car->dash_drive_responses),unsigned(car->dash_drive_requests),unsigned(car->dash_charge_responses),
      unsigned(car->dash_speed_present),unsigned(car->dash_key_rejected));
  bool disabled=pending||cooldown||moving;
  rounded(d,56,324,368,64,22,disabled?p.surface:p.accent,p.bg);
  if(cooldown&&!pending&&!moving)dashboard_ui::number(d,240,345,f.body,p.secondary,p.surface,"%u초 후 다시 등록",unsigned((60000-(now-notice)+999)/1000));
  else center(d,240,345,f.body,disabled?p.secondary:p.white,disabled?p.surface:p.accent,!linked?"다시 검색":moving?"정차 후 등록 가능":pending?"승인 대기 중":"차량 키 등록");
}
}
