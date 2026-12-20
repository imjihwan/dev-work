package kr.ncax.front;

import android.app.*;
import android.app.admin.*;
import android.content.*;
import android.os.*;
import android.security.keystore.*;
import android.util.Base64;
import java.security.*;
import java.util.Arrays;
import java.util.concurrent.*;
import javax.crypto.*;

// Permission and session decisions live on the Android side. The WebView
// never receives a PIN, verifier, or a credential it can replay to unlock.
public final class AdminLock {
 public static final class Receiver extends DeviceAdminReceiver {}
 private static final String KEY="CoffeeDesk.Admin.v1";
 private static final int TIMEOUT=10000; // ceiling while Android opens a requested activity
 final Front app;
 private final SharedPreferences prefs;
 private final DevicePolicyManager dpm;
 private final ActivityManager am;
 private final ComponentName receiver;
 private final ExecutorService worker=Executors.newSingleThreadExecutor();
 private final Runnable expired=()->leave();
 private long until;
 private boolean owner,enabled;
 private Dialog confirm;
 private boolean external;
 private int epoch;
 private boolean starting;
 private Runnable afterPin;
 PinPad pad;

 AdminLock(Front app){
  this.app=app;
  prefs=app.getSharedPreferences("admin-lock",Context.MODE_PRIVATE);
  dpm=app.getSystemService(DevicePolicyManager.class);
  am=app.getSystemService(ActivityManager.class);
  receiver=new ComponentName(app,Receiver.class);
  enabled=prefs.getBoolean("kiosk",false);
 }
 boolean hasPin(){return prefs.contains("verifier");}
 boolean allowed(){return app.visible&&until>SystemClock.elapsedRealtime();}
 boolean enabled(){return owner&&enabled;}
 boolean canOpenSystem(){return app.visible&&(!enabled()||allowed());}
 boolean owner(){return owner;}
 boolean locked(){return am.getLockTaskModeState()==ActivityManager.LOCK_TASK_MODE_LOCKED;}
 void resume(){
  owner=dpm!=null&&dpm.isDeviceOwnerApp(app.getPackageName());
  if(!allowed())enterKiosk();
 }
 private void enterKiosk(){
  if(!owner||!enabled||!hasPin()||!app.visible||!app.loaded||starting||locked())return;
  if(app.getSystemService(KeyguardManager.class).isKeyguardLocked())return;
  try{
   dpm.setLockTaskPackages(receiver,new String[]{app.getPackageName()});
   if(Build.VERSION.SDK_INT>=28)dpm.setLockTaskFeatures(receiver,DevicePolicyManager.LOCK_TASK_FEATURE_NONE);
   if(!dpm.isLockTaskPermitted(app.getPackageName()))throw new IllegalStateException();
   starting=true;app.startLockTask();
   app.ui.postDelayed(()->{
    starting=false;
    if(app.visible&&enabled&&!allowed()&&!locked())app.toast("키오스크를 시작할 수 없습니다. 관리 설정을 확인하세요.");
    if(app.visible)app.push(true);
   },750);
  }catch(RuntimeException e){starting=false;app.toast("키오스크 권한을 확인해 주세요.");}
 }
 // Each request authorizes one operation. Opening the coffee menu never
 // suspends lock task, and changing a PIN never opens a system session.
 void authorize(Runnable success){
  if(!app.visible)return;
  if(!enabled()){success.run();return;}
  ask(false,true,success);
 }
 void configure(){
  if(!enabled()||!hasPin())return;
  ask(true,false,()->{app.push(true);app.toast("키오스크 PIN을 변경했습니다.");});
 }
 private void ask(boolean change,boolean exit,Runnable success){
  if(!app.visible||pad!=null||allowed())return;
  external=exit;afterPin=success;
  pad=new PinPad(this,change);
  pad.show();
 }
 void dismissed(PinPad source){if(pad==source){pad=null;afterPin=null;}}
 void accept(PinPad source){
  if(!app.visible||pad!=source){source.dismiss();return;}
  Runnable success=afterPin;
  boolean exit=external;
  source.dismiss();pad=null;afterPin=null;
  if(success==null)return;
  if(!exit){success.run();return;}
  until=SystemClock.elapsedRealtime()+TIMEOUT;
  app.ui.postDelayed(expired,TIMEOUT);
  afterDismiss(++epoch,success);
 }
 private void afterDismiss(int token,Runnable success){
  app.ui.postDelayed(()->{
   if(token!=epoch)return;
   if(!allowed()){leave();return;}
   if(!app.hasWindowFocus()){afterDismiss(token,success);return;}
   try{
    if(locked()){
     if(!owner||!enabled)throw new IllegalStateException();
     app.stopLockTask();
    }
    success.run();
   }catch(RuntimeException e){app.toast("Android 화면을 열 수 없습니다.");leave();}
  },80);
 }
 void leave(){
  epoch++;until=0;app.ui.removeCallbacks(expired);
  if(pad!=null){pad.dismiss();pad=null;}
  if(confirm!=null){confirm.dismiss();confirm=null;}
  afterPin=null;
  if(app.visible)enterKiosk();
 }
 void close(){leave();worker.shutdownNow();}
 void toggle(){
  if(!app.visible||!owner||pad!=null)return;
  if(!enabled&&!app.isHome()){app.toast("먼저 기본 런처로 설정해 주세요.");return;}
  boolean turnOn=!enabled;
  confirm=new AlertDialog.Builder(app).setTitle(turnOn?"키오스크를 켤까요?":"키오스크를 끌까요?")
   .setMessage(turnOn?"홈, 최근 앱과 알림창을 제한합니다. 관리 설정에서 키오스크 PIN을 입력하면 해제할 수 있어요.":
     "홈, 최근 앱과 알림창을 다시 사용할 수 있습니다. Android 설정도 바로 열립니다.")
   .setNegativeButton("취소",null).setPositiveButton("계속",(dialog,which)->ask(false,false,()->{
    if(!app.visible||!owner||!hasPin())return;
    if(!turnOn){
     try{
      if(locked())app.stopLockTask();
      dpm.setLockTaskPackages(receiver,new String[0]);
     }catch(RuntimeException e){app.toast("키오스크를 해제할 수 없습니다.");resume();return;}
    }
    prefs.edit().putBoolean("kiosk",turnOn).apply();
    enabled=turnOn;
    if(turnOn){
     app.web.evaluateJavascript("if(!s.phase)go('home')",null);
     enterKiosk();
    }
    app.push(true);
   })).show();
 }
 // A non-exportable, per-installation key keeps the PIN out of preferences.
 private byte[] sign(byte[] pin,boolean create)throws GeneralSecurityException,java.io.IOException{
  KeyStore store=KeyStore.getInstance("AndroidKeyStore");store.load(null);
  if(!store.containsAlias(KEY)&&create){
   KeyGenerator generator=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_HMAC_SHA256,"AndroidKeyStore");
   generator.init(new KeyGenParameterSpec.Builder(KEY,KeyProperties.PURPOSE_SIGN)
    .setDigests(KeyProperties.DIGEST_SHA256).build());
   generator.generateKey();
  }
  Mac mac=Mac.getInstance("HmacSHA256");mac.init(store.getKey(KEY,null));return mac.doFinal(pin);
 }
 int seconds(){
  long delay=prefs.getLong("until",0)-System.currentTimeMillis();
  return (int)Math.max(0,Math.min(300,(delay+999)/1000));
 }
 void verify(PinPad source,byte[] pin,boolean set){
  worker.execute(()->{
   try{
    if(pin.length!=4||seconds()>0)throw new IllegalStateException();
    for(byte b:pin)if(b<'0'||b>'9')throw new IllegalArgumentException();
    byte[] tag=sign(pin,set);
    boolean ok=set||MessageDigest.isEqual(tag,Base64.decode(prefs.getString("verifier",""),Base64.NO_WRAP));
    if(!ok){
     int fails=Math.min(25,prefs.getInt("fails",0)+1);
     long delay=fails<5?0:Math.min(300000,30000L<<((fails-5)/5));
     prefs.edit().putInt("fails",fails).putLong("until",System.currentTimeMillis()+delay).commit();
    }
    app.ui.post(()->{
     if(pad!=source||!source.isShowing()||!app.visible)return;
     if(ok){
      SharedPreferences.Editor edit=prefs.edit().remove("fails").remove("until");
      if(set)edit.putString("verifier",Base64.encodeToString(tag,Base64.NO_WRAP));
      if(!edit.commit()){source.result(false,true);return;}
     }
     source.result(ok,false);
    });
   }catch(Exception e){
    app.ui.post(()->{if(pad==source&&source.isShowing())source.result(false,true);});
   }finally{Arrays.fill(pin,(byte)0);}
  });
 }
}
