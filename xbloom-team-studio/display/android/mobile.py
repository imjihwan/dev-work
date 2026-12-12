from pathlib import Path
import sys
base=Path(__file__).resolve().parent
dst=Path(sys.argv[1]);dst.mkdir(exist_ok=True,parents=True)
s=(base.parent/'RecipeDesk.html').read_text('utf8')
s=s.replace('</style>',"""
header .flex,.demo,#source{display:none!important}
main{max-width:750px;padding:14px 14px 40px}
header{border-radius:18px 18px 0 0;margin:0;padding:23px 18px 15px}header h1{font-size:20px}header h1 small{display:none}
#mode{margin-top:8px}#pair{border-radius:0 0 18px 18px;margin-bottom:14px;background:#302319;color:#ffefd9;padding:0 18px 23px}
#pair p{font-size:14px;line-height:1.75;padding-bottom:9px}
#pair input{color:#2e2119;font:600 27px monospace;letter-spacing:12px;padding-left:24px;text-align:center;margin-bottom:10px}
#pair .caption{margin-top:18px;color:#efc38e;font-size:13px;padding:0}#pair button{background:#edbf86;width:100%;border:0;color:#28170d}
.grid{grid-template-columns:1fr;gap:14px}#list{max-height:245px}.item{padding:12px}.item small{font-size:12px}
[hidden]{display:none!important}input,select{font-size:16px}.step input,.step select{font-size:14px}
@media(max-width:400px){.checks{gap:8px}.checks label{font-size:13px}.grid{min-width:0}.grid>*{min-width:0}}
</style>""")
s=s.replace('<div class="grid">','''<section id="pair">
<p>패널 로고를 3초간 눌렀다 떼세요.<br>‘휴대폰’을 선택한 뒤 코드를 입력하세요.</p><p class="caption">앱 전용 코드 · 숫자 4자리</p>
<input type="text" maxlength="4" inputmode="numeric" autocomplete="off" id="code" placeholder="0000" aria-label="연결 코드">
<button id="join">블루투스로 연결</button></section><div id="editor" hidden class="grid">''')
s=s.replace('레시피 저장</button>', '패널에 저장</button>').replace("URL.canParse(u)","(()=>{try{new URL(u);return true}catch{return false}})()")
s=s.replace("function edit(i,x=recipes[i]||blank()){","function edit(i,x=recipes[i]||blank()){document.querySelector('article').scrollIntoView({block:'start'});")
s=s[:s.index('async function store')]+"""
function store(a,i){
 if(!ready||busy)return;
 try{
  check(a);const raw=JSON.stringify(a);
  if(new TextEncoder().encode(raw).length>24576)throw Error('레시피 파일이 너무 큽니다.');
  busy=true;nextIndex=i;$('editor').inert=true;info('패널에 저장하고 결과를 확인하고 있습니다…');Panel.save(raw)
 }catch(e){busy=false;$('editor').inert=false;info(e.message)}
}
let nextIndex=-1;
function preview(){}
""" +s[s.index("$('add').onclick"):]
s=s[:s.index("$('backup').onclick")]+"""
for(let i=60;i<=120;i+=10)$('rpm').add(new Option(i,i));
$('mode').textContent='갤럭시  ·  블루투스 레시피 관리';
$('join').onclick=()=>{
 const code=$('code').value.trim();
 if(!/^[0-9]{4}$/.test(code)){$('mode').textContent='4자리 숫자를 입력하세요.';return}
 $('mode').textContent='근처 패널을 찾습니다…';$('join').disabled=true;$('code').blur();Panel.connect(code)
};
window.panelEvent=(type,text)=>{
 if(type==='progress'){$('mode').textContent=text;return}
 $('join').disabled=false;busy=false;$('editor').inert=false;
 try{
   if(type==='error')throw Error(text);
   const a=JSON.parse(text);check(a);recipes=a;ready=true;filter=7;
   $('editor').hidden=false;$('pair').hidden=true;$('code').value='';
   $('mode').textContent='● 블루투스 연결됨  ·  관리가 끝나면 패널에서 종료';
   edit(type==='saved'?nextIndex:recipes.length?0:-1);window.scrollTo(0,0);
   if(type==='saved'){$('mode').textContent='✓ 패널 저장 확인 완료  ·  '+a.length+'개';info('패널에서 다시 읽어 확인했습니다.',true)}
 }catch(e){
   ready=false;$('pair').hidden=false;$('editor').hidden=true;$('mode').textContent=e.message;window.scrollTo(0,0)
 }
};
</script></html>
"""
(dst/'phone.html').write_text(s,'utf8')
