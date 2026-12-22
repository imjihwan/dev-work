package kr.ncax.front;

// These checks are advisory. A ROM can hide the default network from
// ConnectivityManager while HTTPS still works. Only a request decides.
final class NetworkHints {
 static String status(Front app){
  try{
   android.net.ConnectivityManager cm=app.getSystemService(android.net.ConnectivityManager.class);
   android.net.Network n=cm.getActiveNetwork();
   if(n==null)return "앱에서 인터넷 연결을 찾을 수 없습니다. Wi-Fi 연결과 앱 정보의 ‘모바일 데이터 및 Wi-Fi → 네트워크 액세스 허용’을 확인하세요.";
   android.net.NetworkCapabilities c=cm.getNetworkCapabilities(n);
   if(c==null)return "Android에서 네트워크 상태를 제공하지 않았습니다.";
   if(c.hasCapability(android.net.NetworkCapabilities.NET_CAPABILITY_CAPTIVE_PORTAL))
    return "Wi-Fi에 별도 로그인이 필요합니다.";
   if(!c.hasCapability(android.net.NetworkCapabilities.NET_CAPABILITY_INTERNET))
    return "이 연결은 Android에 인터넷 사용 가능으로 표시되지 않습니다.";
   return c.hasCapability(android.net.NetworkCapabilities.NET_CAPABILITY_VALIDATED)
    ?"Android 인터넷 확인 완료 · 서비스 접속 실패"
    :"Android에서 인터넷 연결을 확인하지 못했습니다.";
  }catch(SecurityException e){return "네트워크 상태 조회 권한이 거부되었습니다.";}
   catch(RuntimeException e){return "Android 네트워크 상태를 조회할 수 없습니다.";}
 }
 static boolean clockError(Throwable error){
  for(Throwable e=error;e!=null;e=e.getCause()){
   if(e instanceof java.security.cert.CertificateNotYetValidException||
      e instanceof java.security.cert.CertificateExpiredException)return true;
   if(e.getCause()==e)break;
  }
  return false;
 }
 static String message(Throwable error){
  if(clockError(error))return "인증서 유효 기간 오류 · 기기 날짜와 시간을 확인하세요.";
  for(Throwable e=error;e!=null;e=e.getCause()){
   if(e instanceof SecurityException || e instanceof android.system.ErrnoException &&
     (((android.system.ErrnoException)e).errno==android.system.OsConstants.EACCES ||
      ((android.system.ErrnoException)e).errno==android.system.OsConstants.EPERM))
    return "앱의 접근 권한이 거부됐습니다. Android 앱 설정을 확인하세요.";
   if(e.getCause()==e)break;
  }
  if(error instanceof java.net.UnknownHostException)return "서버 이름을 찾지 못했습니다 (DNS).";
  if(error instanceof java.net.SocketTimeoutException)return "서버 응답 시간이 초과되었습니다.";
  if(error instanceof javax.net.ssl.SSLException)return "보안 연결 실패 · 인증서와 기기 시간을 확인하세요.";
  if(error instanceof java.net.ConnectException)return "서버 연결에 실패했습니다.";
  if(error instanceof java.net.SocketException)return "네트워크 연결이 끊겼습니다.";
  return "업데이트 처리 실패 ("+error.getClass().getSimpleName()+")";
 }
}
