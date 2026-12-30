#pragma once

// Reference and cached renderer use the same generated fonts and independent
// interpolation state. A skipped render must keep every pixel, even at expiry.
inline void check_frames(dashboard_ui::Fonts f) {
  using namespace dashboard_ui;
  Display reference, retained;
  TeslaBLEVehicle car;
  SettingsFrameCache cache;
  SpeedMotion a, b;
  int frames = 0, drawn = 0;
  int left = 4, right = 1, theme = 0, mode = 0, tab = 0;
  bool settings = false, charging = false, demo = false;
  float board = 55;
  auto step = [&](uint32_t now) {
    esphome::simulated_now = now;
    retained.painted = retained.full_frame = false;
    render(reference, &car, f, left, right, mode, settings, tab, 0, theme, 2, 0, &a, nullptr, demo, board,
           charging);
    render(retained, &car, f, left, right, mode, settings, tab, 0, theme, 2, 0, &b, &cache, demo, board, charging);
    assert(retained.painted == retained.full_frame);
    assert(std::equal(reference.pixels.begin(), reference.pixels.end(), retained.pixels.begin(),
                      [](const auto& x, const auto& y) { return x.r == y.r && x.g == y.g && x.b == y.b; }));
    ++frames;
    drawn += retained.painted;
  };
  // 20 s cruise with identical samples arriving every 500 ms.
  for (uint32_t now = 100000; now < 120000; now += 100) {
    if (now % 500 == 0) car.dash_speed_at = car.dash_gear_at = car.dash_nav_at = car.dash_power_at = now;
    step(now);
  }
  assert(drawn == 20);
  for (uint32_t now = 120000; now < 140000; now += 100) {
    if (now % 500 == 0) {
      car.dash_speed_at = car.dash_gear_at = car.dash_nav_at = car.dash_power_at = now;
      car.dash_speed = 88 + (now - 120000) / 250;
    }
    step(now);
  }
  std::cout << "Frame cache: cruise 20/200, ramp " << drawn - 20 << "/200 full writes. ";
  for (int i = 1; i <= 6; ++i) {
    left = i;
    right = 7 - i;
    mode = i % 3;
    theme = i % 2;
    car.dash_speed_at = car.dash_gear_at = car.dash_power_at = car.dash_nav_at = 140000;
    step(140000);
    car.dash_tpms[i % 4] += 0.1f;
    car.dash_battery--;
    car.dash_range--;
    car.dash_nav_km--;
    car.dash_nav_minutes--;
    car.dash_power--;
    car.dash_temperature++;
    step(140000);
    car.dash_destination = i % 2 ? "서울" : "주차장";
    step(140000);
    board = i * 10;
    step(140000);
    charging = !charging;
    step(140000);
    settings = true;
    tab = i % 3;
    step(140000);
    car.connected = false;
    step(140000);
    settings = false;
    step(140000);
    car.connected = true;
    step(140000);
    demo = !demo;
    step(140000);
  }
  left = 4;
  right = 1;
  board = NAN;
  step(141999);
  step(142000);
  step(164899);
  step(164900);
  nav_bridge::state.connected = true;
  step(179000);
  auto& nav = nav_bridge::state;
  nav.active = true;
  nav.distance = "300 m";
  nav.remain = "16분";
  nav.eta = "12:23";
  nav.received = 179000;
  ++nav.packets;
  for (uint32_t now : {179000, 179999, 180000, 190999, 191000}) step(now);
  nav_bridge::receiver.clear();
  nav.connected = false;
  step(191100);
  cache.invalidate();
  step(191100);
  assert(retained.full_frame);
  // Fixed seed. Change one source per frame so a second invalidation
  // cannot hide a missing key. Cross the millis() wrap in the same run.
  uint32_t seed = 1234, t = 0xffff0000U;
  auto random = [&](unsigned n) {
    seed = seed * 1664525U + 1013904223U;
    return (seed >> 8) % n;
  };
  for (unsigned i = 0; i < 2400; ++i) {
    t += random(201);
    switch (random(26)) {
      case 0:
        car.dash_gear = random(2) ? "D" : "R";
        car.dash_gear_at = t;
        break;
      case 1:
        car.dash_speed = random(5) ? random(351) : NAN;
        car.dash_speed_at = t;
        break;
      case 2:
        car.dash_battery = random(101);
        car.dash_charge_at = t;
        break;
      case 3:
        car.dash_range = random(600);
        car.dash_charge_at = t;
        break;
      case 4:
        car.dash_temperature = random(50);
        car.dash_temp_at = t;
        break;
      case 5:
        car.dash_tpms[random(4)] = random(45) / 10.f;
        car.dash_tpms_at = t;
        break;
      case 6:
        car.dash_power = int(random(200)) - 50;
        car.dash_power_at = t;
        break;
      case 7:
        car.dash_nav_km = random(200);
        car.dash_nav_at = t;
        break;
      case 8:
        left = random(7);
        break;
      case 9:
        right = random(7);
        break;
      case 10:
        theme ^= 1;
        break;
      case 11:
        mode = random(3);
        break;
      case 12:
        charging = !charging;
        break;
      case 13:
        board = random(101);
        break;
      case 14:
        demo = !demo;
        break;
      case 15:
        car.connected = !car.connected;
        break;
      case 16:
        settings = random(4) == 0;
        break;
      case 17:
        tab = random(3);
        break;
      case 18:
        nav.connected = !nav.connected;
        break;
      case 19:
        nav.active = !nav.active;
        nav.received = t;
        ++nav.packets;
        break;
      case 20:
        nav.distance = random(2) ? "100 m" : "3 km";
        ++nav.packets;
        break;
      case 21:
        car.dash_pair_result = random(4);
        break;
      case 23:
        car.dash_gear = random(2) ? "P" : "N";
        car.dash_gear_at = t;
        break;
      case 24:
        car.dash_destination = random(2) ? "서울" : "서울숲";
        car.dash_nav_at = t;
        break;
      case 25:
        car.dash_nav_minutes = random(300);
        car.dash_nav_at = t;
        break;
      case 22:
        car.dash_key_rejected = !car.dash_key_rejected;
        break;
    }
    step(t);
  }
  nav_bridge::receiver.clear();
  nav.connected = false;
  esphome::simulated_now = 100000;
  std::cout << frames << " frames pixel-identical with full rendering.\n";
}

// Compare solid colors on the RGB565 component grid. This is a regression
// test for the palette, not a measurement of the physical display in daylight.
inline void check_palette() {
  const auto luminance = [](esphome::Color c) {
    const auto linear = [](double u) {
      return u <= .04045 ? u / 12.92 : std::pow((u + .055) / 1.055, 2.4);
    };
    return .2126 * linear((c.r >> 3) / 31.) + .7152 * linear((c.g >> 2) / 63.) +
           .0722 * linear((c.b >> 3) / 31.);
  };
  const auto contrast = [&](esphome::Color a, esphome::Color b) {
    const auto x = luminance(a), y = luminance(b);
    return (std::max(x, y) + .05) / (std::min(x, y) + .05);
  };
  for (int theme : {0, 1}) {
    const auto p = dashboard_ui::palette(theme);
    double speed = contrast(p.text, p.bg);
    double labels = std::min({contrast(p.secondary, p.bg), contrast(p.quiet, p.bg),
                             contrast(p.accent, p.bg), contrast(p.green, p.bg), contrast(p.red, p.bg),
                             contrast(p.white, p.accent), contrast(p.accent, p.tint),
                             contrast(p.white, p.text), contrast(p.white, dashboard_ui::amber(p)),
                             contrast(dashboard_ui::amber(p), p.bg),
                             contrast(p.secondary, p.card), contrast(p.text, p.raised),
                             contrast(p.secondary, p.surface)});
    assert(speed >= 14 && labels >= 4.5);
    std::printf("RGB565 theme=%d speed=%.2f minimum tested label=%.2f\n", theme, speed, labels);
  }
}

// Check the parked artwork separately so it cannot overwrite the gear strip,
// power sweeps, status caption or the panels, including translucent pixels.
inline void check_parked_art() {
  using namespace dashboard_ui;
  for (const auto id : model_y_l::pixels) assert(id < std::size(model_y_l::palette));
  for (int theme : {0, 1}) {
    const auto p = palette(theme);
    Display frame;
    frame.fill(p.bg);
    parked_car(frame, p);
    int painted = 0;
    for (int y = 0; y < 180; ++y)
      for (int x = 0; x < 640; ++x) {
        auto c = frame.pixels[y * 640 + x];
        if (c.r == p.bg.r && c.g == p.bg.g && c.b == p.bg.b) continue;
        assert(y >= 40 && y < 142);
        assert(std::min(x, 639 - x) >= arc_x4(y) / 4 + 8);
        ++painted;
      }
    assert(painted > 11000);
  }
  std::cout << "Model Y L: palette and day/night artwork clearances passed.\n";
}

inline void check_instruments(dashboard_ui::Fonts f) {
  check_parked_art();
  check_palette();
  using namespace dashboard_ui;
  Display dial;
  int clearance = 640;
  for (int v = 0; v <= 350; ++v) {
    dial.fill(esphome::Color());
    speed_number(dial, 320, 42, f.speed, esphome::Color(255, 255, 255), esphome::Color(), v);
    assert(dial.texts.size() == std::to_string(v).size());
    for (auto& text : dial.texts) assert(!text.clipped && text.y >= 39 && text.y + text.h <= 143);
    for (int y = 0; y < 180; ++y) {
      for (int x = 0; x < 640; ++x) {
        if (!dial.pixels[640 * y + x].r) continue;
        const int inner = (arc_x4(y) + 11 + 3) / 4;
        clearance = std::min(clearance, std::min(x, 639 - x) - inner);
      }
    }
  }
  assert(clearance >= 6);
  TeslaBLEVehicle car;
  for (int kw : {-250, -100, -35, 0, 65, 400, 500}) {
    car.dash_power = kw;
    car.dash_power_at = 10000;
    int level = power_level(car, true, 11999);
    assert(level >= -144 && level <= 144 && ((level > 0) - (level < 0)) == ((kw > 0) - (kw < 0)));
    assert(!power_level(car, true, 12000) && !power_level(car, false, 10000));
  }
  int previous = -144;
  for (int kw = -250; kw <= 500; ++kw) {
    car.dash_power = kw;
    const int level = power_level(car, true, 11999);
    assert(level % 4 == 0 && level >= previous && level <= 144);
    if (std::abs(kw) <= 1) assert(level == 0);
    if (kw == -2 || kw == 2) assert(level != 0);
    if (kw == -25) assert(level == -72);
    if (kw == 15) assert(level == 28);
    if (kw == 100) assert(level == 72 && power_fraction(kw) == 0.25f);
    previous = level;
  }
  car.dash_power = NAN;
  assert(!power_level(car, true, 11000));
  std::cout << "Dial: 351 speeds, minimum clearance " << clearance << " px. Drive, regen and expiry passed.\n";
}
