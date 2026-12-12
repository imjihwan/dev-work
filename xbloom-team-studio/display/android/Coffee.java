package kr.ncax.coffeedesk;
import android.app.*;
import android.os.*;
import android.widget.*;
import android.view.*;
import android.webkit.*;
import android.bluetooth.*;
import android.bluetooth.le.*;
import android.content.pm.PackageManager;
import android.Manifest;
import android.annotation.SuppressLint;
import java.io.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONObject;
@SuppressLint({"MissingPermission","SetJavaScriptEnabled"})
public class Coffee extends Activity {
 static final UUID SERVICE=UUID.fromString("f5238ada-3496-4678-914a-cd9403fea503");
 static final UUID CHANNEL=UUID.fromString("f5238adb-3496-4678-914a-cd9403fea503");
 static final String[] PERMS={Manifest.permission.BLUETOOTH_SCAN,Manifest.permission.BLUETOOTH_CONNECT};
 final ExecutorService worker=Executors.newSingleThreadExecutor();
 final Handler ui=new Handler(Looper.getMainLooper());
 final AtomicBoolean busy=new AtomicBoolean();
 volatile Link active;
 volatile boolean closing;
 WebView web;
 BluetoothLeScanner scanner;
 ScanCallback scan;
 String pin;
 final Map<String,BluetoothDevice> found=new LinkedHashMap<>();
 @Override protected void onCreate(Bundle b){
  super.onCreate(b);
  web=new WebView(this);
  web.setOnApplyWindowInsetsListener((v,w)->{
   android.graphics.Insets a=w.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
   v.setPadding(a.left,a.top,a.right,a.bottom);return w;
  });
  setContentView(web);web.setBackgroundColor(0xfff4f0e9);
  WebSettings cfg=web.getSettings();cfg.setJavaScriptEnabled(true);cfg.setAllowFileAccess(false);
  cfg.setAllowContentAccess(false);cfg.setBlockNetworkLoads(true);
  web.setWebViewClient(new WebViewClient(){
   @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return true;}
  });
  web.setWebChromeClient(new WebChromeClient());
  web.addJavascriptInterface(new Bridge(),"Panel");
  try(InputStream in=getAssets().open("phone.html");ByteArrayOutputStream out=new ByteArrayOutputStream()){
   byte[] buf=new byte[8192];int n;while((n=in.read(buf))!=-1)out.write(buf,0,n);
   web.loadDataWithBaseURL("https://appassets.androidplatform.net/",out.toString("UTF-8"),"text/html","utf-8",null);
  }catch(Exception e){finish();}
 }
 void event(String type,String text){
  ui.post(()->{if(!closing)web.evaluateJavascript("window.panelEvent("+JSONObject.quote(type)+","+JSONObject.quote(text)+")",null);});
 }
 final class Bridge{
  @JavascriptInterface public void connect(String code){
   if(!code.matches("[0-9]{4}")||!busy.compareAndSet(false,true))return;
   ui.post(()->{
    closeLink();pin=code;
    for(String p:PERMS)if(checkSelfPermission(p)!=PackageManager.PERMISSION_GRANTED){requestPermissions(PERMS,71);return;}
    search();
   });
  }
  @JavascriptInterface public void save(String s){
   if(!busy.compareAndSet(false,true))return;
   Link l=active;if(l==null||l.menu==null){fail("패널에 다시 연결하세요.");return;}
   worker.execute(()->{try{
    String result=l.menu.save(s);if(active!=l)return;
    busy.set(false);event("saved",result);
   }catch(Exception e){if(active==l)fail("저장을 확인하지 못했습니다. 다시 연결해 패널의 목록을 확인하세요.");}});
  }
 }
 public void onRequestPermissionsResult(int code,String[] p,int[] results){
  super.onRequestPermissionsResult(code,p,results);
  if(code!=71)return;
  for(String perm:PERMS)if(checkSelfPermission(perm)!=PackageManager.PERMISSION_GRANTED){fail("근처 기기 권한이 필요합니다.");return;}
  search();
 }
 void fail(String msg){
  ui.post(()->{if(closing)return;closeLink();busy.set(false);event("error",msg);});
 }
 void closeLink(){
  Link l=active;active=null;
  if(l!=null){l.closed=true;l.events.offer(new byte[0]);if(l.gatt!=null){try{l.gatt.disconnect();l.gatt.close();}catch(Exception ignored){}}}
 }
 void stopScan(){
  if(scan!=null&&scanner!=null)try{scanner.stopScan(scan);}catch(Exception ignored){}
  scan=null;
 }
 void search(){
  try{
   BluetoothAdapter adapter=getSystemService(BluetoothManager.class).getAdapter();
   if(adapter==null||!adapter.isEnabled()){fail("휴대폰 블루투스를 켜 주세요.");return;}
   scanner=adapter.getBluetoothLeScanner();found.clear();
   scan=new ScanCallback(){
    public void onScanResult(int t,ScanResult r){
     if(scan!=this)return;
     String name=r.getScanRecord()==null?null:r.getScanRecord().getDeviceName();
     found.put((name==null?"NCAX":name)+"  ·  "+r.getDevice().getAddress().substring(12),r.getDevice());
    }
    public void onScanFailed(int e){if(this==scan){stopScan();fail("검색 실패. 잠시 뒤 다시 연결하세요.");}}
   };
   ScanCallback run=scan;
   scanner.startScan(Collections.singletonList(new ScanFilter.Builder().setServiceUuid(new ParcelUuid(SERVICE)).build()),
      new ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY).build(),scan);
   ui.postDelayed(()->{
    if(scan!=run||closing)return;
    stopScan();
    if(found.isEmpty()){fail("패널을 찾지 못했습니다. 로고를 3초간 누른 뒤 손을 떼세요.");return;}
    if(found.size()==1){connectTo(found.values().iterator().next());return;}
    String[] names=found.keySet().toArray(new String[0]);
    new AlertDialog.Builder(this).setTitle("관리할 패널을 선택하세요").setItems(names,(d,i)->connectTo(found.get(names[i]))).setOnCancelListener(d->fail("연결을 취소했습니다.")).show();
   },4000);
  }catch(Exception e){stopScan();fail("블루투스와 근처 기기 권한을 확인하세요.");}
 }
 void connectTo(BluetoothDevice device){
  String code=pin;pin=null;
  event("progress","패널에서 레시피를 읽고 있습니다…");
  Link l=new Link();active=l;
  worker.execute(()->{
   try{
    l.gatt=device.connectGatt(this,false,l,BluetoothDevice.TRANSPORT_LE);l.waitOK();
    if(!l.gatt.discoverServices())throw new IOException();l.waitOK();
    l.c=l.gatt.getService(SERVICE).getCharacteristic(CHANNEL);
    if(l.gatt.requestMtu(185))l.waitOK();
    l.menu=new WireMenu(l,code,l.mtu);String raw=l.menu.load();
    if(active!=l)return;
    busy.set(false);event("loaded",raw);
   }catch(Exception e){if(active==l)fail("패널의 앱 전용 코드 4자리를 확인하세요. 5회 오류 시 관리가 종료됩니다.");}
  });
 }
 final class Link extends BluetoothGattCallback implements WireMenu.Channel {
  final BlockingQueue<byte[]> events=new LinkedBlockingQueue<>();
  volatile BluetoothGatt gatt; BluetoothGattCharacteristic c;
  volatile boolean closed; volatile int mtu=23; WireMenu menu;
  void result(int status){events.offer(status==0?new byte[]{1}:new byte[0]);}
  public void onConnectionStateChange(BluetoothGatt g,int status,int state){
   if(active!=this)return;
   if(state==BluetoothProfile.STATE_CONNECTED&&status==0)result(0);
   if(state==BluetoothProfile.STATE_DISCONNECTED||status!=0){
    closed=true;result(1);
    ui.post(()->{if(active==this){closeLink();busy.set(false);event("error","연결이 끊어졌습니다. 다시 연결해 목록을 확인하세요.");}});
   }
  }
  public void onServicesDiscovered(BluetoothGatt g,int status){result(status);}
  public void onMtuChanged(BluetoothGatt g,int size,int status){
    if(status==0)mtu=size;if(menu==null)result(0);
  }
  public void onCharacteristicWrite(BluetoothGatt g,BluetoothGattCharacteristic v,int status){result(status);}
  public void onCharacteristicRead(BluetoothGatt g,BluetoothGattCharacteristic v,int status){
   if(status==0&&v.getValue()!=null)events.offer(v.getValue().clone());else result(1);
  }
  byte[] waitOK()throws Exception{
   if(closed)throw new IOException();byte[] b=events.poll(12,TimeUnit.SECONDS);
   if(b==null||b.length==0)throw new IOException();return b;
  }
  public void send(byte[] data)throws Exception{
   c.setWriteType(BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT);c.setValue(data);
   if(closed||!gatt.writeCharacteristic(c))throw new IOException();waitOK();
  }
  public byte[] receive()throws Exception{
   if(closed||!gatt.readCharacteristic(c))throw new IOException();return waitOK();
  }
 }
 @Override protected void onDestroy(){
  closing=true;stopScan();closeLink();worker.shutdownNow();web.destroy();super.onDestroy();
 }
}
