package kr.ncax.front;
import android.app.*;
import android.app.role.RoleManager;
import android.content.*;
import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.media.SoundPool;
import android.os.*;
import android.provider.Settings;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import android.annotation.SuppressLint;
import java.util.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import org.json.*;

@SuppressLint("SetJavaScriptEnabled")
public final class Front extends Activity {
 WebView web;
 final Handler ui=new Handler(Looper.getMainLooper());
 Radio radio;Studio m;
 Updates updates;
 DisplaySchedule schedule;
 AdminLock admin;
 Remote remote;
 CardReader cards;
 SoundPool voice;
 int voiceClip,voiceStream;
 boolean voiceReady;
 boolean visible,loaded;
 String receipt="", commandNotice="";
 volatile int foregroundEpoch;
 JSONArray menu,pending;
 String last="",recent="";
 int selected=-1,recorded=-1;

 String[] permissions(){
  return Build.VERSION.SDK_INT>=31?new String[]{"android.permission.BLUETOOTH_SCAN","android.permission.BLUETOOTH_CONNECT"}:
    new String[]{"android.permission.ACCESS_FINE_LOCATION"};
 }
 static String read(InputStream raw,int limit)throws IOException{
  try(InputStream in=raw;ByteArrayOutputStream out=new ByteArrayOutputStream()){
   byte[] b=new byte[8192];int n;
   while((n=in.read(b))>=0){if(out.size()+n>limit)throw new IOException();out.write(b,0,n);}
   return new String(out.toByteArray(),StandardCharsets.UTF_8).replaceFirst("^\ufeff","");
  }
 }
 static int integer(Object o)throws JSONException{
  if(!(o instanceof Number)||!Double.isFinite(((Number)o).doubleValue())||((Number)o).doubleValue()!=((Number)o).intValue())throw new JSONException("number");
  return ((Number)o).intValue();
 }
 static Studio.Recipe parse(JSONObject item)throws JSONException{
  Studio.Recipe r=new Studio.Recipe();
  r.dose=integer(item.get("d"));r.grind=integer(item.get("g"));r.rpm=integer(item.get("r"));
  if(item.has("c"))r.cup=integer(item.get("c"));
  if(item.has("b")){
   JSONArray b=item.getJSONArray("b");if(b.length()!=2)throw new JSONException("b");
   r.bypass=integer(b.get(0));r.temp=integer(b.get(1));
  }
  if(item.has("w")){
   JSONArray w=item.getJSONArray("w");
   if(w.length()!=2||!(w.get(0) instanceof Number)||!(w.get(1) instanceof Number))throw new JSONException("w");
   r.max=(float)w.getDouble(0);r.min=(float)w.getDouble(1);
  }
  JSONArray p=item.getJSONArray("p");if(p.length()>9)throw new JSONException("p");
  r.pours=new int[p.length()][5];
  for(int i=0;i<p.length();i++){
   JSONArray a=p.getJSONArray(i);if(a.length()!=5)throw new JSONException("p");
   for(int j=0;j<5;j++)r.pours[i][j]=integer(a.get(j));
  }
  if(!r.valid())throw new JSONException("recipe");return r;
 }
 static JSONArray validate(String json)throws JSONException{
  JSONArray a=new JSONArray(json);Set<String> names=new HashSet<>();
  if(a.length()==0||a.length()>100)throw new JSONException("count");
  for(int i=0;i<a.length();i++){
   JSONObject o=a.getJSONObject(i);parse(o);
   int mask=integer(o.get("m")),ice=o.has("ice")?integer(o.get("ice")):0;
   String n=o.getString("n");
   if(!(o.get("n") instanceof String)||n.trim().isEmpty()||n.length()>80||!names.add(n)||mask<1||mask>7||ice<0||ice>300)throw new JSONException("format");
  }
  return a;
 }
 @Override protected void onNewIntent(Intent i){
  super.onNewIntent(i);
  admin.leave();
  if(radio.registering())radio.cancelRegistration();
  if(loaded&&m.phase==Studio.CHECK)web.evaluateJavascript("window.checkStandby&&window.checkStandby()",null);
  else if(loaded&&!m.locked())web.evaluateJavascript("if(typeof go==='function')go('home')",null);
 }
 void immersive(){
  getWindow().getDecorView().setSystemUiVisibility(5894);
 }
 public void onWindowFocusChanged(boolean yes){super.onWindowFocusChanged(yes);if(yes){immersive();if(visible&&admin!=null)admin.resume();}}
 boolean aclListening;
 final BroadcastReceiver aclReceiver=new BroadcastReceiver(){
  @Override public void onReceive(Context context,Intent intent){
   String action=intent.getAction();
   if(android.bluetooth.BluetoothAdapter.ACTION_STATE_CHANGED.equals(action)){
    int state=intent.getIntExtra(android.bluetooth.BluetoothAdapter.EXTRA_STATE,-1);
    if(state==android.bluetooth.BluetoothAdapter.STATE_TURNING_OFF||
       state==android.bluetooth.BluetoothAdapter.STATE_OFF)radio.adapterStopped();
    return;
   }
   boolean connected=android.bluetooth.BluetoothDevice.ACTION_ACL_CONNECTED.equals(action);
   if(!connected&&!android.bluetooth.BluetoothDevice.ACTION_ACL_DISCONNECTED.equals(action))return;
   if(Build.VERSION.SDK_INT<33||intent.getIntExtra(android.bluetooth.BluetoothDevice.EXTRA_TRANSPORT,-1)
      !=android.bluetooth.BluetoothDevice.TRANSPORT_LE)return;
   android.bluetooth.BluetoothDevice device=intent.getParcelableExtra(
     android.bluetooth.BluetoothDevice.EXTRA_DEVICE,android.bluetooth.BluetoothDevice.class);
   if(device!=null)radio.onAcl(device.getAddress(),connected);
  }
 };
 public void onCreate(Bundle b){
  super.onCreate(b);
  radio=new Radio(this);m=radio.machine;radio.statusChanged=this::refreshSoon;
  if(Build.VERSION.SDK_INT>=33){
   IntentFilter acl=new IntentFilter(android.bluetooth.BluetoothDevice.ACTION_ACL_CONNECTED);
   acl.addAction(android.bluetooth.BluetoothDevice.ACTION_ACL_DISCONNECTED);
   acl.addAction(android.bluetooth.BluetoothAdapter.ACTION_STATE_CHANGED);
   try{registerReceiver(aclReceiver,acl,Context.RECEIVER_EXPORTED);aclListening=true;}
   catch(RuntimeException e){radio.trace("ACL listener unavailable");}
  }
  admin=new AdminLock(this);
  schedule=new DisplaySchedule(this);
  updates=new Updates(this);
  remote=new Remote(this);
  radio.trace("APP version="+updates.current.versionName+" api="+Build.VERSION.SDK_INT);
  cards=new CardReader(this,this::cardSeen);
  loadVoice();
  try{
   String defaults=read(getAssets().open("menu.json"),262144);
   try{menu=validate(radio.prefs.getString("menu",defaults));}catch(Exception e){menu=validate(defaults);}
   recent=radio.prefs.getString("recent","");
  }catch(Exception e){menu=null;}
  stage=new FrameLayout(this);stage.setBackgroundColor(0xff0b0e12);setContentView(stage);
  openScreen();
 }
 void openScreen(){
  if(web!=null||isFinishing()||isDestroyed())return;
  try{
   if(menu==null)throw new IllegalStateException("menu");
   web=new WebView(this);web.setBackgroundColor(0xff0b0e12);
   stage.addView(web,0,new FrameLayout.LayoutParams(-1,-1));
   WebSettings w=web.getSettings();w.setJavaScriptEnabled(true);w.setAllowFileAccess(false);w.setAllowContentAccess(false);
   w.setBlockNetworkLoads(true);w.setSupportMultipleWindows(false);
   web.setWebViewClient(new WebViewClient(){
    public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return true;}
    public boolean shouldOverrideUrlLoading(WebView v,String url){return true;}
    public void onPageFinished(WebView v,String u){
     if(v!=web||loaded)return;
     ui.removeCallbacks(overdue);loaded=true;screenReadyAt=SystemClock.elapsedRealtime();
     admin.resume();push(true);
     // Uncover only after the page has drawn the current brew and its own Stop.
     v.evaluateJavascript("1",done->{if(v==web&&loaded)hideRescue();});
    }
    public boolean onRenderProcessGone(WebView v,RenderProcessGoneDetail d){if(v==web)screenLost();return true;}
   });
   // A frozen page hides Stop just like a dead one. Ending it leads to the same recovery.
   if(Build.VERSION.SDK_INT>=29)web.setWebViewRenderProcessClient(new WebViewRenderProcessClient(){
    public void onRenderProcessUnresponsive(WebView v,WebViewRenderProcess p){
     if(v==web&&loaded&&p!=null){radio.trace("SCREEN unresponsive");p.terminate();}
    }
    public void onRenderProcessResponsive(WebView v,WebViewRenderProcess p){}
   });
   web.addJavascriptInterface(new Local(),"Desk");
   web.loadUrl("file:///android_asset/index.html");
   web.requestFocus();
   ui.postDelayed(overdue,15000);
  }catch(Exception e){screenLost();}
 }
 // The WebView is only the picture. Radio and the brew keep running without it,
 // so replace it in place and keep a native Stop on screen in the meantime.
 FrameLayout stage;
 LinearLayout rescue;
 TextView rescueText;
 Button rescueStop,rescueHome;
 int screenFailures;
 long screenReadyAt;
 final Runnable reopen=this::openScreen;
 final Runnable overdue=()->{if(!loaded)screenLost();};
 void screenLost(){
  WebView old=web;web=null;loaded=false;preparing=false;
  ui.removeCallbacks(overdue);ui.removeCallbacks(reopen);
  if(old!=null){stage.removeView(old);old.destroy();}
  long now=SystemClock.elapsedRealtime();
  if(screenReadyAt>0&&now-screenReadyAt>60000)screenFailures=0;
  screenReadyAt=0;screenFailures++;
  radio.trace("SCREEN lost count="+screenFailures);
  admin.leave();showRescue();
  // Back off, but never give up: this is an unattended panel.
  if(visible)ui.postDelayed(reopen,screenFailures<=2?250:Math.min(60000,5000L<<Math.min(4,screenFailures-3)));
 }
 Button rescueButton(String text,int color){
  Button b=new Button(this);b.setText(text);b.setTextSize(24);b.setAllCaps(false);b.setTextColor(0xffffffff);
  b.setBackgroundTintList(android.content.res.ColorStateList.valueOf(color));
  b.setMinHeight((int)(88*getResources().getDisplayMetrics().density));
  rescue.addView(b,new LinearLayout.LayoutParams(-1,-2));return b;
 }
 void showRescue(){
  if(rescue==null){
   int pad=(int)(28*getResources().getDisplayMetrics().density);
   rescue=new LinearLayout(this);rescue.setOrientation(LinearLayout.VERTICAL);rescue.setGravity(Gravity.CENTER);
   rescue.setPadding(pad,pad,pad,pad);rescue.setBackgroundColor(0xff0b0e12);rescue.setClickable(true);
   rescueText=new TextView(this);rescueText.setTextSize(22);rescueText.setTextColor(0xfffff8ec);
   rescueText.setGravity(Gravity.CENTER);rescueText.setPadding(0,0,0,pad);rescue.addView(rescueText);
   rescueStop=rescueButton("추출 중지",0xff9b2f2f);
   rescueStop.setOnClickListener(v->{if(visible&&canStop()){m.cancel();updateRescue();refreshSoon();}});
   rescueHome=rescueButton("홈 앱 설정",0xff29323d);
   rescueHome.setOnClickListener(v->admin.authorize(()->open(Settings.ACTION_HOME_SETTINGS)));
   stage.addView(rescue,new FrameLayout.LayoutParams(-1,-1));
  }
  updateRescue();
 }
 void hideRescue(){
  if(rescue==null)return;
  stage.removeView(rescue);rescue=null;rescueText=null;rescueStop=rescueHome=null;
 }
 boolean canStop(){return m.phase>=Studio.HOME&&m.phase<=Studio.RUN||m.canAbort();}
 void updateRescue(){
  if(rescue==null)return;
  boolean brewing=m.phase==Studio.START||m.phase==Studio.RUN;
  String text=m.phase==Studio.CHECK?"본체 확인 필요\n"+m.reason:m.phase==Studio.STOP?"중지 확인 중\n머신이 멈출 때까지 기다려 주세요.":
   brewing?"화면을 다시 여는 중이에요\n추출은 계속되고 있어요.":screenFailures>2?"화면을 열 수 없습니다. 자동으로 다시 시도합니다.\nAndroid WebView를 확인해 주세요.":"화면을 다시 여는 중이에요";
  if(!text.contentEquals(rescueText.getText()))rescueText.setText(text);
  String stop=m.phase==Studio.CHECK?(m.stopIssued?"다시 중지":"추출 중지"):brewing?"추출 중지":"준비 취소";
  if(!stop.contentEquals(rescueStop.getText()))rescueStop.setText(stop);
  rescueStop.setVisibility(canStop()?View.VISIBLE:View.GONE);
  rescueHome.setVisibility(screenFailures>2&&!m.locked()?View.VISIBLE:View.GONE);
 }
 void open(String action){if(!admin.canOpenSystem())return;try{startActivity(new Intent(action));}catch(Exception e){toast("Android 설정을 열 수 없습니다");}}
 void toast(String text){Toast.makeText(this,text,Toast.LENGTH_SHORT).show();}
 static boolean defaultHome(Context c){
  if(Build.VERSION.SDK_INT>=29)return c.getSystemService(RoleManager.class).isRoleHeld(RoleManager.ROLE_HOME);
  Intent i=new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME);
  ComponentName component=i.resolveActivity(c.getPackageManager());
  return component!=null&&c.getPackageName().equals(component.getPackageName());
 }
 boolean isHome(){return defaultHome(this);}
 static void arm(Context context,PanelHours hours){
  long now=PanelHours.now();
  AlarmManager manager=context.getSystemService(AlarmManager.class);
  PendingIntent pending=PendingIntent.getBroadcast(context,6,new Intent(context,Morning.class),PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
  long next=hours.sunrise(now);
  try{
   if(Build.VERSION.SDK_INT<31||manager.canScheduleExactAlarms()){
    manager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,next,pending);return;
   }
  }catch(SecurityException ignored){}
  manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,next,pending);
 }
 public static final class Morning extends BroadcastReceiver {
  @SuppressWarnings("deprecation")
  @Override public void onReceive(Context c,Intent i){
   if(!defaultHome(c))return;
   PanelHours hours=DisplaySchedule.load(c);
   arm(c,hours);
   if(i.getAction()!=null)return;
   PowerManager pm=c.getSystemService(PowerManager.class);
   if(!hours.daytime(PanelHours.now())||pm.isInteractive())return;
   // Wake the existing launcher without launching another activity or dismissing the keyguard.
   PowerManager.WakeLock screen=pm.newWakeLock(PowerManager.SCREEN_BRIGHT_WAKE_LOCK|PowerManager.ACQUIRE_CAUSES_WAKEUP,"CoffeeDesk:Morning");
   screen.acquire(10000L);
  }
 }
 boolean preparing;
 long checkAt;
 void updatePanel(){
  long now=PanelHours.now();
  if(visible)schedule.tick(now);
  boolean keep=schedule.hours.daytime(now)||preparing||m.locked()||m.phase==Studio.DONE||
    radio.registering()||radio.searching()||updates.working();
  int flag=WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON;
  if(((getWindow().getAttributes().flags&flag)!=0)!=keep)getWindow().setFlags(keep?flag:0,flag);
 }
 void home(){
  if(Build.VERSION.SDK_INT>=29&&!isHome()){
   RoleManager r=getSystemService(RoleManager.class);
   if(r.isRoleAvailable(RoleManager.ROLE_HOME)){
    try{startActivityForResult(r.createRequestRoleIntent(RoleManager.ROLE_HOME),51);return;}catch(Exception ignored){}
   }
  }
  open(Settings.ACTION_HOME_SETTINGS);
 }
 String pendingReport;
 boolean canReport(){
  return visible&&!m.locked()&&!radio.registering()&&!radio.searching()&&!updates.working();
 }
 void checkHistory(){
  ArrayList<String> entries=new ArrayList<>(radio.events);
  Collections.reverse(entries);
  String text=entries.isEmpty()?"기록이 없습니다.":String.join("\n\n",entries.subList(0,Math.min(24,entries.size())));
  new AlertDialog.Builder(this).setTitle("머신 연결 기록").setMessage(text).setNegativeButton("닫기",null).show();
 }
 void diagnostics(){
  if(!canReport()){toast("검색이나 등록이 끝나면 기록을 공유할 수 있습니다");return;}
  String report="CoffeeDesk BLE / "+updates.current.versionName+" / Android API "+Build.VERSION.SDK_INT+
   "\nExport UTC "+java.time.Instant.now()+"\n"+
   "online="+m.confirmed+" saved="+!radio.saved.isEmpty()+" mtu="+radio.mtu+
   "\nUTC, t=milliseconds since boot. Link state 0=disconnected, 2=connected.\n"+
   String.join("\n",radio.events)+"\n";
  ArrayList<String> recentEvents=new ArrayList<>(radio.events);
  Collections.reverse(recentEvents);
  new AlertDialog.Builder(this).setTitle("머신 연결 기록")
   .setMessage("최근 "+recentEvents.size()+"건 · 최신 기록부터 표시\n공유할 파일에 기기 주소와 일련번호는 포함되지 않습니다.\n\n"+
    String.join("\n\n",recentEvents.subList(0,Math.min(24,recentEvents.size()))))
   .setPositiveButton("공유",(d,w)->exportReport(report,true))
   .setNeutralButton("파일 저장",(d,w)->exportReport(report,false))
   .setNegativeButton("닫기",null).show();
 }
 void exportReport(String report,boolean share){
  admin.authorize(()->shareReport(report,share));
 }
 void shareReport(String report,boolean share){
  if(!admin.canOpenSystem()||!canReport()){toast("연결 상태가 바뀌었습니다. 잠시 후 다시 시도하세요.");return;}
  try{
   if(share){
    android.net.Uri uri=UpdateFile.snapshot(this,report);
    Intent send=new Intent(Intent.ACTION_SEND).setType("text/plain")
     .putExtra(Intent.EXTRA_STREAM,uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
    send.setClipData(ClipData.newRawUri("CoffeeDesk BLE",uri));
    startActivity(Intent.createChooser(send,"머신 연결 기록 공유"));
   }else{
    pendingReport=report;
    startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
     .setType("text/plain").putExtra(Intent.EXTRA_TITLE,"CoffeeDesk-BLE.txt"),73);
   }
  }catch(Exception e){pendingReport=null;toast("기록을 내보낼 수 없습니다");}
 }
 final class Local {
  @JavascriptInterface public void refreshPolicy(){ui.post(()->{
   if(visible&&loaded){admin.resume();push(true);}
  });}
  @JavascriptInterface public void preparing(boolean active){ui.post(()->{preparing=active;if(visible)updatePanel();});}
  @JavascriptInterface public void act(String op,String value){ui.post(()->{if(visible&&loaded)action(op,value);});}
  @JavascriptInterface public void command(String op,String value,int token,String id){
   long issued=SystemClock.elapsedRealtime();
   int epoch=foregroundEpoch;
   ui.post(()->{
    if(!loaded)return;
    commandNotice="";
    boolean stop="cancel".equals(op);
    // Never queue a late preparation/start across an activity switch or a new phase.
    // Stop remains available if the machine moves from starting to running.
    if(!visible||epoch!=foregroundEpoch||(!stop&&(!hasWindowFocus()||m.serial!=token||
        SystemClock.elapsedRealtime()-issued>2500))){
     commandNotice="화면 상태가 바뀌었습니다. 다시 확인해 주세요.";
    }else if(stop&&m.active()){
     m.cancel();
    }else if("prep".equals(op)&&m.phase==Studio.IDLE){
     if(!m.confirmed)commandNotice="머신 연결을 확인하고 있어요.";
     else if(radio.transmitting())commandNotice="이전 전송을 마치는 중입니다.";
     else if(m.locked()||Studio.occupied(m.state))commandNotice="머신이 사용 중입니다.";
     else try{
      int idx=Integer.parseInt(value);
      Studio.Recipe recipe=parse(menu.getJSONObject(idx));
      updates.cancel();selected=idx;m.prepare(recipe,radio.mtu);
      if(m.phase==Studio.IDLE)commandNotice="레시피 설정을 확인해 주세요.";
     }catch(Exception e){commandNotice="레시피를 불러오지 못했습니다.";}
    }else if("retryPro".equals(op)){
     if(m.canPro())m.retryPro(token,radio.mtu);
     else commandNotice="머신 상태가 바뀌었습니다. 본체를 확인하세요.";
    }else if("start".equals(op)&&m.phase==Studio.READY){
     m.start(token);
     if(m.phase==Studio.READY)commandNotice="시작할 수 없습니다. 머신 상태를 확인해 주세요.";
    }
    // Publish only after any intermediate update cancellation has finished.
    receipt=id;
    push(false);
    if(m.active())refreshSoon();
   });
  }
 }
 AlertDialog stopCheck;
 void confirmStopped(String token){
  if(stopCheck!=null||!hasWindowFocus()||!m.canAcknowledge()||!String.valueOf(m.serial).equals(token))return;
  int session=m.serial,epoch=foregroundEpoch;
  stopCheck=new AlertDialog.Builder(this)
   .setTitle("본체가 완전히 멈췄나요?")
   .setMessage("분쇄와 물 주입이 모두 멈추고 본체가 대기 상태인 경우에만 처음으로 돌아가세요. 이 버튼으로 머신을 정지할 수 없습니다.")
   .setNegativeButton("계속 확인",null)
   .setPositiveButton("멈춤 확인 · 처음으로",(dialog,which)->{
    if(visible&&epoch==foregroundEpoch&&m.acknowledgeStopped(session)){
     selected=-1;push(false);
    }
   }).create();
  stopCheck.setOnDismissListener(d->stopCheck=null);
  stopCheck.show();
 }
 void action(String op,String val){action(op,val,false);}
 void action(String op,String val,boolean authorized){
  try{
   // Only system escapes are gated. Menu navigation, recipes and BLE stay available.
   boolean system=op.equals("dateSettings")||op.equals("settings")||op.equals("bluetooth")||op.equals("home")||
    op.equals("appInfo")||op.equals("permissions")||op.equals("import")||op.equals("export")||
    op.equals("updateWifi")||op.equals("updateInstall")||op.equals("scan")&&!radio.allowed();
   if(system&&!authorized){
    admin.authorize(()->action(op,val,true));return;
   }
   if(op.equals("resync"))push(true);
   else if(op.startsWith("update"))updates.act(op);
   else if(op.equals("stopped"))confirmStopped(val);
   else if(op.equals("history")&&m.phase==Studio.CHECK)checkHistory();
   else if(op.equals("dateSettings")&&!m.locked())open(Settings.ACTION_DATE_SETTINGS);
   else if(op.equals("settings"))open(Settings.ACTION_SETTINGS);
   else if(op.equals("bluetooth"))open(Settings.ACTION_BLUETOOTH_SETTINGS);
   else if(op.equals("home"))home();
   else if(op.equals("appInfo"))startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,android.net.Uri.parse("package:"+getPackageName())));
   else if(op.equals("permissions"))requestPermissions(permissions(),41);
   else if(op.equals("dismiss")&&!m.active()){m.clear();selected=-1;}
   else if(!m.locked()){
    switch(op){
     case "scan":
      if(!radio.allowed()){
       for(String p:permissions())if(checkSelfPermission(p)!=PackageManager.PERMISSION_GRANTED){requestPermissions(permissions(),41);return;}
       open(Settings.ACTION_BLUETOOTH_SETTINGS);
      }else radio.search();break;
     case "changePin":admin.configure();break;
     case "kiosk":admin.toggle();break;
     case "holidays":schedule.choose();break;
     case "diagnostics":diagnostics();break;
     case "remote":remote.show();break;
     case "choose":radio.choose(val);break;
     case "cancelRegistration":radio.cancelRegistration();break;
     case "forget":radio.forget();break;
     case "import":
      Intent in=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
      startActivityForResult(in,71);break;
     case "export":
      startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
       .setType("application/json").putExtra(Intent.EXTRA_TITLE,"CoffeeDesk-Front.json"),72);break;
     case "discard":pending=null;break;
     case "replace":
      if(pending!=null){
       if(!radio.prefs.edit().putString("menu",pending.toString()).commit())throw new IOException();
       menu=pending;pending=null;selected=-1;toast("레시피를 저장했습니다");push(true);
      }break;
    }
   }
  }catch(Exception e){toast("요청을 처리할 수 없습니다");}
  push(false);
 }
 public void onRequestPermissionsResult(int id,String[] p,int[] r){
  super.onRequestPermissionsResult(id,p,r);
  if(id==41&&radio.allowed()){radio.retry=0;if(radio.saved.isEmpty())radio.search();}
  push(true);
 }
 protected void onActivityResult(int code,int result,Intent data){
  super.onActivityResult(code,result,data);
  if(code==Updates.PERMISSION||code==Updates.INSTALL){updates.result(code,result);return;}
  if(code==73){
   String report=pendingReport;pendingReport=null;
   if(result!=RESULT_OK||data==null||data.getData()==null)return;
   if(report==null||m.locked()){toast("기록을 다시 저장해 주세요");return;}
   try(OutputStream out=getContentResolver().openOutputStream(data.getData(),"wt")){
    out.write(report.getBytes(StandardCharsets.UTF_8));
   }catch(Exception e){toast("기록을 저장하지 못했습니다");return;}
   toast("연결 기록을 저장했습니다");return;
  }
  if(result!=RESULT_OK||data==null||data.getData()==null||m.locked())return;
  try{
   if(code==71)pending=validate(read(getContentResolver().openInputStream(data.getData()),262144));
   if(code==72)try(OutputStream o=getContentResolver().openOutputStream(data.getData(),"wt")){
    o.write(menu.toString(2).getBytes(StandardCharsets.UTF_8));toast("백업을 저장했습니다");
   }
  }catch(Exception e){pending=null;toast(code==71?"불러올 수 없는 레시피입니다. 기존 목록을 유지합니다.":"백업을 저장하지 못했습니다");}
  push(true);
 }
 boolean homeRole,lockActive;
 void push(boolean full){
  if(!loaded||web==null){updateRescue();return;}
  if(stopCheck!=null&&!m.canAcknowledge())stopCheck.dismiss();
  try{
   if(m.phase==Studio.DONE&&selected>=0&&recorded!=m.serial){
    recorded=m.serial;recent=menu.getJSONObject(selected).getString("n");radio.prefs.edit().putString("recent",recent).apply();
   }
   if(full){homeRole=isHome();lockActive=admin.locked();}
   long now=m.now();
   JSONObject o=new JSONObject().put("phase",m.phase).put("token",m.serial).put("selected",selected)
    .put("owner",admin.owner()).put("kiosk",admin.enabled()).put("hasPin",admin.hasPin()).put("locked",lockActive)
    .put("displayStatus",schedule.status()).put("nextDisplay",schedule.next())
    .put("companyCount",schedule.count()).put("calendarSync",schedule.synced())
    .put("sendBusy",(m.phase==Studio.IDLE||m.phase==Studio.READY)&&radio.transmitting())
    .put("receipt",receipt).put("commandNotice",commandNotice)
    .put("recent",recent).put("line",radio.line).put("home",homeRole).put("online",m.confirmed)
    .put("label",radio.label).put("saved",!radio.saved.isEmpty()).put("scanning",radio.searching())
    .put("registering",radio.registering()).put("update",updates.snapshot())
    .put("choices",new JSONObject(radio.names)).put("busy",Studio.occupied(m.state)&&!m.active())
    .put("linkLost",m.linkLost).put("canAcknowledge",m.canAcknowledge())
    .put("fault",m.fault).put("lowWater",m.lowWater()).put("canPro",m.canPro()).put("canAbort",m.canAbort())
    .put("stopTried",m.stopIssued).put("cancelled",m.cancelled)
    .put("restore",m.borrowed&&!m.active()).put("reason",m.reason).put("grams",m.grams)
    .put("stage",m.state).put("age",m.active()||m.phase==Studio.DONE?(now-m.since)/1000:0)
    .put("elapsed",m.pourAt<0?-1:(now-m.pourAt)/1000).put("quiet",m.phase==Studio.RUN&&now-m.contact>35000)
    .put("pending",pending==null?0:pending.length()).put("first",pending==null?"":pending.getJSONObject(0).getString("n"));
   String next=o.toString();if(!full&&next.equals(last))return;last=next;
   if(full)o.put("menu",menu);
   web.evaluateJavascript("window.applyState&&window.applyState("+JSONObject.quote(o.toString())+")",null);
  }catch(Exception ignored){}
 }
 // BLE callbacks already run on the main looper. Post once outside the
 // decoder so a complete batch of frames is processed before we publish.
 boolean refreshQueued;
 void refreshSoon(){
  if(!visible||refreshQueued)return;
  refreshQueued=true;ui.removeCallbacks(loop);ui.post(loop);
 }
 final Runnable loop=new Runnable(){public void run(){
  refreshQueued=false;
  if(!visible)return;
  radio.tick();push(false);
  long t=SystemClock.elapsedRealtime();
  if(t>=checkAt){checkAt=t+900;updatePanel();}
  if(refreshQueued)return;
  // Wake at the next protocol deadline instead of rounding up by a full poll.
  // Preserve the tested settling and packet gaps. Never advance on a timer alone.
  long wait=m.phase==Studio.IDLE&&m.confirmed&&!m.borrowed&&!radio.transmitting()?400:120;
  if(m.phase>=Studio.HOME&&m.phase<=Studio.CUP&&m.due>t)wait=Math.min(wait,m.due-t);
  ui.postDelayed(this,wait);
 }};
 void loadVoice(){
  try{
   AudioAttributes attrs=new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA)
    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build();
   voice=new SoundPool.Builder().setMaxStreams(1).setAudioAttributes(attrs).build();
   voice.setOnLoadCompleteListener((pool,id,status)->{
    if(pool==voice&&id==voiceClip)voiceReady=status==0;
   });
   voiceClip=voice.load(this,R.raw.payment,1);
  }catch(RuntimeException ignored){voiceReady=false;}
 }
 boolean canShowCard(){
  return visible&&loaded&&!admin.allowed()&&admin.pad==null&&hasWindowFocus()&&m.phase==Studio.IDLE&&!m.locked();
 }
 void cardSeen(){
  if(!canShowCard())return;
  web.evaluateJavascript("window.cardTap&&window.cardTap()",shown->{
   if("true".equals(shown)&&canShowCard()&&voiceReady){
    voiceStream=voice.play(voiceClip,.55f,.55f,1,0,1f);
   }
  });
 }
 @Override public void dump(String prefix,FileDescriptor fd,PrintWriter writer,String[] args){
  super.dump(prefix,fd,writer,args);
  writer.println(prefix+"CoffeeDesk kiosk="+admin.enabled()+" owner="+admin.owner()+" locked="+admin.locked());
  writer.println(prefix+"CoffeeDesk schedule="+schedule.status()+" next="+schedule.next()+" synced="+schedule.synced());
  writer.println(prefix+"CoffeeDesk reader="+cards.status());
  writer.println(prefix+"CoffeeDesk BLE="+radio.line+" mtu="+radio.mtu+" confirmed="+m.confirmed);
  writer.println(prefix+"CoffeeDesk voiceReady="+voiceReady+" voiceStarted="+(voiceStream!=0));
 }
 public void onResume(){super.onResume();visible=true;admin.resume();immersive();updatePanel();arm(this,schedule.hours);ui.removeCallbacks(loop);ui.post(loop);
  if(web==null){ui.removeCallbacks(reopen);ui.post(reopen);}
  push(true);cards.resume();remote.resume();updates.resume();}
 public void onPause(){
  if(stopCheck!=null)stopCheck.dismiss();
  visible=false;admin.leave();refreshQueued=false;foregroundEpoch++;cards.pause();ui.removeCallbacks(loop);
  if(voice!=null&&voiceStream!=0){voice.stop(voiceStream);voiceStream=0;}
  if(loaded)web.evaluateJavascript("window.hideCardTap&&window.hideCardTap()",null);
  super.onPause();
 }
 public void onStop(){
  super.onStop();
  boolean displayOff=!getSystemService(PowerManager.class).isInteractive();
  if(!visible&&radio.registering())radio.cancelRegistration();
  else if(!visible&&(radio.reacquiring!=null||radio.link!=null&&(!displayOff||!m.confirmed)))radio.close("자동 연결 대기");
  radio.retryChoice=null;
  radio.stopScan();
 }
 protected void onDestroy(){
  if(aclListening){unregisterReceiver(aclReceiver);aclListening=false;}
  loaded=false;admin.close();remote.close();updates.close();cards.close();ui.removeCallbacksAndMessages(null);radio.close("");
  voiceReady=false;
  if(voice!=null){voice.release();voice=null;}
  if(web!=null)web.destroy();super.onDestroy();
 }
 @Override public void onBackPressed(){
  // Leaving during a brew would drop the machine link, so Back waits for the screen.
  if(!loaded){if(screenFailures>2&&!m.locked())admin.authorize(()->open(Settings.ACTION_HOME_SETTINGS));return;}
  web.evaluateJavascript("window.back&&window.back()",null);
 }
}
