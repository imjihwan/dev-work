package dev.yldash.naver;
import android.Manifest;
import android.app.*;
import android.bluetooth.*;
import android.bluetooth.le.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.location.LocationManager;
import android.os.*;
import android.util.Log;
import java.util.*;

public class BridgeService extends Service {
  static final UUID SERVICE = UUID.fromString("6ab90001-7c4e-4b11-91a9-aec500000001");
  static final UUID WRITE = UUID.fromString("6ab90002-7c4e-4b11-91a9-aec500000001");
  public static volatile String status = "계기판 연결 대기";
  static volatile BridgeService instance;
  final Handler h = new Handler(Looper.getMainLooper());
  BluetoothAdapter adapter;
  BluetoothLeScanner scanner;
  BluetoothGatt gatt;
  BluetoothGattCharacteristic characteristic;
  ScanCallback activeScan;
  int failures;
  final BridgePolicy.ScanWindow scanWindow = new BridgePolicy.ScanWindow();
  final Runnable retryScan = this::scan;
  final Runnable scanTimeout = () -> {
    if (activeScan != null)
      retry("계기판 검색 대기");
  };
  boolean ready = false, stopped = false, waitingForRadio = false;
  int chunk = 20, offset = 0, sent = 0;
  byte[] sentIcon;
  byte[] current, pending, lastSent;
  long lastProgress, lastSentAt;
  public static void offer(byte[] p) {
    BridgeService s = instance;
    if (s != null)
      if (Looper.myLooper() == s.h.getLooper())
        s.enqueue(p);
      else
        s.h.post(() -> s.enqueue(p));
  }
  void setStatus(String s) {
    status = s;
    Log.i("NaverBridge", s);
  }
  @Override
  public void onCreate() {
    super.onCreate();
    NotificationManager nm = getSystemService(NotificationManager.class);
    nm.createNotificationChannel(
        new NotificationChannel("bridge", "계기판 연결", NotificationManager.IMPORTANCE_LOW));
    PendingIntent pi = PendingIntent.getActivity(
        this, 0, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
    Notification notification = new Notification.Builder(this, "bridge")
                                    .setSmallIcon(android.R.drawable.ic_menu_directions)
                                    .setContentTitle("계기판 네이버 연결")
                                    .setContentText("네이버지도 안내를 계기판으로 전달합니다")
                                    .setContentIntent(pi)
                                    .build();
    try {
      if (Build.VERSION.SDK_INT >= 29) {
        int type = ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE;
        if (Build.VERSION.SDK_INT <= 30)
          type |= ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION;
        startForeground(7, notification, type);
      } else
        startForeground(7, notification);
    } catch (SecurityException denied) {
      // A grant can disappear between the activity check and promotion.
      // Never run Bluetooth work or retry after failed foreground promotion.
      stopped = true;
      setStatus("연결 권한을 다시 확인해 주세요");
      stopSelf();
      return;
    }
    instance = this;
    adapter = getSystemService(BluetoothManager.class).getAdapter();
    h.post(heartbeat);
  }
  @Override
  public int onStartCommand(Intent i, int f, int id) {
    // An explicit start also wakes a backed-off search, without disturbing
    // an in-flight scan or connection.
    if (!stopped && activeScan == null && gatt == null) {
      h.removeCallbacks(retryScan);
      failures = 0;
      scan();
    }
    return START_NOT_STICKY;
  }
  @Override
  public IBinder onBind(Intent i) {
    return null;
  }
  final Runnable heartbeat = new Runnable() {
    public void run() {
      if (stopped)
        return;
      if (current != null && SystemClock.elapsedRealtime() - lastProgress > 5000) {
        fail("전송 응답 없음 · 재연결");
      }
      if (ready)
        refreshNavigation();
      else if (waitingForRadio && !stopped) {
        // A user may enable Bluetooth/location while a long scan backoff is
        // pending. Reuse the heartbeat and respect the same scan rate limiter.
        try {
          if (adapter != null && adapter.isEnabled() && !needsLocation()) {
            h.removeCallbacks(retryScan);
            failures = 0;
            scan();
          }
        } catch (SecurityException denied) {
          waitingForRadio = false;
          retry("블루투스 권한을 확인해 주세요");
        }
      }
      h.postDelayed(this, 3000);
    }
  };
  void refreshNavigation() {
    NaverListener n = NaverListener.instance;
    if (n != null)
      n.refresh();
    else
      enqueue(NavPacket.stop());
  }
  void retry(String reason) {
    stopScan();
    h.removeCallbacks(retryScan);
    if (stopped)
      return;
    setStatus(reason);
    h.postDelayed(retryScan, BridgePolicy.retryDelayMs(failures));
    failures = Math.min(5, failures + 1);
  }
  boolean needsLocation() {
    return Build.VERSION.SDK_INT >= 28 && Build.VERSION.SDK_INT <= 30
        && !getSystemService(LocationManager.class).isLocationEnabled();
  }
  void scan() {
    if (stopped || activeScan != null || gatt != null)
      return;
    waitingForRadio = false;
    try {
      if (adapter == null || !adapter.isEnabled()) {
        waitingForRadio = true;
        retry("휴대폰 블루투스를 켜 주세요");
        return;
      }
      if (needsLocation()) {
        waitingForRadio = true;
        retry("계기판을 검색하려면 위치 기능을 켜 주세요");
        return;
      }
      scanner = adapter.getBluetoothLeScanner();
      if (scanner == null) {
        retry("블루투스 검색 대기");
        return;
      }
      long waitMs = scanWindow.waitMs(SystemClock.elapsedRealtime());
      if (waitMs > 0) {
        setStatus("계기판 검색 대기");
        h.removeCallbacks(retryScan);
        h.postDelayed(retryScan, waitMs);
        return;
      }
      // A late callback from scan A must not stop or connect on behalf of scan B.
      activeScan = new ScanCallback() {
        @Override
        public void onScanResult(int type, ScanResult result) {
          h.post(() -> {
            if (this != activeScan || stopped || gatt != null)
              return;
            stopScan();
            setStatus("계기판 연결 중");
            try {
              gatt = result.getDevice().connectGatt(
                  BridgeService.this, false, callback, BluetoothDevice.TRANSPORT_LE);
              if (gatt == null) {
                fail("연결 실패 · 재검색");
                return;
              }
              BluetoothGatt expected = gatt;
              h.postDelayed(() -> {
                if (gatt == expected && !ready)
                  fail("연결 시간 초과 · 재검색");
              }, 15000);
            } catch (SecurityException | IllegalStateException e) {
              fail("블루투스 연결 권한을 확인해 주세요");
            }
          });
        }
        @Override
        public void onScanFailed(int code) {
          h.post(() -> {
            if (this == activeScan)
              retry("검색 재시도 · " + code);
          });
        }
      };
      setStatus("계기판 검색 중 · LILYGO 전원을 켜 주세요");
      int mode = failures == 0 ? ScanSettings.SCAN_MODE_LOW_LATENCY : ScanSettings.SCAN_MODE_BALANCED;
      scanner.startScan(Collections.singletonList(
                            new ScanFilter.Builder().setServiceUuid(new ParcelUuid(SERVICE)).build()),
          new ScanSettings.Builder().setScanMode(mode).build(), activeScan);
      h.postDelayed(scanTimeout, 15000);
    } catch (SecurityException | IllegalStateException e) {
      retry("블루투스 권한을 확인해 주세요");
    }
  }
  void stopScan() {
    h.removeCallbacks(scanTimeout);
    ScanCallback old = activeScan;
    activeScan = null;
    if (old != null && scanner != null)
      try {
        scanner.stopScan(old);
      } catch (SecurityException | IllegalStateException ignored) {
      }
  }
  void onGatt(BluetoothGatt source, Runnable action) {
    h.post(() -> {
      if (source != gatt || stopped)
        return;
      try {
        action.run();
      } catch (SecurityException | IllegalStateException e) {
        fail("블루투스 권한을 확인해 주세요");
      }
    });
  }
  final BluetoothGattCallback callback = new BluetoothGattCallback() {
    @Override
    public void onConnectionStateChange(BluetoothGatt g, int code, int state) {
      onGatt(g, () -> {
        if (code != BluetoothGatt.GATT_SUCCESS || state == BluetoothProfile.STATE_DISCONNECTED) {
          fail("계기판 연결 끊김 · 재검색");
          return;
        }
        if (Build.VERSION.SDK_INT >= 31
            && checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT)
                != PackageManager.PERMISSION_GRANTED) {
          fail("주변 기기 권한을 확인해 주세요");
          return;
        }
        if (state == BluetoothProfile.STATE_CONNECTED && !g.discoverServices())
          fail("서비스 검색 실패");
      });
    }
    @Override
    public void onServicesDiscovered(BluetoothGatt g, int code) {
      onGatt(g, () -> {
        BluetoothGattService service = g.getService(SERVICE);
        if (code != 0 || service == null) {
          fail("호환 계기판 서비스를 찾지 못했습니다");
          return;
        }
        characteristic = service.getCharacteristic(WRITE);
        if (characteristic == null
            || (characteristic.getProperties() & BluetoothGattCharacteristic.PROPERTY_WRITE) == 0) {
          fail("수신 특성 없음");
          return;
        }
        if (Build.VERSION.SDK_INT >= 31
            && checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT)
                != PackageManager.PERMISSION_GRANTED) {
          fail("주변 기기 권한을 확인해 주세요");
          return;
        }
        if (!g.requestMtu(247))
          connected();
        else
          h.postDelayed(() -> {
            if (g == gatt && !ready)
              connected();
          }, 2000);
      });
    }
    @Override
    public void onMtuChanged(BluetoothGatt g, int mtu, int code) {
      onGatt(g, () -> {
        if (code == 0)
          chunk = Math.max(20, Math.min(180, mtu - 3));
        if (!ready)
          connected();
      });
    }
    @Override
    public void onCharacteristicWrite(BluetoothGatt g, BluetoothGattCharacteristic c, int code) {
      onGatt(g, () -> {
        if (current == null)
          return;
        if (code != 0) {
          fail("전송 실패 · 재연결");
          return;
        }
        lastProgress = SystemClock.elapsedRealtime();
        if (offset >= current.length) {
          if (current[2] == 4)
            sentIcon = current;
          else {
            lastSent = current;
            lastSentAt = lastProgress;
          }
          current = null;
          sent++;
          setStatus("계기판 연결됨 · 전송 " + sent + "회");
          pump();
        } else
          writeNext();
      });
    }
  };
  void connected() {
    if (gatt == null || characteristic == null || ready)
      return;
    if (NaverListener.instance != null)
      NaverListener.instance.cancelArtwork();
    ready = true;
    failures = 0;
    setStatus("계기판 연결됨 · 네이버 안내 대기");
    pending = null;
    refreshNavigation();
  }
  void enqueue(byte[] p) {
    if (!ready || stopped)
      return;
    pending = BridgePolicy.pending(p, current, lastSent, SystemClock.elapsedRealtime() - lastSentAt);
    pump();
  }
  void pump() {
    if (!ready || current != null || pending == null)
      return;
    byte[] image = NaverListener.iconPacket;
    if (NavPacket.shouldSendImage(pending, image, sentIcon))
      current = image.clone();
    else {
      current = pending;
      pending = null;
    }
    offset = 0;
    writeNext();
  }
  void writeNext() {
    try {
      int end = Math.min(offset + chunk, current.length);
      byte[] part = Arrays.copyOfRange(current, offset, end);
      offset = end;
      lastProgress = SystemClock.elapsedRealtime();
      boolean ok;
      if (Build.VERSION.SDK_INT >= 33)
        ok =
            gatt.writeCharacteristic(characteristic, part, BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT)
            == BluetoothStatusCodes.SUCCESS;
      else {
        characteristic.setWriteType(BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT);
        characteristic.setValue(part);
        ok = gatt.writeCharacteristic(characteristic);
      }
      if (!ok)
        fail("전송 시작 실패 · 재연결");
    } catch (SecurityException denied) {
      fail("주변 기기 권한을 확인해 주세요");
    } catch (RuntimeException e) {
      // A failed framework write must retire the in-flight frame before reconnecting.
      Log.w("NaverBridge", "write", e);
      fail("전송 오류 · 재연결");
    }
  }
  void fail(String reason) {
    if (NaverListener.instance != null)
      NaverListener.instance.cancelArtwork();
    ready = false;
    current = pending = lastSent = null;
    characteristic = null;
    chunk = 20;
    sentIcon = null;
    BluetoothGatt old = gatt;
    gatt = null;
    if (old != null) {
      try {
        old.disconnect();
      } catch (SecurityException | IllegalStateException ignored) {
      }
      try {
        old.close();
      } catch (SecurityException | IllegalStateException ignored) {
      }
    }
    if (stopped)
      setStatus(reason);
    else
      retry(reason);
  }
  @Override
  public void onDestroy() {
    stopped = true;
    instance = null;
    h.removeCallbacksAndMessages(null);
    stopScan();
    if (adapter != null)
      fail("연결 중지됨");
    stopForeground(STOP_FOREGROUND_REMOVE);
    super.onDestroy();
  }
}
