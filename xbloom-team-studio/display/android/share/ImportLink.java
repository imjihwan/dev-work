package kr.ncax.coffeedesk;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.regex.*;
import java.util.concurrent.atomic.AtomicBoolean;
import android.content.Intent;
import android.webkit.JavascriptInterface;
import org.json.JSONObject;

// Only a user-approved public recipe ID is posted. No session, panel or menu data.
final class ImportLink {
 private final Coffee app;
 private final AtomicBoolean fetching=new AtomicBoolean();
 private String pending="";
 private boolean loaded;
 ImportLink(Coffee app){this.app=app;}
 private static final Pattern LINK=Pattern.compile("https://share-h5\\.xbloom\\.com/(?:[^\\s<>\"']{0,500})");
 void receive(Intent i){
   if(i==null||!Intent.ACTION_SEND.equals(i.getAction()))return;
   String text=i.getStringExtra(Intent.EXTRA_TEXT);
   if(text==null||text.length()>8192)return;
   Matcher m=LINK.matcher(text);if(m.find()){pending=m.group();if(loaded)deliver();}
 }
 void deliver(){
   loaded=true;
   if(!pending.isEmpty()){
     app.web.evaluateJavascript("window.offerLink("+JSONObject.quote(pending)+")",null);
     pending="";
   }
 }
 static String idOf(String value)throws Exception{
   if(value==null||value.length()>8192)throw new IOException();
   Matcher m=LINK.matcher(value.trim());
   if(!m.find())throw new IOException();
   URI u=new URI(m.group());
   if(!"share-h5.xbloom.com".equals(u.getHost())||!"/".equals(u.getPath())||u.getRawQuery()==null)throw new IOException();
   for(String part:u.getRawQuery().split("&")){
     if(part.startsWith("id=")){
       String id=URLDecoder.decode(part.substring(3).replace("+","%2B"),"UTF-8");
       if(id.matches("[a-zA-Z0-9_+/=-]{8,180}"))return id;
     }
   }
   throw new IOException();
 }
 @JavascriptInterface public void fetch(String value){
   if(!fetching.compareAndSet(false,true))return;
   new Thread(()->{
     String result=null,error="xBloom 공유 링크를 확인하세요.";
     try{
       String id=idOf(value);
       error="공유 레시피를 읽지 못했습니다. 링크와 휴대폰 인터넷을 확인하세요.";
       result=load(id);
     }catch(Exception ignored){}
     String js="window.showRecipe("+JSONObject.quote(result==null?error:"")+","+JSONObject.quote(result==null?"":result)+")";
     app.ui.post(()->{fetching.set(false);if(!app.closing)app.web.evaluateJavascript(js,null);});
   },"public-recipe").start();
 }
 static String load(String id)throws Exception{
   HttpURLConnection c=(HttpURLConnection)new URL("https://client-api.xbloom.com/RecipeDetail.html").openConnection();
   try{
     c.setInstanceFollowRedirects(false);c.setConnectTimeout(8000);c.setReadTimeout(9000);
     c.setUseCaches(false);c.setRequestMethod("POST");c.setDoOutput(true);
     c.setRequestProperty("Content-Type","application/json; charset=utf-8");
     c.setRequestProperty("Referer","https://share-h5.xbloom.com/");
     c.setRequestProperty("Accept","application/json");
     byte[] request=new JSONObject().put("tableIdOfRSA",id).put("interfaceVersion",19700101).put("skey","testskey").toString().getBytes(StandardCharsets.UTF_8);
     try(OutputStream out=c.getOutputStream()){out.write(request);}
     if(c.getResponseCode()!=200)throw new IOException();
     try(InputStream in=c.getInputStream();ByteArrayOutputStream buf=new ByteArrayOutputStream()){
       byte[] block=new byte[4096];int len;
       while((len=in.read(block))!=-1){if(buf.size()+len>131072)throw new IOException();buf.write(block,0,len);}
       JSONObject data=new JSONObject(buf.toString("UTF-8"));
       if(!"success".equals(data.optString("result")))throw new IOException();
       return data.getJSONObject("recipeVo").toString();
     }
   }finally{c.disconnect();}
 }
}
