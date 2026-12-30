#pragma once
#include "esphome/components/display/display.h"
#include "esphome/components/font/font.h"
#include "esphome/components/tesla_ble_vehicle/tesla_ble_vehicle.h"
#include <cmath>
#include <algorithm>
#include <cstdarg>
#include <array>
#include "car_top_asset.h"
#include "dashboard_schedule.h"
#include "nav_bridge.h"

namespace dashboard_ui {
using esphome::Color;
using esphome::display::Display;
using esphome::display::TextAlign;
using esphome::font::Font;
using esphome::tesla_ble_vehicle::TeslaBLEVehicle;
struct Fonts { Font *caption, *body, *value, *speed, *heading, *gear, *detail; };
struct Palette { Color bg, card, surface, raised, text, secondary, quiet, line, accent, tint, white, red, green, shadow; };
inline Palette palette(int theme) {
  if(theme==1) return {Color(245,245,247),Color(255,255,255),Color(232,233,237),Color(255,255,255),Color(29,29,31),Color(104,105,112),Color(143,145,153),Color(221,223,228),Color(0,112,235),Color(226,238,255),Color(255,255,255),Color(210,44,48),Color(27,135,76),Color(232,233,237)};
  return {Color(0,0,0),Color(24,24,27),Color(36,39,46),Color(65,69,79),Color(246,247,250),Color(169,174,185),Color(117,124,139),Color(58,63,73),Color(10,132,255),Color(20,43,68),Color(255,255,255),Color(255,105,106),Color(48,209,128),Color(3,4,6)};
}
inline const char *const choices[]={"기어","배터리","주행거리","외기온","내비","공기압","출력·회생"};
inline constexpr int CHOICE_COUNT=6, CHOICE_COLUMNS=4, CHOICE_PITCH=125, CHOICE_WIDTH=117;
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
inline void car_top(Display&d,int cx,int y,Color bg){
  for(int yy=0;yy<car_top_h;++yy)for(int xx=0;xx<car_top_w;++xx){
    const uint8_t *px=car_top_rgba+(yy*car_top_w+xx)*4;
    if(px[3])d.draw_pixel_at(cx-car_top_w/2+xx,y+yy,blend(bg,Color(px[0],px[1],px[2]),px[3]/255.0f));
  }
}
inline int battery_height(float percent){return std::clamp(int(std::round(percent*120/100)),0,120);}
inline void device_power(Display&d,Fonts f,Palette p,float percent,bool charging){
  constexpr int x=4,y=28,w=6,h=120;
  rounded(d,x,y,w,h,2,p.surface,p.bg);
  if(!std::isfinite(percent))return;
  int fill=battery_height(percent);
  Color c=percent<20?p.red:charging?p.green:p.secondary;
  if(fill>0)rounded(d,x,y+h-fill,w,fill,std::min(2,fill/2),c,p.surface);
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
inline void panel_title(Display&d,int cx,Fonts f,Palette p,int choice){int x,y,w,h;d.get_text_bounds(0,0,choices[choice],f.caption,TextAlign::TOP_LEFT,&x,&y,&w,&h);int start=cx-(w+23)/2;icon(d,start+7,35,choice,p.secondary);text(d,start+23,29,f.caption,p.secondary,p.card,choices[choice]);}

enum class Action {NONE,OPEN,CLOSE,TAB,SIDE,PANEL,THEME,BATTERY,BRIGHTNESS,CONNECT,DEMO,SCHEDULE,DAY_TIME,NIGHT_TIME,DAY_LEVEL,NIGHT_LEVEL,CLOCK_HOUR,CLOCK_MINUTE,CLOCK_SAVE};
struct Hit {Action action;int value=0;};
inline Hit hit_test(int x,int y,bool settings,int tab){
  if(x<0||x>=640||y<0||y>=180)return {Action::NONE};
  if(!settings){
    if((x>=276&&x<424&&y<35)||(x>=276&&x<364&&y>=128&&y<154))return {Action::DEMO};
    if(x<44 && y>=136)return {Action::TAB,2};
    if(x<208)return {Action::SIDE,0};if(x>=432)return {Action::SIDE,1};return {Action::NONE};
  }
  if(x>=574 && y<45)return {Action::CLOSE};
  if(tab>=3){
    if(x<112 && y<45)return {Action::TAB,tab==4?3:1};
    if(tab==3){
      if(x>=440&&x<566&&y<45)return {Action::SCHEDULE};
      if(y>=140&&x>=128&&x<620)return {Action::TAB,4};
      for(int i=0;i<2;++i){int bx=128+i*250;if(x>=bx&&x<bx+240){
        int delta=x<bx+50?-1:x>=bx+190?1:0;if(!delta)return {Action::NONE};
        if(y>=51&&y<90)return {i?Action::NIGHT_TIME:Action::DAY_TIME,delta};
        if(y>=96&&y<135)return {i?Action::NIGHT_LEVEL:Action::DAY_LEVEL,delta};
      }}
    }else if(tab==4){
      if(y>=130&&x>=240&&x<530)return {Action::CLOCK_SAVE};
      if(y>=55&&y<110){
        if(x>=160&&x<210)return {Action::CLOCK_HOUR,-1};
        if(x>=290&&x<340)return {Action::CLOCK_HOUR,1};
        if(x>=370&&x<420)return {Action::CLOCK_MINUTE,-1};
        if(x>=500&&x<550)return {Action::CLOCK_MINUTE,1};
      }
    }
    return {Action::NONE};
  }
  if(tab==1&&x>=128&&x<241&&y>=133&&y<169)return {Action::TAB,3};
  if(x<112 && y>=48 && y<174)return {Action::TAB,std::min(2,(y-48)/42)};
  if(tab==0){
    if(x>=503&&x<620&&y>=112&&y<162)return {Action::DEMO};
    if(x>=360 && x<560 && y<43)return {Action::SIDE,x<460?0:1};
    for(int i=0;i<CHOICE_COUNT;++i){int bx=128+(i%4)*125,by=56+(i/4)*56;if(x>=bx&&x<bx+117&&y>=by&&y<by+50)return {Action::PANEL,i+1};}
  }else if(tab==1 && x>=247 && x<620){
    if(y>=49&&y<85)return {Action::THEME,std::min(1,(x-247)/(373/2))};
    if(y>=91&&y<127)return {Action::BATTERY,std::min(2,(x-247)/(373/3))};
    if(y>=133&&y<169)return {Action::BRIGHTNESS,std::min(2,(x-247)/(373/3))};
  }else if(tab==2 && x>=128&&x<620&&y>=128&&y<171)return {Action::CONNECT};
  return {Action::NONE};
}
inline void segmented(Display&d,Fonts f,Palette p,int x,int y,int w,int h,const char*const*labels,int count,int selected){
  rounded(d,x,y,w,h,12,p.surface,p.bg);int cell=w/count;
  for(int i=0;i<count;++i){int xx=x+i*cell;bool chosen=i==selected;Color bg=chosen?p.raised:p.surface;
    if(chosen)rounded(d,xx+3,y+3,cell-6,h-6,9,bg,p.surface);
    center(d,xx+cell/2,y+(h-14)/2,f.caption,chosen?p.text:p.secondary,bg,labels[i]);
  }
}
// Main view uses a single quiet canvas; colour communicates state, not decoration.
inline void schedule_view(Display&d,Fonts f,int theme,int tab,bool enabled,int day,int night,int daylight,int nightlight,int clock_minute,bool vehicle,int edit_minute){
  auto p=palette(theme);d.fill(p.bg);
  rounded(d,12,9,96,34,9,p.surface,p.bg);center(d,60,19,f.caption,p.text,p.surface,"< 뒤로");
  text(d,128,17,f.heading,p.text,p.bg,tab==3?"시간대 밝기":"현재 시각");
  rounded(d,589,9,34,34,17,p.surface,p.bg);d.line(601,21,611,31,p.secondary);d.line(611,21,601,31,p.secondary);
  auto button=[&](int x,int y,const char*s){rounded(d,x,y,48,38,9,p.surface,p.bg);center(d,x+24,y+9,f.heading,p.text,p.surface,s);};
  if(tab==3){
    rounded(d,440,9,126,34,9,enabled?p.tint:p.surface,p.bg);center(d,503,19,f.caption,enabled?p.accent:p.secondary,enabled?p.tint:p.surface,enabled?"자동 ON":"자동 OFF");
    for(int i=0;i<2;++i){int bx=128+i*250,v=i?night:day;button(bx,51,"-");button(bx+192,51,"+");
      char s[40];snprintf(s,sizeof(s),"%s %02d:%02d",i?"밤":"낮",v/60,v%60);center(d,bx+120,63,f.caption,p.text,p.bg,s);
      button(bx,96,"-");button(bx+192,96,"+");number(d,bx+120,105,f.heading,p.text,p.bg,"%d%%",i?nightlight:daylight);
    }
    rounded(d,128,141,490,31,8,p.surface,p.bg);
    char s[96];if(clock_minute<0)snprintf(s,sizeof(s),"시각 없음 · 수동 밝기 사용 · 시각 설정 >");
    else snprintf(s,sizeof(s),"%02d:%02d KST · %s · 시각 설정 >",clock_minute/60,clock_minute%60,vehicle?"차량 시각":"수동 시각");
    center(d,373,149,f.caption,p.secondary,p.surface,s);
  }else{
    button(160,61,"-");button(290,61,"+");button(370,61,"-");button(500,61,"+");
    number(d,249,68,f.heading,p.text,p.bg,"%02d",edit_minute/60);number(d,459,68,f.heading,p.text,p.bg,"%02d",edit_minute%60);
    center(d,355,69,f.heading,p.secondary,p.bg,":");
    center(d,355,110,f.caption,p.secondary,p.bg,"한국 시각 · 전원 차단 후 다시 설정");
    rounded(d,240,137,290,35,9,p.accent,p.bg);center(d,385,148,f.caption,p.white,p.accent,"시각 적용");
  }
}
inline Color battery_color(Palette p,float soc){return soc<40?p.red:soc<50?(p.bg.r>128?Color(153,112,0):Color(255,211,64)):soc<80?p.green:p.accent;}
inline void battery_icon(Display&d,int cx,int y,Palette p,float soc,bool valid){
  rounded(d,cx-17,y,32,16,4,p.secondary,p.bg);rounded(d,cx-15,y+2,28,12,2,p.bg,p.secondary);
  rounded(d,cx+17,y+5,3,6,1,p.secondary,p.bg);
  if(valid){int w=std::clamp(int(soc*.24f),0,24);if(w)rounded(d,cx-13,y+4,w,8,2,battery_color(p,soc),p.bg);}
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
        static std::array<uint8_t,92*86> rendered{};
        static bool ready=false;static int cached_w=0,cached_h=0;
        if(!ready||previous!=nav.smooth_pixels){
        previous=nav.smooth_pixels;ready=true;rendered.fill(0);cached_w=cached_h=0;
        auto coverage=[&](int x,int y){if(x<0||y<0||x>=72||y>=72)return 0.f;int bit=y*72+x,v=nav.smooth_pixels[bit/2];return float(bit%2?v&15:v>>4)/15.f;};
        int x0=72,y0=72,x1=-1,y1=-1;
        for(int y=0;y<72;++y)for(int x=0;x<72;++x)if(coverage(x,y)>0){x0=std::min(x0,x);y0=std::min(y0,y);x1=std::max(x1,x);y1=std::max(y1,y);}
        if(x1>=x0){float scale=std::min(92.f/(x1-x0+3),86.f/(y1-y0+3));int w=std::min(92,int(std::ceil((x1-x0+3)*scale))),h=std::min(86,int(std::ceil((y1-y0+3)*scale)));cached_w=w;cached_h=h;
          for(int y=0;y<h;++y)for(int x=0;x<w;++x){float sx=x0-1+(x+.5f)/scale-.5f,sy=y0-1+(y+.5f)/scale-.5f;int ix=int(std::floor(sx)),iy=int(std::floor(sy));float fx=sx-ix,fy=sy-iy;
            float a=(coverage(ix,iy)*(1-fx)+coverage(ix+1,iy)*fx)*(1-fy)+(coverage(ix,iy+1)*(1-fx)+coverage(ix+1,iy+1)*fx)*fy;
            rendered[y*92+x]=uint8_t(std::clamp(int(std::lround(a*255)),0,255));
          }
        }
        }
        for(int y=0;y<cached_h;++y)for(int x=0;x<cached_w;++x){uint8_t a=rendered[y*92+x];if(a)d.draw_pixel_at(cx-cached_w/2+x,24+(86-cached_h)/2+y,blend(p.bg,p.text,a/255.f));}
      }
      else if(nav.icon){for(int yy=0;yy<48;++yy)for(int xx=0;xx<48;++xx){int bit=yy*48+xx;if(nav.pixels[bit/8]&(1<<(7-bit%8)))d.filled_rectangle(cx-36+xx*3/2,38+yy*3/2,2,2,p.text);}}
      else center(d,cx,57,f.heading,p.accent,p.bg,"NAVER");
      center(d,cx,115,f.detail,p.text,p.bg,fit(d,f.detail,nav.distance,170).c_str());
      center(d,cx,10,f.body,p.secondary,p.bg,fit(d,f.body,nav.road,170).c_str());
      std::string trip=nav.total;
      std::string time=trip_time(nav,now);
      if(!time.empty()){if(!trip.empty())trip+=" · ";trip+=time;}
      if(!trip.empty())center(d,cx,151,f.body,p.secondary,p.bg,fit(d,f.body,trip,170).c_str());
}
template<class Vehicle>
inline void panel(Display&d,Vehicle*car,Fonts f,Palette p,int cx,int choice,int mode,uint32_t now,bool allow_phone=true){
  p.card=p.bg;
  d.start_clipping(cx-88,3,cx+88,176);
  const bool linked=car->is_connected(),charge=fresh(linked,car->dash_charge_at,now,65000);
  if(choice==0||choice==1 || choice==2){
    const bool battery_valid=charge&&std::isfinite(car->dash_battery);
    rounded(d,cx-66,113,132,4,2,p.surface,p.bg);
    if(battery_valid){int fill=std::clamp(int(std::lround(car->dash_battery*1.32f)),0,132);if(fill)rounded(d,cx-66,113,fill,4,2,battery_color(p,car->dash_battery),p.surface);}
    bool range=choice==2||mode==2;
    if(range){if(charge&&std::isfinite(car->dash_range))number(d,cx,48,f.value,p.text,p.bg,"%.0f",car->dash_range);else center(d,cx,48,f.value,p.quiet,p.bg,"--");center(d,cx,123,f.detail,p.secondary,p.bg,"km");}
    else {Color c=battery_valid?p.text:p.quiet;char soc[16];if(battery_valid)snprintf(soc,sizeof(soc),"%.0f",car->dash_battery);else snprintf(soc,sizeof(soc),"--");
      int bx,by,bw,bh,ux,uy,uw,uh;d.get_text_bounds(0,0,soc,f.value,TextAlign::TOP_LEFT,&bx,&by,&bw,&bh);d.get_text_bounds(0,0,"%",f.detail,TextAlign::TOP_LEFT,&ux,&uy,&uw,&uh);
      int start=cx-(bw+uw+4)/2;text(d,start,43,f.value,c,p.bg,soc);text(d,start+bw+4,43+f.value->get_capheight()-f.detail->get_capheight(),f.detail,c,p.bg,"%");
      if(mode==0){if(charge&&std::isfinite(car->dash_range))number(d,cx,134,f.detail,p.secondary,p.bg,"%.0f km",car->dash_range);else center(d,cx,134,f.detail,p.quiet,p.bg,"-- km");}
    }
  }else if(choice==3){
    icon(d,cx,14,3,p.secondary);
    if(fresh(linked,car->dash_temp_at,now,65000)&&std::isfinite(car->dash_temperature))number(d,cx,48,f.value,p.text,p.bg,"%.1f",car->dash_temperature);else center(d,cx,48,f.value,p.quiet,p.bg,"--");center(d,cx,123,f.detail,p.secondary,p.bg,"°C");
  }else if(choice==4 && allow_phone && nav_bridge::state.live(now)){
    phone_navigation(d,cx,f,p,now);
  }else if(choice==4){
    bool valid=fresh(linked,car->dash_nav_at,now,2000)&&!car->dash_destination.empty();
    if(valid){
      center(d,cx,15,f.body,p.secondary,p.bg,fit(d,f.body,car->dash_destination,166).c_str());
      char km[24];if(std::isfinite(car->dash_nav_km))snprintf(km,sizeof(km),car->dash_nav_km<10?"%.1f":"%.0f",car->dash_nav_km);else snprintf(km,sizeof(km),"--");
      int bx,by,bw,bh,ux,uy,uw,uh;d.get_text_bounds(0,0,km,f.value,TextAlign::TOP_LEFT,&bx,&by,&bw,&bh);d.get_text_bounds(0,0,"km",f.detail,TextAlign::TOP_LEFT,&ux,&uy,&uw,&uh);
      Font*main_font=bw+uw+4<=174?f.value:f.detail;d.get_text_bounds(0,0,km,main_font,TextAlign::TOP_LEFT,&bx,&by,&bw,&bh);int start=cx-(bw+uw+4)/2;
      text(d,start,53,main_font,p.text,p.bg,km);text(d,start+bw+4,53+main_font->get_capheight()-f.detail->get_capheight(),f.detail,p.secondary,p.bg,"km");
      if(std::isfinite(car->dash_nav_minutes))number(d,cx,127,f.detail,p.secondary,p.bg,"%.0f분",std::ceil(car->dash_nav_minutes));
    }else center(d,cx,80,f.heading,p.quiet,p.bg,"경로 없음");
  }else if(choice==5){
    rounded(d,cx-15,49,30,78,10,p.line,p.bg);rounded(d,cx-12,52,24,72,8,p.bg,p.line);
    d.line(cx-8,69,cx+8,69,p.secondary);d.line(cx-8,109,cx+8,109,p.secondary);
    for(int yy:{60,105}){rounded(d,cx-20,yy,4,14,2,p.secondary,p.bg);rounded(d,cx+16,yy,4,14,2,p.secondary,p.bg);}
    car_top(d,cx,42,p.bg);
    bool valid=fresh(linked,car->dash_tpms_at,now,65000);for(int i=0;i<4;++i){int x=cx+(i%2?58:-58),y=24+(i/2)*99;if(valid&&std::isfinite(car->dash_tpms[i]))number(d,x,y,f.detail,p.text,p.bg,"%.1f",car->dash_tpms[i]);else center(d,x,y,f.detail,p.quiet,p.bg,"--");}center(d,cx,158,f.body,p.secondary,p.bg,"bar");
  }else{
    bool valid=fresh(linked,car->dash_power_at,now,2000)&&std::isfinite(car->dash_power);bool regen=valid&&car->dash_power<0;
    icon(d,cx,14,6,regen?p.green:p.secondary);
    if(valid)number(d,cx,48,f.value,regen?p.green:p.text,p.bg,"%.0f",car->dash_power);else center(d,cx,48,f.value,p.quiet,p.bg,"--");
    center(d,cx,119,f.detail,p.secondary,p.bg,"kW");
    rounded(d,cx-70,151,141,4,2,p.line,p.bg);if(valid&&car->dash_power!=0){int w=std::max(1,int(std::lround(std::clamp(regen?-car->dash_power/100.0f:car->dash_power/400.0f,0.0f,1.0f)*70)));d.filled_rectangle(regen?cx-w:cx+1,151,w,4,regen?p.green:p.text);}d.line(cx,148,cx,158,p.secondary);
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
  int theme = -1, phone = -1, link = -1, gauge = -1, speed = -1;
  bool demo = false, gear_live = false;
  std::string gear;
  PanelState sides[2];
  void invalidate() { theme = -1; }
};

// Keep the AXS15231 write path unmodified: either paint a whole frame or issue no writes.
template <class Vehicle>
inline bool changed_frame(const Vehicle& car, int left, int right, int mode, uint32_t now, int theme, bool linked,
                          bool live, float shown_speed, bool demo, DashboardFrame& last, float percent,
                          bool charging) {
  const int speed = live && std::isfinite(shown_speed) ? speed_digit(shown_speed) : -1;
  const int phone = !nav_bridge::state.connected ? 0 : nav_bridge::state.live(now) ? 2 : 1;
  const int link = !linked ? 0 : live ? 2 : 1;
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
      last.gear == gear && now - last.painted_at < 1000)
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
  left=left==0?4:std::clamp(left,1,6);right=right==0?1:std::clamp(right,1,6);mode=std::clamp(mode,0,2);tab=std::clamp(tab,0,2);
  uint32_t now=esphome::millis();Palette p=palette(theme);bool linked=car->is_connected(),live=fresh(linked,car->dash_speed_at,now,2000)&&std::isfinite(car->dash_speed);
  const bool responding = !car->dash_key_rejected &&
      (fresh(linked,car->dash_drive_rx_at,now,2000) || fresh(linked,car->dash_charge_at,now,65000));
  bool temp=left==3||right==3,tires=left==5||right==5;if(temp&&!car->dash_want_temperature)car->dash_temp_poll_at=now-30000;if(tires&&!car->dash_want_tpms)car->dash_tpms_poll_at=now-30000;car->dash_want_temperature=temp;car->dash_want_tpms=tires;
  float shown_speed=motion?motion->update(car->dash_speed,live,now,car->dash_speed_at):car->dash_speed;
  if(cache){
    bool pending=linked&&car->dash_pair_result==1;
    bool cooldown=linked&&notice&&now-notice<60000&&!pending;
    int remaining=cooldown?int((60000-(now-notice)+999)/1000):0;
    std::array<int,12> key{left,right,mode,tab,side,theme,brightness,
      int(linked)+2*int(demo),tab==2?int(responding):0,tab==2?int(live&&car->dash_speed>0):0,
      tab==2?car->dash_pair_result+int(car->dash_key_rejected)*4:0,tab==2?remaining:0};
    if(!cache->should_draw(settings,key))return;
  }
  if (!settings && cache && !changed_frame(*car,left,right,mode,now,theme,linked,live,shown_speed,demo,
                                             cache->dashboard,percent,charging)) return;
  d.fill(p.bg);
  if(!settings){
    device_power(d,f,p,percent,charging);
    rounded(d,4,14,6,6,3,!nav_bridge::state.connected?p.red:nav_bridge::state.live(now)?p.green:p.accent,p.bg);
    panel(d,car,f,p,104,left,mode,now,!demo);
    panel(d,car,f,p,536,right,mode,now,!demo);
    // Connection marker below the battery gauge; lower-left touch opens connection settings.
    Color connection=!linked?p.red:(live&&std::isfinite(car->dash_speed))?p.green:p.accent;
    rounded(d,4,153,6,6,3,connection,p.bg);
    if(live&&std::isfinite(shown_speed))speed_number(d,320,38,f.speed,p.text,p.bg,shown_speed);else center(d,320,72,f.speed,p.quiet,p.bg,"--");
    center(d,320,158,f.body,p.secondary,p.bg,"km/h");
    bool gear_live=fresh(linked,car->dash_gear_at,now,2000);center(d,320,7,f.heading,gear_live?p.text:p.quiet,p.bg,gear_live?car->dash_gear.c_str():"--");
    if(demo)center(d,386,8,f.caption,p.accent,p.bg,"DEMO  X");
    return;
  }
  text(d,22,17,f.heading,p.text,p.bg,"설정");
  const char*titles[]={side==0?"왼쪽 정보":"오른쪽 정보","화면","차량 연결"};text(d,136,17,f.heading,p.text,p.bg,titles[tab]);
  rounded(d,589,9,34,34,17,p.surface,p.bg);d.line(601,21,611,31,p.secondary);d.line(611,21,601,31,p.secondary);
  const char*tabs[]={"표시 항목","화면","차량 연결"};for(int i=0;i<3;++i){int y=51+42*i;bool selected=tab==i;if(selected)rounded(d,8,y,100,35,11,p.tint,p.bg);center(d,58,y+11,f.caption,selected?p.accent:p.secondary,selected?p.tint:p.bg,tabs[i]);}
  if(tab==0){
    const char*sides[]={"왼쪽","오른쪽"};segmented(d,f,p,360,8,200,33,sides,2,side);
    for(int i=0;i<6;++i){int choice=i+1;int x=128+(i%4)*125,y=56+(i/4)*56;bool selected=choice==(side==0?left:right);Color bg=selected?p.accent:p.card,c=selected?p.white:p.text;
      rounded(d,x,y,117,50,13,bg,p.bg);icon(d,x+58,y+14,choice,selected?p.white:p.secondary);center(d,x+58,y+31,f.caption,c,bg,choices[choice]);
    }
    rounded(d,503,112,117,50,13,demo?p.tint:p.card,p.bg);
    center(d,561,130,f.caption,linked&&!demo?p.quiet:p.accent,demo?p.tint:p.card,demo?"DEMO OFF":"DEMO PLAY");
  }else if(tab==1){
    text(d,136,62,f.caption,p.secondary,p.bg,"테마");text(d,136,104,f.caption,p.secondary,p.bg,"배터리 표시");rounded(d,128,133,113,36,9,p.tint,p.bg);text(d,136,144,f.caption,p.accent,p.tint,"시간대 밝기 >");
    const char*themes[]={"다크","라이트"};const char*modes[]={"잔량 + 거리","잔량만","거리만"};const char*levels[]={"30%","60%","100%"};
    segmented(d,f,p,247,49,373,36,themes,2,theme);segmented(d,f,p,247,91,373,36,modes,3,mode);segmented(d,f,p,247,133,373,36,levels,3,std::clamp(brightness,0,2));
  }else{
    bool moving=live&&car->dash_speed>0,pending=linked&&car->dash_pair_result==1;
    bool cooldown=linked&&notice&&now-notice<60000&&!pending;
    const char*title=!linked?"차량을 찾고 있어요":responding?"연결되었습니다":"주행 정보 수신 대기";
    if(pending)title="차량에서 승인해 주세요";else if(linked&&car->dash_key_rejected)title="차량 키 등록";else if(linked&&car->dash_pair_result==2)title="등록을 완료했어요";else if(linked&&car->dash_pair_result==3)title="다시 시도해 주세요";
    rounded(d,128,50,492,68,16,p.card,p.bg);rounded(d,142,65,36,36,18,p.tint,p.card);icon(d,160,83,5,p.accent);
    text(d,191,61,f.heading,p.text,p.card,title);
    const char*help=!linked?"차량 가까이에 두고 차량을 깨워 주세요.":pending?"키카드를 대고 차량 화면에서 승인해 주세요.":moving?"정차한 뒤 차량 키를 등록할 수 있어요.":car->dash_key_rejected?"키카드를 준비한 뒤 등록해 주세요.":car->dash_pair_result==3?"키카드를 준비한 뒤 다시 등록해 주세요.":"전원을 켜면 등록된 차량에 자동 연결됩니다.";
    text(d,191,94,f.caption,p.secondary,p.card,fit(d,f.caption,help,410).c_str());
    bool disabled=!linked||moving||pending||cooldown;rounded(d,128,128,492,42,20,disabled?p.surface:p.accent,p.bg);
    if(cooldown&&!moving)number(d,374,142,f.body,p.secondary,p.surface,"%u초 후 다시 등록",unsigned((60000-(now-notice)+999)/1000));
    else center(d,374,142,f.body,disabled?p.secondary:p.white,disabled?p.surface:p.accent,!linked?"차량 검색 중":moving?"정차 후 등록 가능":pending?"차량 승인 대기 중":"차량 키 등록");
  }
}
}

