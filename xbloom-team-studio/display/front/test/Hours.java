package kr.ncax.front;
import java.time.*;
public final class Hours {
 static long time(int h,int m,int s){
  return LocalDate.of(2026,12,31).atTime(h,m,s).atZone(PanelHours.SEOUL).toInstant().toEpochMilli();
 }
 public static void main(String[] args){
  if(!PanelHours.daytime(0)||PanelHours.daytime(time(5,59,59))||!PanelHours.daytime(time(6,0,0))||
     !PanelHours.daytime(time(17,59,59))||PanelHours.daytime(time(18,0,0))||PanelHours.daytime(time(23,59,59))||
     PanelHours.sunrise(time(5,59,59))!=time(6,0,0)||PanelHours.sunrise(time(6,0,0))!=time(6,0,0)+86400000L||
     PanelHours.sunrise(time(18,0,0))!=time(6,0,0)+86400000L)throw new AssertionError();
  System.out.println("PASS Seoul 06:00 / 18:00, next year and unset clock");
 }
}
