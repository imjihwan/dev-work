#pragma once
#include "esphome/components/display/display.h"
#include "esphome/components/font/font.h"
#include "esphome/components/tesla_ble_vehicle/tesla_ble_vehicle.h"
#include <cmath>
#include <algorithm>
#include <cstdarg>
#include <array>
#include <string_view>
#include "car_top_asset.h"
#include "dashboard_schedule.h"
#include "nav_bridge.h"

namespace dashboard_ui {
using esphome::Color;
using esphome::display::Display;
using esphome::display::TextAlign;
using esphome::font::Font;
using esphome::tesla_ble_vehicle::TeslaBLEVehicle;
struct Fonts {
  Font *caption, *body, *value, *speed, *heading, *compact, *detail;
};
struct Palette {
  Color bg, card, surface, raised, text, secondary, quiet, line, accent, tint, white, red, green, shadow;
};
inline Palette palette(int theme) {
  if (theme == 1)
    return {Color(238, 243, 248), Color(222, 231, 240), Color(217, 227, 239), Color(255, 255, 255),
            Color(8, 24, 42),     Color(57, 79, 99),    Color(88, 110, 130),  Color(177, 194, 213),
            Color(0, 92, 165),    Color(203, 226, 246), Color(255, 255, 255), Color(179, 43, 23),
            Color(0, 111, 90),    Color(91, 125, 154)};
  return {Color(3, 7, 15),      Color(18, 29, 43),    Color(14, 23, 35),    Color(47, 65, 85),
          Color(240, 248, 255), Color(169, 190, 210), Color(124, 148, 170), Color(42, 61, 81),
          Color(99, 221, 255),  Color(13, 49, 69),    Color(3, 18, 32),     Color(255, 110, 93),
          Color(84, 233, 190),  Color(12, 35, 65)};
}
inline const char* const choices[] = {"기어", "배터리", "주행거리", "외기온", "내비", "공기압", "출력·회생"};
inline constexpr int CHOICE_COUNT = 6, CHOICE_PITCH = 84, CHOICE_WIDTH = 79;
inline constexpr int CHOICE_Y = 58, CHOICE_HEIGHT = 112;
inline constexpr int choice_x(int i) { return 129 + i * CHOICE_PITCH; }
inline bool fresh(bool connected, uint32_t at, uint32_t now, uint32_t limit) {
  return connected && at && now - at < limit;
}
inline Color blend(Color a,Color b,float t){return Color(uint8_t(a.r+(b.r-a.r)*t),uint8_t(a.g+(b.g-a.g)*t),uint8_t(a.b+(b.b-a.b)*t));}

inline void rounded(Display &d,int x,int y,int w,int h,int r,Color fill,Color under){
  r=std::min(r,std::min(w,h)/2);if(w<=0||h<=0)return;
  d.filled_rectangle(x+r,y,w-2*r,h,fill);d.filled_rectangle(x,y+r,w,h-2*r,fill);
  for(int j=0;j<r;++j)for(int i=0;i<r;++i){float dx=r-i-0.5f,dy=r-j-0.5f;float a=std::clamp(r+0.5f-std::sqrt(dx*dx+dy*dy),0.0f,1.0f);Color c=blend(under,fill,a);
    d.draw_pixel_at(x+i,y+j,c);d.draw_pixel_at(x+w-1-i,y+j,c);d.draw_pixel_at(x+i,y+h-1-j,c);d.draw_pixel_at(x+w-1-i,y+h-1-j,c);
  }
}
inline uint32_t codepoint(const char *&s){uint8_t c=*s++;if(c<128)return c;int n=c<224?1:c<240?2:3;uint32_t v=c&((1<<(6-n))-1);while(n--&&*s)v=(v<<6)|(static_cast<uint8_t>(*s++)&63);return v;}
inline int ink_top(Font *f,const char *s){int top=10000;while(*s){auto*g=f->find_glyph(codepoint(s));if(g && g->width>1 && g->height>1)top=std::min(top,g->offset_y);}return top==10000?0:top;}
inline void text(Display &d,int x,int y,Font *f,Color c,Color bg,const char *s,TextAlign a=TextAlign::TOP_LEFT){d.print(x,y-ink_top(f,s),f,c,a,s,bg);}
inline void center(Display &d,int x,int y,Font*f,Color c,Color bg,const char*s){text(d,x,y,f,c,bg,s,TextAlign::TOP_CENTER);}
inline void number(Display&d,int x,int y,Font*f,Color c,Color bg,const char*fmt,...){char b[128];va_list a;va_start(a,fmt);vsnprintf(b,sizeof(b),fmt,a);va_end(a);center(d,x,y,f,c,bg,b);}
inline void car_top(Display&d,int cx,int y,Color bg){
  for(int yy=0;yy<car_top_h;++yy)for(int xx=0;xx<car_top_w;++xx){
    const uint8_t *px=car_top_rgba+(yy*car_top_w+xx)*4;
    if(px[3])d.draw_pixel_at(cx-car_top_w/2+xx,y+yy,blend(bg,Color(px[0],px[1],px[2]),px[3]/255.0f));
  }
}
inline int battery_height(float percent) { return std::clamp(int(std::round(percent * 0.66f)), 0, 66); }
inline void device_power(Display& d, Fonts, Palette p, float percent, bool charging) {
  // Slim board battery. The separate vehicle gauge belongs to the side panel.
  rounded(d, 10, 55, 7, 70, 3, p.line, p.bg);
  d.filled_rectangle(12, 52, 3, 2, p.line);
  if (!std::isfinite(percent)) return;
  int height = battery_height(percent);
  if (height > 0)
    d.filled_rectangle(12, 123 - height, 3, height, percent < 20 ? p.red : charging ? p.green : p.secondary);
}
inline void status_icons(Display& d, Palette p, int phone, int link) {
  const auto c = phone == 0 ? p.quiet : phone == 1 ? p.accent : p.green;
  rounded(d, 7, 13, 13, 21, 3, c, p.bg);
  rounded(d, 9, 15, 9, 17, 2, p.bg, c);
  d.filled_rectangle(12, 29, 3, 1, c);
  const auto car = link == 0 ? p.red : link == 1 ? p.accent : p.green;
  rounded(d, 6, 151, 15, 9, 3, car, p.bg);
  rounded(d, 8, 153, 11, 6, 2, p.bg, car);
  rounded(d, 4, 156, 19, 8, 3, car, p.bg);
  d.filled_rectangle(6, 158, 15, 4, p.bg);
  d.filled_rectangle(7, 159, 3, 2, car);
  d.filled_rectangle(17, 159, 3, 2, car);
  for (int x : {6, 18}) d.filled_rectangle(x, 164, 3, 2, car);
}
// Always round half a km/h up. Rounding ties to even makes a steady ramp
// landing on .5 alternate between repeating a digit and skipping the next.
inline int speed_digit(float value) { return static_cast<int>(std::lround(value)); }
inline void speed_number(Display&d,int cx,int y,Font*f,Color c,Color bg,float value){
  char digits[16];snprintf(digits,sizeof(digits),"%d",speed_digit(value));
  int cell=0,count=0;for(char digit='0';digit<='9';++digit){auto*g=f->find_glyph(digit);if(g)cell=std::max(cell,g->advance);}
  while(digits[count])++count;
  for(int i=0;i<count;++i){char s[]={digits[i],0};center(d,cx-count*cell/2+i*cell+cell/2,y,f,c,bg,s);}
}
inline std::string fit(Display &d,Font*f,std::string s,int limit){
  auto width=[&](const std::string &v){int x,y,w,h;d.get_text_bounds(0,0,v.c_str(),f,TextAlign::TOP_LEFT,&x,&y,&w,&h);return w;};
  if(width(s)<=limit)return s;while(!s.empty() && width(s+"...")>limit){size_t n=s.size()-1;while(n>0&&(static_cast<uint8_t>(s[n])&0xc0)==0x80)--n;s.resize(n);}return s+"...";
}
inline void icon(Display&d,int x,int y,int kind,Color c){
  if(kind==0){d.line(x-5,y-6,x-5,y+6,c);d.line(x+5,y-6,x+5,y+1,c);d.line(x-5,y,x+5,y,c);d.filled_circle(x-5,y-6,2,c);d.filled_circle(x+5,y-6,2,c);d.filled_circle(x-5,y+6,2,c);}
  else if(kind==1){d.rectangle(x-8,y-4,15,9,c);d.filled_rectangle(x+7,y-1,2,3,c);d.filled_rectangle(x-5,y-1,7,3,c);}
  else if(kind==2){d.circle(x-6,y+5,2,c);d.circle(x+6,y-5,2,c);d.line(x-4,y+5,x+4,y+5,c);d.line(x+4,y+5,x+4,y,c);d.line(x+4,y,x-4,y,c);d.line(x-4,y,x-4,y-5,c);d.line(x-4,y-5,x+4,y-5,c);}
  else if(kind==3){d.circle(x,y+4,4,c);d.line(x-2,y+1,x-2,y-7,c);d.line(x+2,y+1,x+2,y-7,c);d.line(x-2,y-7,x+2,y-7,c);d.line(x,y-4,x,y+5,c);}
  else if(kind==4){d.circle(x,y-2,5,c);d.circle(x,y-2,1,c);d.line(x-4,y+1,x,y+7,c);d.line(x+4,y+1,x,y+7,c);}
  else if(kind==5){d.rectangle(x-5,y-6,10,13,c);d.line(x-3,y-2,x+2,y-2,c);d.line(x-3,y+3,x+2,y+3,c);for(int yy:{-4,3}){d.line(x-7,y+yy,x-7,y+yy+3,c);d.line(x+6,y+yy,x+6,y+yy+3,c);}}
  else {d.line(x+2,y-7,x-5,y+1,c);d.line(x-5,y+1,x+1,y+1,c);d.line(x+1,y+1,x-2,y+7,c);d.line(x-2,y+7,x+5,y-1,c);d.line(x+5,y-1,x-1,y-1,c);d.line(x-1,y-1,x+2,y-7,c);}
}
// Larger symbols for the six tall touch targets. Keep the compact, one-pixel
// symbols in the driving view, where the panel value needs most of the width.
inline void choice_icon(Display& d, int x, int y, int kind, Color ink, Color bg) {
  auto ring = [&](int dx, int dy, int r) {
    d.filled_circle(x + dx, y + dy, r, ink);
    d.filled_circle(x + dx, y + dy, r - 3, bg);
  };
  auto stroke = [&](int x1, int y1, int x2, int y2) {
    for (int i = -1; i <= 1; ++i) {
      const bool horizontal = std::abs(x1 - x2) > std::abs(y1 - y2);
      d.line(x + x1 + (horizontal ? 0 : i), y + y1 + (horizontal ? i : 0),
             x + x2 + (horizontal ? 0 : i), y + y2 + (horizontal ? i : 0), ink);
    }
  };
  switch (kind) {
    case 1:
      rounded(d, x - 18, y - 10, 33, 21, 4, ink, bg);
      rounded(d, x - 15, y - 7, 27, 15, 2, bg, ink);
      d.filled_rectangle(x - 12, y - 4, 17, 9, ink);
      rounded(d, x + 17, y - 4, 3, 9, 1, ink, bg);
      break;
    case 2:
      stroke(-11, 12, 8, 12);
      stroke(-8, 0, 8, 0);
      stroke(-8, -12, 11, -12);
      for (int sign : {-1, 1}) {
        for (int dx = 0; dx <= 8; ++dx)
          for (int dy = -8; dy <= 8; ++dy) {
            const float radius = std::sqrt(float(dx * dx + dy * dy));
            const float coverage = std::clamp(2.f - std::abs(radius - 6.f), 0.f, 1.f);
            if (coverage > 0.f)
              d.draw_pixel_at(x + sign * (8 + dx), y + sign * (6 + dy), blend(bg, ink, coverage));
          }
      }
      ring(-11, 12, 5);
      ring(11, -12, 5);
      break;
    case 3:
      rounded(d, x - 6, y - 19, 13, 31, 6, ink, bg);
      ring(0, 9, 10);
      rounded(d, x - 3, y - 16, 7, 25, 3, bg, ink);
      stroke(0, -6, 0, 9);
      d.filled_circle(x, y + 9, 4, ink);
      break;
    case 4:
      stroke(-11, 3, 0, 18);
      stroke(11, 3, 0, 18);
      d.filled_circle(x, y - 5, 14, ink);
      d.filled_circle(x, y - 5, 11, bg);
      for (int i = 0; i < 8; ++i)
        d.filled_rectangle(x - 7 + i, y + 4 + i, 15 - i * 2, 1, bg);
      d.filled_circle(x, y - 5, 5, ink);
      break;
    case 5:
      rounded(d, x - 11, y - 17, 23, 35, 7, ink, bg);
      rounded(d, x - 8, y - 14, 17, 29, 4, bg, ink);
      for (int i : {-1, 1}) {
        stroke(-4, i * 7, 4, i * 7);
        for (int j : {-1, 1}) rounded(d, x + j * 16 - 2, y + i * 9 - 5, 5, 11, 2, ink, bg);
      }
      break;
    case 6:
      for (int sign : {-1, 1}) {
        stroke(sign * 6, -17 * sign, -11 * sign, 2 * sign);
        stroke(-11 * sign, 2 * sign, sign, 2 * sign);
        stroke(sign, 2 * sign, -6 * sign, 17 * sign);
      }
      break;
  }
}
enum class Action {NONE,OPEN,CLOSE,TAB,SIDE,PANEL,THEME,BATTERY,BRIGHTNESS,CONNECT,DEMO,SCHEDULE,DAY_TIME,NIGHT_TIME,DAY_LEVEL,NIGHT_LEVEL,CLOCK_HOUR,CLOCK_MINUTE,CLOCK_SAVE};
struct Hit {Action action;int value=0;};
inline Hit hit_test(int x, int y, bool settings, int tab) {
  if (x < 0 || x >= 640 || y < 0 || y >= 180) return {Action::NONE};
  if (!settings) {
    if ((x >= 230 && x < 424 && y < 39) || (x >= 230 && x < 432 && y >= 128)) return {Action::DEMO};
    if (x < 44 && y >= 136) return {Action::TAB, 2};
    if (x < 208) return {Action::SIDE, 0};
    if (x >= 432) return {Action::SIDE, 1};
    return {Action::NONE};
  }
  if (x >= 574 && y < 48) return {Action::CLOSE};
  if (tab >= 3) {
    if (x < 118 && y < 45) return {Action::TAB, tab == 4 ? 3 : 1};
    if (tab == 3) {
      if (x >= 437 && x < 558 && y < 47) return {Action::SCHEDULE};
      if (y >= 140 && x >= 128 && x < 620) return {Action::TAB, 4};
      for (int i = 0; i < 2; ++i) {
        int bx = 128 + i * 250;
        if (x >= bx && x < bx + 240) {
          int delta = x < bx + 50 ? -1 : x >= bx + 190 ? 1 : 0;
          if (!delta) return {Action::NONE};
          if (y >= 51 && y < 90) return {i ? Action::NIGHT_TIME : Action::DAY_TIME, delta};
          if (y >= 96 && y < 135) return {i ? Action::NIGHT_LEVEL : Action::DAY_LEVEL, delta};
        }
      }
    } else if (tab == 4) {
      if (y >= 130 && x >= 210 && x < 500) return {Action::CLOCK_SAVE};
      if (y >= 55 && y < 110) {
        if (x >= 160 && x < 210) return {Action::CLOCK_HOUR, -1};
        if (x >= 290 && x < 340) return {Action::CLOCK_HOUR, 1};
        if (x >= 370 && x < 420) return {Action::CLOCK_MINUTE, -1};
        if (x >= 500 && x < 550) return {Action::CLOCK_MINUTE, 1};
      }
    }
    return {Action::NONE};
  }
  if (tab == 1 && x >= 128 && x < 241 && y >= 134 && y < 178) return {Action::TAB, 3};
  if (x < 118 && y >= 44) return {Action::TAB, std::min(2, (y - 44) / 44)};
  if (tab == 0) {
    if (x >= 431 && x < 565 && y < 55) return {Action::DEMO};
    if (x >= 135 && x < 363 && y < 55) return {Action::SIDE, x < 249 ? 0 : 1};
    for (int i = 0; i < CHOICE_COUNT; ++i) {
      if (x >= choice_x(i) && x < choice_x(i) + CHOICE_WIDTH && y >= CHOICE_Y && y < CHOICE_Y + CHOICE_HEIGHT)
        return {Action::PANEL, i + 1};
    }
  } else if (tab == 1 && x >= 247 && x < 620) {
    if (y >= 46 && y < 90) return {Action::THEME, std::min(1, (x - 247) / (373 / 2))};
    if (y >= 90 && y < 134) return {Action::BATTERY, std::min(2, (x - 247) / (373 / 3))};
    if (y >= 134 && y < 178) return {Action::BRIGHTNESS, std::min(2, (x - 247) / (373 / 3))};
  } else if (tab == 2 && x >= 135 && x < 624 && y >= 125 && y < 174)
    return {Action::CONNECT};
  return {Action::NONE};
}
inline void segmented(Display& d, Fonts f, Palette p, int x, int y, int w, int h, const char* const* labels,
                      int count, int selected) {
  rounded(d, x, y, w, h, 10, p.card, p.bg);
  int cell = w / count;
  for (int i = 0; i < count; ++i) {
    int xx = x + i * cell;
    bool chosen = i == selected;
    Color bg = chosen ? p.raised : p.card;
    if (chosen) rounded(d, xx + 3, y + 3, cell - 6, h - 6, 8, bg, p.card);
    center(d, xx + cell / 2, y + (h - 16) / 2, f.body, chosen ? p.text : p.secondary, bg, labels[i]);
  }
}
inline void close_control(Display& d, Palette p) {
  d.filled_rectangle(566, 12, 1, 28, p.line);
  for (int i : {-1, 0, 1}) {
    d.line(596 + i, 18, 612 + i, 34, p.text);
    d.line(612 + i, 18, 596 + i, 34, p.text);
  }
}
inline void schedule_view(Display& d, Fonts f, int theme, int tab, bool enabled, int day, int night, int daylight,
                          int nightlight, int clock_minute, bool vehicle, int edit_minute) {
  auto p = palette(theme);
  d.fill(p.bg);
  d.filled_rectangle(0,0,118,180,p.surface);
  for(int n:{0,1}){
    d.line(23+n,24,29+n,18,p.accent);
    d.line(23+n,24,29+n,30,p.accent);
  }
  text(d,43,16,f.body,p.text,p.surface,"뒤로");
  text(d,135,14,f.heading,p.text,p.bg,tab==3?"시간대 밝기":"현재 시각");
  close_control(d,p);
  auto button=[&](int x,int y,bool add){
    rounded(d,x,y,48,38,9,p.card,p.bg);
    d.filled_rectangle(x+16,y+18,16,2,p.text);
    if(add)d.filled_rectangle(x+23,y+11,2,16,p.text);
  };
  if(tab==3){
    rounded(d,440,6,115,38,9,enabled?p.tint:p.card,p.bg);
    center(d,497,17,f.body,enabled?p.accent:p.secondary,enabled?p.tint:p.card,enabled?"자동 ON":"자동 OFF");
    text(d,22,60,f.body,p.secondary,p.surface,"시작 시각");
    text(d,22,105,f.body,p.secondary,p.surface,"밝기");
    for(int i=0;i<2;++i) {
      int bx=128+i*250,v=i?night:day;
      button(bx,51,false);
      button(bx+192,51,true);
      char label[40];
      snprintf(label,sizeof(label),"%s %02d:%02d",i?"밤":"낮",v/60,v%60);
      center(d,bx+120,62,f.body,p.text,p.bg,label);
      button(bx,96,false);
      button(bx+192,96,true);
      number(d,bx+120,106,f.heading,p.text,p.bg,"%d%%",i?nightlight:daylight);
    }
    rounded(d,128,140,490,36,8,p.card,p.bg);
    char label[96];
    if(clock_minute<0)snprintf(label,sizeof(label),"시각 없음 · 수동 밝기 사용");
    else snprintf(label,sizeof(label),"%02d:%02d KST · %s",clock_minute/60,clock_minute%60,vehicle?"차량 시각":"수동 시각");
    text(d,148,150,f.body,p.secondary,p.card,label);
    text(d,515,150,f.body,p.accent,p.card,"시각 설정");
    d.line(595,152,600,157,p.accent);
    d.line(595,162,600,157,p.accent);
  }else{
    button(160,61,false);
    button(290,61,true);
    button(370,61,false);
    button(500,61,true);
    number(d,249,68,f.detail,p.text,p.bg,"%02d",edit_minute/60);
    number(d,459,68,f.detail,p.text,p.bg,"%02d",edit_minute%60);
    for(int y:{75,84})rounded(d,352,y,4,4,2,p.accent,p.bg);
    center(d,355,111,f.caption,p.secondary,p.bg,"한국 시각 · 전원 차단 후 다시 설정");
    rounded(d,210,135,290,40,9,p.accent,p.bg);
    center(d,355,147,f.body,p.white,p.accent,"시각 적용");
  }
}
// The numeric power panel and its small bar retain the linear kW scale.
inline float power_fraction(float kw) {
  return std::clamp(kw / (kw < 0 ? 100.0f : 400.0f), -1.f, 1.f);
}

// The two sweeps are qualitative. Expand the low-power range, snap to
// half-tick increments and let the frame cache ignore sub-step fluctuations.
template <class Vehicle>
inline int power_level(const Vehicle& car, bool linked, uint32_t now) {
  if (!fresh(linked, car.dash_power_at, now, 2000) || !std::isfinite(car.dash_power)) return 0;
  // Keep coasting noise out of the sweeps only. The kW panel still reports
  // signed one-kilowatt samples, including while the sweeps are both dark.
  if (std::abs(car.dash_power) <= 1.f) return 0;
  const float fraction = power_fraction(car.dash_power);
  const int steps = int(std::lround(36.f * std::sqrt(std::abs(fraction))));
  return fraction < 0 ? -4 * steps : 4 * steps;
}

// Subpixel edges are sampled in quarters. The two sweeps share geometry
// and use only short horizontal strips, with no second framebuffer.
inline int arc_x4(int y) {
  const int dy = 2 * y - 179;
  return 4 * 185 + (39 * dy * dy + 3444) / 6889;
}
inline void power_arcs(Display& d, Palette p, int level) {
  const bool light = p.bg.r > 128;
  const auto blue = light ? Color(26, 73, 193) : Color(37, 103, 255);
  for (int y = 2; y < 178; ++y) {
    const int dy = 2 * y - 179;
    const int quarter = arc_x4(y);
    const float fade = std::min(1.f, (179 - std::abs(dy)) / 42.f);
    const int k = 161 - y;
    for (int side = 0; side < 2; ++side) {
      const auto tip = side ? p.accent : p.green;
      const auto base = side ? blue : light ? Color(0, 93, 118) : Color(6, 164, 157);
      const int height = side ? level : -level;
      const bool lit = k >= 0 && k < height;
      const bool cursor = lit && k >= height - 2;
      const bool tick = k >= 0 && k <= 144 && k % 8 == 0;
      const auto core = lit ? blend(base, tip, .55f + .45f * k / 144) : blend(p.line, tip, light ? .07f : .16f);
      // Sample the profile at a quarter-pixel offset. Only the first and last
      // twenty rows need an extra fade to meet the background.
      Color profile[] = {p.bg,
                         blend(p.bg, base, lit ? .48f : .09f),
                         lit ? base : blend(p.line, base, .33f),
                         lit ? base : blend(p.line, base, .33f),
                         p.shadow,
                         tick && !cursor ? p.shadow : core,
                         tick && !cursor ? p.shadow : core,
                         p.shadow,
                         blend(p.bg, tip, lit ? .95f : .5f),
                         p.shadow,
                         blend(p.bg, base, lit ? .16f : .055f),
                         p.bg};
      constexpr int edge[] = {-91, -35, -33, -30, -26, -22, -4, 0, 5, 9, 19, 59};
      int i = 0;
      for (int x = quarter / 4 - 22; x <= quarter / 4 + 14; ++x) {
        int q = 4 * x - quarter;
        while (i < 10 && q > edge[i + 1]) ++i;
        Color color = cursor && q >= -38 && q < 11
                          ? p.text
                          : blend(profile[i], profile[i + 1], float(q - edge[i]) / (edge[i + 1] - edge[i]));
        if (fade < 1) color = blend(p.bg, color, fade);
        d.draw_pixel_at(side ? 639 - x : x, y, color);
      }
    }
  }
}

inline Color amber(Palette p) {
  return p.bg.r > 128 ? Color(148, 73, 5) : Color(255, 178, 72);
}

inline void gear_strip(Display& d, Fonts f, Palette p, const char* gear) {
  for (int i = 0; i < 4; ++i) {
    const int x = 263 + i * 38;
    char letter[] = {"PRND"[i], 0};
    if (gear[0] == letter[0] && gear[1] == 0) {
      const Color chip = i == 1 ? amber(p) : p.text;
      rounded(d, x - 16, 4, 32, 28, 7, chip, p.bg);
      center(d, x, 10, f.heading, p.white, chip, letter);
    } else {
      center(d, x, 11, f.body, p.quiet, p.bg, letter);
    }
  }
}
// A static profile is only shown with a fresh P reading. This illustration
// does not encode lights, locks, door position or other unobserved states.
inline void parked_car(Display& d, Palette p) {
  const bool light = p.bg.r > 128;
  const Color steel = light ? Color(62, 84, 112) : Color(140, 162, 184);
  const Color shine = light ? Color(152, 173, 194) : Color(237, 246, 255);
  const Color glass(16, 30, 47), tire(6, 12, 23);
  // Trace the roof, glass and rocker in columns for fractional edge coverage.
  struct Point { int x, y; };
  auto interpolate = [](int x, const auto& path) {
    if (x <= path[0].x) return float(path[0].y);
    for (unsigned i = 1; i < std::size(path); ++i) {
      auto a = path[i - 1], b = path[i];
      if (x > b.x) continue;
      auto prev = i > 1 ? path[i - 2] : a;
      auto next = i + 1 < std::size(path) ? path[i + 1] : b;
      const float span = b.x - a.x, t = (x - a.x) / span;
      const float start = span * (b.y - prev.y) / (b.x - prev.x);
      const float end = span * (next.y - a.y) / (next.x - a.x);
      return a.y + t * (start + t * (3 * (b.y - a.y) - 2 * start - end +
                                     t * (start + end - 2 * (b.y - a.y))));
    }
    return float(path[std::size(path) - 1].y);
  };
  static constexpr Point roof[] = {{-105, 96}, {-101, 84}, {-92, 83}, {-66, 77}, {-32, 63},
                                   {-15, 59}, {6, 58}, {20, 59}, {34, 63}, {64, 80},
                                   {91, 84}, {101, 89}, {106, 97}};
  static constexpr Point window[] = {{-72, 83}, {-31, 67}, {-14, 63}, {7, 62}, {19, 63},
                                     {33, 67}, {55, 81}};
  static constexpr Point skirt[] = {{-105, 103}, {-96, 110}, {-80, 114}, {80, 114}, {106, 110}};
  for (int x = -105; x <= 106; ++x) {
    const float top = interpolate(x, roof), bottom = interpolate(x, skirt);
    const float upper = interpolate(x, window), belt = 82.f - x * .021f;
    const bool pane = x > -72 && x < 56;
    const int px = 320 + x;
    for (int y = int(top); y <= int(bottom); ++y) {
      Color c = y < 90 ? blend(steel, shine, (90 - y) * .018f)
                       : blend(steel, glass, (y - 90) * .032f);
      if (y < top + 2) c = shine;
      if (pane && y < belt && y >= upper - 1) {
        const bool pillar = std::abs(x - (80 - y) * .35f) < 2;
        const auto tint = pillar ? tire : blend(glass, steel, (belt - y) * .017f);
        c = blend(c, tint, std::clamp(y + 1 - upper, 0.f, 1.f));
      }
      if (y == int(belt) + 4) c = shine;
      if (y > 87 && y < 109 && (x == -46 || x == 1 || x == 48))
        c = blend(c, glass, .22f);
      if (y >= 110 && std::abs(x) < 54) c = blend(glass, steel, .34f);
      if (y < top) c = blend(p.bg, c, 1 + y - top);
      if (y + 1 > bottom) c = blend(p.bg, c, bottom - y);
      d.draw_pixel_at(px, y, c);
    }
  }
  for (int x : {251, 388}) {
    d.filled_circle(x, 111, 19, tire);
    d.circle(x, 111, 17, Color(50, 65, 79));
    d.filled_circle(x, 111, 13, steel);
    d.filled_circle(x, 111, 11, glass);
    for (int i : {-1, 1}) {
      d.line(x, 111, x + 10 * i, 107, shine);
      d.line(x, 111, x + 7 * i, 120, shine);
    }
    d.line(x, 111, x, 100, shine);
    d.filled_circle(x, 111, 3, steel);
  }
  for (int x : {276, 327}) d.filled_rectangle(x, 90, 9, 2, glass);
  d.line(407, 88, 420, 91, Color(236, 248, 255));
  d.line(410, 90, 421, 92, Color(236, 248, 255));
  d.line(219, 88, 232, 89, glass);
  d.line(219, 89, 229, 90, glass);
}
inline void section_heading(Display& d, int cx, Fonts f, Palette p, int choice, Color hue) {
  const char* title = choices[choice];
  int x, y, w, h;
  d.get_text_bounds(0, 0, title, f.body, TextAlign::TOP_LEFT, &x, &y, &w, &h);
  icon(d, cx - (w + 26) / 2 + 8, 21, choice, hue);
  text(d, cx - (w + 26) / 2 + 26, 13, f.body, p.secondary, p.bg, title);
}
inline void side_number(Display& d, int cx, Fonts f, Palette p, const char* str, const char* unit, Color ink) {
  int x, y, w, h, u;
  Font* font = f.value;
  d.get_text_bounds(0, 0, unit, f.heading, TextAlign::TOP_LEFT, &x, &y, &u, &h);
  d.get_text_bounds(0, 0, str, font, TextAlign::TOP_LEFT, &x, &y, &w, &h);
  if (std::string_view(str) == "--") {
    center(d, cx, 69, f.compact, p.quiet, p.bg, "--");
    return;
  }
  for (auto* candidate : {f.compact, f.detail, f.heading}) {
    if (w + u <= 139) break;
    font = candidate;
    d.get_text_bounds(0, 0, str, font, TextAlign::TOP_LEFT, &x, &y, &w, &h);
  }
  const int start = cx - (w + u + 5) / 2;
  text(d, start, 96 - font->get_capheight(), font, ink, p.bg, str);
  text(d, start + w + 5, 96 - f.heading->get_capheight(), f.heading, p.secondary, p.bg, unit);
}
inline Color charge_color(Palette p, float soc) {
  return soc <= 10 ? p.red : soc <= 20 ? amber(p) : p.secondary;
}
inline void charge_bar(Display& d, int cx, Palette p, float soc, bool valid) {
  const int width = valid ? int(std::lround(std::clamp(soc, 0.f, 100.f) * 1.36f)) : 0;
  const Color ink = charge_color(p, soc);
  for (int i = 0; i < 136; i += 6) {
    for (int y = 0; y < 7; ++y) {
      const int x = cx - 69 + i + (6 - y) / 3;
      d.filled_rectangle(x, 114 + y, 4, 1, p.line);
      if (width > i) d.filled_rectangle(x, 114 + y, std::min(4, width - i), 1, ink);
    }
  }
}
inline std::string trip_time(const nav_bridge::State&nav,uint32_t now){
  if(nav.remain.empty())return nav.eta;
  if(nav.eta.empty())return nav.remain;
  return (now/60000)%2?nav.eta:nav.remain;
}
inline void phone_navigation(Display&d,int cx,Fonts f,Palette p,uint32_t now){
      auto &nav=nav_bridge::state;
      if(nav.icon&&nav.smooth){
        static std::array<uint8_t,2592> previous{};
        static std::array<uint8_t,92*70> rendered{};
        static bool ready=false;static int cached_w=0,cached_h=0;
        if(!ready||previous!=nav.smooth_pixels){
        previous=nav.smooth_pixels;ready=true;rendered.fill(0);cached_w=cached_h=0;
        auto coverage=[&](int x,int y){if(x<0||y<0||x>=72||y>=72)return 0.f;int bit=y*72+x,v=nav.smooth_pixels[bit/2];return float(bit%2?v&15:v>>4)/15.f;};
        int x0=72,y0=72,x1=-1,y1=-1;
        for(int y=0;y<72;++y)for(int x=0;x<72;++x)if(coverage(x,y)>0){x0=std::min(x0,x);y0=std::min(y0,y);x1=std::max(x1,x);y1=std::max(y1,y);}
        if(x1>=x0){float scale=std::min(92.f/(x1-x0+3),70.f/(y1-y0+3));int w=std::min(92,int(std::ceil((x1-x0+3)*scale))),h=std::min(70,int(std::ceil((y1-y0+3)*scale)));cached_w=w;cached_h=h;
          for(int y=0;y<h;++y)for(int x=0;x<w;++x){float sx=x0-1+(x+.5f)/scale-.5f,sy=y0-1+(y+.5f)/scale-.5f;int ix=int(std::floor(sx)),iy=int(std::floor(sy));float fx=sx-ix,fy=sy-iy;
            float a=(coverage(ix,iy)*(1-fx)+coverage(ix+1,iy)*fx)*(1-fy)+(coverage(ix,iy+1)*(1-fx)+coverage(ix+1,iy+1)*fx)*fy;
            rendered[y*92+x]=uint8_t(std::clamp(int(std::lround(a*255)),0,255));
          }
        }
        }
        for(int y=0;y<cached_h;++y)for(int x=0;x<cached_w;++x){uint8_t a=rendered[y*92+x];if(a)d.draw_pixel_at(cx-cached_w/2+x,32+(70-cached_h)/2+y,blend(p.bg,p.text,a/255.f));}
      }
      else if(nav.icon){for(int yy=0;yy<48;++yy)for(int xx=0;xx<48;++xx){int bit=yy*48+xx;if(nav.pixels[bit/8]&(1<<(7-bit%8)))d.filled_rectangle(cx-36+xx*3/2,31+yy*3/2,2,2,p.text);}}
      else center(d,cx,57,f.heading,p.text,p.bg,"NAVER");
      int dx,dy,dw,dh;
      d.get_text_bounds(0,0,nav.distance.c_str(),f.detail,TextAlign::TOP_LEFT,&dx,&dy,&dw,&dh);
      Font *distance_font=dw<=142?f.detail:f.heading;
      center(d,cx,dw<=142?108:113,distance_font,p.text,p.bg,fit(d,distance_font,nav.distance,144).c_str());
      center(d,cx,10,f.body,p.text,p.bg,fit(d,f.body,nav.road,144).c_str());
      std::string trip=nav.total;
      std::string time=trip_time(nav,now);
      if(!time.empty()){if(!trip.empty())trip+=" · ";trip+=time;}
      if(!trip.empty())center(d,cx,148,f.body,p.secondary,p.bg,fit(d,f.body,trip,144).c_str());
}
template <class Vehicle>
inline void panel(Display& d, Vehicle* car, Fonts f, Palette p, int cx, int choice, int mode, uint32_t now,
                  bool allow_phone = true) {
  // The left utility strip and the curved dial leave 146 usable pixels.
  d.start_clipping(cx - 74, 3, cx + 74, 176);
  const bool linked = car->is_connected();
  char value[24] = "--";
  if (choice <= 2) {
    const bool charge = fresh(linked, car->dash_charge_at, now, 65000);
    const bool soc = charge && std::isfinite(car->dash_battery);
    const bool range = charge && std::isfinite(car->dash_range);
    const bool km = choice == 2 || mode == 2;
    section_heading(d, cx, f, p, km ? 2 : 1, soc ? charge_color(p, car->dash_battery) : p.secondary);
    const bool valid = km ? range : soc;
    if (valid) snprintf(value, sizeof(value), "%.0f", km ? car->dash_range : car->dash_battery);
    side_number(d, cx, f, p, value, km ? "km" : "%", valid ? p.text : p.quiet);
    charge_bar(d, cx, p, car->dash_battery, soc);
    if (choice == 1 && mode == 0) {
      if (range)
        number(d, cx, 143, f.heading, p.secondary, p.bg, "%.0f km", car->dash_range);
      else
        center(d, cx, 144, f.body, p.quiet, p.bg, "거리 대기");
    }
  } else if (choice == 3) {
    section_heading(d, cx, f, p, choice, p.accent);
    const bool valid = fresh(linked, car->dash_temp_at, now, 65000) && std::isfinite(car->dash_temperature);
    if (valid) snprintf(value, sizeof(value), "%.1f", car->dash_temperature);
    side_number(d, cx, f, p, value, "°C", valid ? p.text : p.quiet);
  } else if (choice == 4 && allow_phone && nav_bridge::state.live(now)) {
    phone_navigation(d, cx, f, p, now);
  } else if (choice == 4) {
    const bool valid = fresh(linked, car->dash_nav_at, now, 2000) && !car->dash_destination.empty();
    if (valid) {
      center(d, cx, 13, f.body, p.secondary, p.bg, fit(d, f.body, car->dash_destination, 144).c_str());
      if (std::isfinite(car->dash_nav_km))
        snprintf(value, sizeof(value), car->dash_nav_km < 10 ? "%.1f" : "%.0f", car->dash_nav_km);
      side_number(d, cx, f, p, value, "km", p.text);
      if (std::isfinite(car->dash_nav_minutes)) {
        int mins = int(std::ceil(car->dash_nav_minutes));
        if (mins < 60)
          number(d, cx, 139, f.detail, p.secondary, p.bg, "%d분", mins);
        else
          number(d, cx, 143, f.body, p.secondary, p.bg, "%d시간 %02d분", mins / 60, mins % 60);
      }
      // Origin/destination line is decorative. It never represents route progress.
      d.filled_rectangle(cx - 53, 117, 106, 1, p.line);
      for (int x : {cx - 54, cx + 54}) rounded(d, x - 3, 114, 7, 7, 3, p.accent, p.bg);
    } else {
      section_heading(d, cx, f, p, choice, p.accent);
      center(d, cx, 78, f.heading, p.secondary, p.bg, "경로 없음");
    }
  } else if (choice == 5) {
    car_top(d, cx, 42, p.bg);
    const bool valid = fresh(linked, car->dash_tpms_at, now, 65000);
    for (int i = 0; i < 4; ++i) {
      int x = cx + (i % 2 ? 51 : -51), y = 27 + i / 2 * 91;
      if (valid && std::isfinite(car->dash_tpms[i]))
        number(d, x, y, f.heading, p.text, p.bg, "%.1f", car->dash_tpms[i]);
      else
        center(d, x, y, f.heading, p.quiet, p.bg, "--");
    }
    center(d, cx, 154, f.body, p.secondary, p.bg, "bar");
  } else {
    const bool valid = fresh(linked, car->dash_power_at, now, 2000) && std::isfinite(car->dash_power);
    const bool regen = valid && car->dash_power < 0;
    section_heading(d, cx, f, p, choice, regen ? p.green : p.accent);
    if (valid) snprintf(value, sizeof(value), "%.0f", car->dash_power);
    side_number(d, cx, f, p, value, "kW", !valid ? p.quiet : regen ? p.green : p.text);
    const int level = valid ? int(std::lround(144.f * power_fraction(car->dash_power))) : 0;
    rounded(d, cx - 66, 131, 133, 5, 2, p.line, p.bg);
    if (level)
      rounded(d, cx + std::min(0, level * 66 / 144), 131, std::max(1, std::abs(level) * 66 / 144), 5, 2,
              regen ? p.green : p.accent, p.line);
    d.filled_rectangle(cx - 1, 127, 2, 13, p.secondary);
  }
  d.end_clipping();
}
// Presentation-only interpolation; raw vehicle values remain authoritative.
struct SpeedMotion {
  bool ready = false;
  float from = 0, target = 0;
  uint32_t started = 0, duration = 0, last_sample = 0, cadence = 500, prior_interval = 500;

  float value(uint32_t now) const {
    if (!duration) return target;
    float t = std::clamp(float(now - started) / duration, 0.0f, 1.0f);
    return from + (target - from) * t;
  }

  float update(float raw, bool valid, uint32_t now, uint32_t sample = 0) {
    if (!valid || !std::isfinite(raw) || raw < 0) {
      ready = false;
      return NAN;
    }
    const bool received = sample && sample != last_sample;
    const uint32_t gap = sample - last_sample;
    if (!ready || (received && last_sample && gap >= 2000) || raw == 0) {
      ready = true;
      from = target = raw;
      started = now;
      duration = 0;
      last_sample = sample;
      cadence = prior_interval = 500;
      return raw;
    }
    if (received) {
      // BLE responses can arrive in short/long pairs. Do not replay that
      // jitter as a fast ramp followed by a pause on the next frame.
      if (last_sample) {
        const uint32_t interval = std::min<uint32_t>(gap, 750);
        const uint32_t longer = std::max(prior_interval, interval);
        // A small allowance for irregular arrivals. Keep a regular cadence
        // unchanged and never animate past the last measured value.
        const uint32_t margin = interval == prior_interval ? 0 : longer / 10;
        cadence = std::clamp<uint32_t>(longer + margin, 500, 750);
        prior_interval = interval;
      }
      last_sample = sample;
    }
    if (raw != target) {
      // Start at the packet timestamp when the screen refresh lags behind.
      const uint32_t at = received && now - sample <= 150 && sample - started <= now - started ? sample : now;
      from = value(at);
      target = raw;
      started = at;
      // Catch up faster when braking. An explicit zero was handled above.
      duration = from - raw >= 5.0f ? std::min<uint32_t>(cadence, 350) : cadence;
    }
    return value(now);
  }
};
// auto_clear_enabled=false and the full display buffer retain the last frame.
// Keep data snapshots, not pixels. A timestamp alone misses expiry without a packet.
struct PanelState {
  int choice = -1, mode = -1;
  bool valid = false, phone = false;
  uint32_t revision = 0;
  std::array<float, 4> values{};
  std::string destination;

  template <class Vehicle>
  bool changed(const Vehicle& car, int selected, int battery_mode, uint32_t now, bool linked, bool allow_phone) {
    const bool use_phone = selected == 4 && allow_phone && nav_bridge::state.live(now);
    const int new_mode = selected == 1 ? battery_mode : 0;
    std::array<float, 4> data{};
    bool live = false;
    uint32_t version = 0;
    if (selected <= 2) {
      live = fresh(linked, car.dash_charge_at, now, 65000);
      if (live) data = {car.dash_battery, car.dash_range};
    } else if (selected == 3) {
      live = fresh(linked, car.dash_temp_at, now, 65000);
      if (live) data[0] = car.dash_temperature;
    } else if (use_phone) {
      live = true;
      version = nav_bridge::state.packets;
      data[0] = (now / 60000) % 2;
    } else if (selected == 4) {
      live = fresh(linked, car.dash_nav_at, now, 2000) && !car.dash_destination.empty();
      if (live) data = {car.dash_nav_km, car.dash_nav_minutes};
    } else if (selected == 5) {
      live = fresh(linked, car.dash_tpms_at, now, 65000);
      if (live)
        for (int i = 0; i < 4; i++) data[i] = car.dash_tpms[i];
    } else {
      live = fresh(linked, car.dash_power_at, now, 2000);
      if (live) data[0] = car.dash_power;
    }
    for (float& v : data)
      if (!std::isfinite(v)) v = -1.0e9f;
    const bool route = selected == 4 && !use_phone && live;
    if (choice == selected && mode == new_mode && valid == live && phone == use_phone && revision == version &&
        values == data && (!route || destination == car.dash_destination))
      return false;
    choice = selected;
    mode = new_mode;
    valid = live;
    phone = use_phone;
    revision = version;
    values = data;
    if (route)
      destination = car.dash_destination;
    else
      destination.clear();
    return true;
  }
};

struct DashboardFrame {
  uint32_t painted_at = 0, full_frames = 0;
  int power = 0;
  int theme = -1, phone = -1, link = -1, gauge = -1, speed = -1;
  bool demo = false, gear_live = false, parked = false;
  std::string gear;
  PanelState sides[2];
  void invalidate() { theme = -1; }
};

// Keep the AXS15231 write path unmodified: either paint a whole frame or issue no writes.
template <class Vehicle>
inline bool changed_frame(const Vehicle& car, int left, int right, int mode, uint32_t now, int theme, bool linked,
                          bool live, float shown_speed, bool demo, DashboardFrame& last, float percent,
                          bool charging, bool parked) {
  const int speed = live && std::isfinite(shown_speed) ? speed_digit(shown_speed) : -1;
  const int phone = !nav_bridge::state.connected ? 0 : nav_bridge::state.live(now) ? 2 : 1;
  const int link = !linked ? 0 : (live || parked) ? 2 : car.dash_key_rejected ? 3 : 1;
  const int power = power_level(car, linked, now);
  const int gauge = std::isfinite(percent) ? battery_height(percent) * 3 + (percent < 20 ? 0
                                                                            : charging   ? 1
                                                                                         : 2)
                                           : -1;
  const bool gear_live = fresh(linked, car.dash_gear_at, now, 2000);
  const char* gear = gear_live ? car.dash_gear.c_str() : "--";
  // Refresh both snapshots even when a different part of the frame already changed.
  const bool side_left = last.sides[0].changed(car, left, mode, now, linked, !demo);
  const bool side_right = last.sides[1].changed(car, right, mode, now, linked, !demo);
  if (!side_left && !side_right && last.theme == theme && last.demo == demo && last.phone == phone &&
      last.link == link && last.gauge == gauge && last.speed == speed && last.gear_live == gear_live &&
      last.gear == gear && last.power == power && last.parked == parked && now - last.painted_at < 1000)
    return false;
  // Periodic full refresh bounds recovery from a missed display write.
  last.painted_at = now;
  ++last.full_frames;
  last.gear = gear;
  last.gear_live = gear_live;
  last.theme = theme;
  last.demo = demo;
  last.phone = phone;
  last.link = link;
  last.gauge = gauge;
  last.speed = speed;
  last.power = power;
  last.parked = parked;
  return true;
}

struct SettingsFrameCache {
  DashboardFrame dashboard;
  void invalidate() { valid=false; dashboard.invalidate(); }
  bool valid=false;
  std::array<int,12> previous{};
  bool should_draw(bool settings,const std::array<int,12>&key){
    if(!settings){valid=false;return true;}
    dashboard.invalidate();
    if(valid&&key==previous)return false;
    previous=key;valid=true;return true;
  }
};
template<class Vehicle>
inline void render(Display&d,Vehicle*car,Fonts f,int left,int right,int mode,bool settings,int tab,int side,int theme,int brightness,uint32_t notice,SpeedMotion*motion=nullptr,SettingsFrameCache*cache=nullptr,bool demo=false,float percent=NAN,bool charging=false){
  left = left == 0 ? 4 : std::clamp(left, 1, 6);
  right = right == 0 ? 1 : std::clamp(right, 1, 6);
  mode = std::clamp(mode, 0, 2);
  tab = std::clamp(tab, 0, 2);
  uint32_t now = esphome::millis();
  Palette p = palette(theme);
  bool linked = car->is_connected(),
       live = fresh(linked, car->dash_speed_at, now, 2000) && std::isfinite(car->dash_speed);
  const bool responding = !car->dash_key_rejected && (fresh(linked, car->dash_drive_rx_at, now, 2000) ||
                                                      fresh(linked, car->dash_charge_at, now, 65000));
  bool temp = left == 3 || right == 3, tires = left == 5 || right == 5;
  if (temp && !car->dash_want_temperature) car->dash_temp_poll_at = now - 30000;
  if (tires && !car->dash_want_tpms) car->dash_tpms_poll_at = now - 30000;
  car->dash_want_temperature = temp;
  car->dash_want_tpms = tires;
  float shown_speed = motion ? motion->update(car->dash_speed, live, now, car->dash_speed_at) : car->dash_speed;
  if (cache) {
    bool pending = linked && car->dash_pair_result == 1;
    bool cooldown = linked && notice && now - notice < 60000 && !pending;
    int remaining = cooldown ? int((60000 - (now - notice) + 999) / 1000) : 0;
    std::array<int, 12> key{left,
                            right,
                            mode,
                            tab,
                            side,
                            theme,
                            brightness,
                            int(linked) + 2 * int(demo),
                            tab == 2 ? int(responding) : 0,
                            tab == 2 ? int(live && car->dash_speed > 0) : 0,
                            tab == 2 ? car->dash_pair_result + int(car->dash_key_rejected) * 4 : 0,
                            tab == 2 ? remaining : 0};
    if (!cache->should_draw(settings, key)) return;
  }
  const bool gear_live = fresh(linked, car->dash_gear_at, now, 2000);
  const bool parked = gear_live && car->dash_gear == "P" && !car->dash_key_rejected &&
                      (!live || car->dash_speed == 0);
  if (!settings && cache &&
      !changed_frame(*car, left, right, mode, now, theme, linked, live, shown_speed, demo, cache->dashboard,
                     percent, charging, parked))
    return;
  d.fill(p.bg);
  if (!settings) {
    power_arcs(d, p, cache ? cache->dashboard.power : power_level(*car, linked, now));
    device_power(d, f, p, percent, charging);
    status_icons(d, p,
                 !nav_bridge::state.connected  ? 0
                 : nav_bridge::state.live(now) ? 2
                                               : 1,
                 !linked ? 0 : (live || parked) ? 2 : 1);
    panel(d, car, f, p, 99, left, mode, now, !demo);
    panel(d, car, f, p, 544, right, mode, now, !demo);
    gear_strip(d, f, p, gear_live ? car->dash_gear.c_str() : "--");
    if (parked) {
      parked_car(d, p);
      center(d, 320, 148, f.body, p.text, p.bg, "주차 중");
    } else if (live && std::isfinite(shown_speed)) {
      speed_number(d, 320, 42, f.speed, p.text, p.bg, shown_speed);
      center(d, 320, 150, f.body, p.secondary, p.bg, "km/h");
      if (!demo)
        for (int i = 0; i < 34; i++)
          for (int x : {260 + i, 379 - i}) d.draw_pixel_at(x, 157, blend(p.bg, p.quiet, .9f - i / 38.f));
    } else {
      center(d, 320, 82, f.speed, p.quiet, p.bg, "--");
      const char* reason = !linked                              ? "차량 검색 중"
                           : car->dash_key_rejected             ? "차량 키 등록"
                                                                : "주행 정보 수신 대기";
      center(d, 320, 147, f.body, p.secondary, p.bg, reason);
    }
    if (demo) center(d, 379, 153, f.caption, p.accent, p.bg, "DEMO");
    return;
  }
  d.filled_rectangle(0, 0, 118, 180, p.surface);
  text(d, 20, 15, f.heading, p.text, p.surface, "설정");
  close_control(d, p);
  const char* tabs[] = {"표시 항목", "화면", "차량 연결"};
  for (int i = 0; i < 3; i++) {
    int y = 44 + 44 * i;
    if (tab == i) {
      d.filled_rectangle(0, y, 118, 44, p.tint);
      d.filled_rectangle(0, y + 8, 3, 28, p.accent);
    }
    text(d, 20, y + 14, f.body, tab == i ? p.accent : p.secondary, tab == i ? p.tint : p.surface, tabs[i]);
  }
  if (tab == 0) {
    const char* sides[] = {"왼쪽", "오른쪽"};
    segmented(d, f, p, 135, 7, 228, 42, sides, 2, side);
    const Color demo_color = linked && !demo ? p.quiet : p.accent;
    center(d, 510, 20, f.body, demo_color, p.bg, demo ? "데모 종료" : "데모 주행");
    for (int i = 0; i < 10; ++i) d.filled_rectangle(448 + i, 20 + i * 3 / 4, 1, 15 - i * 3 / 2, demo_color);
    for (int i = 0; i < CHOICE_COUNT; ++i) {
      int choice = i + 1;
      int x = choice_x(i), cx = x + CHOICE_WIDTH / 2;
      bool selected = choice == (side == 0 ? left : right);
      Color bg = selected ? p.accent : p.card, c = selected ? p.white : p.text;
      rounded(d, x, CHOICE_Y, CHOICE_WIDTH, CHOICE_HEIGHT, 10, bg, p.bg);
      choice_icon(d, cx, CHOICE_Y + 38, choice, selected ? p.white : p.secondary, bg);
      center(d, cx, CHOICE_Y + 76, f.body, c, bg, choices[choice]);
    }
  } else if (tab == 1) {
    text(d, 136, 14, f.heading, p.text, p.bg, "화면 설정");
    text(d, 136, 59, f.body, p.secondary, p.bg, "테마");
    text(d, 136, 103, f.body, p.secondary, p.bg, "배터리 표시");
    rounded(d, 128, 136, 113, 38, 8, p.tint, p.bg);
    text(d, 137, 147, f.body, p.accent, p.tint, "시간대 밝기");
    d.line(225, 151, 230, 156, p.accent);
    d.line(225, 161, 230, 156, p.accent);
    const char* themes[] = {"다크", "라이트"};
    const char* modes[] = {"잔량 + 거리", "잔량만", "거리만"};
    const char* levels[] = {"30%", "60%", "100%"};
    segmented(d, f, p, 247, 48, 373, 38, themes, 2, theme);
    segmented(d, f, p, 247, 92, 373, 38, modes, 3, mode);
    segmented(d, f, p, 247, 136, 373, 38, levels, 3, std::clamp(brightness, 0, 2));
  } else {
    text(d, 136, 14, f.heading, p.text, p.bg, "차량 연결");
    bool moving = live && car->dash_speed > 0, pending = linked && car->dash_pair_result == 1;
    bool cooldown = linked && notice && now - notice < 60000 && !pending;
    const char* title = !linked ? "차량을 찾고 있어요" : responding ? "연결되었습니다" : "주행 정보 수신 대기";
    if (pending)
      title = "차량에서 승인해 주세요";
    else if (linked && car->dash_key_rejected)
      title = "차량 키 등록";
    else if (linked && car->dash_pair_result == 2)
      title = "등록을 완료했어요";
    else if (linked && car->dash_pair_result == 3)
      title = "다시 시도해 주세요";
    rounded(d, 135, 48, 489, 69, 10, p.card, p.bg);
    rounded(d, 145, 65, 36, 36, 18, p.tint, p.card);
    icon(d, 163, 83, 5, linked ? p.green : p.accent);
    text(d, 191, 61, f.heading, p.text, p.card, title);
    const char* help = !linked                      ? "차량 가까이에 두고 차량을 깨워 주세요."
                       : pending                    ? "키카드를 대고 차량 화면에서 승인해 주세요."
                       : moving                     ? "정차한 뒤 차량 키를 등록할 수 있어요."
                       : car->dash_key_rejected     ? "키카드를 준비한 뒤 등록해 주세요."
                       : car->dash_pair_result == 3 ? "키카드를 준비한 뒤 다시 등록해 주세요."
                                                    : "전원을 켜면 등록된 차량에 자동 연결됩니다.";
    text(d, 191, 91, f.body, p.secondary, p.card, fit(d, f.body, help, 410).c_str());
    bool disabled = !linked || moving || pending || cooldown;
    rounded(d, 135, 128, 489, 42, 10, disabled ? p.surface : p.accent, p.bg);
    if (cooldown && !moving)
      number(d, 374, 142, f.body, p.secondary, p.surface, "%u초 후 다시 등록",
             unsigned((60000 - (now - notice) + 999) / 1000));
    else
      center(d, 374, 142, f.body, disabled ? p.secondary : p.white, disabled ? p.surface : p.accent,
             !linked   ? "차량 검색 중"
             : moving  ? "정차 후 등록 가능"
             : pending ? "차량 승인 대기 중"
                       : "차량 키 등록");
  }
}
}  // namespace dashboard_ui
