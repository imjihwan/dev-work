package kr.ncax.front;
import java.io.*;
import java.net.*;
import java.nio.file.*;
import java.util.*;
import org.json.*;

public class TestRelease {
 static void check(boolean condition){if(!condition)throw new AssertionError();}
 interface Trial {void run()throws Exception;}
 static void refuse(Trial action)throws Exception{
  try{action.run();throw new AssertionError("invalid update accepted");}catch(FrontRelease.Invalid expected){}
 }
 static JSONObject entry(String v,int len,String digest){
  String tag=FrontRelease.PREFIX+v;
  JSONObject asset=new JSONObject().put("name",FrontRelease.FILE).put("state","uploaded")
    .put("size",len).put("digest","sha256:"+digest)
    .put("browser_download_url","https://github.com/imjihwan/dev-work/releases/download/"+tag+"/CoffeeDesk-Front.apk");
  return new JSONObject().put("tag_name",tag).put("body","BLE").put("draft",false).put("prerelease",false)
    .put("assets",new JSONArray().put(asset));
 }
 public static void main(String[] args)throws Exception{
  byte[] bytes=Files.readAllBytes(Path.of("CoffeeDesk-Front.apk"));
  String sha=Files.readString(Path.of("SHA256.txt")).trim().toLowerCase(Locale.ROOT);
  JSONObject good=entry("1.10.0",bytes.length,sha);
  JSONArray releases=new JSONArray()
   .put(entry("9.0.0",1,sha).put("draft",true))
   .put(entry("8.0.0",1,sha).put("prerelease",true))
   .put(entry("7.0.0",1,sha).put("tag_name","unrelated-v7.0.0"))
   .put(entry("2.0.0-rc",1,sha)).put(entry("1.9.9",1,sha)).put(good).put(entry("1.9.0",1,sha));
  FrontRelease r=FrontRelease.select(releases);
  check(r.version.equals("1.10.0")&&r.notes.equals("BLE"));
  refuse(()->FrontRelease.select(new JSONArray()));
  refuse(()->FrontRelease.select(new JSONArray().put(entry("2.1.0",Integer.MAX_VALUE,sha))));
  refuse(()->FrontRelease.select(new JSONArray().put(entry("2.1.0",100,""))));
  JSONObject asset=good.getJSONArray("assets").getJSONObject(0);
  asset.put("browser_download_url","https://example.org/payload");refuse(()->FrontRelease.select(releases));
  asset.put("name","other.apk");refuse(()->FrontRelease.select(releases));
  check(FrontRelease.trusted(new URL(r.url())));
  check(FrontRelease.trusted(new URL("https://release-assets.githubusercontent.com/a")));
  for(String u:new String[]{"http://github.com/a","https://github.com.fake.org","https://github.com:8080","https://user@github.com"})
    check(!FrontRelease.trusted(new URL(u)));
  List<Integer> values=new ArrayList<>();ByteArrayOutputStream out=new ByteArrayOutputStream();
  r.copy(new ByteArrayInputStream(bytes),out,values::add);
  check(values.get(values.size()-1)==100&&Arrays.equals(bytes,out.toByteArray()));
  refuse(()->r.copy(new ByteArrayInputStream(bytes,0,bytes.length-1),null,v->{}));
  refuse(()->r.copy(new ByteArrayInputStream(Arrays.copyOf(bytes,bytes.length+1)),null,v->{}));
  bytes[100]^=1;refuse(()->r.copy(new ByteArrayInputStream(bytes),null,v->{}));
  System.out.println("PASS release filtering, versions, redirect hosts, APK digest, truncation, size, corruption and progress");
  if(args.length>0){
   try{
    FrontRelease live=FrontRelease.check();
    System.out.println("GitHub online: "+live.version+" "+live.size);
    if(args[0].equals("download")){
     check(sha.equals(live.sha));
     File file=File.createTempFile("coffeedesk-",".apk");
     try{live.download(file,v->{});check(file.length()==live.size);System.out.println("PASS remote APK matches build");}
     finally{file.delete();}
    }
   }catch(FrontRelease.Invalid e){
    if(!args[0].equals("empty")||!e.getMessage().contains("공개된 커피"))throw e;
    System.out.println("PASS live release feed reachable, no published version");
   }
  }
 }
}
