#pragma once
#include "desk.h"
#include "link.h"
#include "screens.h"
#include "night.h"
#include <sys/time.h>
static bool syncClock(uint32_t epoch){
 if(!Night::valid(epoch))return false;
 timeval tv={time_t(epoch),0};return settimeofday(&tv,nullptr)==0;
}
#include "phone.h"
static uint32_t retryDue=0,backoff=1000,opened=0;
static uint32_t seenAt=0;
static uint8_t addressType=0;
static bool directNext=false;
static bool alternateNext=false;
static uint32_t signalAt=0,lastProbe=0,seenMeter=0;
// Session-only ownership. Never restore a pre-existing Pro setting or replay
// a mode command on a new BLE connection.
static bool borrowedAuto=false,modeProbe=false;
enum class LoadProbe { Initial, Refreshing, Retried };
static LoadProbe loadProbe=LoadProbe::Initial;
static uint32_t modeAt=0;
static void setModeStep(ModeStep step){
 modeAt=millis();modeStep=step;modeProbe=false;redraw=true;
}
static void forgetMode(){
 borrowedAuto=false;setModeStep(ModeNormal);
}
static bool flow(){return page>=LOADING&&page<=STOPPING;}
static void go(Page p){
 homeReply=0;
 registrationNotice=false;
 if(p==MACHINE_BUSY)forgetMode();
 if((flow()||page==VERIFY)&&!(p>=LOADING&&p<=STOPPING)&&p!=VERIFY){
   setModeStep(borrowedAuto?ModeFinishing:ModeNormal);
 }
 if(p!=UNPAIR&&!pendingPeer.isEmpty()){
   if(searching)setupCanceled=true;
   pendingPeer="";directNext=alternateNext=false;
 }
 startTap=false;prepSeconds=prepLimit/1000;
 checkingSignal=false;cleanContact=false;
 if(p==LOADING||p==ARMED){pourStarted=false;brewAt=0;}
 if(p==BREWING){signalAt=lastProbe=millis();seenMeter=meterSeq;}
 if(p==MACHINE_BUSY)lastProbe=millis();
 if(p!=BREWING)ringShown=ringTarget=ringFrom=-1;
 if(p==WELCOME||p==REVIEW||p==SETTINGS)pairFromReview=false;page=p;activity=changed=millis();redraw=true;firstX=-1;ignoreUntil=millis()+(p==ARMED||p==IDENTIFY||p==STARTING?230:130);
 swiping=invalidTap=false;pageMotion=0;
 secondsLeft=0;if(p!=STOPPING)returning=false;
}
static void message(String s,String line="머신 상태를 확인하세요"){
 notice=s;noticeLine=line;go(NOTICE);
}
static uint32_t verifiedAt=0;
static bool pourState(uint8_t v){return v==0x10||v==0x23||v==0x3b;}
static bool activeState(uint8_t v){
 return v==0x22||pourState(v);
}
static bool otherFunction(uint8_t v){return (v>=2&&v<=5)||v==0x20||v==0x43;}
static bool inUse(uint8_t v){return activeState(v)||v==0x1d||v==0x1e||v==0x1f||otherFunction(v);}
static bool releasedState(uint8_t v){return v==1||v==0x24||v==0x41;}
// Passively track work that did not originate from this panel. A status query
// can clear it, but the panel must never adopt, commit or stop another brew.
static void observeOther(uint8_t v){
 if(releasedState(v)){
   occupied=false;
   if(page==MACHINE_BUSY)go(WELCOME);
 }else if(session&&inUse(v)){
   forgetMode();
   occupied=true;
   if(page==HOME||page==DRINK||page==MENUS||page==REVIEW||page==POURS||page==LOADING)go(MACHINE_BUSY);
 }
}
static void verifyMachine(String title,String line="본체에서 작동과 정지를 확인하세요"){
 notice=title;noticeLine=line;verifiedAt=millis();go(VERIFY);
}
static void queryMachine(){
 if(session&&linked()&&millis()-opened>=500&&millis()-verifiedAt>=800){
   verifiedAt=millis();sendPacket(Packet::control(0x56));
 }
}
static void resetRadio(const char* hint){
 // No pending command survives the session it came from.
 const bool checkAuto=borrowedAuto;
 forgetMode();
 if(registrationNotice)go(WELCOME);
 if(page==STOPPING)verifyMachine("중지 확인 불가","즉시 본체에서 정지하세요");
 else if(flow()&&(page!=LOADING||phase==5))verifyMachine("신호 끊김");
 else if(page==LOADING)message("전송 중 연결 끊김");
 else if(page==VERIFY)redraw=true;
 else if(page==IDENTIFY)go(pairFromReview?REVIEW:WELCOME);
 if(checkAuto&&page!=VERIFY)message("연결 끊김","본체에서 Auto 모드를 확인하세요");
 candidateReady=session=connected=false;phase=0;stateCode=0;water=-1;
 dropPeer();xQueueReset(states);overrun=false;machine="";linkHint=hint;
 retryDue=millis()+(page==UNPAIR?3000:backoff);backoff=min(uint32_t(15000),backoff*2);firstSearch=false;redraw=true;
}
static void serviceRadio(){
 Found r;
 if(searching){
   int step=radioStep.load();
   if(step!=scanStep){scanStep=step;if(page==UNPAIR)redraw=true;}
   if(!xQueueReceive(results,&r,0))return;
   searching=false;scanStep=0;firstSearch=false;
   if(r.seen>=0){scanSeen=r.seen;scanMatches=r.matches;scanRssi=r.rssi;}
   if(page==ADMIN){dropPeer();return;}
   if(r.failedConnect){
     char detail[80];
     const char *hint=r.reason==13?"연결 시간 초과":r.reason==574?"무선 연결 실패":
                      r.reason==15?"통신 장치 사용 중":r.reason==6?"메모리 부족":"머신 연결 실패";
     snprintf(detail,sizeof detail,"C1-%d  %s",r.reason,hint);
     lastConnectMs=r.connectMs;
     resetRadio(detail);
     // Only the same approved peer gets one quick retry. On the next
     // failure re-check the advertisement and its address type.
     const String& target=known.isEmpty()?pendingPeer:known;
     if(!target.isEmpty()&&!strcmp(target.c_str(),r.mac)){
       addressType=r.type;alternateNext=!alternateNext;
       directNext=alternateNext;
       if(directNext)retryDue=millis()+650;
     }
     return;
   }
   alternateNext=false;lastConnectMs=0;
   if(r.error){
     const String& target=known.isEmpty()?pendingPeer:known;
     if(r.retrySetup&&!target.isEmpty()&&!strcmp(target.c_str(),r.mac)){
       resetRadio("머신 연결 중");
       addressType=r.type;alternateNext=directNext=true;retryDue=millis()+650;
       return;
     }
     resetRadio(r.error);
     if(!strncmp(r.error,"C8 ",3)&&!pendingPeer.isEmpty())message("등록할 수 없습니다","xBloom Studio를 선택하세요");
     if(!strncmp(r.error,"C9 ",3)&&!pendingPeer.isEmpty())message("Studio 기종 미확인","C9  머신을 등록하지 않았습니다");
     return;
   }
   machine=r.mac;addressType=r.type;
   if(!r.verified){
     if(machine.isEmpty()||!*r.name||!known.isEmpty()||!pendingPeer.isEmpty()){resetRadio("머신 다시 찾는 중");return;}
     deviceName=r.name;candidateReady=true;seenAt=millis();linkHint="";
     if(page==UNPAIR||page==HOME||page==REVIEW){
       if(page==REVIEW)pairFromReview=true;
       go(IDENTIFY);
     }
     redraw=true;return;
   }
   if(!r.studio){resetRadio("C9  Studio 기종 미확인");return;}
   connected=true;
   bool registering=known.isEmpty();
   if(!linked()||machine.isEmpty()||(registering?(page!=UNPAIR||pendingPeer!=machine):known!=machine)){
     resetRadio("머신 다시 찾는 중");return;
   }
   if(registering){
     if(nv.putString("peer",machine)!=machine.length()){
       resetRadio("머신 저장 실패");message("머신 저장 실패");return;
     }
     known=machine;neverPaired=false;pendingPeer="";
   }
   char identity[72];
   snprintf(identity,sizeof identity,"xBloom Studio  /  %s",r.suffix);
   deviceLabel=identity;
   session=true;opened=millis();linkHint="";directNext=true;backoff=1000;
   if(page==UNPAIR&&pairFromReview)go(REVIEW);
   else if(registering){
     char detail[96];
     snprintf(detail,sizeof detail,"기기 번호 끝 네 자리  %s",r.suffix);
     message("xBloom Studio 연결됨",detail);registrationNotice=true;
   }
   redraw=true;
   return;
 }
 if(page==ADMIN||!storageOK)return;
 if(candidateReady){
   if(page==IDENTIFY||millis()-seenAt<60000)return;
   candidateReady=false;machine="";
 }
 if(connected){
   if(!linked()||overrun){resetRadio("자동 재연결 중");return;}
   if(session&&millis()-opened>10000)backoff=1000;
   return;
 }
 if(int32_t(millis()-retryDue)<0)return;
 Search q={};snprintf(q.mac,sizeof q.mac,"%s",known.isEmpty()?pendingPeer.c_str():known.c_str());
 q.direct=directNext&&*q.mac;q.type=addressType;q.alternate=alternateNext;
 setupCanceled=false;
 searching=xQueueSend(requests,&q,0)==pdTRUE;
 if(searching)directNext=false;
 if(searching&&page==UNPAIR){scanStep=1;redraw=true;}
}
static void inspectMachine(bool fromReview){
 pairFromReview=fromReview;
 if(candidateReady){go(IDENTIFY);return;}
 if(!searching&&!connected)retryDue=millis();
 go(UNPAIR);
}
static void beginLoad(){
 if(occupied){go(MACHINE_BUSY);return;}
 if(borrowedAuto){message("Auto 복귀 중","잠시 후 다시 선택하세요");return;}
 if(!session||!linked()){
    if(candidateReady)go(IDENTIFY);
    else message("자동 연결 중",linkHint.isEmpty()?String("연결 후 레시피를 다시 선택하세요"):linkHint);
    return;
 }
 // Check the complete recipe before changing mode or sending any settings.
 if(!recipeFitsLink(menu[selected])){message("전송 크기 제한","블루투스 연결을 확인하세요");return;}
 // Only a new idle response after stage 1 permits transmitting settings.
 setModeStep(ModeNormal);
 loadProbe=LoadProbe::Initial;
 phase=1;lastTx=millis();water=-1;go(LOADING);
}
static bool requestHome(){
 stateCode=0;homeReply=waitingHome;
 if(sendPacket(Packet::control(0x56)))return true;
 homeReply=0;return false;
}
// 0x41 can also mean a completed brew. Require positive Auto-mode evidence
// before borrowing the machine. Re-read stale/missing info once via 8100.
static bool prepareMode(){
 uint32_t now=millis();
 if(occupied||overrun||uxQueueMessagesWaiting(states))return false;
 uint8_t carried=homeReply.load();
 if(!stateCode&&(carried==1||carried==0x41)){
   // Let a real status (especially a busy or fault report) take priority.
   if(int32_t(now-homeReplyAt.load())<800)return false;
   if(!homeReply.compare_exchange_strong(carried,0))return false;
   stateCode=carried;
 }
 if(stateCode==1){
   homeReply=0;
   if(modeStep!=ModeNormal)setModeStep(ModeNormal);
   return true;
 }
 if(modeStep==ModeEntering){
   if(now-modeAt>=8000){message("Pro 전환 미확인","레시피 전송을 중단했습니다");return false;}
   if(!modeProbe&&now-modeAt>=2000){
     modeProbe=true;lastTx=now;
     if(!requestHome())message("모드 확인 실패");
   }
   return false;
 }
 if(stateCode!=0x41){
   if(now-changed>8500){message("대기 응답 없음","머신 상태를 확인하세요");return false;}
   // A long-lived BLE link can outlast the Studio application session.
   // Renew once, only for an explicit preparation, never replay a recipe.
   if(modeStep==ModeNormal&&!stateCode&&loadProbe==LoadProbe::Initial){
     homeReply=0;loadProbe=LoadProbe::Refreshing;lastTx=now;
     if(!sendPacket(Packet::handshake()))message("모드 확인 실패");
   }else if(modeStep==ModeNormal&&loadProbe==LoadProbe::Refreshing&&(!stateCode||stateCode==0x1d)){
     loadProbe=LoadProbe::Retried;lastTx=now;
     if(!requestHome())message("모드 확인 실패");
   }
   return false;
 }
 if(modeStep!=ModeChecking)setModeStep(ModeChecking);
 if(!modeProbe&&(reportedMode!=ModeAuto||now-modeReportedAt>10000)){
   reportedMode=ModeUnknown;modeProbe=true;lastTx=now;
   if(!sendPacket(Packet::handshake()))message("모드 확인 실패");
   return false;
 }
 if(reportedMode!=ModeAuto){
   if(now-modeAt>=4500)message("Auto 확인 불가","본체 모드를 확인하세요");
   return false;
 }
 if(occupied||overrun||uxQueueMessagesWaiting(states))return false;
 reportedMode=ModeUnknown;stateCode=0;homeReply=0;
 if(!sendPacket(Packet::setAuto(false))){message("Pro 전환 실패");return false;}
 borrowedAuto=true;lastTx=now;setModeStep(ModeEntering);
 return false;
}
// Completion and cleanup remain visible while restoring the physical A/B/C
// selector. A timed-out stop is not a release. Never repeat a switch blindly.
static void finishMode(){
 if(!borrowedAuto||flow()||page==VERIFY||!session||!linked())return;
 if(occupied||inUse(stateCode)||overrun){forgetMode();return;}
 uint32_t elapsed=millis()-modeAt;
 if(modeStep==ModeFinishing){
   if(elapsed>=10000){forgetMode();message("Auto 복귀 미확인","본체 모드를 확인하세요");return;}
   if(!releasedState(stateCode)||elapsed<800||millis()-lastTx<800||uxQueueMessagesWaiting(states))return;
   if(stateCode==0x41&&reportedMode==ModeAuto){forgetMode();return;}
   reportedMode=ModeUnknown;stateCode=0;
   if(!sendPacket(Packet::setAuto(true))){forgetMode();message("Auto 복귀 실패");return;}
   setModeStep(ModeReturning);
 }else if(modeStep==ModeReturning){
   if(stateCode==0x41||reportedMode==ModeAuto){forgetMode();return;}
   if(elapsed>=6500){forgetMode();message("Auto 복귀 미확인","본체 모드를 확인하세요");return;}
   if(!modeProbe&&elapsed>=2000&&(!stateCode||releasedState(stateCode))){
     modeProbe=true;sendPacket(Packet::handshake());
   }
 }
}
static void cancelBrew(){
 // A delayed confirmation must not downgrade an observed running brew
 // to a pending recipe. Never retry a stop without confirmation.
 const bool running=page==BREWING||activeState(stateCode);
 if(sendPacket(Packet::control(running?0x9b:0x47)))go(STOPPING);
 else verifyMachine("중지 확인 불가","즉시 본체에서 정지하세요");
}
static void turnPage(int dir){
 int count=(itemN+1)/2;
 if(page!=MENUS||count<2)return;
 offsetItem=2*((offsetItem/2+dir+count)%count);
 go(MENUS);pageMotion=dir;
}
static void recipesFor(bool cold){
 iced=cold;itemN=offsetItem=0;
 for(int i=0;i<qty;i++)if((menu[i].mask&(group==3?7:1<<group))&&bool(menu[i].ice)==cold)items[itemN++]=i;
 // Always let the user select a recipe, even when only one matches.
 go(MENUS);
}
static void enterDesk(bool bluetooth){
 if(borrowedAuto){message("Auto 복귀 중","잠시 후 다시 시도하세요");return;}
 if(!searching){dropPeer();session=connected=false;stateCode=0;}
 phoneMode=bluetooth;
 if(bluetooth||openDesk())go(ADMIN);else message("Wi-Fi 시작 실패");
}
static void chooseRoast(int chosen){
 group=chosen;quickPick=false;
 bool hot=drinkCount(false)>0,cold=drinkCount(true)>0;
 mixed=hot&&cold;
 if(mixed)go(DRINK);else recipesFor(cold);
}
static void tapPanel(int x,uint32_t held,int y=100){
 switch(page){
 case WELCOME:
   if(!storageOK)message("저장 공간 확인 필요");
   else if(held>=logoHintMs&&(onLogo(x,y)||held>=logoHoldMs)){
     if(held>=logoHoldMs&&onLogo(x,y))go(SETTINGS);
   }
   else if(occupied)go(MACHINE_BUSY);
   else if(candidateReady)go(IDENTIFY);
   else if(!qty)message("첫 레시피를 등록하세요","로고를 3초간 눌러 관리");
   else go(HOME);
   break;
 case SETTINGS:
   if(y<47){if(x<160)go(WELCOME);break;}
   if(x<160)enterDesk(true);
   else if(x<320)enterDesk(false);
   else if(x<480)go(CLEAN);
   else inspectMachine(false);
   break;
 case MACHINE_BUSY:if(x<106)go(WELCOME);break;
 case CLEAN:break;
 case UNPAIR:
   if(x<98)go(pairFromReview?REVIEW:SETTINGS);
   else if(neverPaired||pairFromReview){
     if(x>=467&&!searching&&!connected)retryDue=millis();
   }else if(x>=467&&held>=3000){
     if(nv.remove("peer"))ESP.restart();else message("등록 해제 실패");
   }
   break;
 case HOME:{
   if(y<46){
     if(x<97)go(WELCOME);
     else if(x>=244&&held<900){int i=featuredIndex()>=0?(x<388?featuredIndex():recentIndex()):(x>=263?recentIndex():-1);if(i>=0){selected=i;quickPick=true;go(REVIEW);}}
     break;
   }
   chooseRoast(x/160);break;}

 case DRINK:
   if(y<46){if(x<130)go(HOME);break;}
   if(held<=900&&(x<315||x>=325))recipesFor(x>=325);
   break;
 case MENUS:
   if(held>900)break;
   if(y<46){if(x<130)go(mixed?DRINK:HOME);break;}
   if(!itemN){
     if(y>=110&&x>=158&&x<482)chooseRoast(3);
   }else if(itemN>2&&x<68)turnPage(-1);
   else if(itemN>2&&x>=572)turnPage(1);
   else{
     bool two=itemN-offsetItem>=2;
     if(two&&x>=316&&x<324)break;
     selected=items[offsetItem+(two&&x>=324)];quickPick=false;go(REVIEW);
   }break;
 case REVIEW:
   if(held>900)break;
   if(x<83)go(quickPick?HOME:MENUS);
   else if(x>=453){
     if(y<prepButtonY){activity=millis();redraw=true;break;}
     if(session&&linked())beginLoad();
     else inspectMachine(true);
   }else if(y>=128)go(POURS);
   break;
 case POURS:go(REVIEW);break;
 case IDENTIFY:
   if(x<96)resetRadio("등록 취소");
   else if(x>=470&&candidateReady&&!machine.isEmpty()&&!searching){
     pendingPeer=machine;candidateReady=false;directNext=true;alternateNext=false;retryDue=millis();
     backoff=1000;linkHint="";go(UNPAIR);
   }break;
 case LOADING:if(x<83){if(phase==5)cancelBrew();else go(REVIEW);}break;
 case ARMED:
    if(x<83)cancelBrew();
    break;
 case STARTING:case BREWING:if(x>=507)cancelBrew();break;
 case VERIFY:if(x>=488)queryMachine();break;
 case NOTICE:if(x>=490)go(WELCOME);break;
 default:break;
 }
}
static void tickLink(){
 serviceRadio();
 if(!connected||!linked())return;
 uint8_t v;
 // Consume status even between brews, so idle frames cannot build up.
 while(xQueueReceive(states,&v,0)==pdTRUE){
   homeReply=0;
   if(v!=stateCode)Serial.printf("RX state %02X\n",v);
   stateCode=v;
   if(page==BREWING&&activeState(v)){signalAt=millis();if(checkingSignal){checkingSignal=false;redraw=true;}}
   if(!flow()&&page!=VERIFY){observeOther(v);continue;}
   // The first home query can also be bracketed by 1d -> 01.
   // Stay on the preparation screen but require a subsequent idle status.
   if(page==LOADING&&phase==2&&v==0x1d)continue;
   if(page==LOADING&&(activeState(v)||otherFunction(v)||v==0x1e||((v==0x1d||v==0x1f)&&phase<=2))){
     observeOther(v);continue;
   }
   if(page==VERIFY){
     if(releasedState(v))message("작동 종료 확인","필터와 드리퍼를 확인하세요");
     else if(activeState(v)){notice="머신 작동 중";noticeLine="중지하려면 본체에서 정지하세요";redraw=true;}
     continue;
   }
   if(!flow())continue;
   if(page==STOPPING){
     if(v==1||v==0x41||v==0x24){
       if(returning)go(WELCOME);
       else message("머신 대기 중","중지 후 본체를 확인하세요");
     }
     continue;
   }
   if(v==12||v==15){
     const char* problem=v==12?"물 부족":"원두 확인 필요";
     const char* hint=v==12?"물통을 채우고 본체를 확인하세요":"원두 투입구와 본체를 확인하세요";
     if(page==LOADING&&phase<5)message(problem,hint);
     else verifyMachine(problem,hint);
     continue;
   }
   if(page==LOADING&&phase==1)continue;
   if(page==LOADING){
     if(phase==2&&v==0x41)continue;
     if(v==0x1f&&phase==5)go(ARMED);
     else if(v!=1&&v!=0x1d)message("머신 상태 확인","본체 확인 후 다시 선택하세요");
   }else if(v==0x24){
     if(page==BREWING){
       uint64_t key=menu[selected].key();
       if(key!=recent){recent=key;if(!nv.putULong64("recent",key))Serial.println("recent save failed");}
       message("추출 완료","다음 분을 위해 필터 버리기, 드리퍼 씻기, 받침대 가루 털기를 부탁드려요");
     }else message("머신 상태 확인","본체 확인 후 다시 선택하세요");
   }
   else if(v==1||v==0x41)message("대기 상태로 복귀");
   else if(activeState(v)){
     // Start once on an actual pour status. Grinding, confirmations and
     // idle scale notifications are not evidence of a running pour.
     if(!pourStarted&&pourState(v)){brewAt=millis();pourStarted=true;redraw=true;}
     if(page!=BREWING)go(BREWING);
   }else if(page==ARMED&&v!=0x1f){
     if(v==0x1e)go(STARTING);
     else verifyMachine("머신 상태 확인");
   }
 }
 finishMode();
 const uint32_t dt=millis()-changed;
 // 8022 is Back to Home. Do not poll another user's workflow with it.
 if(page==MACHINE_BUSY)return;
 if(page==VERIFY){
    if(millis()-verifiedAt>=4000)queryMachine();
 }else if(page==LOADING){
   if(dt>(borrowedAuto?30000u:18000u)){if(phase==5)verifyMachine("전송 결과 미확인");else message("전송 확인 실패");return;}
   if(phase==1&&millis()-opened<500)return;
   if(phase>=2&&phase<5&&millis()-lastTx<(phase==2?2000u:400u))return;
   if(phase<5){
     if(overrun||uxQueueMessagesWaiting(states))return;
     if(phase==2&&!prepareMode())return;
     if(phase==1){
       if(!requestHome()){message("전송 실패");return;}
     }else if(!sendPacket(Packet::stage(phase,menu[selected]))){message("전송 실패");return;}
     lastTx=millis();phase++;redraw=true;
   }
 }else if(page==STOPPING&&dt>5000)verifyMachine("중지 확인 불가","즉시 본체에서 정지하세요");
 else if(page==STARTING&&dt>=8000){
   if(stateCode==30)verifyMachine("시작 승인 대기","본체에서 시작 또는 취소를 확인하세요");
   else verifyMachine("시작 결과 미확인");
 }
 else if(page==BREWING||page==STARTING){
   if(page==BREWING){
     uint32_t now=millis(),seq=meterSeq;
     if(seq!=seenMeter){seenMeter=seq;signalAt=now;if(checkingSignal){checkingSignal=false;redraw=true;}}
     // Some grinders send no state packets for 20 s. A valid water stream
     // also counts as contact. Query only, never replay the recipe or start.
     if(now-signalAt>=35000&&now-lastProbe>=8000){
       lastProbe=now;checkingSignal=true;redraw=true;
       if(!sendPacket(Packet::control(0x56)))resetRadio("응답 확인 실패");
     }
   }
   int g=pourStarted?int(water):-1;
   int target=g<0?-1:min(100,g*100/menu[selected].total());
   if(millis()-painted>=((ringShown!=ringTarget||target!=ringTarget)?45u:500u))redraw=true;
 }
}
static void dragPanel(int x,int y){
 lastX=x;lastY=y;
 if(abs(firstY-y)>45)invalidTap=true;
 if(page==ARMED&&startTap&&(!startInside(x,y)||abs(firstX-x)>25||abs(firstY-y)>25)){
   invalidTap=true;startTap=false;redraw=true;
 }
 if(page==WELCOME&&onLogo(firstX,firstY)&&!onLogo(x,y))invalidTap=true;
 if(page==REVIEW&&firstX>=453&&((firstY<prepButtonY)!=(y<prepButtonY)))invalidTap=true;
 if(abs(firstX-x)>25){
   if(page==MENUS)swiping=true;
   else invalidTap=true;
 }
}
static void releasePanel(int origin,uint32_t held){
 if(invalidTap||(held>=6000&&page!=WELCOME)||(page==REVIEW&&origin>=453&&session&&!sendEnabledAtPress))return;
 if(page==ARMED&&startInside(origin,firstY)){
   const bool tapped=startTap&&held<=900&&startInside(lastX,lastY);
   startTap=false;redraw=true;
   if(tapped&&stateCode==0x1f&&session&&linked()&&!overrun&&!uxQueueMessagesWaiting(states)){
     water=-1;
     if(sendPacket(Packet::control(0x42)))go(STARTING);else verifyMachine("시작 확인 불가");
   }
   return;
 }
 if(swiping){
   int dx=lastX-origin;
   if(held<=1200&&abs(dx)>=55&&2*abs(dx)>3*abs(lastY-firstY))turnPage(dx<0?1:-1);
 }else tapPanel(origin,held,firstY);
}
static bool touchReady=false;
static void cleanTouch(int x,uint32_t now){
 if(x>=0||x==-3){cleanContact=true;activity=now;}
 else if(x==-1)cleanContact=false;
 firstX=-1;
}
static void expireScreen(uint32_t now){
 if(registrationNotice&&page==NOTICE&&now-changed>=3000){go(WELCOME);return;}
 if(page==CLEAN){
   // A lost up-event must not strand a cased panel. Consume the tail of a wipe.
   if(now-changed>=cleanMs&&(!cleanContact||now-activity>=2500)){
     go(WELCOME);ignoreUntil=now+650;
   }
   else if(now-painted>=100)redraw=true;
   return;
 }
 if(completed()&&now-changed<880&&now-painted>=45)redraw=true;
 const uint32_t limit=idleLimit(page);
 if(!limit)return;
 const uint32_t idle=now-activity;
 if(idle>=limit){
   if(page==ARMED){returning=true;cancelBrew();}
   else if(page==POURS)go(REVIEW);
   else go(WELCOME);
   return;
 }
 int remaining=int((limit-idle+999)/1000);
 if(page==REVIEW&&remaining!=prepSeconds){prepSeconds=remaining;redraw=true;}
 int next=remaining<=5?remaining:0;
 if(next!=secondsLeft){secondsLeft=next;redraw=true;}
 else if(next&&now-painted>=66)redraw=true;
}
static void beginTouch(int x,int y,uint32_t now){
 bool dismiss=secondsLeft>0;

 if(dismiss){secondsLeft=0;redraw=true;}
 sendEnabledAtPress=session;firstX=x;firstY=y;swiping=false;downAt=now;
 // Do not pass a tap on the timer through to the control it replaced.
 startTap=false;
 // A double tap on a right-hand recipe card must not also load it into the machine.
 bool repeat=page==REVIEW&&x>=453&&y>=prepButtonY&&now-changed<400;
 invalidTap=repeat||(dismiss&&timerHit(x,y))||int32_t(now-ignoreUntil)<0;
 if(page==ARMED&&!invalidTap&&startInside(x,y)){
   startTap=stateCode==0x1f&&session&&linked()&&!overrun&&!uxQueueMessagesWaiting(states);
   redraw=true;
 }
 if(page==HOME||page==MENUS||page==DRINK||page==SETTINGS||page==REVIEW)redraw=true;
}
static void panelSetup(){
 Serial.begin(115200);screenInit();touchWrite(0xd0000400);delay(2);touchWrite(0xd0000000);touchWrite(0xd0000c00);touchReady=touchWrite(0xd0000100);
 storageOK=nv.begin("bloom",false,"menu");
 if(storageOK){int n=decodeMenu(readMenu());if(n>=0)assignMenu(n);else storageOK=false;}
 if(storageOK){known=nv.getString("peer","");recent=nv.getULong64("recent",0);}
 neverPaired=known.isEmpty();
 initRadio();go(WELCOME);
}
// Only the idle logo can sleep. Keep radio and touch polling active.
static bool asleep=false,awakeByTouch=false;
static uint32_t wokeAt=0;
static void updateStandby(){
 if(page!=WELCOME||uint32_t(millis()-wokeAt)>=10000)awakeByTouch=false;
 bool off=Night::dark(time(nullptr),page==WELCOME,awakeByTouch||firstX>=0);
 if(asleep!=off){asleep=off;if(off)digitalWrite(1,LOW);else redraw=true;}
 if(!asleep&&redraw)showScreen();
}
static bool serialStatus(){
 static bool parsing=false;static unsigned count=0;static uint64_t stamp=0;
 for(int i=0;i<32&&Serial.available();++i){
   int c=Serial.read();
   if(c=='v'){parsing=false;return true;}
   if(c=='T'){parsing=true;count=0;stamp=0;continue;}
   if(!parsing)continue;
   if(c>='0'&&c<='9'&&count<10){stamp=stamp*10+c-'0';++count;continue;}
   parsing=false;
   if(c=='\n'&&count==10&&Night::valid(stamp)&&syncClock(uint32_t(stamp)))Serial.println("clock synced");
 }
 return false;
}
static void panelLoop(){
 static uint32_t bootDown=0,lastSample=0;
 if(page==ADMIN){
   serviceRadio();
   if(phoneMode){
     if(!searching&&!phoneReady){
       if(!Phone::begin()){Serial.println("BLE admin unavailable");delay(300);ESP.restart();}
       phoneReady=true;redraw=true;
     }
     if(phoneReady){
       Phone::tick();
       bool online=Phone::attached.load(),saved=Phone::commit.load()==2;
       if(phoneConnected!=online||phoneSaved!=saved){phoneConnected=online;phoneSaved=saved;redraw=true;}
     }
   }else{server.handleClient();if(millis()-lastWeb>600000)ESP.restart();}
 }else tickLink();
 if(digitalRead(0)){
   if(bootDown&&millis()-bootDown>=3000){
     if(page==ADMIN)ESP.restart();
     else if((page==HOME||page==WELCOME)&&storageOK){
       enterDesk(false);
     }
   }
   bootDown=0;
 }else if(!bootDown)bootDown=millis();
 int x=sampleTouch();uint32_t now=millis();
 if(page==CLEAN){
   cleanTouch(x,now);
 }else if(x==-3){if(firstX>=0)redraw=true;invalidTap=true;firstX=-1;}
 else if(x>=0){
   activity=lastSample=now;
   if(firstX<0){beginTouch(x,contactY,now);if(asleep){awakeByTouch=true;wokeAt=now;invalidTap=true;}}
   dragPanel(x,contactY);
 }else if(x==-1&&firstX>=0){
   int origin=firstX;firstX=-1;
   activity=now;
   if(!invalidTap&&(page==WELCOME||now-downAt<6000)){
     if(page==ADMIN&&origin>=500&&(!phoneMode||(phoneReady&&Phone::commit.load()!=1)))ESP.restart();
     else releasePanel(origin,now-downAt);
   }
   redraw=true;
 }else if(firstX>=0&&now-lastSample>6000){firstX=-1;redraw=true;}
 if(page==ARMED&&startTap&&now-downAt>900){startTap=false;redraw=true;}
 if(page==UNPAIR&&firstX>=453&&millis()-painted>=45)redraw=true;
 if(page==WELCOME&&millis()-painted>=40)redraw=true;
 expireScreen(millis());
 updateStandby();
 if(serialStatus()){
   auto stamp=time(nullptr);Serial.printf("kst_hour=%d clock_valid=%d backlight=%d\n",Night::hour(stamp),Night::valid(stamp),!asleep);
   Serial.printf("BLE searching=%d step=%d seen=%d matches=%d registered=%d rssi=%d connect_ms=%lu last=%s\n",searching,scanStep,scanSeen,scanMatches,!neverPaired,scanRssi,(unsigned long)lastConnectMs,linkHint.c_str());
   Serial.printf("CoffeeDesk v4.6.13 uptime=%lu psram=%lu touch=%d storage=%d recipes=%d page=%d ble=%d frame_ms=%lu\n",
     (unsigned long)millis(),(unsigned long)ESP.getPsramSize(),touchReady,storageOK,qty,int(page),session,(unsigned long)lastFrameMs);
   if(qty==3)Serial.printf("menu Default=%d 15g check: %u/%u/%u %u/%u/%u %u/%u/%u\n",
     (!strcmp(menu[0].name,"Default Light Roast")&&!strcmp(menu[1].name,"Default Medium Roast")&&!strcmp(menu[2].name,"Default Dark Roast")),menu[0].dose,menu[0].grind,menu[0].total(),menu[1].dose,menu[1].grind,menu[1].total(),menu[2].dose,menu[2].grind,menu[2].total());
 }
 delay(6);
}
