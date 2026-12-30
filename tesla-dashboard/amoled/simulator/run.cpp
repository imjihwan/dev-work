#include "host.h"
#include "fonts.generated.h"
#include "../amoled_render.h"
#include <filesystem>
#include <cassert>
int main(){
 using namespace dashboard_ui;
 assert(amoled_ui::hit_test(432,432,false)==1);assert(amoled_ui::hit_test(240,240,false)==0);
 assert(amoled_ui::hit_test(414,66,true)==2);assert(amoled_ui::hit_test(240,350,true)==3);
 assert(amoled_ui::hit_test(383,400,false)==0);assert(amoled_ui::hit_test(384,384,false)==1);
 std::string out="simulator/output-review";std::filesystem::create_directories(out);
 Fonts f{&font_caption,&font_small,&font_value,&font_speed,&font_heading,&font_gear};
 std::ofstream report(out+"/report.tsv");report<<"scene\ttext\tx\ty\tw\th\tclipped\n";
 auto full=device_power_ui::decode(0x28,0,100,true,100000);assert(full.battery&&full.usb&&!full.charging&&full.percent==100);
 auto usb=device_power_ui::decode(0x20,0x20,70,true,100000);assert(!usb.battery&&!usb.charging&&usb.percent==-1);
 auto charging=device_power_ui::decode(0x28,0x20,68,true,100000);assert(charging.charging&&charging.percent==68);
 assert(device_power_ui::decode(0x08,0x40,0,true,100000).percent==0);
 assert(device_power_ui::decode(0x08,0x40,255,true,100000).percent==-1);
 assert(device_power_ui::decode(0x08,0x40,60,false,100000).percent==-1);
 assert(full.fresh(114999)&&!full.fresh(115000));
 assert(device_power_ui::decode(0x08,0x40,50,true,0xfffffff0U).fresh(16));
 assert(fresh(true,1000,2999,2000)&&!fresh(true,1000,3000,2000));
 assert(!fresh(true,0,100,2000)&&!fresh(false,100,101,2000));
 assert(fresh(true,0xfffffff0U,32,2000));
 SpeedMotion m;assert(m.update(0,true,100)==0);m.update(100,true,200);
 assert(std::fabs(m.update(100,true,360)-50)<0.001);assert(m.update(100,true,520)==100);
 m.update(50,true,600);assert(std::fabs(m.update(50,true,680)-75)<0.001);assert(m.update(0,true,690)==0);
 assert(std::isnan(m.update(10,false,700)));assert(m.update(70,true,800)==70);
 m.update(100,true,0xfffffff0U);assert(m.update(100,true,0x130U)==100);
 for(int i=0;i<30;++i){auto power=charging;TeslaBLEVehicle car;SpeedMotion motion;bool open=false;uint32_t notice=0;
  switch(i){
   case 0:car.connected=false;break;
   case 1:car.dash_speed=0;break;
   case 2:break;
   case 3:car.dash_speed=120;car.dash_battery=39;break;
   case 4:car.dash_speed=350;car.dash_battery=100;car.dash_range=999;break;
   case 5:car.dash_speed=1;car.dash_battery=40;break;
   case 6:car.dash_speed_at=1;break;
   case 7:car.dash_battery=80;break;
   case 8:car.dash_charge_at=1;break;
   case 9:open=true;car.connected=false;break;
   case 10:open=true;car.dash_speed=0;break;
   case 11:open=true;car.dash_speed_at=1;break;
   case 12:open=true;car.dash_speed=0;car.dash_pair_result=1;notice=99900;break;
   case 13:open=true;car.dash_speed=0;car.dash_pair_result=2;notice=70000;break;
   case 14:open=true;car.dash_speed=0;car.dash_pair_result=3;notice=70000;break;
   case 15:open=true;break;
   case 16:car.dash_speed=NAN;break;
   case 17:car.dash_range=NAN;car.dash_battery=NAN;break;
   case 18:power=device_power_ui::decode(0x08,0x40,78,true,100000);break;
   case 19:power=device_power_ui::decode(0x08,0x40,12,true,100000);break;
   case 20:power=usb;break;
   case 21:power.valid=false;break;
   case 22:power=full;break;
   case 23:power.sampled=1;break;
   case 24:car.dash_speed=car.dash_battery=car.dash_range=0;car.dash_speed_at=car.dash_charge_at=0;break;
   case 25:open=true;car.dash_pair_result=1;notice=10000;car.dash_speed_at=0;break;
   case 26:car.connected=false;car.dash_speed=99;car.dash_battery=80;break;
   case 27:car.dash_speed_at=98000;break;
   case 28:car.dash_speed_at=98001;break;
   case 29:car.dash_battery=0;car.dash_range=0;break;
  }
  Display d;amoled_ui::render(d,&car,f,open,notice,motion,power);d.save(out+"/"+std::to_string(i)+".ppm");
  auto contains=[&](const std::string&v){return std::any_of(d.texts.begin(),d.texts.end(),[&](const auto&t){return t.text==v;});};
  if(i==24){assert(contains("--")&&contains("--%")&&contains("-- km"));}
  if(i==25){assert(contains("승인 대기 중"));}
  if(i==26||i==27){assert(contains("--"));}
  if(i==28){assert(!contains("--"));}
  if(i==29){assert(contains("0%")&&contains("0 km"));}
  for(auto t:d.texts)report<<i<<"\t"<<t.text<<"\t"<<t.x<<"\t"<<t.y<<"\t"<<t.w<<"\t"<<t.h<<"\t"<<t.clipped<<"\n";
 }
 std::cout<<"30 scenes; touch, battery, freshness, smoothing, pending registration and boot-state checks passed.\n";
}
