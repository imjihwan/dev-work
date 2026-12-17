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
 public boolean onCreate(){return true;}
 public String getType(Uri u){return URI.equals(u)?"application/vnd.android.package-archive":null;}
 public ParcelFileDescriptor openFile(Uri u,String mode)throws FileNotFoundException{
  if(!URI.equals(u)||!"r".equals(mode))throw new FileNotFoundException();
  return ParcelFileDescriptor.open(file(getContext()),ParcelFileDescriptor.MODE_READ_ONLY);
 }
 public Cursor query(Uri u,String[] fields,String selection,String[] args,String sort){
  if(!URI.equals(u))return null;
  if(fields==null)fields=new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE};
  MatrixCursor cursor=new MatrixCursor(fields,1);
  MatrixCursor.RowBuilder row=cursor.newRow();
  for(String field:fields){
   if(OpenableColumns.DISPLAY_NAME.equals(field))row.add(FrontRelease.FILE);
   else if(OpenableColumns.SIZE.equals(field))row.add(file(getContext()).length());
   else row.add(null);
  }
  return cursor;
 }
 public Uri insert(Uri u,ContentValues v){throw new UnsupportedOperationException();}
 public int update(Uri u,ContentValues v,String s,String[] a){throw new UnsupportedOperationException();}
 public int delete(Uri u,String s,String[] a){throw new UnsupportedOperationException();}
}
