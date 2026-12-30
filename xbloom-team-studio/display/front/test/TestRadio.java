package kr.ncax.front;

// Host-only stand-ins for Android's asynchronous GATT API. Compile this file
// with Radio.java and Studio.java into a separate directory, never into the APK.
import java.util.*;
import java.nio.file.*;

class SystemClock {static long time;static long elapsedRealtime(){return time;}}
class Build {static class VERSION {static int SDK_INT=33;}}
class Looper {static Looper getMainLooper(){return null;}}
class Handler {Handler(Looper l){} void post(Runnable r){r.run();}}
class SharedPreferences {
 Map<String,String> keys=new HashMap<>();
 String getString(String k,String def){return keys.getOrDefault(k,def);}
 SharedPreferences edit(){return this;}
 SharedPreferences putString(String k,String v){keys.put(k,v);return this;}
 SharedPreferences remove(String k){keys.remove(k);return this;}
 void apply(){}
}
class Front {
 boolean visible=true;
 SharedPreferences prefs=new SharedPreferences();
 SharedPreferences getSharedPreferences(String a,int b){return prefs;}
 BluetoothManager getSystemService(Class<?> c){return new BluetoothManager();}
 String[] permissions(){return new String[0];}
 int checkSelfPermission(String permission){return 0;}
 boolean hasWindowFocus(){return true;}
}
class BluetoothManager {
 static String connected="";
 BluetoothAdapter getAdapter(){return new BluetoothAdapter();}
 int getConnectionState(BluetoothDevice dev,int profile){
  TestRadio.check(profile==BluetoothProfile.GATT);
  return connected.equals(dev.address)?BluetoothProfile.STATE_CONNECTED:BluetoothProfile.STATE_DISCONNECTED;
 }
}
class BluetoothAdapter {
 boolean discovering;
 int stops;
 boolean isDiscovering(){return discovering;}
 boolean cancelDiscovery(){stops++;return true;}
 boolean enabled=true;
 boolean isEnabled(){return enabled;}
 BluetoothDevice getRemoteDevice(String addr){return new BluetoothDevice(addr);}
 BluetoothLeScanner getBluetoothLeScanner(){return new BluetoothLeScanner();}
}
class BluetoothLeScanner {void startScan(Object f,ScanSettings s,ScanCallback c){}void stopScan(ScanCallback c){}}
class ScanFilter {static class Builder {
 Builder setDeviceAddress(String addr){return this;} ScanFilter build(){return new ScanFilter();}
}}
class ScanSettings {static final int SCAN_MODE_LOW_LATENCY=2,SCAN_MODE_BALANCED=1;static class Builder {
 Builder setScanMode(int m){return this;} ScanSettings build(){return new ScanSettings();}
}}
class ScanCallback {public void onScanResult(int kind,ScanResult result){} public void onScanFailed(int error){}}
class ScanResult {
 long timestamp=SystemClock.time*1000000L;
 int getRssi(){return -61;}
 long getTimestampNanos(){return timestamp;}
 boolean isConnectable(){return true;}
 ScanResult getScanRecord(){return this;}
 String getDeviceName(){return "";}
 BluetoothDevice getDevice(){return null;}
}
class BluetoothStatusCodes {static final int SUCCESS=0;}
class BluetoothProfile {static final int GATT=7,STATE_CONNECTED=2,STATE_DISCONNECTED=0;}
class BluetoothDevice {
 static final int TRANSPORT_LE=2;
 String address;
 BluetoothDevice(String a){address=a;}
 int getBondState(){return 10;}
 String getAddress(){return address;}
 BluetoothGatt connectGatt(Front f,boolean b,BluetoothGattCallback cb,int transport){
  TestRadio.check(!b);BluetoothGatt g=new BluetoothGatt(this);g.automatic=b;return g;
 }
}
class BluetoothGattCallback {
 public void onConnectionStateChange(BluetoothGatt g,int status,int state){}
 public void onMtuChanged(BluetoothGatt g,int size,int status){}
 public void onServicesDiscovered(BluetoothGatt g,int status){}
 public void onDescriptorRead(BluetoothGatt g,BluetoothGattDescriptor d,int status,byte[] data){}
 public void onDescriptorRead(BluetoothGatt g,BluetoothGattDescriptor d,int status){}
 public void onDescriptorWrite(BluetoothGatt g,BluetoothGattDescriptor d,int status){}
 public void onCharacteristicWrite(BluetoothGatt g,BluetoothGattCharacteristic c,int status){}
 public void onCharacteristicChanged(BluetoothGatt g,BluetoothGattCharacteristic c,byte[] data){}
}
class BluetoothGattDescriptor {
 static final byte[] ENABLE_NOTIFICATION_VALUE={1,0};
 BluetoothGattCharacteristic c;byte[] value;
 BluetoothGattDescriptor(BluetoothGattCharacteristic c){this.c=c;}
 UUID getUuid(){return Radio.CCCD;}
 BluetoothGattCharacteristic getCharacteristic(){return c;}
 void setValue(byte[] v){value=v;}byte[] getValue(){return value;}
}
class BluetoothGattCharacteristic {
 static final int PROPERTY_WRITE=8,PROPERTY_WRITE_NO_RESPONSE=4,PROPERTY_NOTIFY=16;
 static final int WRITE_TYPE_DEFAULT=2,WRITE_TYPE_NO_RESPONSE=1;
 final UUID id;
 int props,writeType;byte[] value;
 BluetoothGattDescriptor d=new BluetoothGattDescriptor(this);
 BluetoothGattCharacteristic(UUID id,int props){this.id=id;this.props=props;}
 UUID getUuid(){return id;}
 int getProperties(){return props;}
 BluetoothGattDescriptor getDescriptor(UUID u){return Radio.CCCD.equals(u)?d:null;}
 void setValue(byte[] v){value=v;}byte[] getValue(){return value;}
 void setWriteType(int t){writeType=t;}
}
class BluetoothGattService {
 BluetoothGattCharacteristic tx=new BluetoothGattCharacteristic(Radio.TX,12);
 BluetoothGattCharacteristic rx=new BluetoothGattCharacteristic(Radio.RX,16);
 BluetoothGattCharacteristic aux=new BluetoothGattCharacteristic(Radio.AUX,16);
 BluetoothGattCharacteristic getCharacteristic(UUID u){return Radio.TX.equals(u)?tx:Radio.RX.equals(u)?rx:Radio.AUX.equals(u)?aux:null;}
}
class BluetoothGatt extends BluetoothGattService {
 static final int GATT_SUCCESS=0;
 final BluetoothDevice dev;
 boolean closed,automatic;
 List<String> trace=new ArrayList<>();
 BluetoothGatt(BluetoothDevice d){dev=d;}
 BluetoothDevice getDevice(){return dev;}
 BluetoothGattService getService(UUID u){return Radio.SERVICE.equals(u)?this:null;}
 String setup="";
 boolean acceptMtu=true,acceptServices=true;
 boolean requestMtu(int m){setup+="M";return m==185&&acceptMtu;}
 boolean discoverServices(){setup+="S";return acceptServices;}
 void disconnect(){}void close(){closed=true;}
 boolean setCharacteristicNotification(BluetoothGattCharacteristic c,boolean on){return on;}
 boolean readDescriptor(BluetoothGattDescriptor d){TestRadio.check(d==rx.d);trace.add("read");return true;}
 int writeDescriptor(BluetoothGattDescriptor d,byte[] value){
  TestRadio.check(!closed&&value[0]==1);trace.add(d==rx.d?"FFE2":"FFE3");return 0;
 }
 boolean writeDescriptor(BluetoothGattDescriptor d){return writeDescriptor(d,d.value)==0;}
 int writeCharacteristic(BluetoothGattCharacteristic c,byte[] frame,int type){
  int cmd=Studio.cmd(frame);
  TestRadio.check(!closed&&c==tx&&(Arrays.equals(frame,Studio.hello())||cmd==4507||cmd==40519));
  trace.add(cmd+(type==1?"":"+response"));return 0;
 }
 boolean writeCharacteristic(BluetoothGattCharacteristic c){return writeCharacteristic(c,c.value,c.writeType)==0;}
}
public class TestRadio {
 static byte[] ack,info;
 static void check(boolean value){if(!value)throw new AssertionError();}
 static void tick(Radio r,long delta){SystemClock.time+=delta;r.tick();}
 static void trace(BluetoothGatt g,String s){
  String log=String.join(" ",g.trace);if(!log.equals(s))throw new AssertionError(log+" expected "+s);
 }
 static Radio client(){
  Radio r=new Radio(new Front());String addr="11:22:33:44:55:66";
  r.found.put(addr,new BluetoothDevice(addr));r.names.put(addr,"XBLOOM Test");r.lastSeen.put(addr,r.now());r.choose(addr);tick(r,Radio.SCAN_DRAIN_MS);return r;
 }
 static BluetoothGatt discover(Radio r){
  BluetoothGatt g=r.link;r.cb.onConnectionStateChange(g,0,2);
  check(g.setup.equals("S"));r.cb.onServicesDiscovered(g,0);check(g.setup.equals("SM"));
  r.cb.onMtuChanged(g,185,0);return g;
 }
 static void enabled(Radio r,BluetoothGattCharacteristic c){r.cb.onDescriptorWrite(r.link,c.d,0);}
 static void sent(Radio r){check(r.writing);r.cb.onCharacteristicWrite(r.link,r.tx,0);}
 static void frame(Radio r,BluetoothGattCharacteristic c,byte[] frame){r.cb.onCharacteristicChanged(r.link,c,frame);}
 static void read(Radio r,boolean on){
  byte[] flags={(byte)(on?1:0),0};
  if(Build.VERSION.SDK_INT>=33)r.cb.onDescriptorRead(r.link,r.rx.d,0,flags);
  else{r.rx.d.value=flags;r.cb.onDescriptorRead(r.link,r.rx.d,0);}
 }
 static BluetoothGatt first(Radio r){
  BluetoothGatt g=discover(r);enabled(r,g.rx);sent(r);trace(g,"FFE2 8100");return g;
 }
 static byte[] notification(int cmd,String serial){
  byte[] b=new byte[serial.isEmpty()?12:75];b[0]=0x58;b[1]=2;b[2]=7;b[3]=(byte)cmd;b[4]=(byte)(cmd>>8);
  b[5]=(byte)b.length;b[9]=(byte)0xc1;
  for(int i=0;i<serial.length();i++)b[10+i]=(byte)serial.charAt(i);
  int crc=Studio.crc(b,b.length-2);b[b.length-2]=(byte)crc;b[b.length-1]=(byte)(crc>>8);return b;
 }
 static byte[] stateFrame(int state){
  byte[] b=Studio.packet(8023,Studio.le(4).putInt(state).array());
  b[1]=2;b[2]=7;b[9]=(byte)193;
  int crc=Studio.crc(b,b.length-2);b[14]=(byte)crc;b[15]=(byte)(crc>>8);return b;
 }
 static void reappear(Radio r,BluetoothDevice device){
  check(r.scan!=null&&r.setup==Radio.Setup.FIND_AGAIN&&r.link==null);
  r.scan.onScanResult(1,signal(device));
  check(r.scan==null&&r.link==null);
  tick(r,Radio.SCAN_DRAIN_MS);
  check(r.link!=null&&!r.link.automatic&&r.link.dev==device);
 }
 static void silentLinkTests(){
  // API 33 field trace: two scans, no link callbacks, state 0 through
  // the 35.101s deadline. The second attempt must not repeat this path.
  Radio r=client();BluetoothGatt old=r.link;
  tick(r,1813);tick(r,20000);tick(r,13288);
  check(old.closed&&r.link==null&&r.scan==null);
  tick(r,2049);
  reappear(r,old.dev);
  BluetoothGatt alt=r.link;
  check(alt!=old&&!alt.automatic&&alt.dev==old.dev&&r.scan==null&&r.saved.isEmpty());
  r.cb.onConnectionStateChange(old,0,2);
  check(alt.setup.isEmpty()&&alt.trace.isEmpty()&&!r.machine.confirmed);
  tick(r,2000);tick(r,23055);tick(r,60000);
  check(!r.registering()&&r.link==null&&r.saved.isEmpty()&&r.scan==null&&alt.closed);
  check(r.line.contains("직접 연결 시간 초과")&&r.line.contains("두 번 모두"));
  r=client();tick(r,1845);tick(r,33210);tick(r,2049);reappear(r,old.dev);
  BluetoothGatt ok=first(r);frame(r,ok.rx,info);check(r.machine.confirmed);
  r=client();tick(r,1845);tick(r,33210);r.cancelRegistration();tick(r,5000);
  check(!r.registering()&&r.link==null);
  r=client();BluetoothGatt g=r.link;r.onAcl("99:22:33:44:55:66",true);tick(r,2000);
  check(g.setup.isEmpty());r.onAcl(g.dev.address,true);tick(r,1500);
  check(g.setup.equals("S")&&g.trace.isEmpty()&&r.saved.isEmpty()&&!r.machine.confirmed);
  r.cb.onConnectionStateChange(g,0,2);check(g.setup.equals("S"));
  r.cancelRegistration();r.onAcl(g.dev.address,true);tick(r,40000);check(r.link==null);
  System.out.println("PASS silent 35.101s field trace: direct retry after fresh scan, recovered/denied, cancel, late callbacks and ACL isolation");
 }
 static void setupTests(){
  silentLinkTests();
  Radio fromScan=new Radio(new Front());fromScan.search();
  String addr="11:22:33:44:55:66";
  BluetoothDevice d=new BluetoothDevice(addr);
  ScanResult old=new ScanResult(){
   String getDeviceName(){return "XBLOOM Test";}BluetoothDevice getDevice(){return d;}
  };
  fromScan.scan.onScanResult(1,old);fromScan.choose(addr);check(fromScan.scan==null&&fromScan.registering());
  check(fromScan.link==null&&fromScan.setup==Radio.Setup.SETTLE);
  tick(fromScan,Radio.SCAN_DRAIN_MS-1);check(fromScan.link==null);
  tick(fromScan,1);
  BluetoothGatt instant=fromScan.link;
  check(instant!=null&&!instant.automatic&&instant.dev==d);fromScan.cancelRegistration();
  check(instant.closed);
  tick(fromScan,700);check(fromScan.link==null);
  fromScan.search();fromScan.scan.onScanResult(1,old);tick(fromScan,4000);fromScan.choose(addr);
  check(fromScan.reacquiring==d&&fromScan.link==null);
  fromScan.scan.onScanResult(1,old);check(fromScan.scan!=null);
  BluetoothDevice refresh=new BluetoothDevice(addr);fromScan.scan.onScanResult(1,signal(refresh));
  check(fromScan.link==null);tick(fromScan,Radio.SCAN_DRAIN_MS);
  check(fromScan.link.dev==refresh&&!fromScan.link.automatic&&fromScan.reacquiring==null);
  fromScan.cancelRegistration();
  fromScan.search();fromScan.adapter.discovering=true;
  ScanCallback stoppedScan=fromScan.scan;
  stoppedScan.onScanResult(1,signal(refresh));fromScan.choose(addr);
  check(fromScan.adapter.stops==1&&fromScan.scan==null);
  tick(fromScan,450);check(fromScan.link==null);
  stoppedScan.onScanResult(1,signal(d));
  fromScan.adapter.discovering=false;tick(fromScan,150);
  check(fromScan.link!=null&&fromScan.link.dev==refresh);
  fromScan.cancelRegistration();fromScan.search();
  fromScan.adapter.discovering=true;
  fromScan.scan.onScanResult(1,signal(d));fromScan.choose(addr);
  fromScan.cancelRegistration();tick(fromScan,3000);check(fromScan.link==null&&!fromScan.registering());
  fromScan.search();check(fromScan.scan==null);
  fromScan.choose(addr);check(fromScan.registering()&&fromScan.scan==null);
  fromScan.cancelRegistration();tick(fromScan,Radio.SCAN_WINDOW_MS);check(fromScan.scan==null);
  fromScan.search();fromScan.scan.onScanResult(1,signal(d));fromScan.choose(addr);
  tick(fromScan,Radio.DISCOVERY_DRAIN_MS);check(fromScan.link!=null&&fromScan.link.dev==d);
  fromScan.cancelRegistration();
  System.out.println("PASS non-overlapping fresh/reacquired scan, Classic discovery release, bounded wait, cancellation, stale callbacks");
  Radio burst=new Radio(new Front());
  for(int i=0;i<5;i++){burst.search();check(burst.scan!=null);burst.stopScan();}
  burst.saved=addr;
  tick(burst,0);check(burst.scan==null&&burst.link==null);
  tick(burst,Radio.SCAN_WINDOW_MS-1);check(burst.scan==null);
  tick(burst,1);check(burst.scan!=null);reappear(burst,d);
  check(burst.link!=null&&!burst.link.automatic);
  System.out.println("PASS throttle rapid rescans and resume automatically at next available slot");
  Radio missing=client();BluetoothGatt transport=missing.link;
  BluetoothManager.connected="99:22:33:44:55:66";
  tick(missing,2500);check(transport.setup.isEmpty());
  BluetoothManager.connected=transport.dev.address;
  tick(missing,2500);
  if(!transport.setup.equals("S"))throw new AssertionError("connected in Android but no service request after 5s");
  check(!missing.machine.confirmed&&missing.saved.isEmpty()&&transport.trace.isEmpty());
  missing.cb.onConnectionStateChange(transport,0,2);check(transport.setup.equals("S"));
  missing.cb.onServicesDiscovered(transport,0);missing.cb.onMtuChanged(transport,185,0);
  enabled(missing,transport.rx);sent(missing);frame(missing,transport.rx,info);
  check(missing.machine.confirmed&&missing.saved.equals(transport.dev.address));
  missing=client();transport=missing.link;tick(missing,3000);tick(missing,Radio.FIRST_LINK_MS);
  check(transport.closed&&transport.trace.isEmpty()&&missing.saved.isEmpty());
  BluetoothManager.connected="";
  System.out.println("PASS missed connected event, unrelated link ignored, late callback and no registration from system state alone");
  // Android service loss in the supplied 2.0.0 report, followed by ON.
  Radio lost=client();BluetoothGatt orphan=lost.link;
  tick(lost,2783);lost.adapter.enabled=false;tick(lost,120);
  check(orphan.closed&&!lost.registering()&&lost.names.isEmpty()&&lost.found.isEmpty());
  check(lost.line.contains("중단")&&lost.retryChoice==null);
  lost.adapter.enabled=true;lost.cb.onConnectionStateChange(orphan,0,2);
  tick(lost,60000);check(lost.link==null&&lost.scan==null&&lost.saved.isEmpty());
  lost.search();lost.scan.onScanResult(1,signal(orphan.dev));lost.choose(orphan.dev.address);
  tick(lost,Radio.SCAN_DRAIN_MS);check(lost.link!=null);
  lost.adapterStopped();check(!lost.registering()&&lost.link==null);
  Radio between=client();tick(between,Radio.FIRST_LINK_MS);
  check(between.retryChoice!=null);between.adapterStopped();tick(between,60000);
  check(between.link==null&&!between.registering()&&between.scan==null);
  Radio remembered=client();remembered.saved=remembered.target;
  remembered.adapterStopped();check(remembered.link==null&&!remembered.saved.isEmpty());
  tick(remembered,0);check(remembered.scan!=null&&!remembered.searching());
  remembered.forget();check(remembered.scan==null&&remembered.saved.isEmpty());
  System.out.println("PASS adapter loss, silent OFF, stale GATT, retry cancellation, manual restart and saved policy");
  Radio pending=client();BluetoothGatt stale=pending.link;check(!stale.automatic);
  tick(pending,Radio.FIRST_LINK_MS);tick(pending,2000);ScanCallback scan=pending.scan;
  check(stale.closed&&pending.link==null&&pending.registering()&&scan!=null);
  scan.onScanResult(1,signal(new BluetoothDevice("99:22:33:44:55:66")));
  check(pending.link==null);pending.cancelRegistration();scan.onScanResult(1,signal(stale.dev));
  tick(pending,45000);check(pending.link==null&&!pending.registering());
  pending=client();stale=pending.link;tick(pending,Radio.FIRST_LINK_MS);tick(pending,2000);
  BluetoothDevice nearby=new BluetoothDevice(stale.dev.address);
  pending.scan.onScanResult(1,signal(nearby));tick(pending,350);BluetoothGatt registered=first(pending);
  check(!registered.automatic&&registered.dev==nearby);frame(pending,registered.rx,info);
  check(pending.machine.confirmed&&pending.saved.equals(stale.dev.address));
  pending.cb.onConnectionStateChange(registered,0,0);tick(pending,2000);
  check(!pending.machine.confirmed&&!pending.searching()&&!pending.registering());
  ScanCallback previous=pending.scan;
  previous.onScanResult(1,signal(new BluetoothDevice("99:22:33:44:55:66")));
  previous.onScanResult(1,new ScanResult(){
   boolean isConnectable(){return false;}BluetoothDevice getDevice(){return nearby;}
  });
  check(pending.scan==previous&&pending.link==null);
  BluetoothDevice freshDevice=new BluetoothDevice(nearby.address);
  reappear(pending,freshDevice);
  pending.cb.onConnectionStateChange(registered,0,0);
  check(pending.link!=null);
  pending.cb.onConnectionStateChange(pending.link,133,0);tick(pending,4000);
  check(pending.reacquiring!=null);pending.scan.onScanFailed(2);tick(pending,350);
  check(pending.link==null&&pending.scan==null);
  tick(pending,8000);ScanCallback expired=pending.scan;
  tick(pending,30000);check(pending.link==null&&pending.scan==null);
  tick(pending,15000);check(pending.scan!=null&&pending.scan!=expired);
  expired.onScanResult(1,signal(freshDevice));check(pending.link==null);
  reappear(pending,freshDevice);BluetoothGatt back=first(pending);
  frame(pending,back.rx,info);check(pending.machine.confirmed&&pending.attempt==0);
  Radio cold=new Radio(pending.app);tick(cold,0);reappear(cold,freshDevice);
  BluetoothGatt impostor=first(cold);frame(cold,impostor.rx,notification(40521,"J15DIFFERENT1"));
  check(!cold.machine.confirmed&&impostor.closed&&cold.identity.equals(pending.identity));
  tick(cold,2000);ScanCallback cancelled=cold.scan;cold.forget();
  cancelled.onScanResult(1,signal(freshDevice));tick(cold,30000);
  check(cold.scan==null&&cold.link==null&&cold.saved.isEmpty());
  System.out.println("PASS saved address rescan, timeout, scan error, stale events, cold boot, identity and forget");
  pending=client();tick(pending,Radio.FIRST_LINK_MS);tick(pending,2000);scan=pending.scan;
  for(int i=0;i<11;i++){
   tick(pending,7500);check(scan==pending.scan&&pending.registering()&&pending.link==null);
  }
  scan.onScanResult(1,signal(nearby));tick(pending,350);
  BluetoothGatt returned=first(pending);check(!returned.automatic);
  frame(pending,returned.rx,info);check(pending.machine.confirmed&&pending.scan==null);
  pending=client();tick(pending,Radio.FIRST_LINK_MS);tick(pending,2000);scan=pending.scan;
  tick(pending,82000);pending.cancelRegistration();scan.onScanResult(1,signal(nearby));
  tick(pending,10000);check(!pending.registering()&&pending.link==null&&pending.scan==null);
  pending=client();tick(pending,Radio.FIRST_LINK_MS);tick(pending,2000);
  pending.scan.onScanResult(1,signal(nearby));tick(pending,350);
  BluetoothGatt denied=pending.link;check(!denied.automatic);tick(pending,Radio.FIRST_LINK_MS);
  check(denied.closed&&denied.trace.isEmpty()&&!pending.registering()&&pending.link==null);
  String stopped=pending.line;
  check(stopped.contains("직접 연결 시간 초과")&&stopped.contains("두 번 모두"));
  pending.cb.onConnectionStateChange(denied,0,2);
  for(int i=0;i<120;i++)tick(pending,1000);
  check(stopped.equals(pending.line)&&pending.scan==null&&pending.link==null&&pending.saved.isEmpty());
  pending.choose(nearby.address);reappear(pending,nearby);check(pending.link!=null&&pending.linkFailures==0);
  tick(pending,22000);check(!pending.link.closed);
  BluetoothGatt late=first(pending);frame(pending,late.rx,info);check(pending.machine.confirmed);
  pending=client();pending.cb.onConnectionStateChange(pending.link,133,0);tick(pending,2000);
  pending.scan.onScanResult(1,signal(nearby));check(pending.link==null);tick(pending,350);
  check(!pending.link.automatic);
  pending.cb.onConnectionStateChange(pending.link,62,0);tick(pending,60000);
  check(!pending.registering()&&pending.line.contains("(133)")&&pending.line.contains("(62)"));
  pending=client();tick(pending,Radio.FIRST_LINK_MS);tick(pending,2000);scan=pending.scan;
  tick(pending,Radio.SIGNAL_WAIT_MS);scan.onScanResult(1,signal(nearby));tick(pending,60000);
  check(!pending.registering()&&pending.link==null&&pending.scan==null&&pending.line.contains("90초"));
  System.out.println("PASS visible but unreachable peer stops, delayed direct success, no stale retry, radio status and absent peer expiry");
  // A recovered radio link still has its own service/MTU retry budget.
  pending=client();tick(pending,Radio.FIRST_LINK_MS);tick(pending,2000);pending.scan.onScanResult(1,signal(nearby));tick(pending,350);
  pending.cb.onConnectionStateChange(pending.link,0,2);tick(pending,10000);
  check(pending.registering());tick(pending,4000);reappear(pending,nearby);BluetoothGatt last=pending.link;
  pending.cb.onConnectionStateChange(last,0,2);pending.cb.onMtuChanged(last,185,0);
  check(last.setup.equals("MS"));pending.cb.onServicesDiscovered(last,0);
  enabled(pending,last.rx);sent(pending);frame(pending,last.rx,info);check(pending.machine.confirmed);
  System.out.println("PASS direct timeout, exact-address scan, direct only, saved reconnect, no signal, cancellation, stale callback");
  // In 1.8.0 even a valid connection arriving at 14s had half a second
  // left for discovery. Each transition now starts its own timeout.
  Radio r=client();BluetoothGatt g=r.link;
  tick(r,14900);check(!g.closed&&g.setup.isEmpty());
  r.cb.onConnectionStateChange(g,0,2);tick(r,9600);
  check(g.setup.equals("S")&&!g.closed);r.cb.onServicesDiscovered(g,0);
  tick(r,3900);check(g.setup.equals("SM")&&g.trace.isEmpty());
  r.cb.onMtuChanged(g,185,0);r.cb.onConnectionStateChange(g,0,2);
  r.cb.onServicesDiscovered(g,0);r.cb.onMtuChanged(g,185,0);
  check(g.setup.equals("SM"));trace(g,"FFE2");
  enabled(r,g.rx);sent(r);frame(r,g.rx,info);check(r.machine.confirmed);

  // First attempt fails before the handshake. Recover only on the chosen device.
  for(int fault=0;fault<3;fault++){
   r=client();g=r.link;
   if(fault>0)r.cb.onConnectionStateChange(g,0,2);
   if(fault==2)r.cb.onServicesDiscovered(g,0);
   tick(r,new int[]{Radio.FIRST_LINK_MS,10000,4000}[fault]);
   check(r.line.startsWith(new String[]{"직접 연결","Studio 서비스 조회","전송 크기 확인"}[fault]));
   check(g.closed&&r.registering()&&r.retryChoice==g.dev&&r.saved.isEmpty());
   tick(r,2000);
   if(fault==0){r.scan.onScanResult(1,signal(g.dev));tick(r,Radio.SCAN_DRAIN_MS);check(!r.link.automatic);BluetoothGatt f=first(r);frame(r,f.rx,info);check(r.machine.confirmed);continue;}
   reappear(r,g.dev);BluetoothGatt fresh=r.link;check(fresh!=g&&fresh.dev==g.dev);
   r.cb.onMtuChanged(g,185,0);r.cb.onServicesDiscovered(g,0);
   check(fresh.setup.isEmpty()&&r.mtu==23);
   r.cb.onConnectionStateChange(fresh,0,2);check(fresh.setup.equals("M"));
   tick(r,1799);check(fresh.setup.equals("M"));tick(r,1);
   check(fresh.setup.equals("MS"));
   if(fault==1)r.cb.onMtuChanged(fresh,185,0);
   r.cb.onServicesDiscovered(fresh,0);
   if(fault==2)r.cb.onMtuChanged(fresh,185,0);
   trace(fresh,"FFE2");enabled(r,fresh.rx);sent(r);frame(r,fresh.rx,info);
   check(r.machine.confirmed&&!r.registering()&&r.saved.equals(g.dev.address));
  }
  r=client();g=r.link;r.cb.onConnectionStateChange(g,0,2);
  r.cb.onMtuChanged(g,185,0);r.cb.onMtuChanged(g,185,0);
  check(g.setup.equals("S"));r.cb.onServicesDiscovered(g,0);
  check(g.setup.equals("S"));trace(g,"FFE2");
  r.cancelRegistration();enabledStale(r,g);tick(r,60000);
  check(r.link==null&&!r.registering()&&r.saved.isEmpty());
  r=client();g=r.link;g.acceptServices=false;r.cb.onConnectionStateChange(g,0,2);
  check(g.closed&&r.registering());r.cancelRegistration();tick(r,30000);check(r.link==null);
  r=client();g=r.link;g.acceptMtu=false;r.cb.onConnectionStateChange(g,0,2);r.cb.onServicesDiscovered(g,0);
  check(g.closed&&r.registering()&&g.trace.isEmpty());tick(r,2000);reappear(r,g.dev);
  g=r.link;g.acceptMtu=false;r.cb.onConnectionStateChange(g,0,2);
  check(g.setup.equals("MS"));r.cb.onServicesDiscovered(g,0);tick(r,60000);
  check(g.closed&&r.link==null&&!r.registering()&&!r.machine.confirmed);
  r=client();g=r.link;r.cb.onConnectionStateChange(g,0,2);r.cb.onServicesDiscovered(g,0);
  r.cb.onMtuChanged(g,23,0);check(g.closed&&g.trace.isEmpty()&&r.saved.isEmpty());
  // Android accepts MTU requests but never delivers either callback.
  // Only an intact notification can establish a conservative payload limit.
  for(boolean fragmented:new boolean[]{false,true}){
   r=client();g=r.link;r.cb.onConnectionStateChange(g,0,2);r.cb.onServicesDiscovered(g,0);
   tick(r,4000);tick(r,2000);reappear(r,g.dev);g=r.link;r.cb.onConnectionStateChange(g,0,2);
   tick(r,1800);r.cb.onServicesDiscovered(g,0);tick(r,4000);
   check(g.setup.equals("MS")&&r.mtu==23);enabled(r,g.rx);sent(r);trace(g,"FFE2 8100");
   frame(r,g.rx,ack);check(!r.machine.confirmed&&r.mtu==23);
   if(fragmented){
    for(int i=0;i<info.length;i+=20)frame(r,g.rx,Arrays.copyOfRange(info,i,Math.min(i+20,info.length)));
    check(g.closed&&r.saved.isEmpty()&&!r.machine.confirmed);
   }else{
    frame(r,g.rx,info);check(r.machine.confirmed&&r.mtu==info.length+3);
    check(!r.send(new byte[info.length+1]));
    r.cb.onMtuChanged(g,185,0);check(r.mtu==185);trace(g,"FFE2 8100");
   }
  }
  r=client();g=r.link;r.cb.onConnectionStateChange(g,0,2);g.rx.d=null;r.cb.onServicesDiscovered(g,0);
  check(g.setup.equals("SS"));g.rx.d=new BluetoothGattDescriptor(g.rx);r.cb.onServicesDiscovered(g,0);
  check(g.setup.equals("SSM"));r.cb.onMtuChanged(g,185,0);trace(g,"FFE2");
  System.out.println("PASS independent deadlines, both GATT orders, absent/late/duplicate events, rejected requests, cancel, short MTU and rediscovery");
 }
 static ScanResult signal(BluetoothDevice dev){return new ScanResult(){String getDeviceName(){return "XBLOOM Test";}BluetoothDevice getDevice(){return dev;}};}
 static void enabledStale(Radio r,BluetoothGatt g){
  r.cb.onDescriptorWrite(g,g.rx.d,0);r.cb.onCharacteristicChanged(g,g.rx,info);
 }
 static void tests(){
  setupTests();
  Radio history=client();
  history.cb.onConnectionStateChange(history.link,133,0);
  String report=String.join("\n",new Radio(history.app).events);
  check(report.contains("CONNECT mode=direct")&&report.contains("status=133 state=0"));
  check(!report.contains("11:22:33")&&!report.contains("XBLOOM Test"));
  for(int i=0;i<210;i++)history.trace("TEST "+i);
  check(new Radio(history.app).events.size()==192&&!history.events.getFirst().contains("TEST 0"));
  System.out.println("PASS persistent bounded connection history, native error code, no address/name");
  Radio r=client();BluetoothGatt g=first(r);
  frame(r,g.rx,info);tick(r,30000);check(r.machine.confirmed);trace(g,"FFE2 8100");

  int[] refresh={0};
  r.statusChanged=()->refresh[0]++;
  byte[] ready=Studio.packet(8023,Studio.le(4).putInt(31).array());
  ready[1]=2;ready[2]=7;ready[9]=(byte)193;
  int crc=Studio.crc(ready,ready.length-2);
  ready[14]=(byte)crc;ready[15]=(byte)(crc>>8);
  r.machine.enter(Studio.LOAD);
  frame(r,g.rx,ready);
  check(refresh[0]==1&&r.machine.phase==Studio.READY);
  frame(r,g.rx,ready);check(refresh[0]==1);
  r.cb.onConnectionStateChange(g,0,0);
  check(refresh[0]==2&&r.machine.phase==Studio.CHECK);
  frame(r,g.rx,ready);check(refresh[0]==2);trace(g,"FFE2 8100");
  System.out.println("PASS immediate READY/disconnect refresh, repeated status and stale events coalesced");
  tick(r,2000);reappear(r,new BluetoothDevice(g.dev.address));
  BluetoothGatt recovery=first(r);
  frame(r,recovery.rx,stateFrame(65));
  check(!r.machine.confirmed&&r.machine.phase==Studio.CHECK);
  frame(r,recovery.rx,info);
  check(r.machine.confirmed&&r.machine.phase==Studio.CHECK);
  for(int v:new int[]{31,34,16}){
   frame(r,recovery.rx,stateFrame(v));tick(r,1000);
   r.machine.start(r.machine.serial);
   check(r.machine.phase==Studio.CHECK&&r.machine.canAbort());
  }
  trace(recovery,"FFE2 8100"); // reconnecting alone sends no control
  r.machine.cancel();sent(r);trace(recovery,"FFE2 8100 4507");
  frame(r,recovery.rx,stateFrame(65));tick(r,1000);
  check(r.machine.phase==Studio.ERROR&&!r.machine.locked());
  trace(recovery,"FFE2 8100 4507");
  {
   Radio q=client();BluetoothGatt old=first(q);frame(q,old.rx,info);
   Studio m=q.machine;m.recipe=new Studio.Recipe();m.recipe.dose=15;m.recipe.pours=new int[][]{{180,93,30,2,0}};
   m.recipe.grind=60;m.enter(Studio.START);frame(q,old.rx,stateFrame(34));
   int[] changed={0};q.statusChanged=()->changed[0]++;
   frame(q,old.rx,notification(40506,""));check(changed[0]==1&&m.grinder==Studio.GRINDING);
   frame(q,old.rx,notification(40507,""));check(changed[0]==2&&m.grinder==Studio.GRIND_ENDED);
   frame(q,old.rx,stateFrame(16));
   long start=m.pourAt;check(m.phase==Studio.RUN);
   q.cb.onConnectionStateChange(old,133,0);tick(q,2000);reappear(q,new BluetoothDevice(old.dev.address));
   BluetoothGatt next=first(q);frame(q,next.rx,stateFrame(16));check(m.phase==Studio.CHECK);
   frame(q,next.rx,info);check(m.phase==Studio.CHECK);frame(q,next.rx,stateFrame(16));
   check(m.phase==Studio.RUN&&m.pourAt==start);frame(q,next.rx,stateFrame(36));
   check(m.phase==Studio.DONE);trace(next,"FFE2 8100");
  }
  for(int phase:new int[]{Studio.LOAD,Studio.READY,Studio.START,Studio.RUN,Studio.STOP}){
   Radio q=client();BluetoothGatt old=first(q);frame(q,old.rx,info);
   Studio m=q.machine;m.enter(phase);m.borrowed=true;m.stopPending=phase==Studio.STOP;
   if(phase==Studio.RUN)frame(q,old.rx,stateFrame(15));
   q.cb.onConnectionStateChange(old,133,0);int token=m.serial;
   check(m.phase==Studio.CHECK&&m.locked()&&m.linkLost&&!m.stopPending&&!m.borrowed);
   tick(q,2000);q.scan.onScanResult(1,signal(new BluetoothDevice("77:22:33:44:55:66")));
   check(q.scan!=null&&q.link==null);reappear(q,new BluetoothDevice(old.dev.address));
   BluetoothGatt wrong=first(q);frame(q,wrong.rx,stateFrame(1));frame(q,wrong.rx,notification(40521,"J15DIFFERENT1"));
   check(wrong.closed&&m.serial==token&&!m.confirmed&&m.phase==Studio.CHECK);
   tick(q,4000);reappear(q,new BluetoothDevice(old.dev.address));BluetoothGatt next=first(q);
   q.cb.onCharacteristicChanged(old,old.rx,stateFrame(1));
   frame(q,next.rx,info);tick(q,40000);check(m.phase==Studio.CHECK&&m.confirmed);
   check(m.canAcknowledge()&&!m.acknowledgeStopped(token-1));
   frame(q,next.rx,stateFrame(34));check(!m.acknowledgeStopped(token));
   frame(q,next.rx,stateFrame(1));tick(q,10000);check(!m.locked()&&m.phase==Studio.ERROR);
   check(!m.acknowledgeStopped(token)&&m.fault==(phase==Studio.RUN?15:0));
   trace(next,"FFE2 8100");
  }
  System.out.println("PASS reconnect from LOAD/READY/START/RUN/STOP, identity, stale callbacks, retained fault and no control replay");

  r=client();g=first(r);frame(r,g.rx,Arrays.copyOf(info,20));
  frame(r,g.rx,info);
  check(r.machine.confirmed);trace(g,"FFE2 8100");

  r=client();g=first(r);tick(r,4999);trace(g,"FFE2 8100");tick(r,1);trace(g,"FFE2 8100 read");
  read(r,false);trace(g,"FFE2 8100 read FFE2");
  enabled(r,g.aux);trace(g,"FFE2 8100 read FFE2");
  enabled(r,g.rx);enabled(r,g.aux);sent(r);trace(g,"FFE2 8100 read FFE2 FFE3 8100");
  tick(r,1199);check(!r.writing);tick(r,1);trace(g,"FFE2 8100 read FFE2 FFE3 8100 8100+response");sent(r);
  frame(r,g.aux,Arrays.copyOf(info,17));check(!r.machine.confirmed);
  frame(r,g.aux,Arrays.copyOfRange(info,17,info.length));check(r.machine.confirmed&&r.saved.equals(g.dev.address));

  // Receipt alone never authorizes control, nor should it provoke a write request.
  r=client();g=first(r);frame(r,g.rx,ack);check(!r.machine.confirmed&&r.saved.isEmpty());
  check(!r.send(Studio.packet(8002)));tick(r,5000);enabled(r,g.aux);sent(r);tick(r,1200);
  trace(g,"FFE2 8100 FFE3 8100");tick(r,3800);check(g.closed&&r.link==null);
  tick(r,649);check(r.link==null);tick(r,1);reappear(r,g.dev);check(r.link.getDevice()==g.getDevice());
  BluetoothGatt warm=discover(r);enabled(r,warm.rx);enabled(r,warm.aux);sent(r);
  trace(warm,"FFE2 FFE3 8100");
  r.cb.onCharacteristicChanged(g,g.rx,info);check(!r.machine.confirmed);
  tick(r,5000);read(r,true);sent(r);tick(r,1200);trace(warm,"FFE2 FFE3 8100 read 8100");
  frame(r,warm.aux,info);check(r.machine.confirmed);

  r=client();g=first(r);tick(r,5000);read(r,true);enabled(r,g.aux);sent(r);
  frame(r,g.aux,ack);tick(r,1200);trace(g,"FFE2 8100 read FFE3 8100");
  frame(r,g.rx,info);check(r.machine.confirmed);

  r=client();g=first(r);tick(r,5000);frame(r,g.rx,info);read(r,false);tick(r,5000);
  trace(g,"FFE2 8100 read");check(r.machine.confirmed);
  r=client();g=first(r);tick(r,5000);read(r,true);frame(r,g.rx,info);enabled(r,g.aux);
  trace(g,"FFE2 8100 read FFE3");check(r.machine.confirmed);

  r=client();r.link.tx.props=8;r.link.aux=null;g=discover(r);enabled(r,g.rx);sent(r);tick(r,5000);
  read(r,true);sent(r);tick(r,1200);trace(g,"FFE2 8100+response read 8100+response");tick(r,3800);
  check(r.line.contains("C7")||r.fastNext);tick(r,650);reappear(r,g.dev);warm=discover(r);enabled(r,warm.rx);enabled(r,warm.aux);sent(r);
  tick(r,5000);read(r,true);sent(r);tick(r,5000);tick(r,20000);
  check(r.link==null&&r.line.contains("C7")&&!r.machine.confirmed&&r.saved.isEmpty());

  r=client();g=first(r);tick(r,5000);read(r,false);r.cb.onDescriptorWrite(g,g.rx.d,5);
  check(g.closed&&r.line.startsWith("C5"));trace(g,"FFE2 8100 read FFE2");
  r=client();g=first(r);r.identity="J15DIFFERENT1";frame(r,g.rx,info);check(g.closed&&r.saved.isEmpty()&&r.retryChoice==null);
  r=client();g=first(r);byte[] damaged=info.clone();damaged[12]^=1;frame(r,g.rx,damaged);check(!r.machine.confirmed);
  tick(r,5000);read(r,true);enabled(r,g.aux);sent(r);tick(r,1200);sent(r);tick(r,4999);
  check(!g.closed);tick(r,1);check(g.closed&&r.fastNext);
  r=client();g=first(r);frame(r,g.rx,notification(40521,"J20TEST123456"));
  check(g.closed&&r.line.startsWith("C8")&&r.retryChoice==null);
  r=client();g=first(r);frame(r,g.rx,ack);tick(r,5000);enabled(r,g.aux);sent(r);tick(r,5000);
  check(r.fastNext);r.forget();tick(r,3000);check(r.link==null&&r.retryChoice==null);

  // Same-device recovery also works after a previously successful registration.
  r=client();g=first(r);frame(r,g.rx,info);String id=r.identity;
  r.cb.onConnectionStateChange(g,0,0);tick(r,2000);reappear(r,g.dev);g=first(r);
  tick(r,5000);read(r,true);r.cb.onDescriptorWrite(g,g.aux.d,5);sent(r);tick(r,1200);sent(r);
  tick(r,5000);check(r.fastNext);tick(r,650);reappear(r,g.dev);warm=discover(r);
  check(warm.dev==g.dev);enabled(r,warm.rx);enabled(r,warm.aux);sent(r);frame(r,warm.aux,info);
  check(r.machine.confirmed&&id.equals(r.identity));trace(warm,"FFE2 FFE3 8100");

  System.out.println("PASS Android "+Build.VERSION.SDK_INT+": initial, CCCD, FFE3, ACK-only, write modes, 650ms recovery, fragmented/late/stale identity, C5/C7 and no brew");
 }
 public static void main(String[] args)throws Exception{
  if(args.length==0){ack=notification(8100,"");info=notification(40521,"J15TEST123456");}
  else for(String line:Files.readAllLines(Path.of(args[0]))){
   if(line.isBlank())continue;
   byte[] frame=HexFormat.of().parseHex(line.trim());
   if(Studio.cmd(frame)==8100)ack=frame;
   if(Studio.cmd(frame)==40521&&!Studio.identity(frame).isEmpty())info=frame;
  }
  check(ack!=null&&info!=null);
  for(int api:new int[]{33,30}){Build.VERSION.SDK_INT=api;tests();}
 }
}
