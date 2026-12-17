package kr.ncax.front;

import android.content.*;
import android.database.*;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.*;

// The system installer receives a temporary read grant for just this URI.
public final class UpdateFile extends ContentProvider {
 static final Uri URI=Uri.parse("content://kr.ncax.front.update/"+FrontRelease.FILE);
 static File file(Context c){return new File(c.getCacheDir(),FrontRelease.FILE);}
 // Each diagnostic share gets an immutable snapshot. A previous read grant
 // cannot read a later report, another cache file or the installer.
 static Uri snapshot(Context c,String report)throws IOException{
  File dir=new File(c.getCacheDir(),"ble-share");
  if(!dir.isDirectory()&&!dir.mkdirs())throw new IOException();
  File[] previous=dir.listFiles();
  if(previous!=null)for(File f:previous)
   if(f.lastModified()<System.currentTimeMillis()-86400000L)f.delete();
  String name="CoffeeDesk-BLE-"+java.util.UUID.randomUUID()+".txt";
  try(FileOutputStream out=new FileOutputStream(new File(dir,name))){
   out.write(report.getBytes(java.nio.charset.StandardCharsets.UTF_8));
  }
  return URI.buildUpon().path("/"+name).build();
 }
 File resolve(Uri u){
  if(URI.equals(u))return file(getContext());
  String name=u.getLastPathSegment();
  if(name==null||!name.matches("CoffeeDesk-BLE-[a-f0-9-]{36}[.]txt")||
     !URI.buildUpon().path("/"+name).build().equals(u))return null;
  return new File(new File(getContext().getCacheDir(),"ble-share"),name);
 }
 public boolean onCreate(){return true;}
 public String getType(Uri u){return URI.equals(u)?"application/vnd.android.package-archive":resolve(u)!=null?"text/plain":null;}
 public ParcelFileDescriptor openFile(Uri u,String mode)throws FileNotFoundException{
  File requested=resolve(u);
  if(requested==null||!"r".equals(mode))throw new FileNotFoundException();
  return ParcelFileDescriptor.open(requested,ParcelFileDescriptor.MODE_READ_ONLY);
 }
 public Cursor query(Uri u,String[] fields,String selection,String[] args,String sort){
  File requested=resolve(u);
  if(requested==null||!requested.isFile())return null;
  if(fields==null)fields=new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE};
  MatrixCursor cursor=new MatrixCursor(fields,1);
  MatrixCursor.RowBuilder row=cursor.newRow();
  for(String field:fields){
   if(OpenableColumns.DISPLAY_NAME.equals(field))row.add(requested.getName());
   else if(OpenableColumns.SIZE.equals(field))row.add(requested.length());
   else row.add(null);
  }
  return cursor;
 }
 public Uri insert(Uri u,ContentValues v){throw new UnsupportedOperationException();}
 public int update(Uri u,ContentValues v,String s,String[] a){throw new UnsupportedOperationException();}
 public int delete(Uri u,String s,String[] a){throw new UnsupportedOperationException();}
}
