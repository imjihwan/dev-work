package dev.yldash.naver;
import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.os.*;
import android.graphics.drawable.GradientDrawable;
import android.content.res.ColorStateList;
import android.view.View;
import android.provider.Settings;
import android.widget.*;
public class MainActivity extends Activity {
  static final int INK = 0xff03070f, PANEL = 0xff121d2b, TEXT = 0xfff0f8ff;
  static final int SECONDARY = 0xffa9bed2, ICE = 0xff63ddff, MINT = 0xff54e9be;
  TextView status, guidance;
  Button connect, stop, access;
  final Handler h = new Handler(Looper.getMainLooper());
  final Runnable refresh = new Runnable() {
    public void run() {
      show(status, BridgeService.status);
      show(guidance, NaverListener.summary);
      BridgeService service = BridgeService.instance;
      boolean ready = service != null && service.ready;
      boolean listening = NaverListener.instance != null;
      status.setTextColor(ready ? MINT : TEXT);
      show(access, getString(listening ? R.string.notification_settings : R.string.notification_access));
      show(connect, getString(ready ? R.string.connected :
          service == null ? R.string.start_dashboard : R.string.search_again));
      connect.setEnabled(!ready);
      connect.setAlpha(ready ? .75f : 1f);
      stop.setVisibility(service == null ? View.GONE : View.VISIBLE);
      h.postDelayed(this, 1000);
    }
  };
  @Override
  public void onCreate(Bundle b) {
    super.onCreate(b);
    LinearLayout box = new LinearLayout(this);
    box.setOrientation(LinearLayout.VERTICAL);
    ScrollView page = new ScrollView(this);
    page.setBackgroundColor(INK);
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
    label(box, R.string.device, 13, ICE, 8, 0).setLetterSpacing(.14f);
    label(box, R.string.dashboard_heading, 27, TEXT, 6, 16);

    LinearLayout readings = new LinearLayout(this);
    readings.setOrientation(LinearLayout.VERTICAL);
    GradientDrawable surface = new GradientDrawable();
    surface.setColor(PANEL);
    surface.setCornerRadius(dp(18));
    readings.setBackground(surface);
    readings.setPadding(margin, margin, margin, margin);
    box.addView(readings);
    label(readings, R.string.dashboard_link, 14, SECONDARY, 0, 4);
    status = label(readings, 0, 18, TEXT, 0, 16);
    View divider = new View(this);
    divider.setBackgroundColor(0xff2a3d51);
    readings.addView(divider, LinearLayout.LayoutParams.MATCH_PARENT, dp(1));
    label(readings, R.string.route, 14, SECONDARY, 16, 4);
    guidance = label(readings, 0, 18, TEXT, 0, 0);

    access = button(box, R.string.notification_access, false,
        () -> startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)));
    connect = button(box, R.string.start_dashboard, true, this::start);
    button(box, R.string.open_maps, false, () -> {
      Intent i = getPackageManager().getLaunchIntentForPackage("com.nhn.android.nmap");
      if (i != null)
        startActivity(i);
      else
        Toast.makeText(this, "네이버지도를 먼저 설치해 주세요", Toast.LENGTH_SHORT).show();
    });
    stop = button(box, R.string.stop_dashboard, false, () -> stopService(new Intent(this, BridgeService.class)));
    stop.setVisibility(View.GONE);
    button(box, R.string.permissions, false, () -> startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
        android.net.Uri.parse("package:" + getPackageName()))));
    label(box, R.string.bridge_help, 14, SECONDARY, 16, 4);
  }
  private static void show(TextView view, String text) {
    if (!text.contentEquals(view.getText()))
      view.setText(text);
  }
  int dp(int value) {
    return Math.round(value * getResources().getDisplayMetrics().density);
  }
  TextView label(LinearLayout parent, int resource, int size, int color, int top, int bottom) {
    TextView v = new TextView(this);
    if (resource != 0)
      v.setText(resource);
    v.setTextSize(size);
    v.setTextColor(color);
    v.setLineSpacing(dp(2), 1f);
    v.setPadding(0, dp(top), 0, dp(bottom));
    parent.addView(v);
    return v;
  }
  Button button(LinearLayout parent, int resource, boolean primary, Runnable action) {
    Button button = new Button(this);
    button.setText(resource);
    button.setAllCaps(false);
    button.setTextSize(16);
    button.setTextColor(primary ? INK : TEXT);
    button.setMinHeight(dp(52));
    button.setPadding(dp(16), dp(10), dp(16), dp(10));
    GradientDrawable shape = new GradientDrawable();
    shape.setColor(primary ? ICE : PANEL);
    shape.setCornerRadius(dp(14));
    button.setBackground(new android.graphics.drawable.RippleDrawable(
        ColorStateList.valueOf(primary ? 0x44000000 : 0x33ffffff), shape, null));
    LinearLayout.LayoutParams layout = new LinearLayout.LayoutParams(
        LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
    layout.topMargin = dp(10);
    parent.addView(button, layout);
    button.setOnClickListener(v -> action.run());
    return button;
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
