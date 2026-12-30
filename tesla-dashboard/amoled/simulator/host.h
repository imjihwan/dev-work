#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdarg>
#include <fstream>
#include <string>
#include <vector>
#include <array>
#include <iostream>

namespace esphome {
inline uint32_t simulated_now=100000;
inline uint32_t millis(){return simulated_now;}
struct Color {
  union { uint8_t r; uint8_t red; }; union {uint8_t g;uint8_t green;}; union {uint8_t b;uint8_t blue;};
  Color(int r=0,int g=0,int b=0):r(r),g(g),b(b){}
};
inline uint32_t next_codepoint(const char *&s){
  uint8_t c=*s++; if(c<128)return c; int n=c<224?1:c<240?2:3; uint32_t v=c&((1<<(6-n))-1);
  while(n-- && *s)v=(v<<6)|(static_cast<uint8_t>(*s++)&63); return v;
}
namespace font {
struct Glyph { uint32_t code_point; const uint8_t *data; int advance,offset_x,offset_y,width,height; };
class Font {
 public:
  const Glyph *glyphs; int count,baseline,height,descender,xheight,capheight,bpp;
  Font(const Glyph *g,int n,int b,int h,int d,int x,int c,int bits):glyphs(g),count(n),baseline(b),height(h),descender(d),xheight(x),capheight(c),bpp(bits){}
  const Glyph *find_glyph(uint32_t cp)const{auto p=std::lower_bound(glyphs,glyphs+count,cp,[](const Glyph&g,uint32_t c){return g.code_point<c;});return p!=glyphs+count && p->code_point==cp?p:nullptr;}
  int get_baseline(){return baseline;} int get_capheight(){return capheight;} int get_height(){return height;}
  void measure(const char *s,int*w,int*offset,int*b,int*h){int x=0,minx=0;bool first=true;while(*s){auto*g=find_glyph(next_codepoint(s));if(!g){x+=glyphs[0].advance;continue;}minx=first?g->offset_x:std::min(minx,x+g->offset_x);first=false;x+=g->advance;}*w=x-minx;*offset=minx;*b=baseline;*h=height;}
};
}
namespace display {
enum class TextAlign {TOP_LEFT,TOP_CENTER,TOP_RIGHT};
struct TextBox {std::string text;int x,y,w,h,clipped;};
class Display {
 public:
  std::vector<Color> pixels=std::vector<Color>(480*480);
  std::vector<std::array<int,4>> clips;
  std::vector<TextBox> texts;
  bool visible(int x,int y){if(x<0||x>=480||y<0||y>=480)return false;for(auto c:clips)if(x<c[0]||y<c[1]||x>c[2]||y>c[3])return false;return true;}
  void draw_pixel_at(int x,int y,Color c){if(visible(x,y))pixels[y*480+x]=c;}
  void fill(Color c){std::fill(pixels.begin(),pixels.end(),c);texts.clear();}
  void filled_rectangle(int x,int y,int w,int h,Color c){for(int j=y;j<y+h;++j)for(int i=x;i<x+w;++i)draw_pixel_at(i,j,c);}
  void line(int x,int y,int x2,int y2,Color c){int dx=abs(x2-x),sx=x<x2?1:-1,dy=-abs(y2-y),sy=y<y2?1:-1,e=dx+dy;for(;;){draw_pixel_at(x,y,c);if(x==x2&&y==y2)break;int v=2*e;if(v>=dy){e+=dy;x+=sx;}if(v<=dx){e+=dx;y+=sy;}}}
  void rectangle(int x,int y,int w,int h,Color c){line(x,y,x+w-1,y,c);line(x,y+h-1,x+w-1,y+h-1,c);line(x,y,x,y+h-1,c);line(x+w-1,y,x+w-1,y+h-1,c);}
  void filled_circle(int x,int y,int r,Color c){for(int j=-r;j<=r;++j)for(int i=-r;i<=r;++i)if(i*i+j*j<=r*r)draw_pixel_at(x+i,y+j,c);}
  void circle(int x,int y,int r,Color c){int a=0,b=r,e=1-r;while(a<=b){for(int sx:{-1,1})for(int sy:{-1,1}){draw_pixel_at(x+sx*a,y+sy*b,c);draw_pixel_at(x+sx*b,y+sy*a,c);}++a;if(e<0)e+=2*a+1;else{--b;e+=2*(a-b)+1;}}}
  void start_clipping(int a,int b,int c,int d){clips.push_back({a,b,c,d});} void end_clipping(){clips.pop_back();}
  void get_text_bounds(int x,int y,const char*s,font::Font*f,TextAlign a,int*xx,int*yy,int*w,int*h){int offset,baseline;f->measure(s,w,&offset,&baseline,h);*xx=a==TextAlign::TOP_CENTER?x-(*w+offset)/2:a==TextAlign::TOP_RIGHT?x-*w-offset:x;*yy=y;}
  void print(int x,int y,font::Font*f,Color c,TextAlign a,const char*s,Color bg=Color()){
    int xx,yy,w,h;get_text_bounds(x,y,s,f,a,&xx,&yy,&w,&h);int at=xx,minx=10000,miny=10000,maxx=-1,maxy=-1,cut=0;std::string original=s;
    while(*s){auto cp=next_codepoint(s);auto*g=f->find_glyph(cp);if(!g){std::cerr<<"MISSING_GLYPH "<<cp<<" in "<<original<<"\n";at+=f->glyphs[0].advance;continue;}
      for(int j=0;j<g->height;++j)for(int i=0;i<g->width;++i){int bit=(j*g->width+i)*f->bpp;int v=(g->data[bit/8]>>(8-f->bpp-bit%8))&((1<<f->bpp)-1);if(!v)continue;
        int px=at+g->offset_x+i,py=yy+g->offset_y+j;minx=std::min(minx,px);miny=std::min(miny,py);maxx=std::max(maxx,px);maxy=std::max(maxy,py);if(!visible(px,py))++cut;
        float alpha=float(v)/((1<<f->bpp)-1);draw_pixel_at(px,py,Color(uint8_t((c.r-bg.r)*alpha+bg.r),uint8_t((c.g-bg.g)*alpha+bg.g),uint8_t((c.b-bg.b)*alpha+bg.b)));
      }at+=g->advance;
    }if(maxx>=0)texts.push_back({original,minx,miny,maxx-minx+1,maxy-miny+1,cut});
  }
  void print(int x,int y,font::Font*f,Color c,const char*s,Color bg=Color()){print(x,y,f,c,TextAlign::TOP_LEFT,s,bg);}
  void printf(int x,int y,font::Font*f,Color c,TextAlign a,const char*fmt,...){char b[256];va_list v;va_start(v,fmt);vsnprintf(b,sizeof(b),fmt,v);va_end(v);print(x,y,f,c,a,b);}
  void printf(int x,int y,font::Font*f,Color c,Color bg,TextAlign a,const char*fmt,...){char b[256];va_list v;va_start(v,fmt);vsnprintf(b,sizeof(b),fmt,v);va_end(v);print(x,y,f,c,a,b,bg);}
  void save(const std::string&path){std::ofstream o(path,std::ios::binary);o<<"P6\n480 480\n255\n";for(auto c:pixels){o.put(c.r);o.put(c.g);o.put(c.b);}}
};
}
namespace tesla_ble_vehicle {
struct TeslaBLEVehicle {
  uint32_t dash_drive_requests=5,dash_drive_responses=5,dash_charge_responses=1; bool dash_speed_present=true,dash_key_rejected=false;
  bool connected=true; bool is_connected(){return connected;}
  float dash_speed=88,dash_battery=76,dash_range=384,dash_temperature=21.5f,dash_tpms[4]={2.9f,2.9f,3.0f,3.0f};
  float dash_power=65,dash_nav_km=23.8f,dash_nav_minutes=31,dash_nav_soc=68;
  std::string dash_gear="D",dash_destination="서울숲 주차장";
  uint32_t dash_speed_at=99900,dash_gear_at=99900,dash_charge_at=99900,dash_temp_at=99900,dash_tpms_at=99900,dash_nav_at=99900,dash_power_at=99900;
  uint32_t dash_temp_poll_at=0,dash_tpms_poll_at=0;bool dash_want_temperature=false,dash_want_tpms=false;int dash_pair_result=0;
};
}
}
