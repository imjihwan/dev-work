package kr.ncax.front;

import android.app.Dialog;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.content.res.ColorStateList;
import android.util.DisplayMetrics;
import android.view.*;
import android.widget.*;
import java.util.Arrays;

// An app-owned keypad: no IME, clipboard, web bridge or saved text field.
final class PinPad extends Dialog {
 private final AdminLock guard;
 private final TextView title,hint,dots;
 private final byte[] digits=new byte[4];
 private int size;
 private final boolean changing;
 private boolean setup,busy;
 private byte[] first;
 private final Runnable expired=this::dismiss;

 PinPad(AdminLock guard,boolean changing){
  super(guard.app,android.R.style.Theme_Material_NoActionBar);
  this.guard=guard;this.changing=changing;setup=!guard.hasPin();
  Window w=getWindow();
  w.addFlags(WindowManager.LayoutParams.FLAG_SECURE);
  w.getDecorView().setSystemUiVisibility(5894);
  setTitle("키오스크 인증");
  setCanceledOnTouchOutside(false);
  DisplayMetrics dm=getContext().getResources().getDisplayMetrics();
  int height=(int)(dm.heightPixels/dm.density);
  int space=height<560?6:12;
  int key=Math.max(48,Math.min(80,(height-157-space*5)/4));
  FrameLayout background=new FrameLayout(getContext());
  background.setBackgroundColor(0xff0d131b);
  LinearLayout box=new LinearLayout(getContext());
  box.setOrientation(LinearLayout.VERTICAL);
  box.setGravity(Gravity.CENTER);
  background.addView(box,new FrameLayout.LayoutParams(Math.min(dm.widthPixels-dp(22),dp(408)),-2,Gravity.CENTER));
  title=label(26,0xfffff6eb);
  hint=label(16,0xffc0ccd8);
  dots=label(22,0xffffcf94);
  dots.setLetterSpacing(.12f);
  box.addView(title,-1,dp(42));box.addView(hint,-1,dp(36));box.addView(dots,-1,dp(52));
  String[] keys={"1","2","3","4","5","6","7","8","9","취소","0","지우기"};
  for(int r=0;r<4;r++){
   LinearLayout row=new LinearLayout(getContext());
   box.addView(row,-1,dp(key+space));
   for(int col=0;col<3;col++){
    String value=keys[r*3+col];
    Button b=new Button(getContext());
    b.setText(value);b.setTextSize(value.length()==1?26:17);
    b.setPadding(0,0,0,0);b.setTextColor(value.length()==1?Color.WHITE:0xffffd09b);
    b.setFilterTouchesWhenObscured(true);
    GradientDrawable face=new GradientDrawable();
    face.setCornerRadius(dp(17));face.setColor(value.length()==1?0xff222d3a:0xff161e29);
    face.setStroke(1,0x26ffffff);
    b.setBackground(new RippleDrawable(ColorStateList.valueOf(0x55ffcc88),face,null));
    LinearLayout.LayoutParams cell=new LinearLayout.LayoutParams(0,dp(key),1);
    cell.setMargins(dp(5),0,dp(5),0);row.addView(b,cell);
    b.setOnClickListener(v->press(value));
   }
  }
  setContentView(background);
  setOnDismissListener(d->{
   guard.app.ui.removeCallbacks(expired);guard.app.ui.removeCallbacks(countdown);
   Arrays.fill(digits,(byte)0);
   if(first!=null)Arrays.fill(first,(byte)0);
   guard.dismissed(this);
  });
  reset();
 }
 private int dp(int value){return Math.round(value*getContext().getResources().getDisplayMetrics().density);}
 private TextView label(int size,int color){
  TextView v=new TextView(getContext());v.setGravity(Gravity.CENTER);v.setTextSize(size);v.setTextColor(color);return v;
 }
 private void reset(){
  size=0;Arrays.fill(digits,(byte)0);busy=false;
  title.setText(setup?(first==null?(changing?"새 PIN 설정":"키오스크 PIN 설정"):"PIN 다시 입력"):(changing?"현재 PIN 확인":"키오스크 PIN"));
  hint.setText(setup?(first==null?"관리자만 사용할 숫자 4자리를 정하세요":"같은 숫자 4자리를 한 번 더 입력하세요"):"숫자 4자리를 입력하세요");
  draw();
 }
 private final Runnable countdown=new Runnable(){
  public void run(){
   int left=guard.seconds();
   hint.setText(left>0?left+"초 후 다시 시도하세요":"숫자 4자리를 입력하세요");
   if(left>0)guard.app.ui.postDelayed(this,1000);
  }
 };
 private void draw(){
  guard.app.ui.removeCallbacks(expired);guard.app.ui.postDelayed(expired,30000);
  StringBuilder line=new StringBuilder();
  for(int i=0;i<4;i++)line.append(i<size?"● ":"○ ");
  dots.setText(line.toString().trim());
  dots.setContentDescription(size+"자리 입력");
  guard.app.ui.removeCallbacks(countdown);
  if(!setup&&guard.seconds()>0)countdown.run();
 }
 private void press(String key){
  if(key.equals("취소")){dismiss();return;}
  if(busy||!isShowing())return;
  if(!setup&&guard.seconds()>0){draw();return;}
  if(key.equals("지우기")){
   if(size>0)digits[--size]=0;
   draw();return;
  }
  digits[size++]=(byte)key.charAt(0);draw();
  if(size<4)return;
  if(setup&&first==null){first=digits.clone();reset();return;}
  if(setup&&!Arrays.equals(first,digits)){
   Arrays.fill(first,(byte)0);first=null;reset();hint.setText("번호가 달라요. 처음부터 다시 입력하세요");return;
  }
  busy=true;hint.setText("확인 중");
  guard.verify(this,digits.clone(),setup);
 }
 void result(boolean ok,boolean error){
  if(error){reset();hint.setText("PIN을 확인할 수 없습니다. 다시 시도하세요");return;}
  if(!ok){
   reset();if(guard.seconds()==0)hint.setText("PIN이 맞지 않아요. 다시 입력하세요");
   return;
  }
  if(changing&&!setup){setup=true;reset();return;}
  guard.accept(this);
 }
}
