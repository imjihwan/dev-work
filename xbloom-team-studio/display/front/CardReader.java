package kr.ncax.front;

import android.content.Context;
import android.content.pm.PackageManager;
import android.os.*;
import java.util.concurrent.*;
import com.sunmi.pay.hardware.aidl.AidlConstants;
import com.sunmi.pay.hardware.aidlv2.readcard.CheckCardCallbackV2;
import com.sunmi.pay.hardware.aidlv2.readcard.ReadCardOptV2;
import sunmi.paylib.SunmiPayKernel;

/** Foreground-only presence events. Never forward identifiers or card payloads. */
final class CardReader {
 private static final int IC=AidlConstants.CardType.IC.getValue();
 private static final int NFC=AidlConstants.CardType.NFC.getValue();
 private static final int TIMEOUT=60;
 private final Context app;
 private final Runnable show;
 private final Handler main=new Handler(Looper.getMainLooper());
 private final ExecutorService worker=Executors.newSingleThreadExecutor();
 private SunmiPayKernel sdk;
 private ReadCardOptV2 api;
 private int session,mask,failures,holdId,activeTypes;
 private boolean slotHeld;
 private volatile int ticket;
 private long lastSeen=-1;
 private int lastKind;
 String state="paused";

 CardReader(Context context,Runnable show){
  this.app=context.getApplicationContext();this.show=show;
 }
 private boolean granted(String name){
  return app.checkSelfPermission("com.sunmi.perm."+name)==PackageManager.PERMISSION_GRANTED;
 }
 void resume(){
  int s=++session;
  try{
   mask=(granted("ICC")?IC:0)|(granted("CONTACTLESS_CARD")?NFC:0);
   if(mask==0||!app.getPackageManager().getApplicationInfo("com.sunmi.pay.hardware_v3",0).enabled){
    state="unavailable";return;
   }
   state="connecting";
   sdk=SunmiPayKernel.getInstance();
   boolean bound=sdk.initPaySDK(app,new SunmiPayKernel.ConnectCallback(){
    public void onConnectPaySDK(){main.post(()->{
     if(s!=session||sdk==null)return;
     api=sdk.mReadCardOptV2;
     if(api==null){reconnect(s);return;}
     // The slot status can stay ABSENT until the reader activates the chip.
     // Always arm the hardware callback for both types on a fresh connection.
     failures=activeTypes=0;slotHeld=false;++holdId;
     schedule(0);
    });}
    public void onDisconnectPaySDK(){main.post(()->{if(s==session)reconnect(s);});}
   });
   main.postDelayed(()->{if(s==session&&api==null)reconnect(s);},bound?8000:1500);
  }catch(PackageManager.NameNotFoundException|RuntimeException|LinkageError ignored){state="unavailable";}
 }
 private void reconnect(int s){
  if(s!=session)return;
  pause();state="retry";
  main.postDelayed(this::resume,5000);
 }
 void pause(){
  ++session;++ticket;++holdId;main.removeCallbacksAndMessages(null);
  activeTypes=0;slotHeld=false;
  ReadCardOptV2 a=api;
  api=null;state="paused";
  if(a!=null)worker.execute(()->cancel(a));
  if(sdk!=null)try{sdk.destroyPaySDK();}catch(RuntimeException|LinkageError ignored){}
  sdk=null;
 }
 void close(){worker.shutdown();}
 private static void cancel(ReadCardOptV2 a){
  try{a.cancelCheckCard();}catch(Exception ignored){}
 }
 String status(){
  return state+" rf="+((activeTypes&NFC)!=0)+" ic="+((activeTypes&IC)!=0)+" held="+slotHeld;
 }
 private void schedule(long ms){
  final int t=++ticket;
  main.postDelayed(()->{
   if(t!=ticket||api==null)return;
   final ReadCardOptV2 a=api;
   final int types=slotHeld?mask&NFC:mask;
   if(types==0){state="waiting-release";return;}
   activeTypes=types;
   state="starting";
   final long start=SystemClock.elapsedRealtime();
   worker.execute(()->{
    if(t!=ticket)return;
    try{
     a.checkCard(types,new Callback(t,start),TIMEOUT);
     main.post(()->{if(t==ticket)state="listening";});
    }catch(Exception e){main.post(()->finish(t,0,start));}
   });
   // Some service versions return without a timeout callback.
   main.postDelayed(()->{
    if(t!=ticket)return;
    worker.execute(()->cancel(a));
    finish(t,0,start);
   },(TIMEOUT+5)*1000L);
  },ms);
 }
 private final class Callback extends CheckCardCallbackV2.Stub{
  final int t;final long start;
  Callback(int t,long start){this.t=t;this.start=start;}
  void event(int kind){main.post(()->{
   if(kind==0||(activeTypes&kind)!=0)finish(t,kind,start);
  });}
  public void findICCard(String ignored){event(IC);}
  public void findICCardEx(Bundle ignored){event(IC);}
  public void findRFCard(String ignored){event(NFC);}
  public void findRFCardEx(Bundle ignored){event(NFC);}
  public void findMagCard(Bundle ignored){event(0);}
  public void onError(int code,String ignored){error(code);}
  public void onErrorEx(Bundle info){error(info==null?0:info.getInt("code",0));}
  // Let a successful basic/extended event take precedence over a paired error.
  void error(int code){main.postDelayed(()->{
   if(t!=ticket||api==null)return;
   if(code==-20001){
    ReadCardOptV2 a=api;
    activeTypes=0;
    worker.execute(()->cancel(a));
    state="renewing";schedule(600);
   }else finish(t,0,start);
  },120);}
 }
 private void finish(int t,int kind,long start){
  if(t!=ticket||api==null)return;
  final int current=++ticket; // One result even if the service emits both callback variants.
  activeTypes=0;
  final long now=SystemClock.elapsedRealtime();
  if((kind&mask)==0){
   failures=now-start>=(TIMEOUT-2)*1000L?0:Math.min(6,failures+1);
   state=failures==0?"renewing":"backoff";
   schedule(failures==0?200:Math.min(30000,750L<<failures));return;
  }
  failures=0;
  boolean fresh=kind!=lastKind||lastSeen<0||now-lastSeen>3000;
  lastKind=kind;lastSeen=now;
  state="rearming";
  final ReadCardOptV2 a=api;
  worker.execute(()->{
   try{a.cardOff(kind);}catch(Exception ignored){}
   main.post(()->{
    if(current!=ticket)return;
    if(kind==IC){
     slotHeld=true;
     waitRelease(++holdId,a,0);
     schedule(450);
    }else schedule(900);
   });
  });
  if(fresh)show.run();
 }
 // Only after findICCard: keep RF live while a card is left in the slot.
 // Use a separate generation so an RF callback can't orphan the release check.
 private void waitRelease(int id,ReadCardOptV2 a,int errors){
  main.postDelayed(()->{
   if(id!=holdId)return;
   worker.execute(()->{
    int value=-1;
    try{value=a.getCardExistStatus(IC);}catch(Exception ignored){}
    final int status=value;
    main.post(()->{
     if(id!=holdId)return;
     boolean present=status==AidlConstants.CardExistStatus.CARD_PRESENT;
     if(present||(status!=AidlConstants.CardExistStatus.CARD_ABSENT&&errors<4)){
      waitRelease(id,a,present?0:errors+1);
      return;
     }
     slotHeld=false;++holdId;
     if(activeTypes!=0){
      ++ticket;activeTypes=0;
      worker.execute(()->cancel(a));
     }
     schedule(250);
    });
   });
  },300);
 }
}
