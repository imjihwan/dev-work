package dev.yldash.naver;
import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.os.*;
import android.provider.Settings;
import android.widget.*;
public class MainActivity extends Activity {
  TextView status;
  final Handler h = new Handler(Looper.getMainLooper());
  final Runnable refresh = new Runnable() {
    public void run() {
      String info = getString(R.string.bridge_status, BridgeService.status, NaverListener.summary);
      if (!info.contentEquals(status.getText()))
        status.setText(info);
      h.postDelayed(this, 1000);
    }
  };
  @Override
  public void onCreate(Bundle b) {
    super.onCreate(b);
    LinearLayout box = new LinearLayout(this);
    box.setOrientation(LinearLayout.VERTICAL);
    ScrollView page = new ScrollView(this);
    page.setBackgroundColor(0xff111114);
    page.setFillViewport(true);
    page.addView(box);
    int margin = Math.round(20 * getResources().getDisplayMetrics().density);
    box.setPadding(margin, margin, margin, margin);
    if (Build.VERSION.SDK_INT >= 35) {
      page.setOnApplyWindowInsetsListener((view, insets) -> {
        android.graphics.Insets bars = insets.getInsets(android.view.WindowInsets.Type.systemBars()
            | android.view.WindowInsets.Type.displayCutout());
        view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
        return insets;
      });
    }
    setContentView(page);
    TextView title = new TextView(this);
    title.setText("계기판 · 네이버지도");
    title.setTextSize(25);
    title.setTextColor(-1);
    box.addView(title);
    status = new TextView(this);
    status.setTextColor(0xffbbbbc5);
    status.setTextSize(17);
    status.setPadding(0, 35, 0, 35);
    box.addView(status);
    button(box, "1. 네이버지도 알림 접근 허용",
        () -> startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)));
    button(box, "2. 계기판 연결 시작", () -> start());
    button(box, "네이버지도 열기", () -> {
      Intent i = getPackageManager().getLaunchIntentForPackage("com.nhn.android.nmap");
      if (i != null)
        startActivity(i);
      else
        Toast.makeText(this, "네이버지도를 먼저 설치해 주세요", Toast.LENGTH_SHORT).show();
    });
    button(box, "연결 중지", () -> { stopService(new Intent(this, BridgeService.class)); });
    button(box, "앱 권한 설정", () -> startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
        android.net.Uri.parse("package:" + getPackageName()))));
    TextView help = new TextView(this);
    help.setText(
        "네이버지도 안내와 도착 정보를 계기판으로 보냅니다. 단속카메라 연동은 아직 지원하지 않습니다.");
    help.setTextColor(0xff9999a0);
    help.setTextSize(15);
    help.setPadding(0, 30, 0, 0);
    box.addView(help);
  }
  void button(LinearLayout b, String label, Runnable action) {
    Button x = new Button(this);
    x.setText(label);
    x.setAllCaps(false);
    b.addView(x);
    x.setOnClickListener(v -> action.run());
  }
  private boolean hasRequiredPermissions() {
    for (String permission : BridgePolicy.required(Build.VERSION.SDK_INT)) {
      if (checkSelfPermission(permission) != PackageManager.PERMISSION_GRANTED)
        return false;
    }
    return true;
  }
  void start() {
    if (!hasRequiredPermissions()) {
      requestPermissions(BridgePolicy.required(Build.VERSION.SDK_INT), 1);
      return;
    }
    if (Build.VERSION.SDK_INT >= 33
        && BridgePolicy.askForNotifications(Build.VERSION.SDK_INT,
            getPreferences(MODE_PRIVATE).getBoolean("askedNotifications", false),
            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                == PackageManager.PERMISSION_GRANTED)) {
      getPreferences(MODE_PRIVATE).edit().putBoolean("askedNotifications", true).apply();
      requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, 2);
      return;
    }
    launchBridge();
  }
  private void launchBridge() {
    if (!hasRequiredPermissions()) {
      Toast
          .makeText(this,
              Build.VERSION.SDK_INT < 31 ? "계기판 검색에 위치 권한이 필요합니다"
                                         : "주변 기기 권한을 모두 허용해 주세요",
              Toast.LENGTH_LONG)
          .show();
      return;
    }
    try {
      startForegroundService(new Intent(this, BridgeService.class));
    } catch (SecurityException | IllegalStateException denied) {
      Toast.makeText(this, "화면을 열고 권한을 확인한 뒤 다시 시도해 주세요", Toast.LENGTH_LONG).show();
    }
  }
  @Override
  public void onRequestPermissionsResult(int r, String[] p, int[] results) {
    super.onRequestPermissionsResult(r, p, results);
    if (r == 1 && hasRequiredPermissions())
      start();
    else if (r == 1 || r == 2)
      launchBridge();
  }
  @Override
  public void onResume() {
    super.onResume();
    h.post(refresh);
  }
  @Override
  public void onPause() {
    h.removeCallbacks(refresh);
    super.onPause();
  }
}
