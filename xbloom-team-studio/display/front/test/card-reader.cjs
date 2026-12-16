// Run the real reader lifecycle on the JVM. These doubles never go into the APK.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{execFileSync}=require('node:child_process')
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'front-card-'))
const files=[path.resolve(__dirname,'../CardReader.java')]
function stub(name,body){
 const file=path.join(dir,name.replaceAll('.','/')+'.java')
 fs.mkdirSync(path.dirname(file),{recursive:true})
 fs.writeFileSync(file,'package '+name.slice(0,name.lastIndexOf('.'))+'; '+body)
 files.push(file)
}
stub('android.os.Bundle','public class Bundle{public int getInt(String k,int d){return d;}}')
stub('android.os.Looper','public class Looper {public static Looper getMainLooper(){return null;}}')
stub('android.os.SystemClock','public class SystemClock {public static long now=0;public static long elapsedRealtime(){return now;}}')
stub('android.os.Handler',`public class Handler {
 public Handler(Looper l){}
 public static final java.util.concurrent.BlockingQueue<Runnable> queue=new java.util.concurrent.LinkedBlockingQueue<>();
 public void post(Runnable r){queue.add(r);}
 public void postDelayed(Runnable r,long ms){if(ms<5000)queue.add(r);}
 public void removeCallbacksAndMessages(Object o){queue.clear();}
 public static void until(java.util.function.BooleanSupplier condition)throws Exception{
  for(int i=0;i<30;i++){
   if(condition.getAsBoolean())return;
   Runnable r=queue.poll(1,java.util.concurrent.TimeUnit.SECONDS);
   if(r==null)throw new AssertionError("no callback");
   r.run();
  }
  throw new AssertionError("event loop");
 }
}`)
stub('android.content.pm.PackageManager',`public class PackageManager {
 public static class NameNotFoundException extends Exception{}
 public static int PERMISSION_GRANTED=0; public boolean enabled=true;
 public PackageManager getApplicationInfo(String p,int flags)throws NameNotFoundException{return this;}
}`)
stub('android.content.Context',`public class Context {
 public Context getApplicationContext(){return this;}
 public int checkSelfPermission(String s){return 0;}
 public android.content.pm.PackageManager getPackageManager(){return new android.content.pm.PackageManager();}
}`)
stub('com.sunmi.pay.hardware.aidl.AidlConstants',`public class AidlConstants {
 public enum CardType{IC(2),NFC(4);final int v;CardType(int v){this.v=v;}public int getValue(){return v;}}
 public static class CardExistStatus {public static int CARD_PRESENT=2,CARD_ABSENT=1;}
}`)
const ns='com.sunmi.pay.hardware.aidlv2.readcard'
stub(ns+'.CheckCardCallbackV2',`import android.os.Bundle;
public interface CheckCardCallbackV2{
 abstract class Stub implements CheckCardCallbackV2{}
 void findICCard(String s);void findICCardEx(Bundle b);void findRFCard(String s);void findRFCardEx(Bundle b);
 void findMagCard(Bundle b);void onError(int code,String s);void onErrorEx(Bundle b);
}`)
stub(ns+'.ReadCardOptV2',`public class ReadCardOptV2{
 public volatile CheckCardCallbackV2 cb;
 public volatile int held=1,reads,cancels,types;
 public void checkCard(int mask,CheckCardCallbackV2 c,int seconds){if(seconds!=60)throw new AssertionError();types=mask;cb=c;}
 public void cancelCheckCard(){cancels++;}
 public void cardOff(int type){}
 public int getCardExistStatus(int type){reads++;return held;}
}`)
stub('sunmi.paylib.SunmiPayKernel',`import com.sunmi.pay.hardware.aidlv2.readcard.*;
public class SunmiPayKernel{
 public interface ConnectCallback{void onConnectPaySDK();void onDisconnectPaySDK();}
 public final ReadCardOptV2 mReadCardOptV2=new ReadCardOptV2();
 static SunmiPayKernel instance=new SunmiPayKernel();
 public static SunmiPayKernel getInstance(){return instance;}
 public boolean initPaySDK(android.content.Context app,ConnectCallback cb){cb.onConnectPaySDK();return true;}
 public void destroyPaySDK(){}
}`)
stub('kr.ncax.front.ReaderTest',`import android.os.*;import sunmi.paylib.SunmiPayKernel;
public class ReaderTest {
 static int count;
 public static void main(String[] args)throws Exception{
  var r=new CardReader(new android.content.Context(),()->count++);
  var a=SunmiPayKernel.getInstance().mReadCardOptV2;
  try{
   r.resume();Handler.until(()->r.state.equals("listening"));
   // A permanently ABSENT switch before chip activation must not disable IC.
   assert a.held==1&&a.types==6&&a.reads==0;
   var ic=a.cb;ic.findICCard(null);ic.findICCardEx(null);
   Handler.until(()->a.cb!=ic&&a.types==6&&r.state.equals("listening"));
   assert count==1&&a.reads==1;
   // Simulate an inserted chip and an NFC tap before the chip is removed.
   SystemClock.now+=5000;var inserted=a.cb;a.held=2;
   inserted.findICCardEx(null);inserted.findICCard(null);
   Handler.until(()->a.reads>4&&a.types==4&&r.state.equals("listening"));assert count==2;
   var rf=a.cb;rf.findRFCardEx(null);rf.findRFCard(null);
   Handler.until(()->a.cb!=rf&&r.state.equals("listening"));assert count==3&&a.types==4;
   SystemClock.now+=1200;var held=a.cb;held.findRFCard(null);
   Handler.until(()->a.cb!=held&&r.state.equals("listening"));assert count==3;
   SystemClock.now+=4100;var next=a.cb;next.findRFCard(null);
   Handler.until(()->a.cb!=next&&r.state.equals("listening"));assert count==4;
   a.held=1;
   Handler.until(()->a.types==6&&r.state.equals("listening"));
   assert a.cancels>0;
   var combined=a.cb;combined.findRFCardEx(null);
   Handler.until(()->a.cb!=combined&&r.state.equals("listening"));assert a.types==6;
   int cancels=a.cancels;
   var busy=a.cb;busy.onError(-20001,null);
   Handler.until(()->a.cb!=busy&&r.state.equals("listening"));assert a.cancels>cancels;
   var timeout=a.cb;SystemClock.now+=60000;timeout.onErrorEx(null);
   Handler.until(()->a.cb!=timeout&&r.state.equals("listening"));assert count==4&&a.types==6;
   var stale=a.cb;r.pause();stale.findICCard(null);r.resume();
   Handler.until(()->a.cb!=stale&&r.state.equals("listening"));assert count==4&&a.types==6;
   a.held=-1;var unknown=a.cb;unknown.findICCard(null);
   Handler.until(()->a.cb!=unknown&&a.types==6&&r.state.equals("listening"));assert count==5;
   System.out.println("PASS direct IC with stuck-absent slot, NFC during IC hold, release/rearm, paired callbacks, busy/timeout, unknown switch and stale session");
  }finally{r.pause();r.close();}
 }
}`)
const jdk=name=>process.env.JAVA_HOME?path.join(process.env.JAVA_HOME,'bin',name):name
try{
 execFileSync(jdk('javac'),['-encoding','UTF-8','-d',dir,...files],{stdio:'inherit'})
 execFileSync(jdk('java'),['-ea','-cp',dir,'kr.ncax.front.ReaderTest'],{stdio:'inherit',timeout:10000})
}finally{fs.rmSync(dir,{recursive:true,force:true})}
