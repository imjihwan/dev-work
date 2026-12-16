package kr.ncax.front;
import java.util.*;
import java.nio.file.*;
public class Test implements Studio.Port {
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
 void tests()throws Exception{
  check(hex(Studio.hello()).equals("580101a41f1400000001b900000001000000bdd1"));
  check(hex(Studio.auto(false)).equals("580102f72c1000000001000000002a90"));
  check(hex(Studio.auto(true)).equals("580102f72c100000000191327856ff58"));
  check(hex(coffee().loadFrame()).equals("580101411f2700000001182d5d0200dd00641e5f5d0200f600001e645b02000000001e3ea04f34"));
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
  step(2000);check(last()==11511&&m.borrowed);step(2010);check(last()==8022);
  m.status(1);step(2010);step(450);step(450);m.status(31);step(500);m.start(m.serial);m.status(34);m.status(16);m.status(36);step(950);
  check(writes.get(writes.size()-1).equals(hex(Studio.auto(true))));m.status(65);step(500);check(!m.borrowed);
  System.out.println("PASS recipes, modes, timing, short MTU, busy, silent, no replay, cancel, stop, timeout, completion");
 }
 public static void main(String[] args)throws Exception{
  new Test().tests();
  if(args.length>0){
   List<String> lines=Files.readAllLines(Path.of(args[0]));int total=0;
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
    raw[raw.length-1]^=1;new Studio.Decoder().feed(raw,b->{throw new AssertionError("CRC");});
   }
   System.out.println("PASS captured frames and bad CRC, splits="+total);
  }
 }
}
