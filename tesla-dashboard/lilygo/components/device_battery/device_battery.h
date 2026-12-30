#pragma once
#include "esphome/core/component.h"
#include "esphome/core/hal.h"
#include "esphome/components/i2c/i2c.h"
#include <cmath>
#include <algorithm>
namespace esphome::device_battery {
class DeviceBattery : public PollingComponent, public i2c::I2CDevice {
 public:
  float voltage=NAN, percent=NAN;
  bool charging=false, usb=false;
  uint32_t sampled_at=0;
  bool valid() const {return sampled_at && millis()-sampled_at<15000 && std::isfinite(percent);}
  void setup() override { enable_adc(); }
  bool enable_adc() {
    uint8_t config;
    if(!read_byte(0x02,&config))return false;
    // SY6970 continuous ADC; preserve charger configuration.
    return write_byte(0x02,config|0xC0);
  }
  void update() override {
    uint8_t config,bat,status;
    if(!read_byte(0x02,&config))return;
    if(!(config&0x40)){enable_adc();return;}
    if(!read_byte(0x0E,&bat)||!read_byte(0x0B,&status))return;
    const uint8_t raw=bat&0x7F;
    const float v=(2304+raw*20)/1000.0f;
    const int charge=(status>>3)&3,source=(status>>5)&7;
    usb=source>0&&source<7;charging=usb&&(charge==1||charge==2);
    sampled_at=millis();
    if(!raw||v<3.0f||v>4.45f){voltage=percent=NAN;return;}
    voltage=std::isfinite(voltage)?voltage*.75f+v*.25f:v;
    const float volts[]={3.0f,3.3f,3.5f,3.65f,3.75f,3.85f,4.0f,4.2f};
    const float soc[]={0,5,10,20,40,60,80,100};
    percent=100;
    for(int i=1;i<8;++i)if(voltage<=volts[i]){percent=soc[i-1]+(soc[i]-soc[i-1])*(voltage-volts[i-1])/(volts[i]-volts[i-1]);break;}
    percent=std::clamp(percent,0.0f,100.0f);
    ESP_LOGI("device_battery","Battery %.3f V, estimate %.0f%%, USB=%d charging=%d",voltage,percent,usb,charging);
  }
};
}
