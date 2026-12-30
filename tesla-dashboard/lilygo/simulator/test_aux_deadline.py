from pathlib import Path
import subprocess,sys,tempfile
r=Path(__file__).resolve().parents[1]
s=(r/'protocol/tesla-ble/src/vehicle.cpp').read_text(encoding='utf-8')
body=s.split('case CommandState::WAITING_FOR_RESPONSE: {',1)[1].split('    } break;',1)[0]
code=r'''#include <cassert>
#include <chrono>
#include <memory>
#include <string>
#define LOG_INFO(...) ((void)0)
#define LOG_DEBUG(...) ((void)0)
enum class WakePolicy{NO_WAKE_SKIP,WAKE_IF_NEEDED};
struct Command{enum class Kind{NORMAL,PAIRING,WAKE};Kind kind=Kind::NORMAL;WakePolicy wake_policy=WakePolicy::NO_WAKE_SKIP;std::string name;int retry_count=0;std::chrono::steady_clock::time_point last_tx_at;};
struct CommandError{static int timeout(const char*){return 0;}};
struct Harness{
unsigned dashboard_aux_timeout_ms_=800;bool failed=false,retried=false;
static constexpr auto COMMAND_TIMEOUT=std::chrono::seconds(30),TRANSPORT_RETRY_INTERVAL=std::chrono::seconds(1);
static constexpr int MAX_RETRIES=5;
bool is_vehicle_observed_awake_(){return false;}
void mark_command_failed_(std::shared_ptr<Command>,int){failed=true;}
void mark_command_completed_(std::shared_ptr<Command>){}
void retry_command(std::shared_ptr<Command>){retried=true;}
void run(std::string name,int age,Command::Kind kind=Command::Kind::NORMAL,WakePolicy wake=WakePolicy::NO_WAKE_SKIP){
auto now=std::chrono::steady_clock::now();auto command=std::make_shared<Command>();command->name=name;command->kind=kind;command->wake_policy=wake;command->last_tx_at=now-std::chrono::milliseconds(age);switch(0){case 0:{
'''+body+r'''}break;}}
};
int main(){
for(auto name:{"VCSEC Poll","Charge State Poll","Climate State Poll","Tire Pressure Poll"}){
Harness h;h.run(name,799);assert(!h.failed&&!h.retried);h.run(name,800);assert(h.failed&&!h.retried);
Harness disabled;disabled.dashboard_aux_timeout_ms_=0;disabled.run(name,800);assert(!disabled.failed);
Harness wake;wake.run(name,800,Command::Kind::NORMAL,WakePolicy::WAKE_IF_NEEDED);assert(!wake.failed);
Harness pair;pair.run(name,800,Command::Kind::PAIRING);assert(!pair.failed);
}
Harness speed;speed.run("Drive State Poll",800);assert(!speed.failed&&!speed.retried);
Harness boundary;boundary.run("Drive State Poll",999);assert(!boundary.failed);boundary.run("Drive State Poll",1000);assert(boundary.failed);
Harness disabled_speed;disabled_speed.dashboard_aux_timeout_ms_=0;disabled_speed.run("Drive State Poll",1001);assert(disabled_speed.retried&&!disabled_speed.failed);
Harness control;control.run("Unlock",800);assert(!control.failed);
Harness retry;retry.run("Drive State Poll",1001);assert(!retry.retried&&retry.failed);
}
'''
with tempfile.TemporaryDirectory() as d:
 p=Path(d);(p/'test.cpp').write_text(code)
 subprocess.run([sys.executable,'-m','ziglang','c++','-std=c++17',str(p/'test.cpp'),'-o',str(p/'test.exe')],check=True)
 subprocess.run([str(p/'test.exe')],check=True)
print('Production response branch passed: 799/800 ms boundary, opt-in, wake, pairing, controls and speed retry isolation.')
