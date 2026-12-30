package kr.ncax.front;
import android.bluetooth.*;
import android.bluetooth.le.*;
import android.content.*;
import android.os.*;
import android.content.pm.PackageManager;
import android.annotation.SuppressLint;
import java.util.*;

@SuppressLint("MissingPermission")
final class Radio implements Studio.Port {
 static final UUID SERVICE=UUID.fromString("0000e0ff-3c17-d293-8e48-14fe2e4da212");
 static UUID shortId(String id){return UUID.fromString("0000"+id+"-0000-1000-8000-00805f9b34fb");}
 static final UUID TX=shortId("ffe1"),RX=shortId("ffe2"),AUX=shortId("ffe3"),CCCD=shortId("2902");
 final Front app;
 final SharedPreferences prefs;
 final BluetoothManager manager;
 final BluetoothAdapter adapter;
 final Studio machine=new Studio(this);
 // Main looper only. Coalesce bursts of status changes in Front, never stream
 // every individual scale notification through the WebView.
 Runnable statusChanged=()->{};
 final Handler handler=new Handler(Looper.getMainLooper());
 BluetoothGatt link;
 BluetoothGattCharacteristic tx,rx,aux;
 BluetoothLeScanner scanner;
 ScanCallback scan;
 final LinkedHashMap<String,BluetoothDevice> found=new LinkedHashMap<>();
 final LinkedHashMap<String,String> names=new LinkedHashMap<>();
 final Map<String,Long> lastSeen=new HashMap<>();
 Studio.Decoder main,extra;
 String line="머신을 등록해 주세요",target="",label="",saved="",identity="";
 int mtu=23,attempt=0; BluetoothDevice retryChoice;boolean choiceRetried;
 static final int FIRST_LINK_MS=35000, SIGNAL_WAIT_MS=90000;
 int linkFailures;
 String firstFailure="";
 enum Setup { FIND_AGAIN, SETTLE, CONNECT, EARLY_MTU, SERVICES, MTU, NOTIFY }
 Setup setup;
 BluetoothDevice reacquiring;
 long pollAt,scanStarted,connectStarted;
 boolean aclUp,linkEvent;
 long discoveryDeadline;
 static final int SCAN_DRAIN_MS=120, DISCOVERY_DRAIN_MS=1500;
 int disconnectedPolls;
 boolean alternate,alternateNext,mtuPending;
 static final int MIN_MTU=27; // 24-byte dose packet + ATT header
 enum Op { INIT_RX, INIT_AUX, READ_RX, REPAIR_RX, EXTEND_AUX }
 Op pending;
 int greeting;
 boolean writing,ack,fast,fastNext,rediscovered;
 long deadline,writeAt,searchEnd,retry,helloAt;
 final ArrayDeque<String> events=new ArrayDeque<>();
 final SharedPreferences history;
 final Map<String,Integer> signals=new HashMap<>();
 int observedState=-1;
 // Only internal event names, status codes and timing. Never pass a remote
 // device name, identifier, payload, exception message or recipe here.
 void trace(String event){
  if(events.size()>=192)events.removeFirst();
  events.addLast(java.time.Instant.now()+" t="+now()+" "+event);
  history.edit().putString("events",String.join("\n",events)).apply();
 }
 Radio(Front a){
  app=a;prefs=a.getSharedPreferences("front",0);
  history=a.getSharedPreferences("ble-history",0);
  for(String entry:history.getString("events","").split("\n"))
   if(!entry.isEmpty()&&events.size()<192)events.addLast(entry);
  manager=a.getSystemService(BluetoothManager.class);
  adapter=manager==null?null:manager.getAdapter();
  saved=prefs.getString("address","");identity=prefs.getString("identity","");label=prefs.getString("label","");
  if(!saved.isEmpty())line="자동 연결 준비 중";
 }
 public long now(){return SystemClock.elapsedRealtime();}
 boolean allowed(){
  if(adapter==null){line="블루투스 어댑터를 찾을 수 없습니다";return false;}
  for(String permission:app.permissions())if(app.checkSelfPermission(permission)!=PackageManager.PERMISSION_GRANTED){
   line="블루투스 권한을 허용해 주세요";return false;
  }
  if(!adapter.isEnabled()){line="블루투스를 켜 주세요";return false;}
  return true;
 }
 void stopScan(){
  ScanCallback old=scan;scan=null;
  if(old!=null&&scanner!=null)try{scanner.stopScan(old);}catch(Exception ignored){}
 }
 void close(String msg){close(msg,true);}
 void close(String msg,boolean retryCandidate){
  boolean atLink=setup==Setup.CONNECT;
  if(atLink)trace("LINK_RESULT elapsedMs="+(now()-connectStarted)+" mode=direct");
  if(setup!=null||link!=null||retryChoice!=null)
   trace("CLOSE stage="+(machine.confirmed?"ONLINE":greeting!=0?"IDENTIFY":setup)+" reason="+msg);
  // A scan result proves availability for discovery only. It must never
  // replenish the initial connection budget, even if the address is fresh.
  if(retryCandidate&&atLink&&saved.isEmpty()&&app.visible&&!target.isEmpty()){
   if(++linkFailures==1)firstFailure=msg;
   else{
    retryCandidate=false;
    trace("STOP linkFailures="+linkFailures);
    msg="두 번 모두 연결하지 못했습니다. "+(firstFailure.equals(msg)?msg:firstFailure+" / "+msg);
   }
  }
  alternateNext=retryCandidate&&!alternate&&(setup==Setup.SERVICES||setup==Setup.MTU);
  reacquiring=null;
  retryChoice=null;fastNext=false;
  if(retryCandidate&&!target.isEmpty()&&saved.isEmpty()&&app.visible&&
     (atLink||!choiceRetried)){
   retryChoice=found.get(target);
   if(!atLink)choiceRetried=true;
  }
  stopScan();BluetoothGatt g=link;link=null;tx=null;
  if(g!=null){try{g.disconnect();}catch(Exception ignored){}try{g.close();}catch(Exception ignored){}}
  setup=null;pending=null;greeting=0;writing=false;rx=aux=null;machine.disconnected();target="";
  line=retryChoice==null?msg:atLink?msg+" · 한 번 더 시도합니다":msg+" · 자동 재시도 예정";
  retry=now()+Math.min(15000,2000L<<Math.min(3,attempt++));
  statusChanged.run();
 }
 boolean registering(){return saved.isEmpty()&&(link!=null||retryChoice!=null||reacquiring!=null);}
 // Only manual searches block management actions and keep the screen awake.
 boolean searching(){return saved.isEmpty()&&scan!=null;}
 void adapterStopped(){
  if(!saved.isEmpty()){
   if(link!=null||reacquiring!=null||retryChoice!=null){
    trace("ADAPTER down saved=true");
    close("블루투스를 켜면 등록된 머신을 다시 찾습니다",false);
    retry=0;
   }
   return;
  }
  if(!registering()||machine.locked())return;
  trace("ADAPTER down stage="+setup+" retryCancelled=true");
  close("등록 중 Android 블루투스가 중단됐습니다. 자동 재시도를 멈췄습니다.",false);
  found.clear();names.clear();lastSeen.clear();signals.clear();
 }
 void cancelRegistration(){
  if(!registering()||machine.locked())return;
  close("등록을 취소했습니다",false);label="";
 }
 void forget(){
  if(machine.locked())return;
  saved=identity=label="";prefs.edit().remove("address").remove("identity").remove("label").apply();
  close("머신을 등록해 주세요",false);found.clear();names.clear();lastSeen.clear();attempt=0;
 }
 // On the Front, the sixth scan in 30 seconds can be silently dropped.
 // Count manual and recovery scans together, including those that succeeded.
 final ArrayDeque<Long> scanStarts=new ArrayDeque<>();
 static final int SCAN_WINDOW_MS=30500;
 int scanDelay(){
  long t=now();
  while(!scanStarts.isEmpty()&&t-scanStarts.peekFirst()>=SCAN_WINDOW_MS)scanStarts.removeFirst();
  return scanStarts.size()<5?0:(int)(scanStarts.peekFirst()+SCAN_WINDOW_MS-t);
 }
 void search(){
  if(machine.locked()||!saved.isEmpty()||registering())return;
  int delay=scanDelay();
  if(delay>0){if(scan==null)line=((delay+999)/1000)+"초 후 다시 검색하세요";return;}
  trace("SCAN start");signals.clear();
  stopScan();label="";retryChoice=null;fastNext=false;found.clear();names.clear();lastSeen.clear();
  try{
   if(!allowed())return;
   scanner=adapter.getBluetoothLeScanner();
   if(scanner==null){line="블루투스 검색을 사용할 수 없습니다";return;}
   scan=new ScanCallback(){
    public void onScanResult(int kind,ScanResult result){
     handler.post(()->{
      if(scan!=this||result.getScanRecord()==null||!result.isConnectable())return;
      String n=result.getScanRecord().getDeviceName();
      if(n==null||!n.trim().matches("(?i)XBLOOM([ _-][A-Za-z0-9 _.-]{0,36})?"))return;
      String addr=result.getDevice().getAddress();
      if(found.size()<12||found.containsKey(addr)){
       if(!found.containsKey(addr))trace("SCAN candidate="+(found.size()+1)+" rssi="+result.getRssi());
       signals.put(addr,result.getRssi());
       found.put(addr,result.getDevice());names.put(addr,n.trim());
       lastSeen.put(addr,result.getTimestampNanos()/1000000L);
      }
     });
    }
    public void onScanFailed(int error){handler.post(()->{if(scan==this){trace("SCAN failed status="+error);stopScan();line="검색 실패 ("+error+") · 잠시 후 다시 시도하세요";}});}
   };
   searchEnd=now()+10500;line="주변 xBloom 검색 중";
   scanStarts.addLast(now());
   scanner.startScan(null,new ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY).build(),scan);
  }catch(Exception e){stopScan();line="블루투스 권한과 설정을 확인하세요";}
 }
 void choose(String addr){
  if(!saved.isEmpty()||!found.containsKey(addr)||registering()||machine.locked())return;
  linkFailures=0;firstFailure="";
  retryChoice=null;choiceRetried=alternateNext=false;attempt=0;label=names.get(addr);
  BluetoothDevice dev=found.get(addr);
  Long seen=lastSeen.get(addr);
  trace("SELECT candidate="+(new ArrayList<>(found.keySet()).indexOf(addr)+1)+" rssi="+signals.get(addr)+" ageMs="+(seen==null?-1:now()-seen));
  stopScan();if(!allowed())return;
  if(seen==null||now()-seen>500){reacquire(dev);return;}
  target=addr;
  afterScan(dev);
 }
 // The address selects the scan filter. Only a fresh, connectable result
 // for that exact address can open the next GATT client.
 void reacquire(BluetoothDevice selected){
  stopScan();
  if(!allowed()){close(line,false);return;}
  int delay=scanDelay();
  if(delay>0){
   trace("SCAN cooldownMs="+delay);
   retry=now()+delay;
   if(saved.isEmpty())retryChoice=selected;
   line="잠시 후 같은 머신을 다시 찾습니다";
   return;
  }
  target=selected.getAddress();
  reacquiring=selected;scanStarted=now();
  stage(Setup.FIND_AGAIN,saved.isEmpty()?SIGNAL_WAIT_MS:30000,
    saved.isEmpty()?"선택한 머신 신호 다시 확인 중":"등록된 머신을 다시 찾는 중");
  try{
   scanner=adapter.getBluetoothLeScanner();
   if(scanner==null){close("블루투스 검색을 사용할 수 없습니다",false);return;}
   scan=new ScanCallback(){
    public void onScanResult(int kind,ScanResult result){
     handler.post(()->{
      if(scan!=this||!result.isConnectable()||result.getTimestampNanos()/1000000L<scanStarted||
         !target.equals(result.getDevice().getAddress()))return;
      trace("REACQUIRED rssi="+result.getRssi()+" afterMs="+(now()-scanStarted));
      stopScan();
      if(!app.visible||!allowed()){close(app.visible?line:"연결 대기",false);return;}
      afterScan(result.getDevice());
     });
    }
    public void onScanFailed(int error){handler.post(()->{if(scan==this){trace("RESCAN failed status="+error);close("머신 재검색 실패 ("+error+")",false);}});}
   };
   ScanFilter filter=new ScanFilter.Builder().setDeviceAddress(target).build();
   scanStarts.addLast(now());
   scanner.startScan(Collections.singletonList(filter),new ScanSettings.Builder()
     .setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY).build(),scan);
  }catch(Exception e){close("머신 신호를 검색할 수 없습니다",false);}
 }
 // Let the BLE scanner stop before opening a new GATT client.
 void afterScan(BluetoothDevice selected){
  reacquiring=selected;
  discoveryDeadline=0;
  // Only end competing Classic inquiry during an explicit registration.
  // Existing connections and paired devices are left alone.
  if(saved.isEmpty()){
   try{
    if(adapter.isDiscovering()){
     boolean requested=adapter.cancelDiscovery();
     trace("DISCOVERY stopRequested="+requested);
     discoveryDeadline=now()+DISCOVERY_DRAIN_MS;
    }
   }catch(RuntimeException ignored){trace("DISCOVERY unavailable");}
  }
  stage(Setup.SETTLE,SCAN_DRAIN_MS,"검색 완료 · 연결 준비 중");
 }
 void openLink(BluetoothDevice dev){
  boolean recovery=fastNext;fastNext=false;
  connectStarted=now();observedState=-1;aclUp=linkEvent=false;disconnectedPolls=0;
  try{trace("PEER bondState="+dev.getBondState()+" classicDiscovery="+adapter.isDiscovering());}
  catch(RuntimeException ignored){trace("PEER unavailable");}
  trace("CONNECT mode=direct saved="+!saved.isEmpty()+" previousFailures="+linkFailures+" recovery="+recovery);
  mtu=23;mtuPending=false;
  alternate=!recovery&&alternateNext;alternateNext=false;
  // Leave the initial direct request alive for delayed Android callbacks.
  // Already verified devices retain the shorter reconnection schedule.
  stage(Setup.CONNECT,saved.isEmpty()?FIRST_LINK_MS:16000,
    saved.isEmpty()?"블루투스 직접 연결 중 · "+(linkFailures+1)+"/2":"등록된 머신에 직접 연결 중");
  pollAt=now()+1800;
  main=new Studio.Decoder();extra=new Studio.Decoder();
  fast=recovery;ack=writing=rediscovered=false;
  greeting=0;pending=null;rx=aux=tx=null;
  try{link=dev.connectGatt(app,false,cb,BluetoothDevice.TRANSPORT_LE);if(link==null)close("연결을 시작할 수 없습니다");}
  catch(Exception e){close("블루투스 연결 실패");}
 }
 void stage(Setup next,int ms,String text){
  trace("STAGE "+next+" timeoutMs="+ms);
  setup=next;deadline=now()+ms;line=text;
 }
 void discover(){
  stage(Setup.SERVICES,10000,"Studio 서비스 확인 중");
  if(!link.discoverServices())close("Studio 서비스 조회 요청 실패");
 }
 // Only a matching LE link may prompt discovery on our existing client.
 // ACL events never register a machine or authorize a command.
 void onAcl(String address,boolean up){
  if(link==null||target.isEmpty()||!target.equals(address))return;
  aclUp=up;linkEvent=true;
  trace("ACL LE up="+up+" elapsedMs="+(now()-connectStarted));
 }
 void checkSystemLink(long t){
  if(t<pollAt||manager==null)return;
  pollAt=t+1100;
  try{
   // Android reports adapter-wide state. That only justifies a read-only
   // query on OUR GATT client. It never authorizes a write or registration.
   BluetoothDevice device=link.getDevice();
   if(!target.equals(device.getAddress()))return;
   int state=manager.getConnectionState(device,BluetoothProfile.GATT);
   if(state!=observedState){observedState=state;trace("SYSTEM GATT state="+state);}
   if(state==BluetoothProfile.STATE_DISCONNECTED)disconnectedPolls++;
   else linkEvent=true;
   if(state!=BluetoothProfile.STATE_CONNECTED&&!aclUp)return;
   if(link.discoverServices())stage(Setup.SERVICES,10000,"연결 감지 · Studio 서비스 확인 중");
  }catch(RuntimeException ignored){/* Normal connection callback still owns this attempt. */}
 }
 void negotiate(boolean early){
  stage(early?Setup.EARLY_MTU:Setup.MTU,early?1800:4000,"전송 크기 확인 중");
  if(!mtuPending)mtuPending=link.requestMtu(185);
  if(!mtuPending){
   if(early)discover();else close("전송 크기 요청 실패");
  }
 }
 void subscribe(){
  if(mtu<MIN_MTU&&!mtuPending){close("레시피 전송 크기 부족");return;}
  stage(Setup.NOTIFY,3500,"머신 상태 알림 설정 중");
  if(!enable(rx,Op.INIT_RX))close("머신 통신 채널 확인 실패");
 }
 void tick(){
  long t=now();
  // Some vendor builds emit only a BLE state change, not ACTION_STATE_CHANGED.
  if((registering()||link!=null||reacquiring!=null)&&adapter!=null){
   try{if(!adapter.isEnabled()){adapterStopped();return;}}
   catch(SecurityException denied){close("블루투스 권한을 확인하세요",false);return;}
  }
  if(reacquiring!=null){
   if(t<deadline)return;
   if(!app.visible||!allowed()){close(app.visible?line:"연결 대기",false);return;}
   if(setup==Setup.FIND_AGAIN){
    // Saved machines keep retrying with backoff. Never connect on timeout.
    close(saved.isEmpty()?"90초 동안 머신 신호가 없어 등록을 중단했습니다.":"머신 신호 대기 중 · 자동으로 다시 찾습니다",false);
    return;
   }
   if(discoveryDeadline>0&&t<discoveryDeadline){
    try{if(adapter.isDiscovering()){deadline=t+SCAN_DRAIN_MS;return;}}
    catch(RuntimeException ignored){}
   }
   BluetoothDevice selected=reacquiring;reacquiring=null;
   // CHECK blocks controls, but needs the original Studio's notifications
   // to establish that it is idle again. Never relax registration here.
   boolean recovering=machine.phase==Studio.CHECK&&machine.linkLost&&!machine.confirmed&&
     !saved.isEmpty()&&target.equals(saved)&&!identity.isEmpty();
   if(!target.equals(selected.getAddress())||(machine.locked()&&!recovering)){
    close("연결 대상이 변경되어 등록을 중지했습니다",false);return;
   }
   openLink(selected);return;
  }
  if(scan!=null&&t>searchEnd){stopScan();line=names.isEmpty()?"머신이 보이지 않습니다. 다른 앱의 연결을 확인하세요":"등록할 머신을 선택하세요";}
  if(link==null){
   if(retryChoice!=null&&t>=retry&&app.visible){
    BluetoothDevice dev=retryChoice;retryChoice=null;reacquire(dev);return;
   }
   if(!saved.isEmpty()&&t>=retry&&app.visible){
    retry=t+5000;
    try{if(allowed())reacquire(adapter.getRemoteDevice(saved));}catch(Exception e){line="머신 주소를 확인하세요";}
   }
   return;
  }
  if(writing&&t-writeAt>3500){close("전송 응답이 없습니다");return;}
  if(pending!=null){
   if(t>=deadline)close("머신 상태 알림 설정 시간 초과");
   return;
  }
  if(machine.confirmed){
   int phase=machine.phase;
   machine.tick();
   // Endings decided by a time limit leave no machine report behind.
   if(phase>=Studio.START&&phase!=machine.phase)trace("BREW limit state="+machine.state+" phase="+phase+">"+machine.phase);
   return;
  }
  if(greeting==0){
   if(setup==Setup.CONNECT)checkSystemLink(t);
   if(t<deadline)return;
   switch(setup){
    case CONNECT:{
     trace("TIMEOUT waiting=CONNECTED systemState="+observedState+" disconnectedPolls="+disconnectedPolls+" linkEvent="+linkEvent);
     close("직접 연결 시간 초과");
     break;
    }
    case EARLY_MTU:
     // On the alternate path a missing MTU callback must never block discovery.
     try{discover();}catch(Exception e){close("Studio 서비스 조회 요청 실패");}
     break;
    case SERVICES:close("Studio 서비스 조회 시간 초과");break;
    case MTU:
     // The 20-byte identification request fits the default MTU. On the
     // last attempt allow it even if Android never reports the negotiated size.
     if(alternate)subscribe();else close("전송 크기 확인 시간 초과");
     break;
    case NOTIFY:close("머신 상태 알림 설정 시간 초과");break;
   }
   return;
  }
  if(writing)return;
  // Same sequence as BloomPanel/link.h. Only 8100 can be retried.
  if(greeting==1&&t-helloAt>=5000){
   if(ack)extendNotifications();
   else checkSubscription();
  }else if(greeting==2&&!fast&&!ack&&t-helloAt>=1200&&canWriteBoth()){
   greet(3);
  }else if(greeting>=2&&t-helloAt>=5000){
   // Only the immediately following attempt for this same address
   // may start with both notification channels already selected.
   BluetoothDevice same=link.getDevice();
   boolean recover=!fast&&app.visible&&target.equals(same.getAddress());
   close(ack?"C9  Studio 기종 미확인":"C7  머신 응답 없음",false);
   if(recover){
    retryChoice=same;fastNext=true;choiceRetried=true;retry=t+650;
    line="같은 머신에 다시 연결 중";
   }
  }
 }
 boolean canWriteBoth(){
  int both=BluetoothGattCharacteristic.PROPERTY_WRITE|BluetoothGattCharacteristic.PROPERTY_WRITE_NO_RESPONSE;
  return (tx.getProperties()&both)==both;
 }
 public boolean transmitting(){return writing||pending!=null;}
 public boolean send(byte[] frame){return write(frame,false);}
 private boolean write(byte[] frame,boolean withResponse){
  if(link==null||tx==null||writing||pending!=null||frame.length>mtu-3)return false;
  if(!machine.confirmed&&Studio.cmd(frame)!=8100)return false;
  if(Studio.cmd(frame)==8002&&(!app.visible||!app.hasWindowFocus()))return false;
  boolean command=!withResponse&&(tx.getProperties()&BluetoothGattCharacteristic.PROPERTY_WRITE_NO_RESPONSE)!=0;
  int type=command?BluetoothGattCharacteristic.WRITE_TYPE_NO_RESPONSE:BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT;
  try{
   writing=true;writeAt=now();
   if(Build.VERSION.SDK_INT>=33)writing=link.writeCharacteristic(tx,frame,type)==BluetoothStatusCodes.SUCCESS;
   else{tx.setWriteType(type);tx.setValue(frame);writing=link.writeCharacteristic(tx);}
   return writing;
  }catch(Exception e){writing=false;return false;}
 }
 // Android serializes ATT operations. Each descriptor callback advances only
 // the operation that issued it, and posted() discards events from old links.
 boolean enable(BluetoothGattCharacteristic c,Op op){
  if(c==null||(c.getProperties()&BluetoothGattCharacteristic.PROPERTY_NOTIFY)==0)return false;
  BluetoothGattDescriptor d=c.getDescriptor(CCCD);
  if(d==null)return false;
  try{
   if(!link.setCharacteristicNotification(c,true))return false;
   boolean started;
   if(Build.VERSION.SDK_INT>=33)started=link.writeDescriptor(d,BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE)==BluetoothStatusCodes.SUCCESS;
   else{d.setValue(BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE);started=link.writeDescriptor(d);}
   if(started){pending=op;deadline=now()+3500;}
   return started;
  }catch(Exception e){return false;}
 }
 void checkSubscription(){
  BluetoothGattDescriptor d=rx.getDescriptor(CCCD);
  try{
   if(d!=null&&link.readDescriptor(d)){
    pending=Op.READ_RX;deadline=now()+3500;return;
   }
  }catch(Exception ignored){}
  repairSubscription();
 }
 void repairSubscription(){
  if(!enable(rx,Op.REPAIR_RX))close("C5  머신 상태 알림 복구 실패");
 }
 void extendNotifications(){
  if(!fast&&enable(aux,Op.EXTEND_AUX))return;
  greet(2);
 }
 void greet(int round){
  if(machine.confirmed||link==null)return;
  line=round==1?"Studio 기종 확인 중":"Studio 응답 재확인 중";
  trace("REQUEST 8100 round="+round);
  greeting=round;helloAt=now();
  if(!write(Studio.hello(),round==3))close("머신 정보 요청 실패");
 }
 void frame(byte[] b,byte[] notification){
  if(greeting==0||link==null)return;
  if(!machine.confirmed&&(Studio.cmd(b)==8100||Studio.cmd(b)==40521))trace("RESPONSE cmd="+Studio.cmd(b)+" length="+b.length);
  if(Studio.cmd(b)==8100)ack=true;
  if(Studio.cmd(b)==40521){
   String sn=Studio.identity(b);
   if(sn.isEmpty()){
    // An incomplete identity is never a successful registration. Reject J20.
    if(b.length>=25&&b[10]=='J'&&b[11]=='2'&&b[12]=='0')close("C8  Studio 모델이 아닙니다",false);
    return;
   }
   if(!identity.isEmpty()&&!identity.equals(sn)){close("등록된 Studio와 기기 정보가 다릅니다",false);return;}
   if(!machine.confirmed){
    // An intact 40521 in ONE notification proves only that payload length
    // (ATT_HANDLE_VALUE_NTF header is 3 bytes). Never infer it from fragments.
    if(mtuPending&&mtu==23&&b.length>=67&&Arrays.equals(b,notification))mtu=b.length+3;
    if(mtu<MIN_MTU){close("레시피 전송 크기 미확인");return;}
    trace("VERIFIED Studio mtu="+mtu);
    identity=sn;saved=target;attempt=0;
    prefs.edit().putString("identity",sn).putString("address",saved).putString("label",label).apply();
    line="xBloom Studio 연결됨";machine.confirmed=true;names.clear();found.clear();lastSeen.clear();
   }
  }
  // An early idle notification must not release CHECK before serial verification.
  if(!machine.confirmed)return;
  int phase=machine.phase,state=machine.state,fault=machine.fault,grinder=machine.grinder;
  boolean low=machine.lowWater();
  machine.receive(b);
  if(machine.fault!=fault&&machine.fault!=0)trace("BREW alert="+machine.fault+" phase="+phase);
  // Status codes and phases only, so a shared log shows how a brew ended.
  if((phase>=Studio.START||machine.phase>=Studio.START)&&(phase!=machine.phase||state!=machine.state))
   trace("BREW state="+machine.state+" phase="+phase+">"+machine.phase);
  if(grinder!=machine.grinder)trace("BREW grinder="+machine.grinder);
  if(phase!=machine.phase||state!=machine.state||fault!=machine.fault||grinder!=machine.grinder||low!=machine.lowWater()||Studio.cmd(b)==40521)statusChanged.run();
 }
 void posted(BluetoothGatt g,Runnable r){
  handler.post(()->{if(g!=link)return;try{r.run();}catch(Exception e){close("블루투스 통신을 확인하세요");}});
 }
 final BluetoothGattCallback cb=new BluetoothGattCallback(){
  public void onConnectionStateChange(BluetoothGatt g,int status,int state){posted(g,()->{
   linkEvent=true;
   trace("CALLBACK link status="+status+" state="+state);
   if(status!=0||state==BluetoothProfile.STATE_DISCONNECTED){
    close((setup==Setup.CONNECT?"블루투스 연결 실패":"머신 연결 끊김")+(status==0?"":" ("+status+")"));return;
   }
   if(state!=BluetoothProfile.STATE_CONNECTED||setup!=Setup.CONNECT)return;
   // Discover first on Android. A fresh retry can negotiate first, but
   // neither connection time nor an MTU callback owns the discovery timer.
   if(alternate&&mtu<MIN_MTU)negotiate(true);else discover();
  });}
  public void onMtuChanged(BluetoothGatt g,int size,int status){posted(g,()->{
   trace("CALLBACK mtu status="+status+" size="+size);
   mtuPending=false;
   if(status==0&&size>=23&&size<=517)mtu=size;
   if(setup==Setup.EARLY_MTU)discover();
   else if(setup==Setup.MTU)subscribe();
  });}
  public void onServicesDiscovered(BluetoothGatt g,int status){posted(g,()->{
   if(setup!=Setup.SERVICES)return;
   BluetoothGattService s=g.getService(SERVICE);
   trace("CALLBACK services status="+status+" studio="+(s!=null));
   if(status!=0){close("서비스 조회 실패 ("+status+")");return;}
   if(s==null){close("xBloom 서비스가 없습니다");return;}
   rx=s.getCharacteristic(RX);aux=s.getCharacteristic(AUX);
   if(rx!=null&&rx.getDescriptor(CCCD)==null&&!rediscovered){
    rediscovered=true;
    discover();return;
   }
   tx=s.getCharacteristic(TX);
   if(tx==null||(tx.getProperties()&12)==0||rx==null||rx.getDescriptor(CCCD)==null||
      (rx.getProperties()&BluetoothGattCharacteristic.PROPERTY_NOTIFY)==0){
    close("머신 통신 채널 확인 실패");return;
   }
   if(mtu>=MIN_MTU)subscribe();else negotiate(false);
  });}
  void read(BluetoothGatt g,BluetoothGattDescriptor d,int status,byte[] data){
   boolean enabled=status==BluetoothGatt.GATT_SUCCESS&&data!=null&&data.length>=2&&(data[0]&1)!=0;
   posted(g,()->{
    if(pending!=Op.READ_RX||!CCCD.equals(d.getUuid())||d.getCharacteristic()!=rx)return;
    pending=null;
    if(machine.confirmed)return;
    if(enabled)extendNotifications();else repairSubscription();
   });
  }
  public void onDescriptorRead(BluetoothGatt g,BluetoothGattDescriptor d,int status){read(g,d,status,d.getValue());}
  public void onDescriptorRead(BluetoothGatt g,BluetoothGattDescriptor d,int status,byte[] data){read(g,d,status,data);}
  public void onDescriptorWrite(BluetoothGatt g,BluetoothGattDescriptor d,int status){posted(g,()->{
   Op op=pending;
   if(op==null||op==Op.READ_RX||!CCCD.equals(d.getUuid()))return;
   boolean primary=op==Op.INIT_RX||op==Op.REPAIR_RX;
   if(d.getCharacteristic()!=(primary?rx:aux))return;
   pending=null;
   trace("CALLBACK descriptor op="+op+" status="+status);
   if(primary&&status!=BluetoothGatt.GATT_SUCCESS){close("C5  머신 상태 수신 실패");return;}
   if(machine.confirmed)return;
   // FFE3 is optional. An unsupported auxiliary descriptor cannot block FFE2.
   if(op==Op.REPAIR_RX)extendNotifications();
   else if(op==Op.EXTEND_AUX)greet(2);
   else {
    if(op==Op.INIT_RX&&fast&&enable(aux,Op.INIT_AUX))return;
    greet(1);
   }
  });}
  public void onCharacteristicWrite(BluetoothGatt g,BluetoothGattCharacteristic c,int status){posted(g,()->{
   if(c!=tx||!writing)return;
   if(!machine.confirmed||status!=0)trace("CALLBACK write status="+status);
   writing=false;if(status!=0)close("머신 전송 실패");
   if(machine.confirmed||status!=0)statusChanged.run();
  });}
  void update(BluetoothGatt g,BluetoothGattCharacteristic c,byte[] data){
   if(data==null)return;byte[] copy=data.clone();
   posted(g,()->{boolean aux=c.getUuid().equals(AUX);
    if(aux||c.getUuid().equals(RX))(aux?extra:main).feed(copy,b->{if(g==link)frame(b,copy);});
   });
  }
  public void onCharacteristicChanged(BluetoothGatt g,BluetoothGattCharacteristic c){update(g,c,c.getValue());}
  public void onCharacteristicChanged(BluetoothGatt g,BluetoothGattCharacteristic c,byte[] value){update(g,c,value);}
 };
}
