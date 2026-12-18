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
  if(!prefs.getBoolean("legacySessionRemoved",false))try{
   // Only the legacy login used cookies in this app's private WebView profile.
   android.webkit.CookieManager.getInstance().removeAllCookies(done->{
    android.webkit.CookieManager.getInstance().flush();
    prefs.edit().putBoolean("legacySessionRemoved",true).apply();
   });
  }catch(RuntimeException ignored){/* A missing WebView must not prevent launch. */}
 }
 void close(){stopped=true;epoch++;worker.shutdownNow();app.ui.removeCallbacks(timer);}
 void resume(){if(!active)schedule(750);}
 void schedule(long ms){
  app.ui.removeCallbacks(timer);
  if(!stopped && app.visible && prefs.contains("token"))app.ui.postDelayed(timer,ms);
 }
 void disable(){
  ++epoch;active=false;success=0;failures=0;lastEvent=ackId=result="";
  app.ui.removeCallbacks(timer);
  prefs.edit().remove("token").remove("code").apply();
  state="연동 해제";app.toast(state);
 }
 void show(){
  if(!prefs.contains("token")){prompt();return;}
  boolean pending=prefs.contains("code");
  new AlertDialog.Builder(app).setTitle(pending?"연결 코드 확인 중":"팀 스튜디오 · 원격 진단")
    .setMessage(state+"\n\n연결 상태와 최근 블루투스 기록 최대 192건을 공유합니다. 이 기기에서 해제해도 서버의 기록은 관리자가 삭제할 때까지 남습니다.")
    .setPositiveButton("닫기",null)
    .setNeutralButton("지금 확인",(d,v)->{if(!active)schedule(0);})
    .setNegativeButton(pending?"연동 취소":"이 기기에서 해제",(d,v)->disable()).show();
 }
 void prompt(){
  EditText input=new EditText(app);
  input.setHint("12자리 연결 코드");
  input.setSingleLine(true);
  input.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_FLAG_CAP_CHARACTERS|InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
  input.setImportantForAutofill(android.view.View.IMPORTANT_FOR_AUTOFILL_NO);
  input.setImeOptions(android.view.inputmethod.EditorInfo.IME_ACTION_DONE | android.view.inputmethod.EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING);
  input.setFilters(new android.text.InputFilter[]{new android.text.InputFilter.AllCaps(),new android.text.InputFilter.LengthFilter(32)});
  AlertDialog box=new AlertDialog.Builder(app).setTitle("팀 스튜디오 연결")
    .setView(input).setMessage("휴대폰에서 팀 스튜디오의 ‘디스플레이 관리’를 열고 발급한 코드를 5분 안에 입력하세요.\n\n관리자와 기기 상태 및 최근 BLE 기록을 공유하고 대기 중 검색·재연결·업데이트 확인을 허용합니다. 추출과 설치는 원격으로 실행할 수 없습니다.")
    .setNegativeButton("취소",null).setPositiveButton("연동",null).create();
  box.show();
  android.widget.Button submit=box.getButton(AlertDialog.BUTTON_POSITIVE);
  submit.setOnClickListener(v->{
   String code=input.getText().toString().replaceAll("[\\s-]","").toUpperCase(Locale.ROOT);
   if(!code.matches("[A-F0-9]{12}")){input.setError("숫자와 A~F로 된 12자리를 확인하세요");return;}
   submit.setEnabled(false);box.dismiss();
   String token=(UUID.randomUUID().toString()+UUID.randomUUID()).replace("-","");
   ++epoch;success=0;failures=0;active=false;lastEvent=ackId=result="";
   prefs.edit().putString("token",token).putString("code",code).apply();
   state="연결 코드 확인 중";app.toast(state);schedule(0);
  });
  input.setOnEditorActionListener((v,id,e)->{
   if(id!=android.view.inputmethod.EditorInfo.IME_ACTION_DONE)return false;
   submit.performClick();return true;
  });
 }
 // No web sign-in, user cookies or site-wide credentials. Only the device key
 // and (during enrollment) the owner's short-lived code leave the panel.
 static final String ENDPOINT="https://coffeedesk-front-sync.plucky-clock-3869.chatgpt.site/v1/sync";
 static JSONObject exchange(String body)throws Exception{
  byte[] payload=body.getBytes(java.nio.charset.StandardCharsets.UTF_8);
  if(payload.length>65536)throw new IOException("oversize");
  javax.net.ssl.HttpsURLConnection c=(javax.net.ssl.HttpsURLConnection)new java.net.URL(ENDPOINT).openConnection();
  try{
   c.setInstanceFollowRedirects(false);c.setUseCaches(false);
   c.setConnectTimeout(7000);c.setReadTimeout(13000);
   c.setRequestMethod("POST");c.setDoOutput(true);
   c.setRequestProperty("Content-Type","application/json");
   c.setRequestProperty("Accept","application/json");
   c.setFixedLengthStreamingMode(payload.length);
   try(OutputStream out=c.getOutputStream()){out.write(payload);}
   int status=c.getResponseCode();
   if((status!=200&&status!=401)||c.getContentType()==null||
      !c.getContentType().startsWith("application/json"))throw new IOException("relay unavailable");
   ByteArrayOutputStream buf=new ByteArrayOutputStream();
   try(InputStream in=status==401?c.getErrorStream():c.getInputStream()){
    if(in==null)throw new IOException("missing response");
    byte[] bytes=new byte[512];int n;
    while((n=in.read(bytes))!=-1){
     if(buf.size()+n>2048)throw new IOException("oversize reply");
     buf.write(bytes,0,n);
    }
   }
   JSONObject reply=new JSONObject(buf.toString("UTF-8"));
   if(status==401&&reply.optBoolean("revoked"))return null;
   if(status!=200||!reply.optBoolean("ok"))throw new IOException("sync failed");
   return reply;
  }finally{c.disconnect();}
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
     JSONObject response=exchange(body.toString());
     app.ui.post(()->finish(generation,start,last,!code.isEmpty(),continuous,response,false));
    }catch(Exception e){app.ui.post(()->finish(generation,start,last,false,false,null,true));}
   });
  }catch(Exception e){active=false;schedule(30000);}
 }
 void finish(int generation,long start,String last,boolean pairing,boolean continuous,JSONObject reply,boolean failed){
  if(stopped||generation!=epoch)return;
  active=false;
  if(failed){
   state="서버 연결 대기 · 자동 재시도";
   if(prefs.contains("code")&&failures==0&&app.visible)app.toast("연결 대기 중 · 인터넷이 연결되면 다시 시도합니다");
   failures=Math.min(failures+1,5);
   schedule(Math.min(120000,5000L<<failures));return;
  }
  if(reply==null){
   boolean pending=prefs.contains("code");
   epoch++;failures=0;
   prefs.edit().remove("token").remove("code").apply();success=0;lastEvent=ackId=result="";
   state=pending?"코드가 만료되었거나 올바르지 않습니다":"관리자가 연동을 해제했습니다";
   if(app.visible){
    app.toast(state);
    if(pending&&app.hasWindowFocus()&&!busy())prompt();
   }
   return;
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
