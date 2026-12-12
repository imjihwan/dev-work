from pathlib import Path
import sys
root=Path(__file__).resolve().parent
dest=Path(sys.argv[1])
p=dest/'phone.html'
s=p.read_text('utf8').replace('<section id="pair">',(root/'share.html').read_text('utf8')+'<section id="pair">')
s=s.replace('</style>',"""#links{background:white;padding:18px;margin:12px 0;border-radius:14px}#links p,#details{font-size:13px;line-height:1.7;padding:10px 0;white-space:pre-line;overflow-wrap:anywhere}#links button{margin-top:8px;width:100%;background:#473321;color:#fff5e8}#verifyImport{font-size:14px;margin-top:12px}#verified{width:auto}</style>""")
s=s.replace('<div class="actions">','<label id="verifyImport" hidden><input id="verified" type="checkbox"> 원본과 단계별 주입 패턴, 흔들기, 물 양, 음료 종류를 대조했습니다.</label><div class="actions">')
s=s.replace(' index=i;dirty=false;', " $('verifyImport').hidden=true;$('verified').required=false;index=i;dirty=false;")
s=s.replace('</script>',(root/'share.js').read_text('utf8')+'</script>')
p.write_text(s,'utf8')

s=(root.parent/'Coffee.java').read_text('utf-8-sig')
s=s.replace(' WebView web;',''' WebView web;
 final ImportLink links=new ImportLink(this);
 @Override protected void onNewIntent(android.content.Intent i){super.onNewIntent(i);links.receive(i);}''')
s=s.replace('  web.setWebViewClient(new WebViewClient(){','''  links.receive(getIntent());
  web.addJavascriptInterface(links,"Importer");
  web.setWebViewClient(new WebViewClient(){
   @Override public void onPageFinished(WebView page,String url){links.deliver();}''')
(dest.parent/'Coffee.java').write_text(s,'utf8')
s=(root.parent/'AndroidManifest.xml').read_text('utf-8-sig')
s=s.replace('kr.ncax.coffeedesk"','kr.ncax.coffeedesk.share"').replace('android:name=".Coffee"','android:name="kr.ncax.coffeedesk.Coffee" android:launchMode="singleTop"').replace('android:label="커피콩 레시피"','android:label="커피콩 공유"').replace('<uses-sdk','<uses-permission android:name="android.permission.INTERNET"/>\n <uses-sdk')
s=s.replace('</activity>','''<intent-filter>
 <action android:name="android.intent.action.SEND"/><category android:name="android.intent.category.DEFAULT"/><data android:mimeType="text/plain"/>
 </intent-filter></activity>''')
(dest.parent/'AndroidManifest.xml').write_text(s,'utf8')
