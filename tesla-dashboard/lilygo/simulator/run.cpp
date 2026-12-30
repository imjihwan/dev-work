#ifdef NDEBUG
#undef NDEBUG
#endif
#include "host.h"
#include "fonts.generated.h"
#include "../dashboard_render.h"
#include <filesystem>
#include <cassert>
#include "../dashboard_demo.h"
#include "speed_profile.h"
#include "frame_check.h"
#include "drive_check.h"
#include "nav_check.h"
#include <set>
int main(int argc,char**argv){
  using namespace dashboard_ui;
  int checks=0;
  auto check=[&](int x,int y,bool open,int tab,Action action,int value=0){++checks;auto h=hit_test(x,y,open,tab);if(h.action!=action||h.value!=value){std::cerr<<"TOUCH FAILURE "<<x<<","<<y<<"\n";std::exit(2);}};
  check(104,90,false,0,Action::SIDE,0);check(536,90,false,0,Action::SIDE,1);
  check(320,20,false,0,Action::DEMO);check(320,140,false,0,Action::DEMO);
  check(505,26,true,0,Action::DEMO);
  check(431,150,false,0,Action::DEMO);check(432,150,false,0,Action::SIDE,1);
  check(248,30,true,0,Action::SIDE,0);check(249,30,true,0,Action::SIDE,1);
  check(335,173,false,0,Action::DEMO);check(403,153,false,0,Action::DEMO);
  check(128,58,true,0,Action::NONE);check(629,169,true,0,Action::NONE);
  check(549,58,true,0,Action::PANEL,6);check(627,169,true,0,Action::PANEL,6);
  check(129,58,true,0,Action::PANEL,1);check(504,148,true,0,Action::PANEL,5);
  check(4,166,false,0,Action::TAB,2);check(43,136,false,0,Action::TAB,2);
  check(595,136,false,0,Action::SIDE,1);check(596,135,false,0,Action::SIDE,1);check(320,90,false,0,Action::NONE);check(606,26,true,0,Action::CLOSE);
  check(-1,0,false,0,Action::NONE);check(640,180,true,0,Action::NONE);
  for (int i = 0; i < 6; ++i) {
    int x = 129 + 84 * i;
    check(x + 39, 114, true, 0, Action::PANEL, i + 1);
    check(x + 78, 169, true, 0, Action::PANEL, i + 1);
    check(x + 79, 114, true, 0, Action::NONE);
    check(x, 57, true, 0, Action::NONE);
    check(x, 170, true, 0, Action::NONE);
  }
  for(int i=0;i<3;++i){check(58,68+42*i,true,0,Action::TAB,i);check(247+124*i,109,true,1,Action::BATTERY,i);check(247+124*i,151,true,1,Action::BRIGHTNESS,i);}
  check(433,65,true,1,Action::THEME,1);check(374,149,true,2,Action::CONNECT);
  const std::string out=argc>1?argv[1]:"simulator/output";
  std::filesystem::create_directories(out);
  Fonts f{&font_caption,&font_small,&font_value,&font_speed,&font_heading,&font_compact,&font_detail};
  std::ifstream vectors("../naver-companion/app/src/test/resources/nav-v3.txt");
  check_nav_packets(vectors);
  check_frames(f);
  check_instruments(f);
  drive_check::check();
  std::ofstream report(out+"/report.tsv");report<<"scene\ttext\tx\ty\tw\th\tclipped\n";
  for(int minute=0;minute<1440;++minute){
    assert(schedule_level(true,minute,420,1140,100,30,60)==(minute>=420&&minute<1140?100:30));
    assert(schedule_level(true,minute,1140,420,100,30,60)==(minute>=1140||minute<420?100:30));
  }
  assert(schedule_level(true,-1,420,1140,100,30,60)==60);
  assert(schedule_level(false,500,420,1140,100,30,60)==60);
  assert(schedule_level(true,500,420,420,100,30,60)==60);
  ScheduleClock clock;
  assert(!clock.sync(0,0,100));assert(clock.minute()==-1);
  clock.manual(1439,0xfffffff0U);clock.advance(uint32_t(0xfffffff0U+60000));assert(clock.minute()==0);
  assert(clock.sync(1704067200LL,100000,100000));assert(clock.minute()==540);
  clock.advance(160000);assert(clock.minute()==541);
  assert(!clock.sync(1704067200LL,100000,160000));assert(clock.minute()==541);
  check(180,150,true,1,Action::TAB,3);
  check(60,20,true,3,Action::TAB,1);check(503,20,true,3,Action::SCHEDULE);
  check(140,70,true,3,Action::DAY_TIME,-1);check(340,70,true,3,Action::DAY_TIME,1);
  check(390,110,true,3,Action::NIGHT_LEVEL,-1);check(600,110,true,3,Action::NIGHT_LEVEL,1);
  check(350,153,true,3,Action::TAB,4);check(180,80,true,4,Action::CLOCK_HOUR,-1);
  check(525,80,true,4,Action::CLOCK_MINUTE,1);check(380,150,true,4,Action::CLOCK_SAVE);
  check(210,160,true,4,Action::CLOCK_SAVE);check(501,160,true,4,Action::NONE);
  for(int theme=0;theme<2;++theme)for(int state=0;state<3;++state){
    Display d;schedule_view(d,f,theme,state==2?4:3,state!=0,420,1140,100,30,state==0?-1:1350,state==1,1350);
    std::string name="schedule-"+std::to_string(theme)+"-"+std::to_string(state);d.save(out+"/"+name+".ppm");
    for(auto t:d.texts){assert(!t.clipped);report<<name<<"\t"<<t.text<<"\t"<<t.x<<"\t"<<t.y<<"\t"<<t.w<<"\t"<<t.h<<"\t"<<t.clipped<<"\n";}
  }
  std::cout<<"Schedule: all minutes, midnight, unknown clock, manual mode, wraparound and settings touch checks passed.\n";
  Display retained;SettingsFrameCache frame_cache;
  {
    std::string dist="300 m",road="테헤란로";
    std::vector<uint8_t> packet(8+dist.size()+road.size()+288,0);
    packet[0]='N';packet[1]='V';packet[2]=1;packet[3]=packet.size()&255;packet[4]=packet.size()>>8;packet[5]=3;packet[6]=dist.size();packet[7]=road.size();
    std::copy(dist.begin(),dist.end(),packet.begin()+8);std::copy(road.begin(),road.end(),packet.begin()+8+dist.size());
    for(int y=0;y<48;++y)for(int x=0;x<48;++x)if((x>=14&&x<21&&y>=17&&y<44)||(y>=13&&y<20&&x>=14&&x<36)||(x>=28&&x<43&&std::abs(y-16)<=42-x)){int bit=y*48+x;packet[8+dist.size()+road.size()+bit/8]|=1<<(7-bit%8);}
    for(int chunk:{1,20,180,512}){
      nav_bridge::receiver.clear();for(size_t i=0;i<packet.size();i+=chunk)nav_bridge::receiver.receive(packet.data()+i,std::min(size_t(chunk),packet.size()-i),100000);
      assert(nav_bridge::state.live(100000));assert(nav_bridge::state.distance==dist);assert(nav_bridge::state.road==road);assert(nav_bridge::state.icon);assert(!nav_bridge::state.live(112000));
    }
    for(int theme=0;theme<2;++theme){TeslaBLEVehicle car;Display d;render(d,&car,f,4,1,0,false,0,0,theme,2,0);std::string name="nav-"+std::to_string(theme);d.save(out+"/"+name+".ppm");for(auto t:d.texts)assert(!t.clipped);}
    auto good=packet;packet[6]=255;assert(!nav_bridge::receiver.receive(packet.data(),packet.size(),100000));
    nav_bridge::receiver.clear();nav_bridge::receiver.receive(good.data(),20,100000);assert(!nav_bridge::receiver.receive(good.data()+20,good.size()-20,103000));assert(!nav_bridge::state.active);
    uint8_t stop[]={'N','V',1,8,0,0,0,0};assert(nav_bridge::receiver.receive(stop,8,104000));assert(!nav_bridge::state.active);
    nav_bridge::receiver.clear();
    nav_bridge::state.connected=true;
    std::vector<uint8_t> meta(13,0),image(2599,0);
    meta[0]='N';meta[1]='V';meta[2]=3;meta[5]=3;meta[11]=7;
    std::string values[]={"300 m","테헤란로","14 km","16분","12:23"};
    for(int i=0;i<5;++i){meta[6+i]=values[i].size();meta.insert(meta.end(),values[i].begin(),values[i].end());}
    meta[3]=meta.size();meta[4]=meta.size()>>8;
    image[0]='N';image[1]='V';image[2]=4;image[3]=image.size()&255;image[4]=image.size()>>8;image[5]=7;
    // Supersampled rounded turn arrow exercises all alpha levels.
    for(int y=0;y<72;++y)for(int x=0;x<72;++x){int hits=0;
      for(int sy=0;sy<4;++sy)for(int sx=0;sx<4;++sx){float xx=x+(sx+.5f)/4,yy=y+(sy+.5f)/4;
        if((xx>=18&&xx<28&&yy>=25&&yy<65)||(yy>=20&&yy<30&&xx>=23&&xx<50)||(xx>=45&&xx<63&&std::abs(yy-25)<63-xx))++hits;}
      int a=(hits*15+8)/16,bit=y*72+x;image[7+bit/2]|=bit%2?a:a<<4;
    }
    for(int chunk:{1,20,180,512}){
      nav_bridge::receiver.clear();
      for(size_t i=0;i<image.size();i+=chunk)nav_bridge::receiver.receive(image.data()+i,std::min(size_t(chunk),image.size()-i),100000);
      assert(!nav_bridge::state.live(100000));
      for(size_t i=0;i<meta.size();i+=chunk)nav_bridge::receiver.receive(meta.data()+i,std::min(size_t(chunk),meta.size()-i),100000);
      assert(nav_bridge::state.icon&&nav_bridge::state.smooth);assert(nav_bridge::state.total=="14 km");assert(nav_bridge::state.eta=="12:23");
    }
    assert(trip_time(nav_bridge::state,59999)=="16분");assert(trip_time(nav_bridge::state,60000)=="12:23");assert(trip_time(nav_bridge::state,119999)=="12:23");assert(trip_time(nav_bridge::state,120000)=="16분");
    {auto missing=nav_bridge::state;missing.eta.clear();assert(trip_time(missing,60000)=="16분");missing.eta="12:23";missing.remain.clear();assert(trip_time(missing,0)=="12:23");}
    auto has=[](const Display&d,const std::string&s){for(auto&t:d.texts)if(t.text==s)return true;return false;};
    // Compare center pixels with and without active phone navigation while
    // interleaving fragmented metadata and a 72x72 icon with uneven speed samples.
    {
      TeslaBLEVehicle car;
      SpeedMotion with_nav, without_nav;
      uint32_t sample=100000, next=100500;
      size_t sent=0;
      for(uint32_t now=100000;now<=110000;now+=100) {
        esphome::simulated_now=now;
        if(now>=next){sample=next;next+=next%1000==500?700:300;}
        car.dash_speed=10+(sample-100000)/100.f;
        car.dash_speed_at=car.dash_drive_rx_at=sample;
        car.dash_gear_at=now;
        if(now%3000==1000) {
          for(size_t i=0;i<meta.size();i+=20)
            nav_bridge::receiver.receive(meta.data()+i,std::min<size_t>(20,meta.size()-i),now);
        }
        if(sent<image.size()) {
          size_t count=std::min<size_t>(180,image.size()-sent);
          nav_bridge::receiver.receive(image.data()+sent,count,now);
          sent+=count;
        }
        Display guided,plain;
        render(guided,&car,f,4,1,0,false,0,0,0,2,0,&with_nav);
        render(plain,&car,f,2,1,0,false,0,0,0,2,0,&without_nav);
        assert(has(guided,"300 m") && has(guided,"14 km · 12:23"));
        assert(!has(guided,"--") && !has(plain,"300 m"));
        for(int y=38;y<150;++y)for(int x=200;x<440;++x) {
          const auto &a=guided.pixels[y*640+x], &b=plain.pixels[y*640+x];
          assert(a.r==b.r && a.g==b.g && a.b==b.b);
        }
      }
      assert(sent==image.size() && nav_bridge::state.icon);
      esphome::simulated_now=112000;
      car.dash_gear_at=112000;
      Display expired;
      render(expired,&car,f,4,1,0,false,0,0,0,2,0,&with_nav);
      assert(has(expired,"--") && has(expired,"300 m"));
      esphome::simulated_now=100000;
      assert(nav_bridge::receiver.receive(meta.data(),meta.size(),100000));
      std::cout<<"Navigation and speed: 101 matching center frames, independent speed expiry.\n";
    }
    {std::ifstream real("simulator/nav-icon-real.bin",std::ios::binary);if(real){std::vector<uint8_t> bytes((std::istreambuf_iterator<char>(real)),std::istreambuf_iterator<char>());assert(bytes.size()==2599);bytes[5]=7;bytes[6]=0;assert(nav_bridge::receiver.receive(bytes.data(),bytes.size(),100000));}}
    for(int theme=0;theme<2;++theme)for(int side=0;side<2;++side){TeslaBLEVehicle car;Display d;
      car.dash_power=theme?-32:117;
      render(d,&car,f,side?1:4,side?4:1,0,false,0,0,theme,2,0,nullptr,nullptr,false,68,false);
      assert(has(d,"300 m"));assert(has(d,"14 km · 12:23"));assert(!has(d,"14 km · 16분"));for(auto&t:d.texts)if(t.text=="14 km · 12:23"||t.text=="14 km · 16분")assert(side?t.x>=448:t.x+t.w<=192);for(auto&t:d.texts)assert(!t.clipped);
      d.save(out+"/nav-smooth-"+std::to_string(theme)+"-"+std::to_string(side)+".ppm");
    }
    {TeslaBLEVehicle car;Display d;render(d,&car,f,3,1,0,false,0,0,0,2,0);assert(!has(d,"300 m"));assert(!has(d,"14 km · 16분"));assert(!has(d,"12:23"));}
    for (auto value : {"1.5 km", "1,200 m", "1,234.5 km"}) {
      nav_bridge::state.distance = value;
      for(int theme=0;theme<2;++theme)for(int side=0;side<2;++side) {
        TeslaBLEVehicle car;
        Display d;
        car.dash_power=theme?-32:117;
        render(d,&car,f,side?1:4,side?4:1,0,false,0,0,theme,2,0,nullptr,nullptr,false,68,false);
        assert(has(d,value));
        for(auto &t:d.texts)assert(!t.clipped);
      }
    }
    nav_bridge::state.distance = "300 m";
    nav_bridge::state.received=88000;
    {TeslaBLEVehicle car;Display d;render(d,&car,f,4,1,0,false,0,0,0,2,0);assert(!has(d,"300 m"));assert(has(d,car.dash_destination));}
    assert(nav_bridge::receiver.receive(meta.data(),meta.size(),100000));
    meta[11]=8;assert(nav_bridge::receiver.receive(meta.data(),meta.size(),100000));assert(!nav_bridge::state.icon);
    meta[6]=255;assert(!nav_bridge::receiver.receive(meta.data(),meta.size(),100000));
    nav_bridge::receiver.clear();
    {TeslaBLEVehicle car;Display d;render(d,&car,f,4,1,0,false,0,0,0,2,0);assert(has(d,car.dash_destination));}
    std::cout<<"Navigation: chunk sizes, malformed frames, stale expiry, interrupted frame, clear and both themes passed.\n";
  }
  nav_bridge::state.connected=false;
  {
    TeslaBLEVehicle parked;
    parked.dash_gear = "P";
    parked.dash_speed = NAN;
    Display d;
    auto contains = [&](const std::string& value) {
      return std::any_of(d.texts.begin(), d.texts.end(), [&](const auto& t) { return t.text == value; });
    };
    auto draw = [&]() { render(d, &parked, f, 4, 1, 0, false, 0, 0, 0, 2, 0); };
    draw();
    assert(contains("주차 중") && !contains("km/h"));
    const auto link = d.pixels[151 * 640 + 13];
    const auto green = palette(0).green;
    assert(link.r == green.r && link.g == green.g && link.b == green.b);
    parked.dash_gear_at = 98000;
    draw();
    assert(!contains("주차 중") && contains("--"));
    parked.dash_gear_at = 99900;
    parked.dash_speed = 1;
    draw();
    assert(!contains("주차 중") && contains("km/h"));
    parked.dash_speed = 0;
    draw();
    assert(contains("주차 중"));
    parked.dash_gear = "D";
    draw();
    assert(!contains("주차 중") && contains("km/h") && contains("0"));
    for (int kw : {-1, 0, 1}) {
      parked.dash_power = kw;
      render(d, &parked, f, 6, 1, 0, false, 0, 0, 0, 2, 0);
      assert(contains(std::to_string(kw)) && contains("kW"));
    }
    parked.dash_gear = "R";
    parked.dash_speed = 3;
    parked.dash_power = 15;
    parked.dash_battery = 20;
    parked.dash_range = 100;
    for (int theme : {0, 1}) {
      render(d, &parked, f, 6, 1, 0, false, 0, 0, theme, 2, 0, nullptr, nullptr, false, 65);
      assert(contains("3") && !contains("주차 중"));
      const auto expected = amber(palette(theme));
      const auto chip = d.pixels[640 * 18 + 289];
      assert(chip.r == expected.r && chip.g == expected.g && chip.b == expected.b);
      d.save(out + "/reverse-" + std::to_string(theme) + ".ppm");
    }
  }
  for(int theme=0;theme<2;++theme)for(int scene=0;scene<24;++scene){
    TeslaBLEVehicle car;int left=0,right=1,mode=0,tab=0,side=0;bool settings=false;uint32_t notice=0;
    switch(scene){
      case 0:car.connected=false;break;
      case 1:car.dash_speed=0;car.dash_gear="P";car.dash_power=0;break;
      case 2:break;
      case 3:car.dash_speed=120;car.dash_battery=8;car.dash_range=32;break;
      case 4:car.dash_speed=350;car.dash_battery=100;car.dash_range=999;break;
      case 5:left=6;car.dash_power=-35;break;
      case 6:left=6;car.dash_power=400;right=4;break;
      case 7:left=6;car.dash_power=-150;right=4;car.dash_destination="서울특별시 성동구 왕십리로 아주 긴 목적지 주차장";car.dash_nav_minutes=199;break;
      case 8:left=3;right=5;car.dash_temperature=-19.5;break;
      case 9:left=4;right=6;car.dash_destination="";car.dash_power=NAN;break;
      case 10:car.dash_speed_at=car.dash_gear_at=car.dash_charge_at=car.dash_power_at=1;break;
      case 11:left=2;right=1;mode=2;break;
      case 12:left=6;right=1;mode=1;car.dash_power=0;break;
      case 13:settings=true;break;
      case 14:settings=true;side=1;right=6;break;
      case 15:settings=true;tab=1;break;
      case 16:settings=true;tab=2;car.connected=false;break;
      case 17:settings=true;tab=2;car.dash_speed=0;car.dash_pair_result=1;notice=30000;break;
      case 18:settings=true;tab=2;car.dash_speed=0;car.dash_pair_result=3;notice=70000;break;
      case 19:settings=true;tab=2;break;
      case 20:car.dash_battery=39;break;
      case 21:car.dash_battery=40;break;
      case 22:car.dash_battery=79;break;
      case 23:car.dash_battery=80;break;
    }
    float board = scene==0?NAN:scene==3?10:scene==4?100:65;
    Display d;render(d,&car,f,left,right,mode,settings,tab,side,theme,2,notice,nullptr,nullptr,false,board,scene==2);
    render(retained,&car,f,left,right,mode,settings,tab,side,theme,2,notice,nullptr,&frame_cache,false,board,scene==2);
    assert(std::equal(d.pixels.begin(),d.pixels.end(),retained.pixels.begin(),[](const auto&a,const auto&b){return a.r==b.r&&a.g==b.g&&a.b==b.b;}));
    render(retained,&car,f,left,right,mode,settings,tab,side,theme,2,notice,nullptr,&frame_cache,false,board,scene==2);
    assert(std::equal(d.pixels.begin(),d.pixels.end(),retained.pixels.begin(),[](const auto&a,const auto&b){return a.r==b.r&&a.g==b.g&&a.b==b.b;}));
    if(scene==17)assert(std::any_of(d.texts.begin(),d.texts.end(),[](const auto&t){return t.text=="차량 승인 대기 중";}));
    std::string name=(theme?"light-":"dark-")+std::to_string(scene);d.save(out+"/"+name+".ppm");
    for(auto t:d.texts)report<<name<<"\t"<<t.text<<"\t"<<t.x<<"\t"<<t.y<<"\t"<<t.w<<"\t"<<t.h<<"\t"<<t.clipped<<"\n";
  }
  {
    DemoVehicle demo;SpeedMotion dm;std::set<std::string> gears;
    float min_soc=100,max_soc=0;bool regen=false,power=false;
    for(uint32_t elapsed=0;elapsed<120000;elapsed+=100){
      esphome::simulated_now=100000+elapsed;demo.update(esphome::simulated_now,100000);
      gears.insert(demo.dash_gear);regen|=demo.dash_power<0;power|=demo.dash_power>0;
      min_soc=std::min(min_soc,demo.dash_battery);max_soc=std::max(max_soc,demo.dash_battery);
      assert(demo.dash_speed>=0&&demo.dash_speed<=120);
      assert(esphome::simulated_now-demo.dash_speed_at<500);
      float v=dm.update(demo.dash_speed,true,esphome::simulated_now,demo.dash_speed_at);
      assert(std::isfinite(v)&&v>=0&&v<=120);
    }
    assert(gears.size()==4&&regen&&power&&min_soc<40&&max_soc>=80);
    for(int theme=0;theme<2;++theme)for(int side=0;side<7;++side){
      esphome::simulated_now=110000;demo.update(110000,100000);Display d;
      render(d,&demo,f,side,5,0,false,0,0,theme,2,0,nullptr,nullptr,true);
      std::string name="demo-"+std::to_string(theme)+"-"+std::to_string(side);
      d.save(out+"/"+name+".ppm");
      for(auto t:d.texts){assert(!t.clipped);report<<name<<"\t"<<t.text<<"\t"<<t.x<<"\t"<<t.y<<"\t"<<t.w<<"\t"<<t.h<<"\t"<<t.clipped<<"\n";}
    }
    esphome::simulated_now=100000;
    std::cout<<"Demo: 2 full cycles, all 7 panels, 4 gears, regen/power, SOC thresholds passed.\n";
  }
  {
    // Parked and authenticated without a speed field is a connection, not a speed.
    TeslaBLEVehicle parked;
    parked.dash_speed=NAN;
    parked.dash_speed_at=0;
    auto has_text=[](const Display &d,const char *text) {
      for(const auto &t:d.texts)if(t.text==text)return true;
      return false;
    };
    Display connected;
    render(connected,&parked,f,1,2,0,true,2,0,0,2,0);
    assert(has_text(connected,"연결되었습니다"));
    parked.dash_key_rejected=true;
    parked.dash_pair_result=2;
    Display rejected;
    render(rejected,&parked,f,1,2,0,true,2,0,0,2,0);
    assert(!has_text(rejected,"등록을 완료했어요"));
    assert(has_text(rejected,"키카드를 준비한 뒤 등록해 주세요."));
    for(const auto &t:rejected.texts)assert(!t.clipped);
  }
  // Temporal checks cover retargeting, braking, invalid data and clock wrap.
  SettingsFrameCache cache_check;std::array<int,12> key{};
  assert(cache_check.should_draw(true,key));assert(!cache_check.should_draw(true,key));
  for(int n=0;n<12;++n){++key[n];assert(cache_check.should_draw(true,key));assert(!cache_check.should_draw(true,key));}
  assert(cache_check.should_draw(false,key));assert(cache_check.should_draw(true,key));
  {
    Display retained_countdown;SettingsFrameCache countdown_cache;TeslaBLEVehicle countdown_car;
    countdown_car.dash_speed=0;countdown_car.dash_pair_result=3;
    for(uint32_t time:{100000U,100999U,101001U,129999U,130000U}){
      esphome::simulated_now=time;Display fresh_countdown;
      render(fresh_countdown,&countdown_car,f,0,1,0,true,2,0,0,2,70000);
      render(retained_countdown,&countdown_car,f,0,1,0,true,2,0,0,2,70000,nullptr,&countdown_cache);
      assert(std::equal(fresh_countdown.pixels.begin(),fresh_countdown.pixels.end(),retained_countdown.pixels.begin(),[](const auto&a,const auto&b){return a.r==b.r&&a.g==b.g&&a.b==b.b;}));
    }
    esphome::simulated_now=100000;
  }
  speed_profile(150,300);
  speed_profile(350,550);
  speed_profile(500,800);
  SpeedMotion motion;
  assert(motion.update(20,true,1000,1000)==20);
  float previous=20;
  // A new sample every 500ms must produce a uniform ramp, without early holds.
  for(uint32_t t=1500;t<=3500;t+=100){
    uint32_t sample=1500+(t-1500)/500*500;
    float raw=25+float((sample-1500)/500)*5;
    float v=motion.update(raw,true,t,sample);
    assert(std::abs(v-(20+float(t-1500)/100))<0.001f);
    assert(v>=previous&&v<=raw);previous=v;
  }
  // Braking reverses from the current visible value, without overshoot.
  float before=motion.value(3600);
  assert(motion.update(10,true,3600,3600)==before);
  for(uint32_t t=3700;t<=4200;t+=100){
    float v=motion.update(10,true,t,3600);
    assert(v<=before&&v>=10);before=v;
  }
  assert(motion.update(0,true,4250,4250)==0);
  assert(std::isnan(motion.update(70,false,4300)));
  assert(motion.update(95,true,4400,4400)==95);
  assert(std::isnan(motion.update(NAN,true,4500)));
  assert(motion.update(30,true,0xffffff00U,0xffffff00U)==30);
  motion.update(40,true,0xffffff64U,0xffffff64U);
  assert(motion.update(40,true,uint32_t(0xffffff64U+600U),0xffffff64U)==40);
  // Long gaps cannot stretch interpolation indefinitely or invent future speed.
  motion.update(50,true,3000,3000);
  assert(motion.duration<=600);
  assert(motion.update(50,true,3700,3000)==50);
  SpeedMotion fast;
  fast.update(60,true,1000,1000);
  assert(fast.update(20,true,1500,1500)==60);
  assert(fast.update(20,true,2000,1500)==20);
  fast.update(26,true,2000,2000);
  assert(fast.update(26,true,2500,2000)==26);
  assert(fast.update(0,true,2600,2600)==0);
  assert(fresh(true,1000,2999,2000) && !fresh(true,1000,3000,2000));
  assert(!fresh(false,1000,1001,2000));
  SpeedMotion braking;
  braking.update(75,true,1000,1000);
  braking.update(60,true,1800,1800);
  assert(braking.update(60,true,2150,1800)==60);
  assert(braking.update(0,true,2200,2200)==0);
  assert(braking.update(42,true,4400,4400)==42);
  // Alternating 700/300 ms arrivals, continuous 10 km/h/s ramp, 100 ms frames.
  SpeedMotion uneven;
  float last=10;
  uint32_t stamp=1000,next=1500;
  unsigned holds=0;
  std::string previous_digits;
  for(uint32_t now=1000;now<=11000;now+=100) {
    if(now>=next){stamp=next;next+=next%1000==500?700:300;}
    float measured=10+(stamp-1000)/100.f;
    float shown=uneven.update(measured,true,now,stamp);
    assert(shown>=last && shown<=measured && measured-shown<9);
    Display digits;
    speed_number(digits,320,42,f.speed,palette(0).text,palette(0).bg,shown);
    std::string rendered;
    for(const auto &t:digits.texts)rendered+=t.text;
    assert(rendered==std::to_string(speed_digit(shown)));
    if(now>1600 && rendered==previous_digits)++holds;
    previous_digits=rendered;
    last=shown;
  }
  assert(speed_digit(20.5f)==21 && speed_digit(21.5f)==22);
  assert(holds<=5);
  std::cout<<"Alternating 700/300 ms ramp: "<<holds<<" of 94 frames repeated.\n";
  SpeedMotion demo;TeslaBLEVehicle demo_car;demo_car.dash_speed=20;
  for(int frame=0;frame<45;++frame){
    esphome::simulated_now=100000+frame*80;
    demo_car.dash_speed_at=esphome::simulated_now;
    demo_car.dash_speed=frame<5?20:frame<12?30:frame<19?45:frame<26?60:frame<33?40:frame<39?20:0;
    Display d;render(d,&demo_car,f,0,1,0,false,0,0,0,2,0,&demo);
    d.save(out+"/motion-"+std::to_string(frame)+".ppm");
  }
  std::cout<<"Speed interpolation temporal checks passed; 45 animation frames rendered.\n";
  std::cout<<checks<<" touch target / boundary checks passed. Rendered 48 scenarios using production dashboard_render.h and generated firmware glyph bitmaps.\n";
}
