package kr.ncax.front;

import android.app.Activity;
import android.content.*;
import android.content.pm.*;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import java.io.*;
import java.util.*;
import java.util.concurrent.*;
import org.json.*;

final class Updates {
 static final int PERMISSION=81, INSTALL=82;
 final Front app;
 final ExecutorService worker=Executors.newSingleThreadExecutor();
 final PackageInfo current;
 final File apk;
 final int flags=Build.VERSION.SDK_INT>=28?PackageManager.GET_SIGNING_CERTIFICATES:PackageManager.GET_SIGNATURES;
 volatile int epoch;
 FrontRelease next;
 String state="idle",message="";
 int progress;
 Updates(Front app){
  this.app=app;
  try{current=app.getPackageManager().getPackageInfo(app.getPackageName(),flags);}
  catch(PackageManager.NameNotFoundException e){throw new IllegalStateException(e);}
  apk=UpdateFile.file(app);
  // A completed update must not leave an installable copy in the cache.
  apk.delete();
 }
 boolean working(){return state.equals("checking")||state.equals("downloading")||state.equals("verifying");}
 boolean blocked(){return app.m.phase!=Studio.IDLE||app.m.locked()||Studio.occupied(app.m.state)||
    app.radio.registering()||app.radio.scan!=null||app.pending!=null;}
 JSONObject snapshot()throws JSONException{
  JSONObject o=new JSONObject().put("current",current.versionName).put("state",state).put("message",message)
    .put("percent",progress).put("blocked",blocked()).put("clock",clockError&&state.equals("error"));
  if(next!=null)o.put("latest",next.version).put("notes",next.notes).put("size",next.size);
  return o;
 }
 void show(String phase,String msg){
  if(!phase.equals("error"))clockError=false;
  state=phase;message=msg;
  if(app.visible)app.push(false);
 }
 // Silent metadata only. The BLE loop never waits for this job and a
 // manual action supersedes its result. No download or installer on timers.
 final Runnable timer=this::automatic;
 final android.net.ConnectivityManager.NetworkCallback changes=new android.net.ConnectivityManager.NetworkCallback(){
  public void onAvailable(android.net.Network n){
   app.ui.post(()->{if(!closed && retryNeeded)schedule(3500);});
  }
 };
 boolean listening,closed,inFlight,clockError,retryNeeded=true;
 long nextCheck;
 int failures;
 void schedule(long delay){
  app.ui.removeCallbacks(timer);
  if(!closed&&app.visible)app.ui.postDelayed(timer,Math.max(0,delay));
 }
 void resume(){
  if(!listening)try{
   app.getSystemService(android.net.ConnectivityManager.class).registerDefaultNetworkCallback(changes);
   listening=true;
  }catch(RuntimeException ignored){} // Not required for periodic checks.
  long left=nextCheck-android.os.SystemClock.elapsedRealtime();
  schedule(retryNeeded?4500:Math.max(4500,left));
 }
 void automatic(){
  if(closed||!app.visible)return;
  if(inFlight||blocked()||working()||app.preparing||!app.hasWindowFocus()||
     state.equals("installing")||state.equals("ready")||state.equals("available")){
   schedule(30000);return;
  }
  final int at=epoch;
  inFlight=true;
  worker.execute(()->{
   try{
    FrontRelease result=FrontRelease.check();
    app.ui.post(()->{
     inFlight=false;
     if(closed)return;
     if(at!=epoch)return;
     if(blocked()||app.preparing||!app.visible||!app.hasWindowFocus()){schedule(30000);return;}
     received(result);
    });
   }catch(Exception e){
    app.ui.post(()->{
     inFlight=false;
     if(closed)return;
     if(at!=epoch)return;
     retryLater();
    });
   }
  });
 }
 void received(FrontRelease release){
  next=FrontRelease.number(release.version)>FrontRelease.number(current.versionName)?release:null;
  retryNeeded=false;failures=0;
  nextCheck=android.os.SystemClock.elapsedRealtime()+6*3600000L;
  schedule(6*3600000L);
  if(next!=null)show("available","새 버전을 사용할 수 있어요.");
  else show("current","최신 버전을 사용 중입니다.");
 }
 void retryLater(){
  retryNeeded=true;
  schedule(Math.min(900000L,30000L<<Math.min(5,failures++)));
 }
 void close(){
  closed=true;epoch++;app.ui.removeCallbacks(timer);
  if(listening)try{app.getSystemService(android.net.ConnectivityManager.class).unregisterNetworkCallback(changes);}catch(RuntimeException ignored){}
  worker.shutdownNow();
 }
 void cancel(){
  if(!working())return;
  epoch++;next=null;show("idle","");schedule(60000);
 }
 long checkFeedbackUntil;
 void post(int token,Runnable action){
  app.ui.post(()->{
   if(epoch!=token)return;
   // Keep the checking indication perceptible even for immediate DNS failures.
   long ms=checkFeedbackUntil-android.os.SystemClock.elapsedRealtime();
   if(state.equals("checking")&&ms>0)app.ui.postDelayed(()->{if(epoch==token)action.run();},ms);
   else action.run();
  });
 }
 void fail(int token,Exception e){
  String why=e instanceof FrontRelease.Invalid?e.getMessage():e instanceof JSONException?
    "버전 목록을 읽을 수 없습니다.":NetworkHints.message(e);
  post(token,()->{
   clockError=NetworkHints.clockError(e);
   boolean check=state.equals("checking");
   if(check)retryLater();
   next=null;show("error",why+(clockError?" 기기 시각 "+java.time.ZonedDateTime.now().format(java.time.format.DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm z")):
     check&&e instanceof IOException&&!(e instanceof FrontRelease.Invalid)?" "+NetworkHints.status(app):""));
  });
 }
 void act(String op){
  if(op.equals("updateCancel")){cancel();return;}
  if(blocked()||working()||!app.visible||!app.hasWindowFocus()||state.equals("installing"))return;
  if(op.equals("updateWifi")){app.open(Settings.ACTION_WIFI_SETTINGS);return;}
  if(op.equals("updateCheck")){
   checkFeedbackUntil=android.os.SystemClock.elapsedRealtime()+650;
   int token=++epoch;next=null;progress=0;show("checking","새 버전을 확인하고 있어요.");
   worker.execute(()->{
    try{
     FrontRelease result=FrontRelease.check();
     post(token,()->{
      received(result);
     });
    }catch(Exception e){fail(token,e);}
   });
  }else if(op.equals("updateDownload")&&state.equals("available")&&next!=null){
   prepare(true);
  }else if(op.equals("updateInstall")&&state.equals("ready")&&next!=null){
   if(!app.getPackageManager().canRequestPackageInstalls()){
    show("ready","‘이 출처 허용’을 켜고 돌아와 설치를 눌러 주세요.");
    app.startActivityForResult(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,Uri.parse("package:"+app.getPackageName())),PERMISSION);
   }else prepare(false);
  }
 }
 void prepare(boolean download){
  int foreground=app.foregroundEpoch;
  int token=++epoch;FrontRelease release=next;progress=0;
  show(download?"downloading":"verifying",download?"설치 파일을 받고 있어요.":"설치 파일을 다시 확인하고 있어요.");
  worker.execute(()->{
   try{
    if(download){
     release.download(apk,value->{
      if(token!=epoch)throw new InterruptedIOException();
      if(value%2==0)post(token,()->progress=value);
     });
     post(token,()->show("verifying","앱 서명을 확인하고 있어요."));
    }else try(InputStream in=new FileInputStream(apk)){release.copy(in,null,p->{});}
    if(token!=epoch)return;
    PackageInfo candidate=app.getPackageManager().getPackageArchiveInfo(apk.getPath(),flags);
    verify(candidate,release);
    post(token,()->{
     show("ready","파일과 앱 서명을 확인했습니다.");
     // Never open the installer from a completed download, permission change,
     // stale operation, or background activity.
     if(!download&&app.foregroundEpoch==foreground&&app.admin.canOpenSystem()&&app.hasWindowFocus()&&!blocked())install();
    });
   }catch(Exception e){apk.delete();fail(token,e);}
  });
 }
 static Signature[] signers(PackageInfo p){
  if(Build.VERSION.SDK_INT<28)return p.signatures;
  return p.signingInfo==null?null:p.signingInfo.getApkContentsSigners();
 }
 static long code(PackageInfo p){return Build.VERSION.SDK_INT>=28?p.getLongVersionCode():p.versionCode;}
 void verify(PackageInfo p,FrontRelease release)throws FrontRelease.Invalid{
  if(p==null||!current.packageName.equals(p.packageName)||!release.version.equals(p.versionName)||
     code(p)<=code(current)||p.applicationInfo==null||p.applicationInfo.minSdkVersion>Build.VERSION.SDK_INT)
    throw new FrontRelease.Invalid("이 기기에 맞는 새 버전이 아닙니다.");
  Signature[] installed=signers(current),incoming=signers(p);
  if(installed==null||installed.length==0||!Arrays.equals(installed,incoming))
    throw new FrontRelease.Invalid("앱 서명이 달라 설치를 중단했습니다.");
 }
 void install(){
  try{
   if(!app.getPackageManager().canRequestPackageInstalls()){show("ready","설치 권한을 확인하세요.");return;}
   Intent i=new Intent(Intent.ACTION_INSTALL_PACKAGE,UpdateFile.URI);
   i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
   i.putExtra(Intent.EXTRA_RETURN_RESULT,true);
   show("installing","Android 설치 화면에서 업데이트를 승인하세요.");
   app.startActivityForResult(i,INSTALL);
  }catch(RuntimeException e){show("ready","Android 설치 화면을 열 수 없습니다.");}
 }
 void result(int request,int result){
  if(request==PERMISSION&&next!=null)show("ready",app.getPackageManager().canRequestPackageInstalls()?
    "설치 권한이 허용됐습니다. 업데이트 설치를 눌러 주세요.":"설치하려면 이 앱의 설치 권한을 허용하세요.");
  if(request==INSTALL&&next!=null){
   app.revokeUriPermission(UpdateFile.URI,Intent.FLAG_GRANT_READ_URI_PERMISSION);
   if(result==Activity.RESULT_OK)show("current","설치가 완료됐습니다. 앱을 다시 열어 주세요.");
   else show("ready","설치가 완료되지 않았습니다. 다시 시도할 수 있어요.");
  }
 }
}
