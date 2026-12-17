package kr.ncax.front;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.util.*;
import java.util.regex.*;
import javax.net.ssl.HttpsURLConnection;
import org.json.*;

// No device data, cookies or credentials are required by this public feed.
final class FrontRelease {
 static final String REPO="imjihwan/dev-work", PREFIX="coffeedesk-front-v", FILE="CoffeeDesk-Front.apk";
 static final String FEED="https://api.github.com/repos/"+REPO+"/releases?per_page=100";
 static final int MAX_APK=48*1024*1024, MAX_INDEX=4*1024*1024;
 static final Pattern VERSION=Pattern.compile("(0|[1-9][0-9]{0,3})\\.(0|[1-9][0-9]{0,3})\\.(0|[1-9][0-9]{0,3})");
 final String version,notes,sha;
 final int size;
 static class Invalid extends IOException { Invalid(String message){super(message);} }
 interface Progress {void update(int value)throws IOException;}
 FrontRelease(String version,String notes,String sha,int size){
  this.version=version;this.notes=notes;this.sha=sha;this.size=size;
 }
 String url(){return "https://github.com/"+REPO+"/releases/download/"+PREFIX+version+"/"+FILE;}
 static long number(String version){
  Matcher m=VERSION.matcher(version);
  if(!m.matches())return -1;
  return Long.parseLong(m.group(1))*100000000L+Long.parseLong(m.group(2))*10000L+Long.parseLong(m.group(3));
 }
 static FrontRelease select(JSONArray list)throws JSONException,Invalid{
  JSONObject best=null;long highest=-1;String v="";
  for(int i=0;i<list.length();i++){
   JSONObject release=list.getJSONObject(i);
   String tag=release.optString("tag_name","");
   if(!tag.startsWith(PREFIX)||release.optBoolean("draft",true)||release.optBoolean("prerelease",true))continue;
   String candidate=tag.substring(PREFIX.length());
   if(number(candidate)>highest){highest=number(candidate);best=release;v=candidate;}
  }
  if(best==null)throw new Invalid("공개된 커피 앱 버전이 없습니다.");
  JSONArray assets=best.getJSONArray("assets");
  for(int i=0;i<assets.length();i++){
   JSONObject a=assets.getJSONObject(i);
   if(!FILE.equals(a.optString("name"))||!"uploaded".equals(a.optString("state")))continue;
   long bytes=a.optLong("size",-1);
   String digest=a.optString("digest","");
   if(bytes<=0||bytes>MAX_APK||!digest.matches("sha256:[a-f0-9]{64}"))
    throw new Invalid("배포 파일의 크기나 검증 정보가 올바르지 않습니다.");
   String notes=best.isNull("body")?"":best.optString("body","").trim();
   FrontRelease result=new FrontRelease(v,notes.length()>280?notes.substring(0,279)+"…":notes,digest.substring(7),(int)bytes);
   if(!result.url().equals(a.optString("browser_download_url")))throw new Invalid("공식 배포 파일 경로를 확인할 수 없습니다.");
   return result;
  }
  throw new Invalid("새 버전의 설치 파일이 아직 준비되지 않았습니다.");
 }
 static boolean trusted(URL u){
  if(!"https".equals(u.getProtocol())||u.getUserInfo()!=null||(u.getPort()!=-1&&u.getPort()!=443))return false;
  String h=u.getHost();
  return "github.com".equals(h)||"api.github.com".equals(h)||"release-assets.githubusercontent.com".equals(h)
      ||"objects.githubusercontent.com".equals(h)||"github-releases.githubusercontent.com".equals(h);
 }
 interface Read<T>{T accept(InputStream stream)throws Exception;}
 static <T> T fetch(String address,Read<T> read)throws Exception{
  URL u=new URL(address);
  for(int i=0;i<5;i++){
   if(!trusted(u))throw new Invalid("공식 배포 서버 주소를 확인할 수 없습니다.");
   HttpsURLConnection c=(HttpsURLConnection)u.openConnection();
   try{
    c.setConnectTimeout(9000);c.setReadTimeout(15000);c.setInstanceFollowRedirects(false);c.setUseCaches(false);
    c.setRequestProperty("User-Agent","NCAX-CoffeeDesk-Front");
    c.setRequestProperty("Accept-Encoding","identity");
    int code=c.getResponseCode();
    if(code==301||code==302||code==303||code==307||code==308){
     String location=c.getHeaderField("Location");
     if(location==null)throw new IOException();
     u=new URL(u,location);continue;
    }
    if(code==403||code==429)throw new Invalid("GitHub 요청이 제한됐습니다. 잠시 후 다시 확인하세요.");
    if(code!=200)throw new Invalid("배포 서버가 응답하지 않았습니다 ("+code+").");
    try(InputStream in=c.getInputStream()){return read.accept(in);}
   }finally{c.disconnect();}
  }
  throw new Invalid("배포 서버 연결 경로를 확인할 수 없습니다.");
 }
 static FrontRelease check()throws Exception{
  return fetch(FEED,in->{
   ByteArrayOutputStream data=new ByteArrayOutputStream();byte[] buf=new byte[16384];int n;
   while((n=in.read(buf))!=-1){
    if(data.size()+n>MAX_INDEX)throw new Invalid("버전 목록이 너무 큽니다.");
    data.write(buf,0,n);
   }
   return select(new JSONArray(new String(data.toByteArray(),StandardCharsets.UTF_8)));
  });
 }
 void copy(InputStream in,OutputStream out,Progress p)throws Exception{
  MessageDigest hash=MessageDigest.getInstance("SHA-256");
  int total=0,previous=-1,n;byte[] buf=new byte[32768];
  while((n=in.read(buf))!=-1){
   total+=n;if(total>size)throw new Invalid("설치 파일 크기가 일치하지 않습니다.");
   hash.update(buf,0,n);if(out!=null)out.write(buf,0,n);
   int percent=(int)(100L*total/size);
   if(percent!=previous){p.update(percent);previous=percent;}
  }
  StringBuilder hex=new StringBuilder();
  for(byte b:hash.digest())hex.append(String.format(Locale.ROOT,"%02x",b&255));
  if(total!=size||!sha.equals(hex.toString()))throw new Invalid("설치 파일이 손상됐습니다. 다시 받아 주세요.");
 }
 void download(File out,Progress p)throws Exception{
  fetch(url(),in->{try(OutputStream dest=new FileOutputStream(out)){copy(in,dest,p);}return null;});
 }
}
