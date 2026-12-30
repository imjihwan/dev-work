#pragma once
#include <sstream>

inline void check_nav_packets(std::istream& vectors) {
  auto& rx = nav_bridge::receiver;
  auto& state = nav_bridge::state;
  rx.clear();
  unsigned cases = 0, trials = 0, seed = 37;
  auto random = [&](unsigned n) {
    seed = seed * 1664525U + 1013904223U;
    return (seed >> 8) % n;
  };
  for (std::string line; std::getline(vectors, line);) {
    std::istringstream input(line);
    std::string fields[8];
    for (auto& f : fields) assert(std::getline(input, f, '|'));
    auto& hex = fields[7];
    if (!hex.empty() && hex.back() == '\r') hex.pop_back();
    std::vector<uint8_t> bytes;
    for (size_t i = 0; i < hex.size(); i += 2) bytes.push_back(std::stoul(hex.substr(i, 2), nullptr, 16));
    for (unsigned i = 0; i < 100; ++i) {
      // Discard a truncated prefix after two seconds, including across wrap.
      const uint32_t now = 500;
      const size_t prefix = 1 + random(bytes.size() - 1);
      assert(!rx.receive(bytes.data(), prefix, now - 2001));
      for (size_t pos = 0; pos < bytes.size();) {
        const size_t n = std::min<size_t>(1 + random(29), bytes.size() - pos);
        assert(rx.receive(bytes.data() + pos, n, now) == (pos + n == bytes.size()));
        pos += n;
      }
      assert(state.active == (fields[0] == "1") && state.expected_icon == std::stoi(fields[1]));
      auto bounded = [](std::string value, size_t limit) {
        if (value.size() <= limit) return value;
        while (limit && (uint8_t(value[limit]) & 0xc0) == 0x80) --limit;
        return value.substr(0, limit);
      };
      assert(state.distance == bounded(fields[2], 24) && state.road == bounded(fields[3], 96));
      assert(state.total == bounded(fields[4], 24) && state.remain == bounded(fields[5], 32) &&
             state.eta == bounded(fields[6], 24));
      const auto count = state.packets;
      auto bad = bytes;
      ++bad[6 + random(5)];
      assert(!rx.receive(bad.data(), bad.size(), now + 100));
      bad = bytes;
      bad[5] ^= 2;
      assert(!rx.receive(bad.data(), bad.size(), now + 100));
      if (bytes.size() > 13) {
        bad = bytes;
        bad[13 + random(bytes.size() - 13)] = 0xff;
        assert(!rx.receive(bad.data(), bad.size(), now + 100));
      }
      assert(state.packets == count && state.received == now && !state.live(now + 12000));
      ++trials;
    }
    ++cases;
  }
  assert(cases == 5);
  // A split code point spanning adjacent fields must be rejected too.
  const uint8_t split[] = {'N', 'V', 1, 11, 0, 1, 1, 2, 0xea, 0xb0, 0x80};
  assert(!rx.receive(split, sizeof(split), 800));
  for (auto bytes : std::vector<std::vector<uint8_t>>{{0},
                                                      {0xc0, 0x80},
                                                      {0xed, 0xa0, 0x80},
                                                      {0xef, 0xbf},
                                                      {0xf0, 0x80, 0x80, 0x80},
                                                      {0xf4, 0x90, 0x80, 0x80},
                                                      {0xf5, 0x80, 0x80, 0x80}}) {
    assert(!nav_bridge::valid_label(bytes.data(), bytes.size()));
  }
  std::array<uint8_t, 2599> image{'N', 'V', 4, 39, 10, 0, 1};
  assert(rx.receive(image.data(), image.size(), 2000));
  assert(state.icon && state.received == 500 && !state.live(12500));
  std::array<uint8_t, 8 + 288> legacy{'N', 'V', 1, 40, 1, 3, 0, 0};
  assert(rx.receive(legacy.data(), legacy.size(), 2200));
  assert(rx.receive(image.data(), image.size(), 2500));
  assert(state.icon && !state.smooth && !state.expected_icon && state.received == 2200);
  rx.clear();
  std::cout << "Navigation: " << cases << " shared Android vectors, " << trials
            << " fragmented streams, UTF-8 and icon lifetime passed.\n";
}
