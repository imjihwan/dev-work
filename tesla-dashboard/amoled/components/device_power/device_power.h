#pragma once
#include "esphome/core/component.h"
#include "esphome/core/log.h"
#include "esphome/components/i2c/i2c.h"
#include "device_power_state.h"
namespace esphome::device_power {
class DevicePower : public PollingComponent, public i2c::I2CDevice {
 public:
  DevicePower():PollingComponent(5000){}
  device_power_ui::State state;
  void setup()override{update();}
  float get_setup_priority()const override{return setup_priority::DATA;}
  void update()override{
    uint8_t chip=0,status[2]{},percent=255,control=0;
    if(!read_byte(0x03,&chip)||chip!=0x4A||read_register(0x00,status,2)!=i2c::ERROR_OK||!read_byte(0x18,&control)){
      state.valid=false;status_set_warning();return;
    }
    if((status[0]&0x08)&&!read_byte(0xA4,&percent)){state.valid=false;status_set_warning();return;}
    auto next=device_power_ui::decode(status[0],status[1],percent,control&0x08,millis());
    if(!state.valid||state.battery!=next.battery||state.usb!=next.usb||state.charging!=next.charging||state.percent!=next.percent)
      ESP_LOGI("device_power","AXP2101: battery=%s USB=%s charging=%s SOC=%d%% gauge=%s",next.battery?"yes":"no",next.usb?"yes":"no",next.charging?"yes":"no",next.percent,(control&0x08)?"on":"off");
    state=next;status_clear_warning();
  }
};
}
