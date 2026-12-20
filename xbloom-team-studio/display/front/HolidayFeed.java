package kr.ncax.front;

import java.time.LocalDate;
import java.util.*;
import org.json.*;

// The public calendar only supplies dates. No remote text or commands reach the UI.
final class HolidayFeed {
 static final String URL="https://holidays.hyunbin.page/basic.json";
 static Set<LocalDate> parse(JSONObject data,int year)throws JSONException{
  JSONObject days=data.optJSONObject(String.valueOf(year));
  if(days==null)return null;
  if(days.length()<16||days.length()>36)throw new JSONException("holiday count");
  Set<LocalDate> dates=new HashSet<>();
  Iterator<String> keys=days.keys();
  while(keys.hasNext()){
   String key=keys.next();
   LocalDate d=LocalDate.parse(key);
   if(d.getYear()!=year||!key.equals(d.toString())||days.getJSONArray(key).length()==0)
    throw new JSONException("holiday date");
   dates.add(d);
  }
  // Reject incomplete responses before replacing a cached year.
  for(int md:new int[]{101,301,501,505,606,717,815,1003,1009,1225}){
   if(year==2025&&(md==501||md==717))continue;
   if(!dates.contains(LocalDate.of(year,md/100,md%100)))throw new JSONException("missing holiday");
  }
  if(year<=2027&&!dates.containsAll(PanelHours.projected(year)))throw new JSONException("incomplete year");
  return dates;
 }
}
