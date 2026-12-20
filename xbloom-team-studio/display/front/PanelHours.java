package kr.ncax.front;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.util.*;

final class PanelHours {
 static final ZoneId SEOUL=ZoneId.of("Asia/Seoul");
 static final DateTimeFormatter LABEL=DateTimeFormatter.ofPattern("M월 d일 (E)",Locale.KOREAN);
 static long now(){return System.currentTimeMillis();}
 static ZonedDateTime local(long time){return Instant.ofEpochMilli(time).atZone(SEOUL);}
 static boolean weekend(LocalDate d){return d.getDayOfWeek().getValue()>=6;}

 // Solar dates of Lunar New Year, Buddha's birthday and Chuseok.
 // KoreanLunisolarCalendar, regular lunar months 1/1, 4/8 and 8/15.
 // Years after the published calendar are projections, superseded by complete feeds.
 private static final int[][] LUNAR={
  {129,505,1006},{217,524,925},{207,513,915},{127,502,1003}, // 2025–28
  {213,520,922},{203,509,912},{123,528,1001},{211,516,919},
  {131,506,908},{219,525,927},{208,515,916},{128,503,1004},
  {215,522,924},{204,511,913},{124,430,1002},{212,518,921}
 };
 private static LocalDate date(int year,int md){return LocalDate.of(year,md/100,md%100);}
 static Set<LocalDate> projected(int year){
  Set<LocalDate> days=new HashSet<>();
  SortedSet<LocalDate> substitutes=new TreeSet<>();
  days.add(date(year,101));days.add(date(year,606));
  if(year==2025){days.add(date(year,127));days.add(date(year,603));}
  if(year==2026)days.add(date(year,603));
  for(int md:new int[]{301,501,505,717,815,1003,1009,1225}){
   if(year<2026&&(md==501||md==717))continue;
   LocalDate d=date(year,md);
   if(!days.add(d)||weekend(d))substitutes.add(d);
  }
  if(year>=2025&&year<2025+LUNAR.length){
   int[] festivals=LUNAR[year-2025];
   LocalDate buddha=date(year,festivals[1]);
   if(!days.add(buddha)||weekend(buddha))substitutes.add(buddha);
   for(int i:new int[]{0,2}){
    for(int delta=-1;delta<=1;delta++){
     LocalDate d=date(year,festivals[i]).plusDays(delta);
     // Seollal and Chuseok only shift for a Sunday or another holiday.
     if(!days.add(d)||d.getDayOfWeek()==DayOfWeek.SUNDAY)substitutes.add(d);
    }
   }
  }
  for(LocalDate d:substitutes){
   do{d=d.plusDays(1);}while(weekend(d)||days.contains(d));
   days.add(d);
  }
  return days;
 }

 private final Map<Integer,Set<LocalDate>> years=new HashMap<>();
 final SortedSet<LocalDate> company=new TreeSet<>();
 Set<LocalDate> holidays(int year){return years.computeIfAbsent(year,PanelHours::projected);}
 void replaceYear(int year,Set<LocalDate> dates){years.put(year,new HashSet<>(dates));}
 boolean closed(LocalDate d){
  return weekend(d)||company.contains(d)||holidays(d.getYear()).contains(d);
 }
 boolean daytime(long time){
  ZonedDateTime t=local(time);
  return t.getYear()<2025||(!closed(t.toLocalDate())&&t.getHour()>=6&&t.getHour()<18);
 }
 long sunrise(long time){
  ZonedDateTime t=local(time);
  LocalDate date=t.getHour()<6?t.toLocalDate():t.toLocalDate().plusDays(1);
  while(closed(date))date=date.plusDays(1);
  return date.atTime(6,0).atZone(SEOUL).toInstant().toEpochMilli();
 }
 String status(long time){
  LocalDate d=local(time).toLocalDate();
  if(d.getYear()<2025)return "기기 시간 미설정 · 절전 보류";
  if(company.contains(d))return "회사 휴무일 · 절전";
  if(holidays(d.getYear()).contains(d))return "공휴일 · 절전";
  if(weekend(d))return "주말 · 절전";
  return daytime(time)?"평일 · 상시 표시":"운영 시간 외 · 절전";
 }
}
