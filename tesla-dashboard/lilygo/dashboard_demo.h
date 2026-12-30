#pragma once
#include <cmath>
#include <cstdint>
#include <string>
namespace dashboard_ui {
struct DemoVehicle {
  float dash_speed=0,dash_battery=80,dash_range=400,dash_temperature=20,dash_power=0;
  float dash_tpms[4]={2.5f,2.5f,2.5f,2.5f};
  float dash_nav_km=0,dash_nav_minutes=0;
  std::string dash_gear="P",dash_destination="DEMO ROUTE";
  int dash_pair_result=0;
  bool dash_key_rejected=false;
  uint32_t dash_drive_rx_at=0;
  uint32_t dash_speed_at=0,dash_charge_at=0,dash_gear_at=0,dash_power_at=0,dash_nav_at=0,dash_temp_at=0,dash_tpms_at=0;
  uint32_t dash_temp_poll_at=0,dash_tpms_poll_at=0;
  bool dash_want_temperature=false,dash_want_tpms=false;
  bool is_connected() const {return true;}
  void update(uint32_t now,uint32_t start){
    uint32_t elapsed=now-start, sample=elapsed/500*500;
    float t=float(sample%60000)/1000;
    const float times[]={0,3,17,23,35,38,40,42,45,53,60};
    const float speeds[]={0,0,120,120,0,0,8,0,0,80,0};
    int segment=0;while(segment<9&&t>=times[segment+1])++segment;
    float slope=(speeds[segment+1]-speeds[segment])/(times[segment+1]-times[segment]);
    dash_speed=speeds[segment]+slope*(t-times[segment]);
    dash_gear=t<3||(t>=42&&t<45)?"P":t>=35&&t<38?"N":t>=38&&t<42?"R":"D";
    dash_power=dash_speed<.1f?0:slope*12;
    float wave=(1-std::cos(t*6.2831853f/60))*.5f;
    dash_battery=90-65*wave;dash_range=dash_battery*5.1f;
    dash_temperature=18+12*wave;
    for(int i=0;i<4;++i)dash_tpms[i]=2.2f+.4f*wave+.03f*i;
    dash_nav_km=42*(1-t/60);dash_nav_minutes=50*(1-t/60);
    uint32_t stamp=now-(elapsed-sample);if(!stamp)stamp=1;
    dash_drive_rx_at=dash_speed_at=dash_charge_at=dash_gear_at=dash_power_at=dash_nav_at=dash_temp_at=dash_tpms_at=stamp;
  }
};
}
