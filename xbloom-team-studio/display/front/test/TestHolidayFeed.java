package kr.ncax.front;
import java.time.*;
import java.nio.file.*;
import java.util.*;
import org.json.*;
public final class TestHolidayFeed {
 static void invalid(JSONObject root)throws Exception{
  try{HolidayFeed.parse(root,2027);throw new AssertionError("bad holiday response");}
  catch(JSONException|DateTimeException expected){}
 }
 public static void main(String[] args)throws Exception{
  JSONObject root=new JSONObject(Files.readString(Path.of(args[0])));
  for(int year=2025;year<=2027;year++){
   Set<LocalDate> feed=HolidayFeed.parse(root,year);
   if(!feed.containsAll(PanelHours.projected(year)))throw new AssertionError(year);
   System.out.println(year+" feed "+feed.size()+" / local "+PanelHours.projected(year).size());
  }
  JSONObject y=root.getJSONObject("2027");
  y.put("2027-01-04",new JSONArray().put("temporary"));
  PanelHours h=new PanelHours();h.replaceYear(2027,HolidayFeed.parse(root,2027));
  if(!h.closed(LocalDate.parse("2027-01-04")))throw new AssertionError();
  y.put("2027-02-29",new JSONArray().put("invalid"));invalid(root);
  y.remove("2027-02-29");y.remove("2027-01-01");invalid(root);
  if(!h.closed(LocalDate.parse("2027-01-04")))throw new AssertionError();
  System.out.println("PASS calendar additions, invalid dates, incomplete feed, cached dates");
 }
}
