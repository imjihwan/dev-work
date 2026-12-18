package kr.ncax.front;

import android.app.AlertDialog;
import android.content.SharedPreferences;
import android.os.SystemClock;
import android.text.InputType;
import android.widget.EditText;
import java.io.*;

import java.util.*;
import java.util.concurrent.*;

import org.json.*;

// The UI owns Radio. The single worker only sees copies and never waits on BLE.
final class Remote {

 final Front app;
 final SharedPreferences prefs;
 final ExecutorService worker=Executors.newSingleThreadExecutor();
 final Runnable timer=this::tick;
 boolean stopped,active;
 int epoch,failures;
 long success;
 String state="대기 중",lastEvent="",ackId="",result="";
 Remote(Front owner){
  app=owner;
  prefs=owner.getSharedPreferences("front.diagnostics",0);
 }
 void close(){stopped=true;epoch++;drop();app.ui.removeCallbacks(timer);worker.shutdownNow();}
 void resume(){if(!active)schedule(750);}
 void schedule(long ms){
  app.ui.removeCallbacks(timer);
  if(!stopped && app.visible && prefs.contains("token"))app.ui.postDelayed(timer,ms);
 }
 void clearSession(){
  android.webkit.CookieManager.getInstance().removeAllCookies(null);
  android.webkit.WebStorage.getInstance().deleteAllData();
 }
 void cancelLogin(){
  drop();
  if(!prefs.contains("token"))clearSession();
  else schedule(30000);
 }
 void signIn(){
  epoch++;active=false;
  try{connect(true);}catch(RuntimeException ignored){cancelLogin();app.toast("로그인 화면을 열 수 없습니다");}
 }
 void disable(){
  ++epoch;drop();active=false;
  clearSession();
  success=0;failures=0;lastEvent=ackId=result="";
  app.ui.removeCallbacks(timer);
  prefs.edit().clear().apply();
  state="연동 해제";app.toast(state);
 }
 void show(){
  if(!prefs.contains("token")&&!ready){
   new AlertDialog.Builder(app).setTitle("팀 스튜디오 로그인")
    .setMessage("비공개 사이트에 접근할 수 있는 계정으로 로그인하세요. 이 기기에 로그인 세션이 유지됩니다. 공용 기기에는 전용 계정을 권장합니다.")
    .setNegativeButton("취소",null).setPositiveButton("로그인",(d,v)->signIn()).show();
  }else prompt();
 }
 void prompt(){
  AlertDialog.Builder box=new AlertDialog.Builder(app).setTitle("팀 스튜디오 · 원격 진단");
  if(prefs.contains("token")){
   box.setNeutralButton("다시 로그인",(d,v)->signIn()).setMessage((needsLogin?"다시 로그인하세요":state)+"\n\n연결 상태와 최근 블루투스 기록 최대 192건을 공유합니다. 기기에서 해제해도 서버의 마지막 기록은 관리자 화면에서 삭제할 때까지 남습니다.")
     .setPositiveButton("확인",null).setNegativeButton("이 기기에서 해제",(d,v)->disable()).show();
   return;
  }
  EditText input=new EditText(app);
  input.setHint("12자리 연결 코드");
  input.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_FLAG_CAP_CHARACTERS|InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
  box.setView(input).setMessage("디스플레이 관리에서 발급한 코드를 입력하세요. 관리자에게 연결 상태와 최근 BLE 기록을 전송하고 대기 중 검색·재연결·업데이트 확인을 허용합니다. 추출과 설치는 원격으로 실행할 수 없습니다.")
    .setOnCancelListener(d->cancelLogin()).setNegativeButton("취소",(d,v)->cancelLogin()).setPositiveButton("연동",(d,v)->{
      String code=input.getText().toString().replaceAll("[\\s-]","").toUpperCase(Locale.ROOT);
      if(!code.matches("[A-F0-9]{12}")){app.toast("12자리 코드를 확인하세요");prompt();return;}
      String token=(UUID.randomUUID().toString()+UUID.randomUUID()).replace("-","");
      prefs.edit().putString("token",token).putString("code",code).apply();
      state="기기 인증 중";app.toast(state);schedule(0);
    }).show();
 }
 // Transport is isolated from the kiosk WebView and its native bridge.
 // Android retains the sign-in session. No cookie or account token is exported.
 static final String ORIGIN="https://xbloom-team-studio-jh.plucky-clock-3869.chatgpt.site";
 static final String LOGIN=ORIGIN+"/api/front-login";
 android.webkit.WebView browser;
 android.app.Dialog dialog;
 boolean ready,needsLogin;
 android.webkit.WebMessagePort channel;
 Runnable timeout;
 void drop(){
  if(timeout!=null)app.ui.removeCallbacks(timeout);
  timeout=null;
  if(channel!=null)try{channel.close();}catch(Exception ignored){}
  channel=null;
  if(dialog!=null){dialog.setOnDismissListener(null);dialog.dismiss();dialog=null;}
  if(browser!=null){browser.stopLoading();browser.destroy();browser=null;}
  ready=false;
 }
 void connect(boolean interactive){
  drop();
  final android.webkit.WebView w=new android.webkit.WebView(app);
  browser=w;
  android.webkit.WebSettings settings=w.getSettings();
  settings.setJavaScriptEnabled(true);settings.setDomStorageEnabled(true);
  settings.setAllowFileAccess(false);settings.setAllowContentAccess(false);
  settings.setMixedContentMode(android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW);
  settings.setSaveFormData(false);
  w.setWebViewClient(new android.webkit.WebViewClient(){
   private void loginError(String reason){
    if(w!=browser||stopped)return;
    app.ui.post(()->{
     if(w!=browser||stopped)return;
     String detail=reason+"\n\n"+NetworkHints.status(app);
     if(!interactive){drop();state=detail;success=0;return;}
     drop();
     if(prefs.contains("token"))schedule(30000);
     if(!app.visible||app.isFinishing())return;
     new AlertDialog.Builder(app).setTitle("팀 스튜디오에 접속하지 못했습니다")
      .setMessage(detail).setPositiveButton("다시 시도",(d,i)->signIn())
      .setNegativeButton("Wi-Fi 설정",(d,i)->app.open(android.provider.Settings.ACTION_WIFI_SETTINGS))
      .setNeutralButton("앱 설정",(d,i)->app.action("appInfo","")).show();
    });
   }
   public void onReceivedError(android.webkit.WebView v,android.webkit.WebResourceRequest r,android.webkit.WebResourceError error){
    if(!r.isForMainFrame())return;
    int code=error.getErrorCode();
    String text=String.valueOf(error.getDescription());
    if(text.contains("ERR_INTERNET_DISCONNECTED"))loginError("인터넷 연결이 끊겼습니다.");
    else if(text.contains("ERR_NETWORK_ACCESS_DENIED")||text.contains("ERR_ACCESS_DENIED"))loginError("네트워크 접근이 거부되었습니다.");
    else if(code==ERROR_HOST_LOOKUP)loginError("로그인 서버 이름을 찾지 못했습니다 (DNS).");
    else if(code==ERROR_TIMEOUT)loginError("로그인 서버 응답 시간이 초과됐습니다.");
    else if(code==ERROR_FAILED_SSL_HANDSHAKE)loginError("보안 연결 실패 · 인증서와 기기 시간을 확인하세요.");
    else loginError("로그인 페이지 연결 실패 (WebView "+code+")");
   }
   public void onReceivedSslError(android.webkit.WebView v,android.webkit.SslErrorHandler h,android.net.http.SslError error){
    h.cancel();
    if(error.getUrl()!=null&&error.getUrl().equals(w.getUrl()))loginError("인증서 검증 실패 · 기기 날짜와 시간을 확인하세요.");
   }
   public void onReceivedHttpError(android.webkit.WebView v,android.webkit.WebResourceRequest r,android.webkit.WebResourceResponse response){
    // The private site's 401 body IS the interactive sign-in page.
    if(!r.isForMainFrame())return;
    int code=response.getStatusCode();
    if(code==401&&!interactive)needsLogin=true;
    if(code>=500||code==429)loginError("로그인 서버 응답 오류 (HTTP "+code+")");
   }
   public boolean shouldOverrideUrlLoading(android.webkit.WebView v,android.webkit.WebResourceRequest r){
    android.net.Uri uri=r.getUrl();String host=uri.getHost();
    return !"https".equals(uri.getScheme())||host==null||
      !(host.equals(android.net.Uri.parse(ORIGIN).getHost())||host.equals("chatgpt.com")||host.endsWith(".chatgpt.com")||
       host.equals("openai.com")||host.endsWith(".openai.com")||host.equals("accounts.google.com")||host.equals("login.microsoftonline.com")||host.equals("appleid.apple.com"));
   }
   public void onPageFinished(android.webkit.WebView v,String url){
    if(w!=browser)return;
    if(!LOGIN.equals(url)||!LOGIN.equals(w.getUrl())){
     if(!interactive&&url.startsWith("https://"))needsLogin=true;
     return;
    }
    w.evaluateJavascript("window.frontReady===true",value->{
     if(w!=browser||!"true".equals(value)||!LOGIN.equals(w.getUrl()))return;
     ready=true;needsLogin=false;
     if(interactive){
      dialog.setOnDismissListener(null);
      ((android.view.ViewGroup)w.getParent()).removeView(w);dialog.dismiss();dialog=null;
      if(prefs.contains("token"))schedule(0);else prompt();
     }else if(!active)schedule(0);
    });
   }
   public boolean onRenderProcessGone(android.webkit.WebView v,android.webkit.RenderProcessGoneDetail d){
    if(browser==w){drop();active=false;schedule(30000);}
    return true;
   }
  });
  if(interactive){
   dialog=new android.app.Dialog(app,android.R.style.Theme_DeviceDefault_Light_NoActionBar);
   dialog.setContentView(w);dialog.setOnDismissListener(d->cancelLogin());dialog.show();
  }
  w.loadUrl(LOGIN);
 }
 void send(int generation,long start,String last,boolean pairing,boolean continuous,String body){
  if(generation!=epoch||stopped)return;
  try{
   if(!ready||browser==null||!LOGIN.equals(browser.getUrl()))throw new IOException();
   android.webkit.WebMessagePort[] ports=browser.createWebMessageChannel();
   channel=ports[0];
   timeout=()->{
    if(channel!=ports[0])return;
    drop();finish(generation,start,last,pairing,continuous,null,true);
   };
   app.ui.postDelayed(timeout,12000);
   channel.setWebMessageCallback(new android.webkit.WebMessagePort.WebMessageCallback(){
    public void onMessage(android.webkit.WebMessagePort port,android.webkit.WebMessage message){
     if(channel!=ports[0])return;
     app.ui.removeCallbacks(timeout);timeout=null;
     channel=null;port.close();
     String data=message.getData();
     JSONObject reply=null;boolean failed=false;
     if(!"revoked".equals(data)){
      try{reply=new JSONObject(data);failed=!reply.optBoolean("ok");}
      catch(Exception e){failed=true;}
     }
     if(failed){needsLogin="login".equals(data);drop();}
     finish(generation,start,last,pairing,continuous,reply,failed);
    }
   });
   browser.postWebMessage(new android.webkit.WebMessage(body,new android.webkit.WebMessagePort[]{ports[1]}),android.net.Uri.parse(ORIGIN));
  }catch(Exception e){drop();finish(generation,start,last,pairing,continuous,null,true);}
 }
 boolean busy(){
  return !app.visible||!app.hasWindowFocus()||app.preparing||app.updates.blocked()||
    app.updates.working()||app.radio.link!=null&&!app.m.confirmed||app.radio.reacquiring!=null||
    app.updates.state.equals("installing");
 }
 JSONObject snapshot()throws JSONException{
  Radio r=app.radio;
  return new JSONObject().put("version",app.updates.current.versionName).put("api",android.os.Build.VERSION.SDK_INT)
    .put("saved",!r.saved.isEmpty()).put("confirmed",app.m.confirmed).put("busy",busy())
    .put("stage",app.m.confirmed?"ONLINE":r.scan!=null?"SCAN":r.setup!=null?r.setup.name():"IDLE")
    .put("candidates",r.names.size()).put("update",app.updates.state);
 }
 void tick(){
  if(stopped||active||!app.visible||!prefs.contains("token"))return;
  if(dialog!=null)return;
  if(!ready){
   if(app.m.locked()||app.preparing){schedule(15000);return;}
   try{connect(false);}catch(RuntimeException ignored){}
   failures=Math.min(failures+1,5);state="서버 연결 대기 · 자동 재시도";
   schedule(Math.min(120000,5000L<<failures));return;
  }
  final int generation=epoch;
  final long start=SystemClock.elapsedRealtime();
  final String token=prefs.getString("token",""),code=prefs.getString("code","");
  try{
   final boolean continuous=success!=0&&start-success<40000&&failures==0;
   JSONObject body=new JSONObject().put("token",token).put("continuous",continuous);
   String last=Objects.toString(app.radio.events.peekLast(),"");
   ArrayList<String> events=null;
   if(!code.isEmpty())body.put("code",code);
   else{
    body.put("panel",snapshot());
    if(!ackId.isEmpty())body.put("ack",new JSONObject().put("id",ackId).put("result",result));
    if(!last.equals(lastEvent)||!continuous)events=new ArrayList<>(app.radio.events);
   }
   final ArrayList<String> copy=events;
   active=true;
   worker.execute(()->{
    try{
     if(copy!=null)body.getJSONObject("panel").put("events",new JSONArray(copy));
     String data=body.toString();
     app.ui.post(()->send(generation,start,last,!code.isEmpty(),continuous,data));
    }catch(Exception e){app.ui.post(()->finish(generation,start,last,false,false,null,true));}
   });
  }catch(Exception e){active=false;schedule(30000);}
 }
 void finish(int generation,long start,String last,boolean pairing,boolean continuous,JSONObject reply,boolean failed){
  if(stopped||generation!=epoch)return;
  active=false;
  if(failed){
   state="서버 연결 대기 · 자동 재시도";
   failures=Math.min(failures+1,5);
   schedule(Math.min(120000,5000L<<failures));return;
  }
  if(reply==null){
   boolean pending=prefs.contains("code");
   drop();clearSession();
   prefs.edit().clear().apply();success=0;lastEvent=ackId=result="";
   state=pending?"코드가 만료되었거나 올바르지 않습니다":"관리자가 연동을 해제했습니다";
   if(app.visible)app.toast(state);return;
  }
  state="연동됨 · 마지막 전송 "+new java.text.SimpleDateFormat("HH:mm:ss",Locale.KOREA).format(new Date());
  failures=0;
  if(pairing){
   prefs.edit().remove("code").apply();
   if(app.visible)app.toast("팀 스튜디오에 연결했습니다");
   schedule(0);return;
  }
  success=SystemClock.elapsedRealtime();lastEvent=last;
  JSONObject task=reply.optJSONObject("task");
  if(task==null){ackId=result="";schedule(15000);return;}
  String id=task.optString("id","");
  if(!id.matches("[0-9a-f-]{36}")){schedule(15000);return;}
  if(!id.equals(ackId)){
   ackId=id;
   long elapsed=success-start;
   if(!continuous||elapsed>=Math.min(8000,task.optLong("ttl",0)))result="만료 · 실행 안 함";
   else try{result=perform(task.optString("op",""));}catch(RuntimeException ignored){result="실행 실패";}
  }
  schedule(750);
 }
 String perform(String op){
  if("status".equals(op))return "상태 갱신";
  if(busy())return "사용 중 · 실행 안 함";
  Radio r=app.radio;
  switch(op){
   case "scan":
    if(!r.saved.isEmpty()||app.m.confirmed)return "등록된 머신 유지";
    r.search();return r.scan==null?"검색 불가":"검색 시작 · 다음 상태에서 결과 확인";
   case "reconnect":
    if(r.saved.isEmpty())return "등록된 머신 없음";
    if(app.m.confirmed)return "이미 연결됨";
    if(!r.allowed())return "블루투스 사용 불가";
    r.retry=0;return "등록 머신 재연결 요청";
   case "update":
    if(app.updates.state.equals("ready"))return "설치 대기 중";
    app.updates.act("updateCheck");return "업데이트 확인 요청";
   default:return "허용되지 않은 요청";
  }
 }
}
