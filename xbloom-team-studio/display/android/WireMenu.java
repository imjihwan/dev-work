package kr.ncax.coffeedesk;
import java.util.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.security.*;
import javax.crypto.*;
import javax.crypto.spec.*;
final class WireMenu {
 interface Channel { void send(byte[] packet)throws Exception; byte[] receive()throws Exception; }
 private final Channel ch;
 private final SecretKeySpec key;
 private final int chunk;
 private byte[] revision;
 private boolean extended;
 WireMenu(Channel channel,String code,int mtu)throws Exception{
   ch=channel;chunk=Math.min(180,mtu-6);
   if(!code.matches("[0-9]{4}"))throw new IOException("앱 전용 코드 4자리 필요");
   byte[] digits=code.getBytes(StandardCharsets.UTF_8);
   MessageDigest sha=MessageDigest.getInstance("SHA-256");
   key=new SecretKeySpec(sha.digest(digits),"AES");
   ch.send(new byte[]{'H'});byte[] challenge=ch.receive();
   if(challenge.length!=16)throw new IOException("인증 요청 실패");
   sha.update(challenge);byte[] proof=new byte[17];proof[0]='A';
   System.arraycopy(sha.digest(digits),0,proof,1,16);ch.send(proof);
   byte[] status=ch.receive();if(status.length!=1||status[0]!='Y')throw new IOException("앱 전용 코드를 확인하세요");
   ch.send(new byte[]{'V'});byte[] version=ch.receive();extended=version.length==1&&version[0]=='4';
   long t=System.currentTimeMillis()/1000L;
   if(t>=1704067200L&&t<4102444800L){
     ch.send(new byte[]{'T',(byte)t,(byte)(t>>8),(byte)(t>>16),(byte)(t>>24)});
     ch.receive(); // Earlier panels return E and continue supporting menus.
   }
 }
 private byte[] crypt(byte[] input,boolean write)throws Exception{
   Cipher aes=Cipher.getInstance("AES/GCM/NoPadding");byte[] iv=new byte[12];
   if(write)new SecureRandom().nextBytes(iv);else System.arraycopy(input,0,iv,0,12);
   aes.init(write?Cipher.ENCRYPT_MODE:Cipher.DECRYPT_MODE,key,new GCMParameterSpec(128,iv));
   aes.updateAAD(new byte[]{(byte)(write?'W':'R')});
   if(!write)return aes.doFinal(input,12,input.length-12);
   byte[] enc=aes.doFinal(input),result=Arrays.copyOf(iv,12+enc.length);
   System.arraycopy(enc,0,result,12,enc.length);return result;
 }
 String load()throws Exception{
   ByteArrayOutputStream bytes=new ByteArrayOutputStream();int total=0;
   do{
     int off=bytes.size();ch.send(new byte[]{'R',(byte)off,(byte)(off>>8),(byte)chunk});
     byte[] a=ch.receive();
     if(a.length<4||a[0]!='D')throw new IOException("패널 읽기 실패");
     int n=(a[1]&255)+256*(a[2]&255);
     if(n<46||n>24620||(total>0&&total!=n)||off+a.length-3>n)throw new IOException("목록 길이 오류");
     total=n;bytes.write(a,3,a.length-3);
   }while(bytes.size()<total);
   byte[] raw=crypt(bytes.toByteArray(),false);revision=Arrays.copyOf(raw,16);
   return new String(raw,16,raw.length-16,StandardCharsets.UTF_8);
 }
 String save(String json)throws Exception{
   if(!extended)throw new IOException("패널을 CoffeeDesk v4.0으로 업데이트하세요.");
   byte[] data=json.getBytes(StandardCharsets.UTF_8);
   if(revision==null||data.length>24576)throw new IOException("목록 확인 필요");
   byte[] plain=Arrays.copyOf(revision,16+data.length);System.arraycopy(data,0,plain,16,data.length);
   byte[] body=crypt(plain,true);
   ch.send(new byte[]{'B',(byte)body.length,(byte)(body.length>>8)});
   for(int pos=0;pos<body.length;pos+=chunk){
     int n=Math.min(chunk,body.length-pos);byte[] q=new byte[3+n];q[0]='P';q[1]=(byte)pos;q[2]=(byte)(pos>>8);
     System.arraycopy(body,pos,q,3,n);ch.send(q);
   }
   ch.send(new byte[]{'C'});
   for(int i=0;i<35;i++){
     Thread.sleep(100);byte[] ack=ch.receive();
     if(ack.length==1&&ack[0]=='K'){
       String result=load();if(!result.equals(json))throw new IOException("저장 결과 불일치");return result;
     }
     if(ack.length!=1||ack[0]!='W')break;
   }
   throw new IOException("저장 응답 확인 필요");
 }
}
