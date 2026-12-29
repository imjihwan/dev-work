package kr.ncax.front;

import android.app.ActivityManager;
import android.app.ApplicationExitInfo;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import java.util.*;

// Leaves a trace of failures in the connection history. Only exception types
// and code positions. Messages can quote recipes, names or addresses.
final class Faults {
 private static final Set<String> seen=new HashSet<>();
 private static boolean installed;

 static String describe(Throwable error){
  StringBuilder out=new StringBuilder();
  Throwable e=error;
  for(int depth=0;e!=null&&depth<3;depth++){
   if(depth>0)out.append(" < ");
   out.append(e.getClass().getSimpleName());
   StackTraceElement at=null;
   for(StackTraceElement frame:e.getStackTrace()){
    if(at==null)at=frame;
    if(frame.getClassName().startsWith("kr.ncax.front.")){at=frame;break;}
   }
   if(at!=null)out.append('@').append(at.getClassName().replaceFirst(".*[.]","")).append(':').append(at.getLineNumber());
   Throwable cause=e.getCause();
   e=cause==e?null:cause;
  }
  return out.toString();
 }
 // Main looper only. A repeating failure is recorded once per launch, so it
 // cannot push the machine's own events out of the bounded history.
 static boolean first(String event){return seen.size()<40&&seen.add(event);}
 static void note(Radio radio,String where,Throwable error){
  String event="FAULT "+where+(error==null?"":" "+describe(error));
  if(first(event))radio.trace(event);
 }
 static void start(Context context,Radio radio){
  SharedPreferences store=context.getApplicationContext().getSharedPreferences("faults",0);
  String crash=store.getString("crash","");
  if(!crash.isEmpty()){radio.trace(crash);store.edit().remove("crash").apply();}
  exits(context,store,radio);
  if(installed)return;
  installed=true;
  Thread.UncaughtExceptionHandler previous=Thread.getDefaultUncaughtExceptionHandler();
  Thread.setDefaultUncaughtExceptionHandler((thread,error)->{
   // Any thread. Write before the process ends, then let Android handle it.
   try{store.edit().putString("crash","CRASH at="+java.time.Instant.now()+" "+describe(error)).commit();}
   catch(Throwable ignored){}
   if(previous!=null)previous.uncaughtException(thread,error);
  });
 }
 // Android remembers endings that Java never sees.
 private static void exits(Context context,SharedPreferences store,Radio radio){
  if(Build.VERSION.SDK_INT<30)return;
  try{
   long since=store.getLong("exitSeen",0),newest=since;
   List<ApplicationExitInfo> list=context.getSystemService(ActivityManager.class)
     .getHistoricalProcessExitReasons(context.getPackageName(),0,8);
   for(int i=list.size()-1;i>=0;i--){
    ApplicationExitInfo info=list.get(i);
    if(info.getTimestamp()<=since)continue;
    newest=Math.max(newest,info.getTimestamp());
    int reason=info.getReason();
    String name=reason==ApplicationExitInfo.REASON_ANR?"ANR":reason==ApplicationExitInfo.REASON_CRASH_NATIVE?"NATIVE":
      reason==ApplicationExitInfo.REASON_LOW_MEMORY?"MEMORY":null;
    if(name!=null)radio.trace("EXIT at="+java.time.Instant.ofEpochMilli(info.getTimestamp())+" "+name);
   }
   if(newest!=since)store.edit().putLong("exitSeen",newest).apply();
  }catch(RuntimeException ignored){}
 }
}
