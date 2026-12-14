// Run from preview/build after executing the native screens renderer.
const fs=require('fs'),{PNG}=require('pngjs'),out='../',{chromium}=require('playwright'),path=require('path'),{pathToFileURL}=require('url');
let frames={};
for(let file of fs.readdirSync('.').filter(f=>/^(press[012]-[0-9]+|recent[012]|home|settings|clean46|phone|again|iceend|wifi|help|machine|offline|welcome|lost|end|countdown|[dmabcirp]\d[LR]?)\.rgb$/.test(f))){
 if(!/^(press[012]-[0-9]+|recent[012]|home|again|settings|clean46|phone|welcome|lost|wifi|help|end|countdown|m[12478][LR]?|[abcrp][012])\.rgb$/.test(file))continue; const rgb=fs.readFileSync(file),im=new PNG({width:640,height:180});for(let i=0;i<640*180;i++){im.data.set(rgb.subarray(i*3,i*3+3),4*i);im.data[i*4+3]=255}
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
 const duration=k==='help'?60000:k[0]==="r"?180000:["a","p","m"].includes(k[0])?30000:10000;
 let deadline=performance.now()+duration;
 const bar=document.createElement('canvas');
 bar.width=640;bar.height=180;
 bar.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:4;display:none';
 s.append(bar);
 const ctx=bar.getContext('2d');
 const small=k[0]==='r'||k[0]==='a',quickMenu=k==='home'&&recent>=0;
 const x=small?454:quickMenu?7:k==='help'?154:381,y=small?30:22,w=small?177:quickMenu?230:250;
 function pill(left,top,width,h,r,color){
   ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(left,top,width,h,r);ctx.fill();
 }
 function type(text,x,y,size,color){
   ctx.fillStyle=color;ctx.font='600 '+size+'px "Malgun Gothic",sans-serif';ctx.textBaseline='middle';ctx.textAlign='center';ctx.fillText(text,x,y+1)
 }
 function paint(ms,left){
   bar.dataset.timer=left;bar.style.display='block';
   ctx.clearRect(0,0,640,180);
   let end=k==='end',cx=end?564:x+21,cy=end?65:y,r=end?26:15;
   if(end){
     pill(497,9,135,162,17,'#242526');type('처음으로',564,117,21,'#fff8ed');
   }else{
     if(small)pill(452,4,183,46,0,'#0a0c0e');
     else if(k!=='help')pill(quickMenu?0:370,0,quickMenu?243:270,45,0,'#0a0c0e');

     pill(x,y-20,w,40,20,'#282521');
     const aw=small?66:quickMenu?62:73;
     pill(x+w-aw-4,y-16,aw,32,16,'#ffce8c');
     type(k[0]==='r'?'3분 연장':'계속',x+w-aw/2-4,y,small?15:17,'#25190c');
     type(k[0]==='a'?'초 후 취소':small?'초 후 대기':k[0]==='p'?'초 후 준비 화면':'초 후 대기 화면',x+(w-aw+38)/2,y,small?14:16,'#fff8ed');
   }
   for(let [amount,color] of [[1,'#524332'],[ms/5000,'#ffcb83']]){
     ctx.beginPath();ctx.arc(cx,cy,r,-Math.PI/2,2*Math.PI*amount-Math.PI/2);ctx.lineWidth=3;ctx.strokeStyle=color;ctx.stroke()
   }
   type(left+(end?'초':''),cx,cy,end?21:18,'#fff8ed');
 }
 const clock=document.createElement('div');
 if(k[0]==='r'){
   clock.style.cssText='position:absolute;left:76.7%;top:7%;width:9.1%;height:19%;display:grid;place-items:center start;background:#101819;color:#fff9ef;font-size:min(3vw,20px);font-weight:bold;pointer-events:none';
   s.append(clock);
 }
 function tick(){
  let left=Math.ceil((deadline-performance.now())/1000);
  clock.textContent=Math.floor(left/60)+':'+String(left%60).padStart(2,'0');
  if(left<=0){go(k[0]==='p'?'r'+k.slice(1):'welcome');return}
  if(left<=5)paint(deadline-performance.now(),left)
 }
 const wake=e=>{
  deadline=performance.now()+duration;
  if(bar.style.display==='none')return;
  bar.style.display='none';delete bar.dataset.timer;
  const rect=s.getBoundingClientRect(),px=(e.clientX-rect.left)*640/rect.width,py=(e.clientY-rect.top)*180/rect.height;
  if(k==='end'||py>=(small?60:46)||px<x-9||px>x+w+10)return;
  e.stopImmediatePropagation();e.preventDefault();
  const shield=document.createElement('div');shield.style.cssText='position:absolute;inset:0;z-index:5';s.append(shield);shield.setPointerCapture(e.pointerId);shield.onpointercancel=shield.onpointerup=()=>setTimeout(()=>shield.remove(),20);
 };
 s.addEventListener('pointerdown',wake,true);s.cleanup=()=>s.removeEventListener('pointerdown',wake,true);
 tick();idleTimer=setInterval(tick,66);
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
 let gesture=null;
 b.style.touchAction='none';
 const pos=e=>{const r=s.getBoundingClientRect();return [Math.floor(640*(e.clientX-r.left)/r.width),Math.floor(180*(e.clientY-r.top)/r.height)]};
 const cancel=()=>{gesture=null;if(s.contains(b))s.firstChild.src=frames[k]};
 b.onpointerdown=e=>{
   if(gesture||!e.isPrimary||e.button!==0){cancel();return}
   const [x,y]=pos(e);
   if(x<96||x>197||y<78||y>174)return;
   gesture={id:e.pointerId,y,start:performance.now(),via:false};
   b.setPointerCapture(e.pointerId);
 };
 b.onpointermove=e=>{
   if(!gesture||gesture.id!==e.pointerId)return;
   const [x,y]=pos(e);
   if(y<70||y>179||Math.abs(y-gesture.y)>45||x<88||x>=640){cancel();return}
   if(x>=210&&x<=510)gesture.via=true;
   const step=x>=535&&gesture.via?10:Math.max(0,Math.min(9,Math.round((x-143)/40)));
   s.firstChild.src=frames[step?'press'+i+'-'+step:k];
 };
 b.onpointerup=e=>{
   if(!gesture||gesture.id!==e.pointerId)return;
   const [x,y]=pos(e);
   const ok=gesture.via&&x>=535&&x<640&&y>=70&&y<=179&&Math.abs(y-gesture.y)<=45&&performance.now()-gesture.start<6000;
   cancel();if(ok)go(dest);
 };
 b.onpointercancel=b.onlostpointercapture=cancel;b.oncontextmenu=e=>e.preventDefault();b.onblur=cancel;
 }s.append(b)};
 const i=+k.slice(1);s.onpointerdown=s.onpointerup=s.onpointermove=null;s.onclick=null;

 if(k==='welcome'){tip('시작하기','짧게 누르면 메뉴가 열립니다. 가운데 로고를 3초간 누른 뒤 떼면 관리 설정이 열립니다. 등록 완료 상태의 예시입니다.');btn(0,640,'화면 터치','home');let t=0;
 const start=s.querySelector('button');
 const onLogo=e=>{const r=s.getBoundingClientRect(),x=640*(e.clientX-r.left)/r.width,y=180*(e.clientY-r.top)/r.height;return x>=224&&x<416&&y>=26&&y<114};
 let logo=false,cancelled=false;
 start.onpointerdown=e=>{t=performance.now();logo=onLogo(e);cancelled=false};
 start.onpointermove=e=>{if(t&&logo&&!onLogo(e))cancelled=true};
 start.onpointercancel=()=>{cancelled=true;t=0};
 start.onclick=e=>{const ms=t?performance.now()-t:0;t=0;if(!e.detail||(!cancelled&&ms<(logo?500:3000)))go('home');else if(!cancelled&&logo&&ms>=3000&&onLogo(e))go('settings')};start.oncontextmenu=e=>e.preventDefault()}
 else if(k==='settings'){tip('관리 설정','레시피 관리에서 연결 코드를 볼 수 있습니다. 화면 청소를 선택하면 30초간 터치가 잠깁니다.');btn(0,96,'닫기','welcome',false,0,46);btn(0,160,'레시피 관리','phone',false,46,134);btn(160,160,'직접 편집','wifi',false,46,134);btn(320,160,'화면 청소','clean46',false,46,134);btn(480,160,'머신','help',false,46,134)}
 else if(k==='help'){tip('머신 검색 예시','실제 패널에서 주변 기기와 xBloom 신호를 확인합니다.');btn(0,98,'뒤로','settings')}
 else if(k==='clean46'){
  tip('화면 청소','잠금이 풀리면 자동으로 대기 화면으로 돌아갑니다.');
  const cv=document.createElement('canvas');cv.width=640;cv.height=180;cv.style.cssText='position:absolute;inset:0;width:100%;height:100%;touch-action:none';s.append(cv);
  const g=cv.getContext('2d'),until=Date.now()+30000;
  const paint=()=>{const ms=Math.max(0,until-Date.now());g.fillStyle='#090d11';g.fillRect(12,12,160,156);
    for(const [n,color] of [[1,'#203530'],[ms/30000,'#9de4cc']]){g.strokeStyle=color;g.lineWidth=6;g.beginPath();g.arc(93,90,61,-Math.PI/2,2*Math.PI*n-Math.PI/2);g.stroke()}
    g.fillStyle='#fff9f2';g.font='bold 28px sans-serif';g.textAlign='center';g.fillText(Math.ceil(ms/1000)+'초',93,99)};
  paint();idleTimer=setInterval(paint,100);timer=setTimeout(()=>go('welcome'),30000)
 }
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
 else if(k[0]==='a'){tip('추출 시작','금색 화살표를 오른쪽 끝까지 밀고 초록색 체크가 보이면 손을 떼세요.');btn(0,83,'취소','r'+i);btn(96,535,'밀어서 추출 시작','b'+i,true,78,97)}
 else if(k[0]==='b'){tip('추출 중','주입량과 시간은 예시 값입니다. 4초 후 완료 화면으로 이동합니다.');btn(507,133,'중지','welcome');timer=setTimeout(()=>{recent=i;go('end')},4000)}
 else{tip('추출 완료','다음 분을 위해 사용한 필터를 버리고 드리퍼를 씻은 뒤 받침대에 남은 가루도 털어 주세요. 10초 동안 입력이 없으면 로고로 돌아갑니다.');btn(490,150,'처음','welcome');}
 if(k==='home'||k==='end'||k==='settings'||k==='help'||['a','m','d','i','p','r'].includes(k[0]))idle(s,k);

}
go('welcome')
</script></html>`;
fs.writeFileSync(out+'S3-Long.html',demo);
(async()=>{const b=await chromium.launch({channel:'chrome',headless:true});try{const page=await b.newPage({viewport:{width:720,height:500}});page.setDefaultTimeout(7000);await page.setContent(sheet);await page.screenshot({path:out+'flow.png',fullPage:true});await page.goto(pathToFileURL(path.resolve(out+'S3-Long.html')).href);for(let n of ['화면 터치','미디엄','Default Medium Roast','단계별 보기','뒤로','준비 완료'])await page.getByRole('button',{name:n,exact:true}).click();const slider=page.getByRole('button',{name:'밀어서 추출 시작'});
await slider.waitFor();const panel=await page.locator('#screen').boundingBox();
const move=(x,steps=1)=>page.mouse.move(panel.x+x*panel.width/640,panel.y+127*panel.height/180,{steps});
await move(143);await page.mouse.down();await page.waitForTimeout(1650);await page.mouse.up();await slider.waitFor();
for(const end of [375,585]){
 await move(143);await page.mouse.down();await move(582,12);await move(end,6);await slider.waitFor();await page.mouse.up();
 if(end===375)await slider.waitFor();
}
console.log('PASS: stationary hold, backing out, full slide with release');console.log(await page.innerText('#step'));await page.getByRole('button',{name:'중지'}).click();console.log(await page.innerText('#step'));await page.getByRole('button',{name:'재연결 체험'}).click();await page.getByText('재연결 중',{exact:true}).waitFor();await page.getByRole('button',{name:'화면 터치'}).waitFor({timeout:4000});console.log('reconnect preview passed');
for(let n of ['화면 터치','전체'])await page.getByRole('button',{name:n,exact:true}).click();
let r=await page.locator('#screen').boundingBox();await page.mouse.move(r.x+475,r.y+85);await page.mouse.down();await page.mouse.move(r.x+185,r.y+90,{steps:10});await page.mouse.up();await page.getByRole('button',{name:'Default Dark Roast'}).waitFor();await page.waitForTimeout(220);await page.getByRole('button',{name:'이전'}).click();await page.getByRole('button',{name:'Default Light Roast'}).waitFor();console.log('swipe and previous passed');
await page.evaluate(()=>{recent=1;go('home')});await page.getByRole('button',{name:'최근 레시피'}).click();await page.getByRole('button',{name:'단계별 보기'}).click();await page.getByRole('button',{name:'뒤로'}).click();await page.getByRole('button',{name:'뒤로'}).click();await page.getByRole('button',{name:'최근 레시피'}).waitFor();console.log('quick access and details passed'); await page.evaluate(()=>{recent=-1;go('welcome')});
await page.clock.install();await page.evaluate(()=>go('settings'));await page.getByRole('button',{name:'화면 청소',exact:true}).click();await page.locator('#screen canvas').click();await page.clock.fastForward(29900);await page.locator('#screen canvas').waitFor();await page.clock.fastForward(200);await page.getByRole('button',{name:'화면 터치'}).waitFor();console.log('PASS: cleaning lock preview');await page.evaluate(()=>go('m7'));
await page.getByRole('button',{name:'다음'}).click();await page.getByRole('button',{name:'Default Dark Roast'}).click();await page.getByRole('button',{name:'준비 완료'}).waitFor();await page.evaluate(()=>go('end'));await page.clock.fastForward(5100);await page.locator('canvas[data-timer="5"]').waitFor();await page.locator('#screen').click({position:{x:201,y:91}});await page.clock.fastForward(8550);await page.getByRole('button',{name:'처음',exact:true}).waitFor();await page.clock.fastForward(1700);await page.getByRole('button',{name:'화면 터치'}).waitFor();console.log('cleanup timer passed');}finally{await b.close()}})()
