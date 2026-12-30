package dev.yldash.naver;
import android.app.*;
import android.bluetooth.*;
import android.bluetooth.le.*;
import android.content.*;
import android.os.*;
import android.util.Log;
import java.util.*;

public class BridgeService extends Service {
 static final UUID SERVICE=UUID.fromString("6ab90001-7c4e-4b11-91a9-aec500000001");
 static final UUID WRITE=UUID.fromString("6ab90002-7c4e-4b11-91a9-aec500000001");
 public static volatile String status="계기판 연결 대기";
 static volatile BridgeService instance;
 final Handler h=new Handler(Looper.getMainLooper());
 BluetoothAdapter adapter;BluetoothLeScanner scanner;BluetoothGatt gatt;BluetoothGattCharacteristic characteristic;
 boolean scanning=false,ready=false,stopped=false;int chunk=20,offset=0,sent=0,sentIcon=0;byte[] current,pending,lastSent;long lastProgress,lastSentAt;
 public static void offer(byte[] p){BridgeService s=instance;if(s!=null)s.h.post(()->s.enqueue(p));}
 void setStatus(String s){status=s;Log.i("NaverBridge",s);}
 @Override public void onCreate(){super.onCreate();instance=this;
  NotificationManager nm=getSystemService(NotificationManager.class);nm.createNotificationChannel(new NotificationChannel("bridge","계기판 연결",NotificationManager.IMPORTANCE_LOW));
  PendingIntent pi=PendingIntent.getActivity(this,0,new Intent(this,MainActivity.class),PendingIntent.FLAG_IMMUTABLE);
  startForeground(7,new Notification.Builder(this,"bridge").setSmallIcon(android.R.drawable.ic_menu_directions).setContentTitle("계기판 네이버 연결").setContentText("네이버지도 안내를 계기판으로 전달합니다").setContentIntent(pi).build());
  adapter=getSystemService(BluetoothManager.class).getAdapter();h.post(heartbeat);scan();
 }
 @Override public int onStartCommand(Intent i,int f,int id){return START_NOT_STICKY;}
 @Override public IBinder onBind(Intent i){return null;}
 final Runnable heartbeat=new Runnable(){public void run(){if(stopped)return;
  if(current!=null&&SystemClock.elapsedRealtime()-lastProgress>5000){fail("전송 응답 없음 · 재연결");}
  NaverListener n=NaverListener.instance;if(n!=null)n.refresh();else enqueue(NaverListener.packet(false,"","",null));
  h.postDelayed(this,3000);
 }};
 void scan(){if(stopped||scanning||gatt!=null)return;
  try{if(adapter==null||!adapter.isEnabled()){setStatus("휴대폰 블루투스를 켜 주세요");h.postDelayed(this::scan,5000);return;}
   scanner=adapter.getBluetoothLeScanner();if(scanner==null){h.postDelayed(this::scan,5000);return;}
   scanning=true;setStatus("계기판 검색 중 · LILYGO 전원을 켜 주세요");
   scanner.startScan(Collections.singletonList(new ScanFilter.Builder().setServiceUuid(new ParcelUuid(SERVICE)).build()),new ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY).build(),scanCallback);
   h.postDelayed(()->{if(scanning){stopScan();h.postDelayed(this::scan,3000);}},15000);
  }catch(Exception e){setStatus("블루투스 권한을 확인해 주세요");Log.w("NaverBridge","scan",e);}
 }
 void stopScan(){if(scanning&&scanner!=null)try{scanner.stopScan(scanCallback);}catch(Exception ignored){}scanning=false;}
 final ScanCallback scanCallback=new ScanCallback(){
  @Override public void onScanResult(int type,ScanResult result){h.post(()->{if(!scanning||gatt!=null)return;stopScan();setStatus("계기판 연결 중");try{gatt=result.getDevice().connectGatt(BridgeService.this,false,callback,BluetoothDevice.TRANSPORT_LE);BluetoothGatt expected=gatt;h.postDelayed(()->{if(gatt==expected&&!ready)fail("연결 시간 초과 · 재검색");},15000);}catch(Exception e){fail("연결 실패 · 재검색");}});}
  @Override public void onScanFailed(int code){h.post(()->{scanning=false;setStatus("검색 재시도 · "+code);h.postDelayed(BridgeService.this::scan,5000);});}
 };
 final BluetoothGattCallback callback=new BluetoothGattCallback(){
  @Override public void onConnectionStateChange(BluetoothGatt g,int code,int state){h.post(()->{if(g!=gatt)return;if(code!=BluetoothGatt.GATT_SUCCESS||state==BluetoothProfile.STATE_DISCONNECTED){fail("계기판 연결 끊김 · 재검색");return;}if(state==BluetoothProfile.STATE_CONNECTED&&!g.discoverServices())fail("서비스 검색 실패");});}
  @Override public void onServicesDiscovered(BluetoothGatt g,int code){h.post(()->{if(g!=gatt)return;BluetoothGattService service=g.getService(SERVICE);if(code!=0||service==null){fail("호환 계기판 서비스를 찾지 못했습니다");return;}characteristic=service.getCharacteristic(WRITE);if(characteristic==null){fail("수신 특성 없음");return;}if(!g.requestMtu(247))connected();else h.postDelayed(()->{if(g==gatt&&!ready)connected();},2000);});}
  @Override public void onMtuChanged(BluetoothGatt g,int mtu,int code){h.post(()->{if(g!=gatt)return;if(code==0)chunk=Math.max(20,Math.min(180,mtu-3));if(!ready)connected();});}
  @Override public void onCharacteristicWrite(BluetoothGatt g,BluetoothGattCharacteristic c,int code){h.post(()->{if(g!=gatt||current==null)return;if(code!=0){fail("전송 실패 · 재연결");return;}lastProgress=SystemClock.elapsedRealtime();if(offset>=current.length){if(current[2]==4)sentIcon=(current[5]&255)|((current[6]&255)<<8);else{lastSent=current;lastSentAt=lastProgress;}current=null;sent++;setStatus("계기판 연결됨 · 전송 "+sent+"회");pump();}else writeNext();});}
 };
 void connected(){if(gatt==null||ready)return;ready=true;setStatus("계기판 연결됨 · 네이버 안내 대기");NaverListener n=NaverListener.instance;if(n!=null)n.refresh();else enqueue(NaverListener.latest);pump();}
 void enqueue(byte[] p){if(Arrays.equals(p,current)||(Arrays.equals(p,lastSent)&&SystemClock.elapsedRealtime()-lastSentAt<2000))return;pending=p.clone();pump();}
 void pump(){if(!ready||current!=null||pending==null)return;byte[] image=NaverListener.iconPacket;int wanted=pending.length>=13&&pending[2]==3?((pending[11]&255)|((pending[12]&255)<<8)):0;int available=image==null?0:((image[5]&255)|((image[6]&255)<<8));if(wanted!=0&&wanted==available&&sentIcon!=wanted)current=image.clone();else{current=pending;pending=null;}offset=0;writeNext();}
 void writeNext(){try{int end=Math.min(offset+chunk,current.length);byte[] part=Arrays.copyOfRange(current,offset,end);offset=end;lastProgress=SystemClock.elapsedRealtime();boolean ok;
  if(Build.VERSION.SDK_INT>=33)ok=gatt.writeCharacteristic(characteristic,part,BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT)==BluetoothStatusCodes.SUCCESS;
  else{characteristic.setWriteType(BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT);characteristic.setValue(part);ok=gatt.writeCharacteristic(characteristic);}
  if(!ok)fail("전송 시작 실패 · 재연결");
 }catch(Exception e){Log.w("NaverBridge","write",e);fail("전송 오류 · 재연결");}}
 void fail(String reason){ready=false;current=pending=lastSent=null;characteristic=null;chunk=20;sentIcon=0;BluetoothGatt old=gatt;gatt=null;if(old!=null)try{old.disconnect();old.close();}catch(Exception ignored){}setStatus(reason);if(!stopped)h.postDelayed(this::scan,3000);}
 @Override public void onDestroy(){stopped=true;instance=null;h.removeCallbacksAndMessages(null);stopScan();fail("연결 중지됨");stopForeground(STOP_FOREGROUND_REMOVE);super.onDestroy();}
}
