#pragma once
#include <algorithm>
#include <array>
#include <cstdint>
#include <string>
namespace nav_bridge {
struct State {
  bool active = false, icon = false, connected = false;
  uint32_t received = 0, packets = 0;
  std::string distance, road, total, remain, eta;
  std::array<uint8_t, 288> pixels{};
  std::array<uint8_t, 2592> smooth_pixels{};
  bool smooth = false;
  uint16_t icon_id = 0, expected_icon = 0;
  bool live(uint32_t now) const { return active && uint32_t(now - received) < 12000; }
  void clear() {
    active = false;
    icon = false;
    smooth = false;
    icon_id = expected_icon = 0;
    distance.clear();
    road.clear();
    total.clear();
    remain.clear();
    eta.clear();
  }
};
inline State state;
// Validate each field independently before handing the text to a font or
// committing any part of the message. Reject truncated or non-scalar UTF-8.
inline bool valid_label(const uint8_t* p, size_t len) {
  for (size_t i = 0; i < len;) {
    const uint8_t lead = p[i++];
    if (lead < 0x80) {
      if (lead < 32 || lead == 127) return false;
      continue;
    }
    if (lead < 0xc2 || lead > 0xf4) return false;
    const unsigned extra = lead < 0xe0 ? 1 : lead < 0xf0 ? 2 : 3;
    if (len - i < extra) return false;
    const uint8_t b = p[i];
    if ((lead == 0xc2 && b < 0xa0) || (lead == 0xe0 && b < 0xa0) || (lead == 0xed && b >= 0xa0) ||
        (lead == 0xf0 && b < 0x90) || (lead == 0xf4 && b >= 0x90))
      return false;
    for (unsigned j = 0; j < extra; ++j)
      if ((p[i++] & 0xc0) != 0x80) return false;
  }
  return true;
}
struct Receiver {
  std::array<uint8_t, 2700> buffer{};
  size_t used = 0;
  uint32_t at = 0;
  void clear() {
    used = 0;
    state.clear();
  }
  bool frame(uint32_t now) {
    if (used < 7 || buffer[0] != 'N' || buffer[1] != 'V') return false;
    size_t size = buffer[3] | size_t(buffer[4]) << 8;
    if (size != used) return false;
    if (buffer[2] == 4) {
      if (size != 2599 || !(buffer[5] || buffer[6])) return false;
      const bool legacy = state.active && state.icon && !state.smooth;
      state.icon_id = buffer[5] | uint16_t(buffer[6]) << 8;
      std::copy_n(buffer.data() + 7, 2592, state.smooth_pixels.begin());
      if (legacy) {
        ++state.packets;
        return true;
      }
      state.smooth = true;
      state.icon = state.expected_icon != 0 && state.expected_icon == state.icon_id;
      ++state.packets;
      return true;
    }
    if (buffer[2] == 3) {
      if (size < 13 || buffer[5] > 3) return false;
      const int limits[] = {24, 96, 24, 32, 24};
      size_t expected = 13;
      for (int i = 0; i < 5; ++i) {
        if (buffer[6 + i] > limits[i]) return false;
        expected += buffer[6 + i];
      }
      if (expected != size) return false;
      const uint16_t wanted = buffer[11] | uint16_t(buffer[12]) << 8;
      if (bool(buffer[5] & 2) != bool(wanted)) return false;
      size_t start = 13;
      for (int i = 0; i < 5; ++i) {
        if (!valid_label(buffer.data() + start, buffer[6 + i])) return false;
        start += buffer[6 + i];
      }
      std::string values[5];
      size_t pos = 13;
      for (int i = 0; i < 5; ++i) {
        values[i].assign(reinterpret_cast<char*>(buffer.data() + pos), buffer[6 + i]);
        pos += buffer[6 + i];
      }
      state.active = buffer[5] & 1;
      state.distance = values[0];
      state.road = values[1];
      state.total = values[2];
      state.remain = values[3];
      state.eta = values[4];
      state.expected_icon = wanted;
      state.smooth = state.icon_id != 0;
      state.icon =
          (buffer[5] & 2) && state.smooth && state.expected_icon != 0 && state.expected_icon == state.icon_id;
      state.received = now;
      ++state.packets;
      return true;
    }
    if (buffer[2] != 1 || used < 8 || buffer[5] > 3 || buffer[6] > 24 || buffer[7] > 96) return false;
    bool active = buffer[5] & 1, icon = buffer[5] & 2;
    size_t header = 8;
    size_t expected = header + buffer[6] + buffer[7] + (icon ? 288 : 0);
    if (expected != size) return false;
    std::string dist(reinterpret_cast<char*>(buffer.data() + header), buffer[6]);
    std::string road(reinterpret_cast<char*>(buffer.data() + header + buffer[6]), buffer[7]);
    if (!valid_label(buffer.data() + header, buffer[6]) ||
        !valid_label(buffer.data() + header + buffer[6], buffer[7]))
      return false;
    state.icon_id = state.expected_icon = 0;
    state.active = active;
    state.icon = icon;
    state.distance = dist;
    state.road = road;
    state.smooth = false;
    state.total.clear();
    state.remain.clear();
    state.eta.clear();
    if (icon) std::copy_n(buffer.data() + header + buffer[6] + buffer[7], 288, state.pixels.begin());
    state.received = now;
    ++state.packets;
    return true;
  }
  bool receive(const uint8_t* data, size_t len, uint32_t now) {
    if (uint32_t(now - at) > 2000) used = 0;
    at = now;
    if (!len || len > buffer.size() - used) {
      used = 0;
      return false;
    }
    std::copy_n(data, len, buffer.begin() + used);
    used += len;
    if (used >= 5) {
      size_t size = buffer[3] | size_t(buffer[4]) << 8;
      if (buffer[0] != 'N' || buffer[1] != 'V' || (buffer[2] != 1 && buffer[2] != 3 && buffer[2] != 4) ||
          size < 7 || size > buffer.size() || used > size) {
        used = 0;
        return false;
      }
      if (used == size) {
        bool ok = frame(now);
        used = 0;
        return ok;
      }
    }
    return false;
  }
};
inline Receiver receiver;
}  // namespace nav_bridge
