package kr.ncax.front;
import java.util.*;
import java.nio.file.*;
public class Test implements Studio.Port {
 // The wait between pressing Start and the first sign of grinding.
 static void motorSignals(){
  Test t=new Test();Studio m=t.m;t.arm();t.step(400);m.start(m.serial);int n=t.writes.size();
  t.notify(reply(40502),statusFrame(30));t.step(32000);
  check(m.phase==Studio.RUN&&m.grinder==Studio.GRIND_PENDING&&m.pourAt<0);
  t.notify(reply(40506),statusFrame(30));check(m.grinder==Studio.GRINDING&&m.pourAt<0);
  t.notify(reply(40507),reply(40506));check(m.grinder==Studio.GRIND_ENDED&&m.pourAt<0);
  t.step(5000);t.notify(reply(40510));check(m.pourAt==t.time&&t.writes.size()==n);
  m.status(36);t.arm();check(m.grinder==Studio.GRIND_PENDING);
  t.step(400);m.start(m.serial);t.step(25001);check(m.phase==Studio.CHECK);
  t.notify(reply(40506));check(m.phase==Studio.RUN&&m.grinder==Studio.GRINDING);
  t.notify(reply(8203),reply(40506));check(m.fault==8203&&m.phase==Studio.CHECK);
  t=new Test();m=t.m;t.arm();t.step(400);m.start(m.serial);m.cancel();n=t.writes.size();
  t.notify(reply(40506),reply(40506));check(m.phase==Studio.STOP&&t.last()==4507&&t.writes.size()==n+1);
  t=new Test();m=t.m;t.arm();t.step(400);m.start(m.serial);m.recipe.grind=0;
  t.notify(reply(40506));check(m.phase==Studio.START&&m.grinder==Studio.GRIND_PENDING);
  t.notify(reply(40510));check(m.pourAt==t.time&&m.phase==Studio.RUN);
  System.out.println("PASS grinder preparation, motor, stop, fault, missing signals and first water");
 }
 static void quietStart(){
  Test t=new Test();Studio m=t.m;
  t.arm();t.step(400);m.start(m.serial);int sent=t.writes.size();
  m.status(30);t.step(20000);check(m.phase==Studio.START&&t.writes.size()==sent);
  t.notify(reply(40502));check(m.phase==Studio.RUN&&m.state==34&&m.pourAt<0);
  t.notify(reply(40510,(byte)0));check(m.phase==Studio.RUN&&m.pourAt==t.time);

  // Reported only after the wait ran out: follow the brew, by either signal.
  for(boolean event:new boolean[]{true,false}){
   t=new Test();m=t.m;t.arm();t.step(400);m.start(m.serial);sent=t.writes.size();
   t.step(25001);check(m.phase==Studio.CHECK&&m.startLate);
   t.notify(event?reply(40502):statusFrame(34));
   check(m.phase==Studio.RUN&&m.reason.isEmpty()&&t.writes.size()==sent);
   m.status(16);check(m.pourAt==t.time);m.status(36);check(m.phase==Studio.DONE);
  }
  // Never taken back into a brew after Stop, a fault or a lost link.
  t=new Test();m=t.m;t.arm();t.step(400);m.start(m.serial);t.step(25001);
  m.cancel();check(m.phase==Studio.STOP&&t.last()==40519);
  t.notify(reply(40502));check(m.phase==Studio.STOP&&t.last()==4507);
  t=new Test();m=t.m;t.arm();t.step(400);m.start(m.serial);t.step(25001);
  m.problem(8203);t.notify(reply(40502));check(m.phase==Studio.CHECK);
  t=new Test();m=t.m;t.arm();t.step(400);m.start(m.serial);t.step(25001);
  m.disconnected();m.confirmed=true;m.status(34);check(m.phase==Studio.CHECK);
  // Idle after an unanswered start is an ending, not a brew.
  t=new Test();m=t.m;t.arm();t.step(400);m.start(m.serial);t.step(25001);
  m.status(1);check(m.phase==Studio.ERROR);
  System.out.println("PASS silent or confirming start, late start followed, stop, fault and lost link stay manual");
 }
 boolean transmitting;
 public boolean transmitting(){return transmitting;}
 long time=100; ArrayList<String> writes=new ArrayList<>();
 Studio m=new Studio(this);
 public long now(){return time;}
 public boolean send(byte[] b){writes.add(hex(b));return true;}
 static String hex(byte[] bytes){return HexFormat.of().formatHex(bytes);}
 int last(){return Studio.cmd(HexFormat.of().parseHex(writes.get(writes.size()-1)));}
 void step(int ms){time+=ms;m.tick();}
 static void check(boolean b){if(!b)throw new AssertionError();}
 static Studio.Recipe coffee(){
  Studio.Recipe r=new Studio.Recipe();r.dose=15;r.grind=62;r.rpm=100;
  r.pours=new int[][]{{45,93,30,2,35},{95,93,30,2,10},{100,91,30,2,0}};return r;
 }
 void arm(){
  m.clear();m.confirmed=true;m.status(1);m.prepare(coffee(),185);check(last()==8022);
  m.status(1);step(2000);check(last()==8102);step(450);check(last()==8104);
  step(450);check(last()==8001);m.status(29);m.status(31);check(m.phase==6);
 }
 static byte[] reply(int code,byte...payload){
  byte[] frame=Studio.packet(code,payload);
  frame[1]=2;frame[2]=7;frame[9]=(byte)193;
  int c=Studio.crc(frame,frame.length-2);
  frame[frame.length-2]=(byte)c;frame[frame.length-1]=(byte)(c>>8);
  return frame;
 }
 static byte[] statusFrame(int v){return reply(8023,Studio.le(4).putInt(v).array());}
 void notify(byte[]...frames){
  Studio.Decoder decoder=new Studio.Decoder();
  byte[] stream=new byte[0];
  for(byte[] frame:frames){int pos=stream.length;stream=Arrays.copyOf(stream,pos+frame.length);System.arraycopy(frame,0,stream,pos,frame.length);}
  decoder.feed(stream,m::receive);
 }
 void autoLoad(){
  m.clear();m.confirmed=true;m.mode=1;m.modeAt=time;m.status(65);m.prepare(coffee(),185);
  notify(statusFrame(65));step(2000);check(last()==8102);m.status(65);step(450);check(last()==8104);
  step(450);check(last()==8001);m.status(29);
 }
 void alerts(){
  arm();step(420);m.start(m.serial);
  notify(reply(40502),reply(40517),statusFrame(15),statusFrame(65));
  check(m.phase==Studio.ERROR&&m.fault==15&&m.reason.contains("원두"));
  int n=writes.size();step(12000);check(n==writes.size());
  arm();notify(reply(8023,(byte)15));check(m.phase==Studio.CHECK&&m.fault==15);
  m.disconnected();m.confirmed=true;notify(statusFrame(31));check(m.canAbort()&&m.fault==15);
  m.status(1);check(m.phase==Studio.ERROR&&m.fault==15);
  for(int code:new int[]{40517,8203,8204}){
   arm();step(400);m.start(m.serial);notify(statusFrame(34),reply(code));
   check(m.fault==code&&m.canAbort());m.cancel();check(last()==4507);step(6000);check(m.canAbort()&&last()==4507);
   m.status(1);check(!m.canAbort());check(m.phase==12&&m.fault==code);
  }
  arm();step(400);m.start(m.serial);notify(statusFrame(34),statusFrame(65));
  check(m.fault==40517&&m.phase==12);
  arm();notify(statusFrame(81),statusFrame(12),statusFrame(31));
  check(m.phase==10&&m.fault==12&&m.canAbort());m.cancel();check(last()==40519);
  m.status(65);check(m.phase==12&&m.fault==12);
  arm();step(400);m.start(m.serial);notify(statusFrame(34),reply(40510,(byte)0));
  check(m.phase==8&&m.pourAt==time);
  notify(reply(40522,(byte)0),statusFrame(12));check(m.lowWater()&&m.phase==8&&m.fault==0);
  notify(reply(40522,(byte)1),statusFrame(16));check(!m.lowWater()&&m.phase==8);
  m.status(36);check(m.phase==11);
  arm();byte[] info=new byte[55];info[36]=1;
  notify(reply(40521,info));check(!m.lowWater());
  notify(reply(40522,(byte)0));check(m.lowWater());
  notify(reply(40521,info));check(m.lowWater());
  notify(reply(40522,(byte)1));check(!m.lowWater());
  m.status(12);check(m.fault==12&&m.reason.contains("물통")&&m.lowWater());
  notify(reply(40522,(byte)1));check(!m.lowWater()&&m.phase==Studio.CHECK);
  m.status(1);m.disconnected();check(m.reason.contains("물통"));m.clear();m.confirmed=true;
  System.out.println("PASS beans, idling, gear, dose, water supply, refill, transient mid-pour warning, coalescing, recovery and late stop");
 }
 void brew(boolean auto){
  if(auto){autoLoad();m.status(31);}else arm();
  step(400);m.start(m.serial);m.status(34);step(9000);m.status(16);check(m.phase==8&&m.pourAt==time);
 }
 // Some completions report plain idle (1 / 65) instead of 36, or nothing at all.
 void recoveryCases(){
  for(int v:new int[]{16,35,59,40510}){
   Test t=new Test();Studio u=t.m;t.brew(true);long start=u.pourAt;int sent=t.writes.size();
   u.disconnected();t.step(3000);u.confirmed=true;
   if(v==40510)t.notify(reply(v));else u.status(v);
   check(u.phase==Studio.RUN&&u.pourAt==start&&u.reason.isEmpty());
   t.step(105000);u.status(36);check(u.phase==Studio.DONE&&t.writes.size()==sent);
  }
  for(boolean event:new boolean[]{true,false}){
   Test t=new Test();Studio u=t.m;t.arm();t.step(400);u.start(u.serial);u.status(34);
   int sent=t.writes.size();u.disconnected();t.step(3000);u.confirmed=true;
   t.notify(event?reply(40502):statusFrame(34));check(u.phase==Studio.RUN&&u.pourAt<0);
   t.step(4000);u.status(16);check(u.pourAt==t.time&&t.writes.size()==sent);
  }
  for(int v:new int[]{34,31,15,81,-1,-2,-3}){
   Test t=new Test();Studio u=t.m;t.brew(true);if(v==-2)u.cancel();
   int sent=t.writes.size();u.disconnected();t.step(v==-1?30001:3000);u.confirmed=true;
   if(v>=0)u.status(v);
   u.status(16);
   if(v==-3){t.step(130000);u.status(65);check(u.phase==Studio.ERROR);}
   else check(u.phase==Studio.CHECK);
   check(t.writes.size()==sent);
  }
  for(int end:new int[]{1,65,36})for(boolean tank:new boolean[]{false,true}){
   Test t=new Test();Studio u=t.m;t.brew(false);t.step(128000);
   if(tank)t.notify(reply(40522,(byte)0));else u.status(12);
   u.status(end);
   check(end==36?u.phase==Studio.DONE:u.phase==Studio.ERROR&&u.waterEnd&&u.fault==12&&u.reason.contains("물통"));
  }
  {
   Test t=new Test();t.brew(false);byte[] info=new byte[55];info[36]=1;
   t.notify(reply(40521,info),reply(40522,(byte)0));t.m.status(65);
   check(t.m.waterEnd&&t.m.reason.contains("물통"));
  }
  for(boolean timeout:new boolean[]{false,true}){
   Test t=new Test();t.arm();if(timeout)t.step(30000);else t.m.cancel();
   check(t.last()==40519);t.m.status(1);check(t.m.cancelled&&t.m.reason.contains("취소")&&t.m.reason.contains("30초")==timeout);
  }
  System.out.println("PASS verified RUN recovery, rejected stale runs, water endings and pre-start cancellation");
 }
 void endings(){
  for(int end:new int[]{1,65,36})for(boolean auto:new boolean[]{false,true}){
   brew(auto);step(128000);int n=writes.size();m.status(end);
   check(m.phase==Studio.DONE&&n==writes.size());
  }
  // Stopped at the machine well before the recipe could have finished.
  brew(true);step(40000);m.status(65);check(m.phase==Studio.ERROR&&m.fault==0);
  // Idle while water is known to be low is not presented as a finished cup.
  brew(false);step(128000);m.status(12);m.status(1);check(m.phase==Studio.ERROR);
  // Pour notifications lost: judge from the start of the run instead.
  m.clear();arm();step(400);m.start(m.serial);m.status(34);step(140000);m.status(65);check(m.phase==Studio.DONE);
  // No final signal: release the running screen without writing to the machine.
  brew(true);int n=writes.size();step(180000);check(m.phase==8);step(10000);
  check(m.phase==Studio.CHECK&&m.canAcknowledge()&&n==writes.size());
  m.status(65);check(m.phase==Studio.DONE);
  brew(true);step(190000);check(m.phase==Studio.CHECK);m.status(16);check(!m.canAcknowledge());
  m.status(36);check(m.phase==Studio.DONE);
  brew(true);step(190000);check(m.acknowledgeStopped(m.serial)&&m.phase==Studio.IDLE);
  // A brew that is still reporting gets more time.
  brew(true);step(170000);m.status(16);step(20000);check(m.phase==8);step(120000);check(m.phase==Studio.CHECK);
  // Losing the link never turns a later idle into a completed cup.
  brew(true);step(190000);m.disconnected();m.confirmed=true;m.status(65);check(m.phase==Studio.ERROR);
  m.clear();
  System.out.println("PASS completion by 36 or idle, early stop, low water, lost pour signal and missing final signal");
 }
 void stopAgain(){
  arm();step(400);m.start(m.serial);m.status(34);m.status(16);
  int n=writes.size();m.cancel();check(writes.size()==n+1&&last()==4507);
  m.cancel();check(writes.size()==n+1); // still waiting for the first answer
  step(5001);check(m.phase==Studio.CHECK&&m.canAbort()&&!m.canAcknowledge());
  for(int i=0;i<20;i++){step(1000);m.status(16);}
  check(writes.size()==n+1); // never resent without a press
  m.cancel();check(m.phase==Studio.STOP&&writes.size()==n+2&&last()==4507);
  m.status(65);check(m.phase==Studio.ERROR&&m.cancelled&&!m.canAbort());
  m.cancel();check(writes.size()==n+2);
  arm();step(400);m.start(m.serial);m.status(16);m.disconnected();n=writes.size();
  check(!m.canAbort());m.cancel();m.confirmed=true;step(3000);
  check(!m.canAbort()&&writes.size()==n); // reconnected but silent
  m.status(16);step(3000);check(m.phase==Studio.RUN&&writes.size()==n);
  transmitting=true;m.cancel();check(writes.size()==n);transmitting=false;step(1);check(writes.size()==n+1&&last()==4507);
  m.status(1);check(m.phase==Studio.ERROR&&m.cancelled);
  arm();m.disconnected();m.confirmed=true;m.status(31);m.cancel();check(last()==40519);m.status(1);
  arm();step(30001);m.status(1);check(m.cancelled);
  m.clear();m.prepare(coffee(),185);m.cancel();check(m.phase==Studio.ERROR&&m.cancelled);
  arm();step(400);m.start(m.serial);m.status(34);m.status(15);m.cancel();m.status(1);check(m.fault==15&&!m.cancelled);
  // The brew stop follows by itself when a cancelled start begins anyway.
  for(int how=0;how<3;how++){
   arm();step(400);m.start(m.serial);n=writes.size();m.cancel();check(last()==40519&&writes.size()==n+1);
   if(how==2)transmitting=true;
   step(3000);if(how==1)notify(reply(40502));else m.status(34);
   if(how==2){check(writes.size()==n+1);transmitting=false;step(1);}
   check(m.phase==Studio.STOP&&last()==4507&&writes.size()==n+2);
   m.status(16);notify(reply(40510));step(3000);check(m.phase==Studio.STOP&&writes.size()==n+2);
   m.status(65);check(m.phase==Studio.ERROR&&m.cancelled);
  }
  arm();step(400);m.start(m.serial);n=writes.size();m.cancel();m.status(1);step(6000);check(m.cancelled&&writes.size()==n+1);
  // A stop after a missing final signal is a stop, now and in the next brew.
  brew(true);step(190000);check(m.phase==Studio.CHECK);m.status(16);m.cancel();check(last()==4507);
  m.status(65);check(m.phase==Studio.ERROR&&m.cancelled);
  brew(true);step(190000);check(m.acknowledgeStopped(m.serial));
  brew(true);step(5000);m.cancel();m.status(65);check(m.phase==Studio.ERROR&&m.cancelled);
  m.clear();
  System.out.println("PASS stop again after silence or reconnect, one frame per press, no automatic resend");
 }
 void tests()throws Exception{
  check(hex(Studio.hello()).equals("580101a41f1400000001b900000001000000bdd1"));
  check(hex(Studio.auto(false)).equals("580102f72c1000000001000000002a90"));
  check(hex(Studio.auto(true)).equals("580102f72c100000000191327856ff58"));
  check(hex(coffee().loadFrame()).equals("580101411f2700000001182d5d0200dd00641e5f5d0200f600001e645b02000000001e3ea04f34"));
  m.confirmed=true;m.status(1);m.prepare(coffee(),185);m.status(1);
  transmitting=true;step(2200);check(last()==8022&&m.phase==Studio.HOME);
  transmitting=false;step(1);check(last()==8102);
  transmitting=true;step(1000);check(last()==8102&&m.phase==Studio.DOSE);
  transmitting=false;step(1);check(last()==8104);
  transmitting=true;step(900);check(last()==8104&&m.phase==Studio.CUP);
  transmitting=false;step(1);check(last()==8001);m.status(31);step(400);
  transmitting=true;m.start(m.serial);check(m.phase==Studio.READY);
  transmitting=false;step(1);check(last()==8001);m.start(m.serial);check(last()==8002);
  transmitting=true;m.cancel();m.status(34);step(500);check(m.phase==Studio.STOP&&last()==8002);
  transmitting=false;step(1);int stopped=writes.size();check(last()==4507);
  step(100);m.cancel();check(writes.size()==stopped);m.status(1);
  arm();transmitting=true;m.cancel();m.disconnected();transmitting=false;
  m.confirmed=true;step(300);check(m.phase==Studio.CHECK&&last()==8001);m.status(1);
  System.out.println("PASS late writes, explicit start, single stop, disconnect clears unsent stop");
  arm();m.disconnected();int old=m.serial,baseline=writes.size();
  check(m.canAcknowledge()&&!m.acknowledgeStopped(old-1));
  m.confirmed=true;notify(reply(40510));check(!m.acknowledgeStopped(old)&&m.phase==Studio.CHECK);
  m.disconnected();check(!m.acknowledgeStopped(old));m.confirmed=true;
  check(m.acknowledgeStopped(m.serial)&&m.phase==Studio.IDLE&&m.recipe==null);
  m.start(old);m.cancel();step(2000);check(writes.size()==baseline);
  m.prepare(coffee(),185);check(last()==8022&&m.phase==Studio.HOME);
  m.status(34);check(m.phase==Studio.ERROR);
  System.out.println("PASS explicit stop acknowledgement invalidation, no replay and fresh probe");
  arm();int count=writes.size();m.start(m.serial);check(writes.size()==count);
  step(400);int token=m.serial;m.start(token-1);check(writes.size()==count);
  m.start(token);m.start(token);check(last()==8002&&writes.size()==count+1);
  m.status(30);step(900);m.status(34);step(33000);check(m.pourAt==-1);
  m.status(16);long first=m.pourAt;step(9000);m.status(35);step(20000);m.status(59);check(now()-first==29000&&m.pourAt==first);
  m.status(36);check(m.phase==11);
  arm();step(30001);check(last()==40519&&m.phase==9);step(5100);check(m.phase==10);m.status(1);
  arm();step(400);m.start(m.serial);m.status(34);m.cancel();check(last()==4507);m.status(65);
  arm();int before=writes.size();m.disconnected();m.start(m.serial);step(10000);check(writes.size()==before&&m.phase==10);
  m.confirmed=true;m.status(1);m.clear();m.status(34);m.prepare(coffee(),185);check(writes.size()==before);
  m.status(1);m.prepare(coffee(),23);check(m.phase==12&&writes.size()==before);
  m.clear();m.prepare(coffee(),185);m.status(12);m.status(1);step(5000);check(m.phase==12&&last()==8022);
  m.clear();m.prepare(coffee(),185);m.status(29);step(2100);check(last()==8100);step(2100);check(last()==8022);step(5000);check(m.phase==12);
  m.clear();m.mode=1;m.modeAt=time;m.prepare(coffee(),185);
  byte[] reply=HexFormat.of().parseHex("580207561f1c000000c1000000000000000000000000001000410373");
  new Studio.Decoder().feed(reply,m::receive);check(m.echo==65);
  step(2000);check(last()==8102&&!m.borrowed);step(450);step(450);check(last()==8001);
  m.status(31);step(500);m.start(m.serial);m.status(34);m.status(16);m.status(36);step(950);
  check(last()==8002&&m.phase==11&&!m.borrowed&&!writes.contains(hex(Studio.auto(false))));
  autoLoad();notify(statusFrame(15),statusFrame(65));check(!m.canPro()&&m.fault==15);
  autoLoad();step(10500);check(m.phase==10&&!m.canPro());m.status(65);check(!m.canPro());
  autoLoad();m.status(65);check(m.canPro());int tokenPro=m.serial;
  m.retryPro(tokenPro-1,185);check(last()==8001);
  m.retryPro(tokenPro,185);check(last()==8022);
  m.status(65);step(2000);check(last()==11511&&m.borrowed);step(2010);check(last()==8022);
  m.status(1);step(2010);step(450);step(450);m.status(31);step(500);check(last()==8001);
  m.start(m.serial);m.status(34);m.status(16);m.status(36);step(950);
  check(writes.get(writes.size()-1).equals(hex(Studio.auto(true))));m.status(65);step(500);check(!m.borrowed);
  m.clear();m.mode=-1;m.prepare(coffee(),185);m.status(65);step(2000);check(last()==8100);step(9000);check(m.phase==12);
  m.clear();m.mode=1;m.modeAt=time-12000;m.prepare(coffee(),185);m.status(65);step(2000);check(last()==8100);
  byte[] info=new byte[55];info[33]=1;java.nio.ByteBuffer.wrap(info).order(java.nio.ByteOrder.LITTLE_ENDIAN).putInt(51,0x56783291);
  notify(reply(40521,info));step(2000);check(last()==8102);m.cancel();
  alerts();endings();stopAgain();recoveryCases();
  System.out.println("PASS recipes, modes, timing, short MTU, busy, silent, no replay, cancel, stop, timeout, completion");
 }
 public static void main(String[] args)throws Exception{
  new Test().tests();quietStart();motorSignals();
  if(args.length>0){
   List<String> lines=Files.readAllLines(Path.of(args[0]));int total=0;
   Test replay=new Test();byte[] homeReply=null;
   for(String line:lines){
    if(line.isBlank())continue;
    byte[] raw=HexFormat.of().parseHex(line.trim());
    for(int i=1;i<raw.length;i++){
     Studio.Decoder d=new Studio.Decoder();List<byte[]> got=new ArrayList<>();
     d.feed(Arrays.copyOfRange(raw,0,i),got::add);d.feed(Arrays.copyOfRange(raw,i,raw.length),got::add);
     check(got.size()==1&&Arrays.equals(got.get(0),raw));
     if(Studio.cmd(raw)==40521)check(!Studio.identity(raw).isEmpty());
     total++;
    }
    if(Studio.cmd(raw)==40521)replay.notify(raw);
    if(Studio.cmd(raw)==8022&&raw.length==28&&raw[25]==65)homeReply=raw.clone();
    raw[raw.length-1]^=1;new Studio.Decoder().feed(raw,b->{throw new AssertionError("CRC");});
   }
   if(replay.m.mode==1&&homeReply!=null){
    replay.m.confirmed=true;
    replay.m.prepare(coffee(),185);replay.notify(homeReply);
    replay.step(2000);replay.step(450);replay.step(450);
    check(replay.writes.stream().map(x->Studio.cmd(HexFormat.of().parseHex(x))).toList().equals(List.of(8022,8102,8104,8001)));
    System.out.println("PASS captured Auto info and 8022 -> direct recipe, no switch and no start");
   }
   System.out.println("PASS captured frames and bad CRC, splits="+total);
  }
 }
}
