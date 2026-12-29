package kr.ncax.front;

public class TestFaults {
 static void check(boolean b){if(!b)throw new AssertionError();}
 public static void main(String[] args){
  Throwable plain=new IllegalStateException("AA:BB:CC secret recipe");
  String text=Faults.describe(plain);
  check(text.startsWith("IllegalStateException@TestFaults:")&&!text.contains("secret")&&!text.contains("AA:BB"));
  String nested=Faults.describe(new RuntimeException("x",new java.io.IOException("y",new Error("z",new Error("deep")))));
  check(nested.split(" < ").length==3&&!nested.contains("deep"));
  try{Integer.parseInt("J15PRIVATE");}catch(NumberFormatException e){
   check(Faults.describe(e).startsWith("NumberFormatException@TestFaults:")&&!Faults.describe(e).contains("J15"));
  }
  Throwable bare=new RuntimeException("m");bare.setStackTrace(new StackTraceElement[0]);
  check(Faults.describe(bare).equals("RuntimeException"));
  check(Faults.first("FAULT A")&&!Faults.first("FAULT A")&&Faults.first("FAULT B"));
  int extra=0;for(int i=0;i<100;i++)if(Faults.first("FAULT "+i))extra++;
  check(extra==38);
  System.out.println("PASS fault type and position only, cause limit, repeated and bounded records");
 }
}
