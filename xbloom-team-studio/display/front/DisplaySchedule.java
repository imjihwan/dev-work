package kr.ncax.front;

import android.app.AlertDialog;
import android.app.DatePickerDialog;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.SystemClock;
import java.net.*;
import java.time.LocalDate;
import java.util.*;
import org.json.JSONObject;

final class DisplaySchedule {
 private static final String COMPANY="company";
 private final Front app;
 private final SharedPreferences prefs;
 final PanelHours hours;
 private boolean fetching;
 private long retryAt;
 private String summary="",next="",saved="",lastSync="";
 private LocalDate today;
 private int hour=-1;

 private static SharedPreferences store(Context c){
  return c.getSharedPreferences("display-calendar",Context.MODE_PRIVATE);
 }
 static PanelHours load(Context c){
  PanelHours h=new PanelHours();
  SharedPreferences prefs=store(c);
  for(String key:prefs.getAll().keySet()){
   if(!COMPANY.equals(key)&&!key.startsWith("year."))continue;
   try{
    Set<LocalDate> days=new HashSet<>();
    for(String value:prefs.getStringSet(key,Collections.emptySet()))days.add(LocalDate.parse(value));
    if(COMPANY.equals(key))h.company.addAll(days);
    else h.replaceYear(Integer.parseInt(key.substring(5)),days);
   }catch(RuntimeException ignored){} // Fall back to packaged dates for a damaged year.
  }
  return h;
 }
 DisplaySchedule(Front app){
  this.app=app;prefs=store(app);hours=load(app);
  refresh(PanelHours.now());
 }
 private static Set<String> encode(Collection<LocalDate> dates){
  Set<String> out=new HashSet<>();
  for(LocalDate date:dates)out.add(date.toString());
  return out;
 }
 private void refresh(long time){
  today=PanelHours.local(time).toLocalDate();hour=PanelHours.local(time).getHour();
  summary=hours.status(time);
  next=today.getYear()<2025?"":PanelHours.local(hours.sunrise(time)).format(PanelHours.LABEL)+" 06:00";
  saved=String.valueOf(hours.company.tailSet(today).size());
  lastSync=prefs.getString("synced","");
 }
 String status(){return summary;}
 String next(){return next;}
 String count(){return saved;}
 String synced(){return lastSync;}
 void tick(long now){
  java.time.ZonedDateTime local=PanelHours.local(now);
  if(!today.equals(local.toLocalDate())||hour!=local.getHour()){
   refresh(now);Front.arm(app,hours);
  }
  if(today.getYear()<2025||today.toString().equals(lastSync)||fetching||
     SystemClock.elapsedRealtime()<retryAt||app.m.locked()||app.preparing)return;
  // No network dependency in the display clock, alarm receiver or brew path.
  fetching=true;
  LocalDate requested=today;
  new Thread(()->{
   Map<Integer,Set<LocalDate>> years=new HashMap<>();
   try{
    HttpURLConnection http=(HttpURLConnection)new URL(HolidayFeed.URL).openConnection();
    try{
     http.setConnectTimeout(5000);http.setReadTimeout(7000);
     http.setInstanceFollowRedirects(false);http.setUseCaches(false);
     if(http.getResponseCode()!=200)throw new java.io.IOException();
     JSONObject data=new JSONObject(Front.read(http.getInputStream(),65536));
     for(int year=requested.getYear();year<=requested.getYear()+1;year++){
      Set<LocalDate> dates=HolidayFeed.parse(data,year);
      if(dates!=null)years.put(year,dates);
     }
    }finally{http.disconnect();}
   }catch(Exception ignored){years.clear();}
   app.ui.post(()->{
    fetching=false;
    if(app.isDestroyed())return;
    if(!years.containsKey(requested.getYear())){
     retryAt=SystemClock.elapsedRealtime()+3600000L;
     return;
    }
    SharedPreferences.Editor editor=prefs.edit();
    for(Map.Entry<Integer,Set<LocalDate>> item:years.entrySet()){
     hours.replaceYear(item.getKey(),item.getValue());
     editor.putStringSet("year."+item.getKey(),encode(item.getValue()));
    }
    editor.putString("synced",requested.toString()).apply();
    changed();
   });
  },"CoffeeDesk-Calendar").start();
 }
 private void changed(){
  refresh(PanelHours.now());Front.arm(app,hours);
  if(app.visible){app.updatePanel();app.push(false);}
 }
 private void save(){
  hours.company.headSet(PanelHours.local(PanelHours.now()).toLocalDate()).clear();
  prefs.edit().putStringSet(COMPANY,encode(hours.company)).apply();changed();
 }
 void choose(){
  LocalDate current=PanelHours.local(PanelHours.now()).toLocalDate();
  if(current.getYear()<2025){app.toast("기기 날짜를 먼저 설정해 주세요.");return;}
  List<LocalDate> dates=new ArrayList<>(hours.company.tailSet(current));
  String[] entries=new String[dates.size()+1];entries[0]="＋ 휴무일 추가";
  for(int i=0;i<dates.size();i++)entries[i+1]=dates.get(i)+"   ·   삭제";
  new AlertDialog.Builder(app).setTitle("회사 휴무일").setItems(entries,(dialog,index)->{
   if(index==0){
    new DatePickerDialog(app,(picker,y,m,d)->{
     LocalDate date=LocalDate.of(y,m+1,d);
     if(date.isBefore(PanelHours.local(PanelHours.now()).toLocalDate()))app.toast("오늘 이후의 날짜를 선택해 주세요.");
     else if(hours.closed(date))app.toast("이미 쉬는 날이에요.");
     else if(hours.company.tailSet(current).size()>=365)app.toast("등록한 휴무일을 확인해 주세요.");
     else{hours.company.add(date);save();app.toast(date+" 휴무일 등록");}
    },current.getYear(),current.getMonthValue()-1,current.getDayOfMonth()).show();
   }else{
    LocalDate date=dates.get(index-1);
    new AlertDialog.Builder(app).setMessage(date+" 회사 휴무일을 삭제할까요?")
     .setNegativeButton("취소",null).setPositiveButton("삭제",(d,w)->{hours.company.remove(date);save();}).show();
   }
  }).setNegativeButton("닫기",null).show();
 }
}
