#pragma once
#include "esphome/components/display/display.h"
#include "esphome/components/font/font.h"
#include "esphome/components/tesla_ble_vehicle/tesla_ble_vehicle.h"
#include <cmath>
#include <algorithm>
#include <cstdarg>

namespace dashboard_ui {
using esphome::Color;
using esphome::display::Display;
using esphome::display::TextAlign;
using esphome::font::Font;
using esphome::tesla_ble_vehicle::TeslaBLEVehicle;
struct Fonts { Font *caption, *body, *value, *speed, *heading, *gear; };
struct Palette { Color bg, card, surface, raised, text, secondary, quiet, line, accent, tint, white, red, green, shadow; };
inline Palette palette(int theme) {
  if(theme==1) return {Color(245,245,247),Color(255,255,255),Color(232,233,237),Color(255,255,255),Color(29,29,31),Color(104,105,112),Color(143,145,153),Color(221,223,228),Color(0,112,235),Color(226,238,255),Color(255,255,255),Color(210,44,48),Color(27,135,76),Color(232,233,237)};
  return {Color(0,0,0),Color(24,24,27),Color(36,39,46),Color(65,69,79),Color(246,247,250),Color(169,174,185),Color(117,124,139),Color(58,63,73),Color(10,132,255),Color(20,43,68),Color(255,255,255),Color(255,105,106),Color(48,209,128),Color(3,4,6)};
}
inline const char *const choices[]={"기어","배터리","주행거리","외기온","순정 내비","공기압","출력·회생"};
inline constexpr int CHOICE_COUNT=7, CHOICE_COLUMNS=4, CHOICE_PITCH=125, CHOICE_WIDTH=117;
inline bool fresh(bool connected,uint32_t at,uint32_t now,uint32_t limit){return connected && at && now-at<limit;}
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
inline void speed_number(Display&d,int cx,int y,Font*f,Color c,Color bg,float value){
  char digits[16];snprintf(digits,sizeof(digits),"%.0f",value);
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
// Presentation-only interpolation; raw vehicle values remain authoritative.
struct SpeedMotion {
  bool ready=false;
  float from=0,target=0;
  uint32_t started=0,duration=0;
  float value(uint32_t now) const {
    if(!duration)return target;
    float t=std::clamp(float(uint32_t(now-started))/duration,0.0f,1.0f);
    // Smoothstep reaches the target exactly and never overshoots.
    return from+(target-from)*(t*t*(3-2*t));
  }
  float update(float raw,bool valid,uint32_t now){
    if(!valid||!std::isfinite(raw)||raw<0){ready=false;return NAN;}
    if(!ready){ready=true;from=target=raw;started=now;duration=0;return raw;}
    float current=value(now);
    if(raw!=target){
      from=current;target=raw;started=now;
      duration=raw==0?0:raw<current?160:320;
    }
    return value(now);
  }
};
}
