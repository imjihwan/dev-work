package dev.yldash.naver;
import android.app.*;
import android.os.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.provider.Settings;
import android.widget.*;
import android.Manifest;
public class MainActivity extends Activity {
 TextView status; final Handler h=new Handler();
 final Runnable refresh=new Runnable(){public void run(){status.setText(BridgeService.status+"\n\n"+NaverListener.summary);h.postDelayed(this,1000);}};
 @Override public void onCreate(Bundle b){super.onCreate(b);
  LinearLayout box=new LinearLayout(this);box.setOrientation(1);box.setPadding(40,65,40,20);box.setBackgroundColor(0xff111114);setContentView(box);
  TextView title=new TextView(this);title.setText("계기판 · 네이버지도");title.setTextSize(25);title.setTextColor(-1);box.addView(title);
  status=new TextView(this);status.setTextColor(0xffbbbbc5);status.setTextSize(17);status.setPadding(0,35,0,35);box.addView(status);
  button(box,"1. 네이버지도 알림 접근 허용",()->startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)));
  button(box,"2. 계기판 연결 시작",()->start());
  button(box,"네이버지도 열기",()->{Intent i=getPackageManager().getLaunchIntentForPackage("com.nhn.android.nmap");if(i!=null)startActivity(i);else Toast.makeText(this,"네이버지도를 먼저 설치해 주세요",0).show();});
  button(box,"연결 중지",()->{stopService(new Intent(this,BridgeService.class));});
  TextView help=new TextView(this);help.setText("네이버지도 안내와 도착 정보를 계기판으로 보냅니다. 단속카메라 연동은 아직 지원하지 않습니다.");help.setTextColor(0xff9999a0);help.setTextSize(15);help.setPadding(0,30,0,0);box.addView(help);
 }
 void button(LinearLayout b,String label,Runnable action){Button x=new Button(this);x.setText(label);x.setAllCaps(false);b.addView(x);x.setOnClickListener(v->action.run());}
 void start(){
  if(Build.VERSION.SDK_INT>=31&&(checkSelfPermission(Manifest.permission.BLUETOOTH_SCAN)!=PackageManager.PERMISSION_GRANTED||checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT)!=PackageManager.PERMISSION_GRANTED)){
   requestPermissions(new String[]{Manifest.permission.BLUETOOTH_SCAN,Manifest.permission.BLUETOOTH_CONNECT},1);return;
  }
  if(Build.VERSION.SDK_INT>=33&&checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED){requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},2);return;}
  startForegroundService(new Intent(this,BridgeService.class));
 }
 @Override public void onRequestPermissionsResult(int r,String[] p,int[] results){super.onRequestPermissionsResult(r,p,results);if(results.length>0&&results[0]==PackageManager.PERMISSION_GRANTED)start();}
 @Override public void onResume(){super.onResume();h.post(refresh);}
 @Override public void onPause(){h.removeCallbacks(refresh);super.onPause();}
}
