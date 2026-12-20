package kr.ncax.front;
import java.time.*;
public final class Hours {
 static final PanelHours h=new PanelHours();
 static long at(String date,String time){
  return LocalDate.parse(date).atTime(LocalTime.parse(time)).atZone(PanelHours.SEOUL).toInstant().toEpochMilli();
 }
 static void check(boolean pass,String why){if(!pass)throw new AssertionError(why);}
 static void next(String date,String time,String wake){
  long actual=h.sunrise(at(date,time));
  check(actual==at(wake,"06:00"),date+" "+time+" -> "+PanelHours.local(actual));
 }
 public static void main(String[] args){
  check(h.daytime(0),"unset clock");
  next("2026-12-24","18:00","2026-12-28");
  next("2026-12-31","05:59:59","2026-12-31");
  next("2026-12-31","06:00","2027-01-04");
  next("2026-12-31","23:59:59","2027-01-04");
  next("2027-02-05","18:00","2027-02-10");
  next("2027-04-30","18:00","2027-05-04");
  next("2027-07-16","18:00","2027-07-20");
  next("2027-09-13","18:00","2027-09-17");
  next("2027-12-25","05:00","2027-12-28");
  next("2028-10-01","12:00","2028-10-06");
  check(h.daytime(at("2026-09-28","09:00")),"Saturday alone should not shift Chuseok");
  check(h.daytime(at("2027-06-07","09:00")),"Memorial Day has no substitute");
  h.company.add(LocalDate.parse("2027-01-04"));
  next("2026-12-31","18:00","2027-01-05");
  h.company.clear();
  int count=0;
  for(int year=2025;year<=2040;year++){
   int off=0;
   for(LocalDate d=LocalDate.of(year,1,1);d.getYear()==year;d=d.plusDays(1)){
    boolean open=!h.closed(d);if(!open)off++;
    long t=at(d.toString(),"06:00");
    check(!h.daytime(t-1)&&h.daytime(t)==open&&h.daytime(t+43200000-1)==open&&!h.daytime(t+43200000),d.toString());
    check(h.sunrise(t)>t&&h.daytime(h.sunrise(t))&&(!open||h.sunrise(t-1)==t),"alarm "+d);
    count++;
   }
   if(year==2026||year==2027)check(off==(year==2026?120:119),"annual holidays "+year+" = "+off);
  }
  System.out.println("PASS "+count+" days, boundaries, unset clock, Korea holidays, substitute, year rollover, office closure");
 }
}
