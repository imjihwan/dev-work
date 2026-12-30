package kr.ncax.front;

import java.util.*;
import java.nio.*;
import java.nio.charset.StandardCharsets;

// Single owner on the Android main looper. No buffered control writes or
// deferred starts. The host must verify the selected Studio on every link.
final class Studio {
 interface Port { boolean send(byte[] frame); long now(); default boolean transmitting(){return false;} }
 final Port port;
 Studio(Port p){port=p;}
 long now(){return port.now();}
 static final int IDLE=0,HOME=1,PRO=2,DOSE=3,CUP=4,LOAD=5,READY=6,START=7,RUN=8,STOP=9,CHECK=10,DONE=11,ERROR=12;
 int phase=IDLE,state=-1,mode=-1,echo=-1,grams=-1,refresh=0;
 long since,due,echoAt,modeAt,pourAt=-1,restoreAt,contact;
 boolean borrowed,restoring,query,confirmed,stopPending,stopRunning;
 // A rejected Auto upload may be retried once in Pro, by user request only.
 boolean directAuto,loadingSeen,offerPro,requestedPro;
 int fault,tank=-1;
 // Recipe start (40502 / state 34) can precede motor rotation by many seconds.
 static final int GRIND_PENDING=0,GRINDING=1,GRIND_ENDED=2;
 int grinder=GRIND_PENDING;
 boolean lowStatus,lowDuringPour,stopIssued,linkLost,overdue;
 // Nobody pressed Stop and the link held, but the start was not reported in time.
 boolean startLate;
 // The person at the panel ended this brew. The notice may close itself.
 boolean cancelled,waterEnd;
 String prepCancel="";
 // The radio admits frames only after verifying the stored Studio identity.
 // Track an interrupted RUN for display only. Never repeat the start packet.
 long followUntil=-1,runSince;
 boolean followed;
 void follow(int v){
  if(phase!=CHECK||followUntil<0||!confirmed)return;
  boolean matches=now()<=followUntil&&!stopIssued&&fault==0&&
   (pour(v)||v==34&&pourAt<0);
  followUntil=-1;
  if(!matches)return;
  followed=true;reason="";enter(RUN);since=runSince;
 }
 String reason="";
 boolean lowWater(){return lowStatus||lowDuringPour||tank==0;}
 boolean canPro(){return phase==ERROR&&offerPro&&fault==0&&state==65&&mode==1&&confirmed&&!borrowed&&!port.transmitting();}
 // Every Stop is one explicit press on the verified Studio while it reports work.
 // Nothing is resent on a timer or on reconnect. STOP itself spaces presses by 5 s.
 boolean canAbort(){return phase==CHECK&&confirmed&&(state==31||state==30||running(state));}
 void retryPro(int token,int mtu){
  if(token!=serial||!canPro()||recipe==null)return;
  prepare(recipe,mtu);
  requestedPro=phase==HOME;
 }
 int serial=0;
 Recipe recipe;
 static final int[] path={0,1,2,2,1,0,0,1,2,0,1,2},agitate={1,0,0,2,2,0,2,1,1,3,3,3};
 static class Recipe {
  int dose,grind,rpm,cup,bypass,temp;
  float max=110,min=90;
  int[][] pours;
  boolean valid(){
   if(cup<0||cup>3||dose<(cup==1?1:5)||dose>(cup==1?15:cup==2?18:25)||grind<0||grind>80||
     ((grind!=0||rpm!=0)&&(rpm<60||rpm>120||rpm%10!=0))||!(min>=0&&max>min&&max<=2000)||
     (bypass!=0&&(bypass<5||bypass>100||(temp!=20&&(temp<40||temp>96))))||
     pours==null||pours.length<1||pours.length>9)return false;
   int total=0;
   for(int[] p:pours){
    if(p.length!=5||p[0]<1||p[0]>240||p[3]<0||p[3]>11||p[4]<0||p[4]>(cup==0?120:59))return false;
    if(!(cup==3&&p[1]==96&&p[2]==40)&&((p[1]!=20&&p[1]!=98&&(p[1]<40||p[1]>95))||p[2]<30||p[2]>35))return false;
    total+=p[0];
   }
   return total>=dose*5&&total<=dose*25;
  }
  // Pour time at the programmed flow, plus pauses. The last pause and the
  // bypass can be absent from the pour itself, so only the full time has them.
  long brewMs(boolean full){
   long ms=full?bypass*1000L/3:0;
   for(int i=0;i<pours.length;i++){
    ms+=pours[i][0]*10000L/Math.max(30,pours[i][2]);
    if(full||i<pours.length-1)ms+=pours[i][4]*1000L;
   }
   return ms;
  }
  byte[] doseFrame(){return packet(8102,le(12).putFloat(bypass).putFloat(bypass==0?0:temp*10).putInt(dose).array());}
  byte[] cupFrame(){return packet(8104,le(8).putFloat(max).putFloat(min).array());}
  byte[] loadFrame(){
   if(!valid())throw new IllegalArgumentException();
   ByteBuffer b=le(118);b.put((byte)0);int total=0;
   for(int i=0;i<pours.length;i++){
    int[] p=pours[i];total+=p[0];
    for(int n=p[0];n>0;n-=127)b.put((byte)Math.min(n,127)).put((byte)p[1]).put((byte)path[p[3]]).put((byte)agitate[p[3]]);
    b.put((byte)-p[4]).put((byte)0).put((byte)(i==0?rpm:0)).put((byte)p[2]);
   }
   b.put(0,(byte)(b.position()-1));b.put((byte)(grind==0?254:grind)).put((byte)((10*total+dose-1)/dose));
   return packet(grind==0?8004:8001,Arrays.copyOf(b.array(),b.position()));
  }
 }
 static ByteBuffer le(int n){return ByteBuffer.allocate(n).order(ByteOrder.LITTLE_ENDIAN);}
 static int crc(byte[] b,int n){
  int c=0;for(int i=0;i<n;i++){c^=b[i]&255;for(int j=0;j<8;j++)c=(c>>>1)^((c&1)==1?0x8408:0);}return c;
 }
 static byte[] packet(int cmd,byte... data){
  ByteBuffer b=le(data.length+12);
  b.put((byte)88).put((byte)1).put((byte)(cmd==11511?2:1)).putShort((short)cmd).putInt(b.capacity()).put((byte)1).put(data);
  return b.putShort((short)crc(b.array(),b.position())).array();
 }
 static byte[] hello(){return packet(8100,le(8).putInt(185).putInt(1).array());}
 static byte[] auto(boolean returning){return packet(11511,le(4).putInt(returning?0x56783291:0).array());}
 static int cmd(byte[] b){return (b[3]&255)|((b[4]&255)<<8);}
 static class Decoder {
  byte[] buf=new byte[256];int n;
  interface Sink {void receive(byte[] b);}
  static boolean valid(byte[] frame,int size){
   if(size<12||size>frame.length||frame[0]!=88||frame[1]!=2||frame[2]!=7||
      (frame[5]&255)!=size||frame[6]!=0||frame[7]!=0||frame[8]!=0)return false;
   int c=cmd(frame);
   return (frame[9]==(byte)193||((c==8100||c==40521)&&frame[9]==(byte)194))&&
    crc(frame,size-2)==((frame[size-2]&255)|((frame[size-1]&255)<<8));
  }
  void feed(byte[] data,Sink sink){
   // Match the panel decoder. A truncated reply must not consume a new
   // independently verified frame at the next notification boundary.
   if(n!=0&&data.length>=12&&valid(data,data[5]&255))n=0;
   for(byte v:data){
    if(n==0&&v!=88)continue;
    buf[n++]=v;
    if((n==2&&v!=2)||(n==3&&v!=7)){n=v==88?1:0;continue;}
    if(n<9)continue;
    int size=buf[5]&255;
    if(size<12||buf[6]!=0||buf[7]!=0||buf[8]!=0){n=0;continue;}
    if(n<size)continue;
    n=0;if(valid(buf,size))sink.receive(Arrays.copyOf(buf,size));
   }
  }
 }
 static String identity(byte[] b){
  if(cmd(b)!=40521||b.length<25)return "";
  String sn=new String(b,10,13,StandardCharsets.US_ASCII).split("[^A-Z0-9]",2)[0];
  return sn.startsWith("J15")&&(sn.length()==13||(sn.length()>=7&&b.length>=67&&(b[10+sn.length()]==0||b[10+sn.length()]==32)))?sn:"";
 }
 static boolean pour(int v){return v==16||v==35||v==59;}
 static boolean running(int v){return v==34||pour(v);}
 static boolean idle(int v){return v==1||v==65||v==36;}
 static boolean occupied(int v){return running(v)||v==29||v==30||v==31||(v>=2&&v<=5)||v==32||v==67;}
 boolean active(){return phase>=HOME&&phase<=CHECK;}
 boolean locked(){return active()||borrowed;}
 void enter(int next){phase=next;since=now();serial++;}
 // Only a person at the machine can acknowledge silence. This does not
 // manufacture an idle notification or resume any part of the old recipe.
 boolean canAcknowledge(){
  return phase==CHECK&&!occupied(state)&&(state==-1||state==12||state==15||state==81);
 }
 boolean acknowledgeStopped(int token){
  if(serial!=token||!canAcknowledge())return false;
  borrowed=restoring=query=stopPending=offerPro=requestedPro=overdue=false;
  enter(ERROR);clear();return true;
 }
 void disconnected(){
  if(phase==CHECK&&linkLost&&!confirmed)return;
  if(phase==RUN&&confirmed&&recipe!=null&&!stopIssued&&fault==0){
   followUntil=now()+30000;runSince=since;
  }
  if(phase==RUN&&pourAt>=0&&lowWater())lowDuringPour=true;
  stopPending=false;confirmed=false;state=mode=echo=-1;borrowed=restoring=query=false;
  linkLost=true;tank=-1;lowStatus=false;offerPro=requestedPro=false;
  if(active())fail(fault!=0?reason:"연결이 끊겼습니다. 본체에서 작동과 정지를 확인하세요.",phase>=LOAD);
 }
 // Auto can end on plain idle (1 / 65) without ever reporting 36. Accept it
 // only once the recipe had time to finish; earlier it is a stop at the machine.
 long brewed(){return now()-(pourAt>=0?pourAt:since);}
 boolean ranFully(){return recipe!=null&&fault==0&&!followed&&!lowWater()&&brewed()>=recipe.brewMs(false)*85/100;}
 void complete(){query=overdue=false;enter(DONE);restoreAt=now()+900;}
 void fail(String why,boolean uncertain){
  stopPending=overdue=cancelled=startLate=false;reason=why;enter(uncertain?CHECK:ERROR);
  if(!uncertain&&borrowed)restoreAt=now()+900;
 }
 void clear(){
  if(!active()){recipe=null;reason="";fault=0;offerPro=lowDuringPour=waterEnd=false;enter(IDLE);}
 }
 boolean write(byte[] b,boolean uncertain){
  if(confirmed&&port.send(b))return true;
  fail("전송을 확인하지 못했습니다. 본체를 확인하세요.",uncertain);return false;
 }
 void prepare(Recipe r,int mtu){
  if(locked()||!confirmed||port.transmitting()||occupied(state)||!r.valid())return;
  recipe=r;grams=-1;pourAt=-1;grinder=GRIND_PENDING;followUntil=-1;followed=waterEnd=false;prepCancel="";reason="";fault=0;
  directAuto=loadingSeen=offerPro=requestedPro=lowDuringPour=stopIssued=linkLost=overdue=cancelled=startLate=false;
  if(Math.max(24,r.loadFrame().length)+3>mtu){fail("블루투스 전송 크기가 부족합니다. 다시 연결하세요.",false);return;}
  enter(HOME);refresh=0;probe();
 }
 void probe(){
  state=echo=-1;query=true;due=now()+2000;write(packet(8022),false);
 }
 void start(int token){
  if(confirmed&&!port.transmitting()&&phase==READY&&state==31&&serial==token&&now()-since>=350&&now()-since<30000){
   enter(START);grams=-1;write(packet(8002),true);
  }
 }
 void cancel(){
  if(phase>=HOME&&phase<LOAD){fail("준비를 취소했습니다.",false);cancelled=true;return;}
  if((phase<LOAD||phase>RUN)&&!canAbort())return;
  // An explicit Stop is never reported as a finished cup.
  prepCancel=phase==READY&&now()-since>=30000?"30초 동안 시작하지 않아 준비를 취소했습니다.":
   phase==LOAD||phase==READY||phase==CHECK&&state==31?"추출 전에 준비를 취소했습니다.":"";
  overdue=startLate=false;stopIssued=true;stopRunning=phase==RUN||running(state);
  enter(STOP);stopPending=true;
  flushStop();
 }
 // Never retry a sent frame. If Android is still writing, give Stop the
 // first free slot on this connection only, within the existing deadline.
 void flushStop(){
  if(!stopPending||port.transmitting())return;
  stopPending=false;
  write(packet(stopRunning||running(state)?4507:40519),true);
 }
 // The brew that this start asked for began after the wait had run out.
 boolean lateStart(){
  if(phase!=CHECK||!startLate||fault!=0)return false;
  startLate=false;reason="";enter(RUN);contact=now();return true;
 }
 // Stop was pressed before the machine reported work, so only the preparation
 // was cancelled. If it starts anyway, send the brew stop once for that press.
 void stopStarted(){
  if(phase!=STOP||stopRunning)return;
  prepCancel="";stopRunning=stopPending=true;since=now();
  flushStop();
 }
 // Keep the cause through an immediate idle notification, even if both
 // notifications arrived in one GATT read before the screen was painted.
 void problem(int code){
  if(!active()&&phase!=ERROR)return;
  if(fault==code||fault!=0&&(code==81||code==40517||fault==15))return;
  fault=code;offerPro=false;
  switch(code){
   case 15:reason="원두량과 투입구를 확인해 주세요.";break;
   case 12:reason="본체가 멈추면 물통에 물을 채워 주세요.";break;
   case 40517:reason="원두와 투입구 상태를 확인해 주세요.";break;
   case 8203:reason="분쇄도 조절 장치와 본체 안내를 확인해 주세요.";break;
   case 8204:reason="레시피의 원두량과 물 양을 확인해 주세요.";break;
   default:reason="본체에 표시된 경고를 확인해 주세요.";
  }
  if(phase==STOP||phase==CHECK||phase==ERROR)return;
  fail(reason,phase>=LOAD);
 }
 void receive(byte[] b){
  int code=cmd(b);
  if(code==40521&&b.length>=67){
   ByteBuffer d=ByteBuffer.wrap(b).order(ByteOrder.LITTLE_ENDIAN);
   int i=d.getInt(61);String txt=b.length>=71?new String(b,61,8,StandardCharsets.US_ASCII):"";
   mode=i==0x56783291||txt.equals("91327856")?1:i==0||txt.equals("00000000")?0:-1;
   modeAt=now();
   // A direct-feed snapshot may have an unused zero tank field.
   // Never let the source flag mask an explicit low/refill event (40522).
   if(b[43]==1||b[43]==0&&b[46]!=1)tank=b[43];
  }
  if(code==40522&&b.length>=13&&(b[10]==0||b[10]==1)){
   tank=b[10];
   if(tank==1)lowStatus=lowDuringPour=false;
  }
  if(code==40517||code==8203||code==8204){
   if(active()||phase==ERROR&&recipe!=null)problem(code);
   return;
  }
  if(code==40506||code==40507){
   // Ignore manual grinding, external grounds and reports after first water.
   if(recipe==null||recipe.grind==0||pourAt>=0||grinder==GRIND_ENDED)return;
   if(code==40506){
    if(phase==START||phase==RUN||phase==CHECK||phase==STOP)status(34);
    if(phase==RUN)grinder=GRINDING;
   }else if(phase==RUN){
    grinder=GRIND_ENDED;contact=now();
   }
   return;
  }
  if((phase==CHECK||phase==STOP)&&(code==40502||code==40510)&&!lateStart()){
   status(code==40502?34:16);return;
  }
  if((phase==START||phase==RUN)&&(code==40502||code==40510)){
   // An older 'awaiting confirmation' report must not outlive the start.
   if(phase==START||state==30||state==31)state=code==40502?34:16;
   if(phase==START)enter(RUN);
   if(code==40510&&pourAt<0)pourAt=now();
   contact=now();
  }
  if(code==8022&&b.length==28&&(phase==HOME||phase==PRO)&&query){
   int e=b[25]&255;
   if(e==12||e==15||e==81){status(e);return;}
   if((e==1||e==65)&&(echo==-1||echo==e)){echo=e;echoAt=now();}
   else {query=false;echo=-1;}
  }
  if(code==40523&&b.length==16&&phase==RUN){
   float g=ByteBuffer.wrap(b).order(ByteOrder.LITTLE_ENDIAN).getFloat(10);
   if(g>=0&&g<=1000000){contact=now();if(pourAt>=0)grams=(int)(g/1000);}
  }
  if(code==8023&&(b.length==16||b.length==13)){
   int v=b.length==13?b[10]&255:ByteBuffer.wrap(b).order(ByteOrder.LITTLE_ENDIAN).getInt(10);
   status(v>=0&&v<=255?v:255);
  }
 }
 void status(int v){
  state=v;lowStatus=v==12;echo=-1;query=false;
  if(!active()){
   if(occupied(v)&&v!=29)borrowed=restoring=false;
   if(v!=65)offerPro=false;
   if(phase==ERROR&&recipe!=null&&(v==12||v==15||v==81))problem(v);
   return;
  }
  follow(v);
  // A brief dip while the pump is running is a warning, not a stop.
  if(v==12&&phase==RUN&&pourAt>=0){lowDuringPour=true;return;}
  if(v==12||v==15||v==81){problem(v);return;}
  if(running(v))lateStart();
  if(phase==STOP||phase==CHECK){
   if(idle(v)&&overdue&&fault==0&&(v==36||!followed&&!lowWater())){complete();return;}
   if(idle(v)&&v!=36&&phase==CHECK&&fault==0&&!stopIssued&&pourAt>=0&&lowWater()){waterEnding();return;}
   if(idle(v)){
    boolean stopped=phase==STOP;
    String stopReason=prepCancel.isEmpty()?"머신이 멈췄습니다. 드리퍼를 확인하세요.":prepCancel;
    fail(fault!=0?reason:stopped?stopReason:"머신이 대기 상태로 돌아왔습니다.",false);
    cancelled=stopped&&fault==0;
   }else if(running(v))stopStarted();
   return;
  }
  if(phase<=LOAD){
   if(phase==LOAD&&v==31){enter(READY);return;}
   if(v==29){if(phase==LOAD)loadingSeen=true;return;}
   if(phase==LOAD&&directAuto&&loadingSeen&&v==65){
    offerPro=true;fail("Auto에서 준비가 끝나기 전에 대기로 돌아왔습니다.",false);return;
   }
   if(v==1||(v==65&&(phase==HOME||phase==PRO||directAuto)))return;
   if(occupied(v))borrowed=false;
   fail("머신 상태가 바뀌었습니다. 본체를 확인하세요.",phase==LOAD&&!idle(v));return;
  }
  if(phase==RUN&&(v==36||idle(v)&&ranFully())){complete();return;}
  if(idle(v)){
   if(phase==RUN&&pourAt>=0&&lowWater()){waterEnding();return;}
   if(phase==RUN&&followed){fail("재연결 후 완료 신호가 없어요. 본체와 추출 결과를 확인해 주세요.",false);return;}
   if(phase==RUN&&pourAt<0&&recipe!=null&&recipe.grind>0){
    problem(40517);fail(reason,false);return;
   }
   fail("머신이 대기 상태로 돌아왔습니다.",false);return;
  }
  if(running(v)){
   if(phase!=RUN)enter(RUN);
   if(pour(v)&&pourAt<0)pourAt=now();
   contact=now();return;
  }
  if(v==30&&phase==READY)enter(START);
  else if(phase==READY&&v!=31)fail("본체에서 머신 상태를 확인하세요.",true);
 }
 void waterEnding(){
  waterEnd=true;fault=12;
  fail("추출이 끝났는지 확인하고 물통에 물을 채워 주세요.",false);
 }
 void tick(){
  if(!confirmed)return;
  long t=now(),age=t-since;
  if(!active()&&borrowed){
   if(restoring&&(state==65||mode==1)){borrowed=restoring=false;return;}
   if(t-restoreAt>=9000){borrowed=restoring=false;fail("본체에서 Auto 복귀를 확인하세요.",false);return;}
   if(!restoring&&idle(state)&&t>=restoreAt){
    mode=state=-1;restoring=true;restoreAt=t;
    if(!port.send(auto(true))){borrowed=restoring=false;fail("Auto 복귀를 본체에서 확인하세요.",false);}
   }else if(restoring&&t-restoreAt>2200&&!query){query=true;port.send(hello());}
   return;
  }
  if(phase==STOP&&age>5000){fail((fault!=0?reason+" ":"")+"중지 응답이 없습니다. 즉시 본체에서 정지하세요.",true);return;}
  if(phase==STOP){flushStop();return;}
  // Some units say nothing until the grinder turns. Stop stays available meanwhile.
  if(phase==START&&age>25000){fail("본체에서 시작 또는 취소를 확인하세요.",true);startLate=true;return;}
  if(phase==READY&&age>=30000){cancel();return;}
  // The final signal was lost. Never leave the running screen up for good,
  // and never write: a person checks the machine, or a late idle completes it.
  if(phase==RUN&&recipe!=null){
   long over=brewed()-recipe.brewMs(true);
   if(over>180000||over>60000&&t-contact>35000){
    fail("추출이 끝날 시간이 지났지만 완료 신호를 받지 못했습니다.",true);
    state=-1;overdue=true;return;
   }
  }
  if(phase==LOAD&&age>10000){fail("전송 결과를 본체에서 확인하세요.",true);return;}
  // Android can finish a GATT write later than the recipe pacing interval.
  // Radio closes a stalled link at 3.5 s. No preparation survives that close.
  if(phase<HOME||phase>CUP||t<due||port.transmitting())return;
  if(phase==HOME||phase==PRO){
   if(state==-1&&echo!=-1){
    if(t-echoAt<800)return;
    state=echo;query=false;
   }
   // 0x41 is also a completion indication. Require current Auto identity
   // as well as an idle reply to our probe. Never infer mode from 0x41 alone.
   boolean autoIdle=state==65&&mode==1&&t-modeAt<=10000;
   if(state==1||phase==HOME&&autoIdle&&!requestedPro){
    directAuto=autoIdle;
    enter(DOSE);due=t+450;write(recipe.doseFrame(),false);return;
   }
   if(age>8500){fail("대기 상태를 확인하지 못했습니다. 본체를 확인하세요.",false);return;}
   if(phase==PRO){if(!query&&refresh==0){refresh=1;probe();}return;}
   if(requestedPro&&autoIdle){
    enter(PRO);refresh=0;state=mode=-1;query=false;due=t+2000;
    if(write(auto(false),false))borrowed=true;
   }else if(refresh==0){
    refresh=1;due=t+2000;query=false;echo=-1;mode=-1;write(hello(),false);
   }else if(refresh==1&&state!=65){refresh=2;probe();}
   return;
  }
  if(phase==DOSE){enter(CUP);due=t+450;write(recipe.cupFrame(),false);}
  else if(phase==CUP){enter(LOAD);write(recipe.loadFrame(),true);}
 }
}
