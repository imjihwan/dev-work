// Run from preview/build after executing the native screens renderer.
const fs=require('fs'),{PNG}=require('pngjs'),out='../',{chromium}=require('playwright'),path=require('path'),{pathToFileURL}=require('url');
let frames={};
for(let file of fs.readdirSync('.').filter(f=>/^(press[012]-[0-9]+|recent[012]|home|settings|phone|again|iceend|wifi|help|machine|offline|welcome|lost|end|countdown|[dmabcirp]\d[LR]?)\.rgb$/.test(f))){
 if(!/^(press[012]-[0-9]+|recent[012]|home|again|settings|phone|welcome|lost|wifi|help|end|countdown|m[12478][LR]?|[abcrp][012])\.rgb$/.test(file))continue; const rgb=fs.readFileSync(file),im=new PNG({width:640,height:180});for(let i=0;i<640*180;i++){im.data.set(rgb.subarray(i*3,i*3+3),4*i);im.data[i*4+3]=255}
 const png=PNG.sync.write(im),key=file.slice(0,-4);frames[key]='data:image/png;base64,'+png.toString('base64');fs.writeFileSync(out+key+'.png',png)
}
const css=`*{box-sizing:border-box}body{margin:0;font-family:"Malgun Gothic",sans-serif;background:#f5f0e8;color:#32241a}main{margin:auto;width:min(100%,720px);padding:25px 24px}header,footer{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}h1{font-size:23px;letter-spacing:-.8px;margin:0}small{font-size:13px;color:#825735;font-weight:bold}h2{font-size:17px;margin:23px 0 8px}h2 b{color:#a06836;font-size:15px;margin-right:12px}.panel{padding:12px 16px;background:#100d0a;border-radius:17px;box-shadow:inset 0 0 0 2px #2a211a,0 2px 3px #14201920}img{display:block;width:100%}section{position:relative;touch-action:none;user-select:none}section button{position:absolute;top:0;height:100%;opacity:0;cursor:pointer}section button:focus-visible{opacity:1;background:#fff1;outline:2px solid #ffc77e}footer{margin-top:18px}footer button{background:#55351f;color:white;border:0;border-radius:9px;padding:10px 16px;font:inherit;cursor:pointer}p{font-size:14px;line-height:1.6} @media(max-width:500px){main{padding:16px 8px}.panel{padding:7px;border-radius:11px}}`;
const head='<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>NC AX 커피콩 그룹 · S3 Long</title><style>'+css+'</style><main><header><h1>NC AX 커피콩 그룹 · S3 Long</h1><small>640 × 180  /  펌웨어 화면 예시</small></header>';
const steps=[['welcome','대기 화면'],['home','배전 선택'],['m7','기본 레시피 1 / 2'],['m8','기본 레시피 2 / 2'],['r0','레시피 확인'],['p0','단계별 주입'],['a0','추출 시작'],['b0','추출 중'],['end','정리 안내']];
const sheet=head+steps.map(([k,t],i)=>'<h2><b>'+String(i+1).padStart(2,'0')+'</b>'+t+'</h2><div class="panel"><img src="'+frames[k]+'"></div>').join('')+'</main>';
const demo=head+`<h2 id="step"></h2><div class="panel"><section id="screen"></section></div><footer><small>체험용 · 실제 머신에 연결되지 않습니다.</small><button onclick="go('welcome')">처음으로</button><button onclick="go('lost')">재연결 체험</button></footer><p id="hint"></p></main><script>
const frames=${JSON.stringify(frames)};
const film='data:video/mp4;base64,${fs.readFileSync(out+'welcome.mp4').toString('base64')}';
const groups={m1:[0],m2:[1],m4:[2],m7:[0,1],m8:[2]};
const names=['Default Light Roast','Default Medium Roast','Default Dark Roast'];
let quick=false;let last='m2',timer,hold,idleTimer,recent=-1;
function idle(s,k){
 const duration=k[0]==="r"?180000:["a","p","m"].includes(k[0])?30000:10000;
 let deadline=performance.now()+duration;
 const bar=document.createElement('div');bar.style.cssText='position:absolute;inset:0 0 auto;height:25%;background:#182127;color:#fff5e7;display:flex;align-items:center;justify-content:space-around;font-weight:bold;font-size:min(3.45vw,22px);z-index:4';bar.hidden=true;bar.style.display='none';s.append(bar);
 const clock=document.createElement('div');
 if(k[0]==='r'){
   clock.style.cssText='position:absolute;left:76.7%;top:7%;width:9.1%;height:19%;display:grid;place-items:center start;background:#101819;color:#fff9ef;font-size:min(3vw,20px);font-weight:bold;pointer-events:none';
   s.append(clock);
 }
 function tick(){
  let left=Math.ceil((deadline-performance.now())/1000);
  clock.textContent=Math.floor(left/60)+':'+String(left%60).padStart(2,'0');
  if(left<=0){go('welcome');return}
  if(left<=5){bar.style.display='flex';bar.textContent=left+'초 후 대기 화면으로 이동합니다　　 터치하면 계속';bar.style.background='linear-gradient(to right,#f4c38a '+20*left+'%,#3d4243 0) bottom/100% 5% no-repeat,#182127'}
 }
 const wake=e=>{
  deadline=performance.now()+duration;
  if(bar.style.display==='none')return;
  e.stopImmediatePropagation();e.preventDefault();bar.style.display='none';
  const shield=document.createElement('div');shield.style.cssText='position:absolute;inset:0;z-index:5';s.append(shield);shield.setPointerCapture(e.pointerId);shield.onpointercancel=shield.onpointerup=()=>setTimeout(()=>shield.remove(),20);
 };
 s.addEventListener('pointerdown',wake,true);s.cleanup=()=>s.removeEventListener('pointerdown',wake,true);
 tick();idleTimer=setInterval(tick,100);
}
function go(k){
 clearTimeout(timer);clearInterval(hold);
 const s=document.querySelector('#screen');clearInterval(idleTimer);s.cleanup?.();s.cleanup=null;
 const idx=groups[k]?.indexOf(recent)??-1;
 const frame=idx<0?k:k+(idx===0?'L':'R');
 s.innerHTML='<img draggable="false" alt="패널" src="'+frames[frame]+'">';
 if(k==='home'&&recent>=0)s.firstChild.src=frames['recent'+recent];
 if(k==='welcome'){s.innerHTML='<video style="display:block;width:100%;aspect-ratio:640/180" muted playsinline loop autoplay poster="'+frames.welcome+'" src="'+film+'"></video>'}
 const tip=(title,hint)=>{document.querySelector('#step').textContent=title;document.querySelector('#hint').textContent=hint}
 const btn=(x,w,label,dest,long=false,y=0,h=180)=>{
 const b=document.createElement('button');b.style.top=y/1.8+'%';b.style.height=h/1.8+'%';b.style.left=x/6.4+'%';b.style.width=w/6.4+'%';b.setAttribute('aria-label',label);
 if(!long)b.onclick=()=>go(dest);else{
 let t=null;
 const cancel=()=>{clearInterval(hold);t=null;s.firstChild.src=frames[k]};
 const begin=()=>{
   if(t!==null)return;t=performance.now();
   hold=setInterval(()=>{
     const ms=performance.now()-t;
     if(ms>5500){cancel();tip('추출 시작','다시 눌러 주세요.');return}
     const step=Math.min(10,Math.floor(ms/150));
     if(step)s.firstChild.src=frames['press'+i+'-'+step];
     if(step===10)tip('버튼에서 손을 떼세요','모의 추출이 시작됩니다.');
   },40);
 };
 b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);begin()};
 b.onpointermove=e=>{const rect=b.getBoundingClientRect();if(t!==null&&(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom))cancel()};
 b.onpointerup=()=>{if(t===null)return;const ms=performance.now()-t;cancel();if(ms>=1500&&ms<=5500)go(dest);else tip('추출 시작','1.5초 이상 누른 뒤 손을 떼세요.')};
 b.onpointercancel=cancel;b.oncontextmenu=e=>e.preventDefault();
 b.onkeydown=e=>{if(!e.repeat&&e.key==='Enter')begin()};b.onkeyup=e=>{if(e.key==='Enter')b.onpointerup()};b.onblur=cancel;
 }s.append(b)};
 const i=+k.slice(1);s.onpointerdown=s.onpointerup=s.onpointermove=null;s.onclick=null;

 if(k==='welcome'){tip('시작하기','짧게 누르면 메뉴, 3초간 누른 후 놓으면 관리 설정이 열립니다. 등록 완료 상태의 예시입니다.');btn(0,640,'화면 터치','home');let t=0;
 const start=s.querySelector('button');start.onpointerdown=()=>t=performance.now();start.onclick=()=>go(t&&performance.now()-t>=3000?'settings':'home');start.oncontextmenu=e=>e.preventDefault()}
 else if(k==='settings'){tip('관리 설정','휴대폰을 선택하면 패널의 연결 코드 예시를 볼 수 있습니다.');btn(0,160,'닫기','welcome',false,0,46);btn(0,215,'휴대폰','phone',false,46,134);btn(215,210,'직접 연결','wifi',false,46,134);btn(425,215,'머신','help',false,46,134)}
 else if(k==='wifi'){tip('패널 Wi-Fi','관리 화면 예시입니다.');btn(500,140,'종료','welcome')}
 else if(k==='help'){tip('머신 등록 방법','미등록 상태의 안내 예시입니다.');btn(0,98,'뒤로','settings')}
 else if(k==='phone'){tip('휴대폰 관리','표시된 코드는 예시입니다. 실제 패널의 코드를 사용하세요.');btn(500,140,'종료','welcome')}
 else if(k==='lost'){tip('재연결 중','연결 복구 예시입니다. 이전 추출은 다시 시작되지 않습니다.');timer=setTimeout(()=>go('welcome'),2200)}
 else if(k==='home'){quick=false;btn(0,97,'홈','welcome',false,0,46);if(recent>=0){btn(263,377,'최근 레시피','r'+recent,false,0,46);s.lastChild.onclick=()=>{quick=true;go('r'+recent)}}tip('배전 선택','원두 봉투에 표시된 볶은 정도를 고르거나 전체 메뉴를 보세요.');['라이트','미디엄','다크','전체'].forEach((x,j)=>btn(j*160,160,x,['m1','m2','m4','m7'][j],false,46,134))}
 else if(groups[k]){
 const multi=k==='m7'||k==='m8';
 last=k;tip('레시피 선택',multi?'좌우로 밀거나 화살표를 눌러 넘기세요. 왼쪽 위 뒤로 버튼으로 돌아갑니다.':'원두량과 물 양을 확인하고 레시피를 누르세요.');
 btn(0,130,'배전','home',false,0,46);
 const next=i===7?'m8':'m7';
 if(multi){btn(0,68,'이전',next,false,46,134);btn(572,68,'다음',next,false,46,134)}
 groups[k].forEach((j,z)=>btn(multi?70+254*z:10+314*z,groups[k].length===1?(multi?500:620):(multi?246:306),names[j],'r'+j,false,46,134));
 let x,y,drag;
 s.onpointerdown=e=>{x=e.clientX;y=e.clientY;drag=false};
 s.onpointermove=e=>{if(e.buttons&&Math.abs(e.clientX-x)>s.clientWidth*.04)drag=true};
 s.onpointerup=e=>{
 if(x===undefined)return;
 const dx=e.clientX-x,dy=e.clientY-y;x=undefined;
 if(drag){let stop=e=>{e.stopImmediatePropagation();e.preventDefault()};s.addEventListener('click',stop,true);setTimeout(()=>s.removeEventListener('click',stop,true),50)}
 if(multi&&Math.abs(dx)>.086*s.clientWidth&&Math.abs(dx)>1.5*Math.abs(dy)){
 go(next);s.firstChild.animate([{opacity:.35,transform:'translateX('+(dx<0?10:-10)+'%)'},{opacity:1,transform:'none'}],{duration:180})}
 };
 }
 else if(k[0]==='r'){tip('추출 준비','상세 보기에서 주입 단계를 확인하세요. 준비 완료를 누르면 레시피가 전송됩니다.');btn(0,83,'뒤로',quick?'home':last);btn(83,370,'단계별 보기','p'+i,false,128,52);btn(453,187,'시간 연장',k,false,0,60);btn(453,187,'준비 완료','c'+i,false,60,120)}
 else if(k[0]==='p'){tip('단계별 보기','화면을 터치하면 레시피로 돌아갑니다.');btn(0,640,'뒤로','r'+i)}
 else if(k[0]==='c'){tip('레시피 전송 중','머신의 응답을 기다리는 단계입니다.');btn(0,83,'취소','r'+i);timer=setTimeout(()=>go('a'+i),1100)}
 else if(k[0]==='a'){tip('추출 시작','추출 시작을 1.5초 이상 누르고 손을 떼세요.');btn(0,83,'취소','r'+i);btn(453,187,'추출 시작','b'+i,true)}
 else if(k[0]==='b'){tip('추출 중','주입량과 시간은 예시 값입니다. 4초 후 완료 화면으로 이동합니다.');btn(507,133,'중지','welcome');timer=setTimeout(()=>{recent=i;go('end')},4000)}
 else{tip('추출 완료','필터와 커피 찌꺼기를 버리고 드리퍼를 씻어 주세요. 10초 동안 입력이 없으면 로고로 돌아갑니다.');btn(490,150,'처음','welcome');}
 if(k==='home'||k==='end'||k==='settings'||k==='help'||['a','m','d','i','p','r'].includes(k[0]))idle(s,k);

}
go('welcome')
</script></html>`;
fs.writeFileSync(out+'S3-Long.html',demo);
(async()=>{const b=await chromium.launch({channel:'chrome',headless:true});try{const page=await b.newPage({viewport:{width:720,height:500}});page.setDefaultTimeout(7000);await page.setContent(sheet);await page.screenshot({path:out+'flow.png',fullPage:true});await page.goto(pathToFileURL(path.resolve(out+'S3-Long.html')).href);for(let n of ['화면 터치','미디엄','Default Medium Roast','단계별 보기','뒤로','준비 완료'])await page.getByRole('button',{name:n,exact:true}).click();await page.getByRole('button',{name:'추출 시작'}).click({delay:1650});console.log(await page.innerText('#step'));await page.getByRole('button',{name:'중지'}).click();console.log(await page.innerText('#step'));await page.getByRole('button',{name:'재연결 체험'}).click();await page.getByText('재연결 중',{exact:true}).waitFor();await page.getByRole('button',{name:'화면 터치'}).waitFor({timeout:4000});console.log('reconnect preview passed');
for(let n of ['화면 터치','전체'])await page.getByRole('button',{name:n,exact:true}).click();
let r=await page.locator('#screen').boundingBox();await page.mouse.move(r.x+475,r.y+85);await page.mouse.down();await page.mouse.move(r.x+185,r.y+90,{steps:10});await page.mouse.up();await page.getByRole('button',{name:'Default Dark Roast'}).waitFor();await page.waitForTimeout(220);await page.getByRole('button',{name:'이전'}).click();await page.getByRole('button',{name:'Default Light Roast'}).waitFor();console.log('swipe and previous passed');
await page.evaluate(()=>{recent=1;go('home')});await page.getByRole('button',{name:'최근 레시피'}).click();await page.getByRole('button',{name:'단계별 보기'}).click();await page.getByRole('button',{name:'뒤로'}).click();await page.getByRole('button',{name:'뒤로'}).click();await page.getByRole('button',{name:'최근 레시피'}).waitFor();console.log('quick access and details passed'); await page.evaluate(()=>{recent=-1;go('welcome')});
await page.clock.install();await page.evaluate(()=>go('m7'));
await page.getByRole('button',{name:'다음'}).click();await page.getByRole('button',{name:'Default Dark Roast'}).click();await page.getByRole('button',{name:'준비 완료'}).waitFor();await page.evaluate(()=>go('end'));await page.clock.fastForward(5100);await page.getByText(/5초 후 대기 화면으로/).waitFor();await page.locator('#screen').click({position:{x:201,y:91}});await page.clock.fastForward(8550);await page.getByRole('button',{name:'처음',exact:true}).waitFor();await page.clock.fastForward(1700);await page.getByRole('button',{name:'화면 터치'}).waitFor();console.log('cleanup timer passed');}finally{await b.close()}})()
