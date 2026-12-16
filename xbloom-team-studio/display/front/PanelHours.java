package kr.ncax.front;

import java.time.*;

final class PanelHours {
 static final ZoneId SEOUL=ZoneId.of("Asia/Seoul");
 static long now(){return System.currentTimeMillis();}
 static ZonedDateTime local(long time){return Instant.ofEpochMilli(time).atZone(SEOUL);}
 static boolean daytime(long time){
  ZonedDateTime t=local(time);
  return t.getYear()<2025 || (t.getHour()>=6 && t.getHour()<18);
 }
 static long sunrise(long time){
  ZonedDateTime t=local(time);
  LocalDate date=t.getHour()<6?t.toLocalDate():t.toLocalDate().plusDays(1);
  return date.atTime(6,0).atZone(SEOUL).toInstant().toEpochMilli();
 }
}
