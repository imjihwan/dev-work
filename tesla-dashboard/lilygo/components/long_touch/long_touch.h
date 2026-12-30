#pragma once
#include "esphome/components/i2c/i2c.h"
#include "esphome/components/touchscreen/touchscreen.h"
#include "esphome/core/hal.h"

namespace esphome::long_touch {
class LongTouch : public touchscreen::Touchscreen, public i2c::I2CDevice {
 public:
  void set_reset_pin(GPIOPin *pin) { reset_pin_ = pin; }
  void set_interrupt_pin(InternalGPIOPin *pin) { interrupt_pin_ = pin; }
  void setup() override {
    reset_pin_->setup();
    reset_pin_->digital_write(false);
    delay(10);
    reset_pin_->digital_write(true);
    delay(100);
    x_raw_max_ = swap_x_y_ ? 639 : 179;
    y_raw_max_ = swap_x_y_ ? 179 : 639;
    const uint8_t cmd[] = {0xD0, 0x07, 0, 0};
    if (write(cmd, 4) != i2c::ERROR_OK) {
      set_i2c_address(0x3B);
      axs_ = true;
    }
    interrupt_pin_->setup();
    attach_interrupt_(interrupt_pin_, gpio::INTERRUPT_FALLING_EDGE);
    if (!axs_) {
      const uint8_t normal[][4] = {{0xD0, 0, 4, 0}, {0xD0, 0, 4, 0},
                                  {0xD0, 0, 0, 0}, {0xD0, 0, 0x0C, 0}, {0xD0, 0, 1, 0}};
      for (const auto &command : normal) {
        if (write(command, 4) != i2c::ERROR_OK) ESP_LOGW("long_touch", "Touch mode setup failed");
        delay(2);
      }
    }
    ESP_LOGI("long_touch", "Touch protocol: %s", axs_ ? "AXS15231" : "CST3530");
  }
  void update_touches() override {
    if (axs_) {
      const uint8_t cmd[11] = {0xB5, 0xAB, 0xA5, 0x5A, 0, 0, 0, 8};
      uint8_t data[8]{};
      if (write(cmd, 11) != i2c::ERROR_OK || read(data, 8) != i2c::ERROR_OK) return;
      if (data[0] || !data[1]) return;
      add_raw_touch_position_(0, ((data[2] & 15) << 8) | data[3], ((data[4] & 15) << 8) | data[5]);
      return;
    }
    const uint8_t cmd[] = {0xD0, 0x07, 0, 0};
    const uint8_t ack[] = {0xD0, 0, 2, 0xAB};
    uint8_t data[29]{};
    if (write(cmd, 4) != i2c::ERROR_OK || read(data, 9) != i2c::ERROR_OK) return;
    ESP_LOGV("long_touch", "Touch frame: %02X %02X %02X %02X %02X %02X %02X %02X %02X",
             data[0], data[1], data[2], data[3], data[4], data[5], data[6], data[7], data[8]);
    const uint8_t fingers = data[3] & 15;
    const uint8_t keys = data[3] >> 4;
    const uint8_t count = fingers + keys;
    if (count > 5) { write(ack, 4); return; }
    if (count > 1 && read(data + 9, (count - 1) * 5) != i2c::ERROR_OK) { write(ack, 4); return; }
    write(ack, 4);
    if (data[2] != 0xFF || !fingers) return;
    uint16_t sum = 0x55;
    for (uint8_t i = 0; i < count * 5; ++i) sum += data[4 + i];
    if (sum != (data[0] | (data[1] << 8))) return;
    for (uint8_t i = 0; i < fingers; ++i) {
      const uint8_t pos = 4 + (keys + i) * 5;
      if (!(data[pos + 4] >> 4)) continue;
      const uint16_t x = data[pos] | ((data[pos + 3] & 15) << 8);
      const uint16_t y = data[pos + 1] | ((data[pos + 3] & 0xF0) << 4);
      ESP_LOGV("long_touch", "Raw touch: %u,%u", x, y);
      if (x <= 179 && y <= 639) add_raw_touch_position_(data[pos + 4] & 15, x, y);
    }
  }
 protected:
  GPIOPin *reset_pin_{};
  InternalGPIOPin *interrupt_pin_{};
  bool axs_{false};
};
}
