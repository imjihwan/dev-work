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
class BluetoothManager {BluetoothAdapter getAdapter(){return new BluetoothAdapter();}}
class BluetoothAdapter {
 boolean isEnabled(){return true;}
 BluetoothDevice getRemoteDevice(String addr){return new BluetoothDevice(addr);}
 BluetoothLeScanner getBluetoothLeScanner(){return new BluetoothLeScanner();}
}
class BluetoothLeScanner {void startScan(Object f,ScanSettings s,ScanCallback c){}void stopScan(ScanCallback c){}}
class ScanSettings {static final int SCAN_MODE_LOW_LATENCY=2;static class Builder {
 Builder setScanMode(int m){return this;} ScanSettings build(){return new ScanSettings();}
}}
class ScanCallback {}
class ScanResult {
 boolean isConnectable(){return true;}
 ScanResult getScanRecord(){return this;}
 String getDeviceName(){return "";}
 BluetoothDevice getDevice(){return null;}
}
class BluetoothStatusCodes {static final int SUCCESS=0;}
class BluetoothProfile {static final int STATE_CONNECTED=2,STATE_DISCONNECTED=0;}
class BluetoothDevice {
 static final int TRANSPORT_LE=2;
 String address;
 BluetoothDevice(String a){address=a;}
 String getAddress(){return address;}
 BluetoothGatt connectGatt(Front f,boolean b,BluetoothGattCallback cb,int transport){return new BluetoothGatt(this);}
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
 boolean closed;
 List<String> trace=new ArrayList<>();
 BluetoothGatt(BluetoothDevice d){dev=d;}
 BluetoothDevice getDevice(){return dev;}
 BluetoothGattService getService(UUID u){return Radio.SERVICE.equals(u)?this:null;}
 boolean requestMtu(int m){return m==185;}boolean discoverServices(){return true;}
 void disconnect(){}void close(){closed=true;}
 boolean setCharacteristicNotification(BluetoothGattCharacteristic c,boolean on){return on;}
 boolean readDescriptor(BluetoothGattDescriptor d){TestRadio.check(d==rx.d);trace.add("read");return true;}
 int writeDescriptor(BluetoothGattDescriptor d,byte[] value){
  TestRadio.check(!closed&&value[0]==1);trace.add(d==rx.d?"FFE2":"FFE3");return 0;
 }
 boolean writeDescriptor(BluetoothGattDescriptor d){return writeDescriptor(d,d.value)==0;}
 int writeCharacteristic(BluetoothGattCharacteristic c,byte[] frame,int type){
  TestRadio.check(!closed&&c==tx&&Arrays.equals(frame,Studio.hello()));
  trace.add(type==1?"8100":"8100+response");return 0;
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
  r.found.put(addr,new BluetoothDevice(addr));r.names.put(addr,"XBLOOM Test");r.choose(addr);return r;
 }
 static BluetoothGatt discover(Radio r){
  BluetoothGatt g=r.link;r.cb.onConnectionStateChange(g,0,2);r.cb.onMtuChanged(g,185,0);
  r.cb.onServicesDiscovered(g,0);return g;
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
 static void tests(){
  Radio r=client();BluetoothGatt g=first(r);
  frame(r,g.rx,info);tick(r,30000);check(r.machine.confirmed);trace(g,"FFE2 8100");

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
  tick(r,649);check(r.link==null);tick(r,1);check(r.link.getDevice()==g.getDevice());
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
  check(r.line.contains("C7")||r.fastNext);tick(r,650);warm=discover(r);enabled(r,warm.rx);enabled(r,warm.aux);sent(r);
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
  r.cb.onConnectionStateChange(g,0,0);tick(r,2000);g=first(r);
  tick(r,5000);read(r,true);r.cb.onDescriptorWrite(g,g.aux.d,5);sent(r);tick(r,1200);sent(r);
  tick(r,5000);check(r.fastNext);tick(r,650);warm=discover(r);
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
