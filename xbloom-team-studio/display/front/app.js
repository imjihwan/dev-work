'use strict'
const root=document.getElementById('root'), native=typeof Desk!=='undefined', preview=!native&&window.sampleMenu
const paths={
 tray:'M3 13h18l-2 6H5zM7 5h.1M13 7h.1M17 4h.1M9 9h.1',history:'M3 12a9 9 0 1 0 2-6L3 8M3 3v5h5M12 7v5l3 2',alert:'M12 8v5m0 3h.01M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20',ice:'M12 2v20M3 7l18 10M3 17L21 7M9 4l3 3 3-3M9 20l3-3 3 3M3 10l4-1-1-4M18 19l-1-4 4-1M3 14l4 1-1 4M18 5l-1 4 4 1',
 back:'M15 5l-7 7 7 7', next:'M9 5l7 7-7 7', arrow:'M3 12h18m-7-7 7 7-7 7', home:'M3 10l9-7 9 7v11h-7v-7h-4v7H3z',
 bean:'M5 6C14-4 27 6 18 17S-4 17 5 6ZM4 19C4 10 18 15 19 5',cup:'M2 6h16v8a7 7 0 0 1-7 7H9a7 7 0 0 1-7-7zM18 7h2a3 3 0 0 1 0 6h-2M6 1v2m5-2v2',
 filter:'M2 4h20L14 16h-4zM7 20h10M8 8l3 4',drop:'M12 2C8 8 5 10 5 15a7 7 0 1 0 14 0c0-5-3-7-7-13Z',
 play:'M6 4v16l14-8z',stop:'M5 5h14v14H5z',check:'M4 12l5 5L20 6',close:'M5 5l14 14M5 19L19 5'
}
const icon=k=>'<svg viewBox="0 0 24 24" aria-hidden="true" fill="'+(['play','stop'].includes(k)?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="'+paths[k]+'"/></svg>'
const esc=v=>String(v??'').replace(/[&<>"']/g,s=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s]))
const btn=(action,text,cl='secondary',extra='')=>'<button data-do="'+action+'" class="'+cl+'" '+extra+'>'+text+'</button>'
const pic=(k,beans=false)=>'<div class="photo pic'+k+'"><img draggable="false" src="'+(beans?beansImg:drinksImg)+'" alt=""></div>'
const badge=()=>preview?'<div class="preview">미리보기</div>':''
let cardTimer
window.hideCardTap=()=>{
 clearTimeout(cardTimer)
 const modal=document.getElementById('cardTap')
 if(!modal)return
 modal.close()
 modal.remove()
}
window.cardTap=()=>{
 if(request||s.phase||s.restore||view==='manage'||document.hidden||document.getElementById('cardTap'))return false
 cancelPress()
 lastInput=Date.now()
 document.getElementById('idleAlert')?.remove()
 const modal=document.createElement('dialog')
 modal.id='cardTap'
 modal.setAttribute('aria-labelledby','cardMessage')
 modal.setAttribute('aria-describedby','cardNote')
 modal.innerHTML='<button type="button" aria-label="닫기"><span class="cardSeal" aria-hidden="true">'+icon('check')+'</span>'+
  '<strong id="cardMessage">1,000원 결제 완료</strong><span id="cardNote">모의 결제 · 실제 청구되지 않아요</span></button>'
 document.body.appendChild(modal)
 modal.addEventListener('cancel',e=>{e.preventDefault();hideCardTap()})
 modal.onclick=hideCardTap
 modal.showModal()
 cardTimer=setTimeout(hideCardTap,4000)
 return modal.open
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)hideCardTap()})
const pad=v=>String(v).padStart(2,'0'), clock=t=>pad(Math.floor(t/60))+':'+pad(t%60)
const title=(t,p='')=>'<div class="title"><div><h1>'+t+'</h1>'+(p?'<p>'+p+'</p>':'')+'</div></div>'
const water=r=>r.p.reduce((a,p)=>a+p[0],0)
const kind=r=>r.ice?'ICE':'HOT'
const tag=r=>'<span class="tag '+(r.ice?'ice':'')+'">'+kind(r)+'</span>'
// Only the shown name is Korean. The stored name still links history and settings.
const roastKo={light:'라이트',medium:'미디엄',dark:'다크'}
const clean=r=>r.n.replace(/^Default (Light|Medium|Dark) Roast\b/i,(_,k)=>roastKo[k.toLowerCase()]+' 기본').replace(/\s*\((?:가수|얼음)\s*\d+\s*g(?:이상)?\)\s*$/i,'').replace(/\s+(HOT|ICE)\s+\d+\s*g$/i,'').trim()||r.n
const label=['라이트','미디엄','다크','전체'],en=['LIGHT','MEDIUM','DARK','ALL']
let menu=[],s={phase:0},view='home',selected=0,roast=3,cold=false,returnTo='list',historyView='roast',lastInput=Date.now(),showForget=false
let lastToken=-1,holdUntil=0,checkHome=false
function send(op,v=''){
 if(native)Desk.act(op,String(v))
 else if(preview)demo(op,v)
}
// A tap is accepted locally first. Only Android can confirm machine progress.
let request=null,requestSeq=0,noticeTimer,armTimer,preparingView=null
const commandSelector='button[data-do="prepare"],button[data-do="start"],button[data-do="cancel"],button[data-do="retryPro"]'
function notice(message){
 clearTimeout(noticeTimer)
 document.getElementById('commandNotice')?.remove()
 if(!message)return
 const el=document.createElement('div')
 el.id='commandNotice';el.setAttribute('role','status');el.textContent=message
 document.body.appendChild(el)
 noticeTimer=setTimeout(()=>el.remove(),3500)
}
function finishRequest(){
 if(!request)return
 clearTimeout(request.slow);clearTimeout(request.sync)
 request=null
}
function submitButton(b){
 if(request||!b.isConnected||b.disabled||document.hidden)return
 const act=b.dataset.do
 if(act==='prepare'&&(needsCleanup()||performance.now()<stepUntil||s.phase||view!=='review'||!s.online||s.busy||s.restore))return
 if(act==='start'&&(performance.now()<holdUntil||s.phase!==6||+b.dataset.token!==s.token))return
 if(act==='cancel'&&(s.phase<1||s.phase>8)&&!(s.phase===10&&s.canAbort))return
 if(act==='retryPro'&&(s.phase!==12||!s.canPro||!s.online||s.restore))return
 const op=act==='prepare'?'prep':act
 const value=op==='prep'?selected:op==='start'?s.token:''
 const req=request={id:Date.now()+'-'+(++requestSeq),op,token:s.token}
 notice('')
 b.disabled=true;b.setAttribute('aria-busy','true')
 const hint=op==='retryPro'?'Pro 준비 중':op==='prep'?'준비 확인 중':op==='start'?'시작 요청 중':s.phase<6?'취소 요청 중':'중지 요청 중'
 b.innerHTML='<i class="waitRing" aria-hidden="true"></i><span role="status">'+hint+'</span>'
 req.slow=setTimeout(()=>{
  if(request===req)notice('요청을 처리하고 있어요. 잠시만 기다려 주세요.')
 },1500)
 // Only request a snapshot if the bridge stalls. Never repeat a machine command.
 req.sync=setTimeout(()=>{
  if(request!==req)return
  notice('응답이 늦어지고 있어요. 머신 상태를 확인해 주세요.')
  if(native)Desk.act('resync','')
 },4000)
 try{
  if(native&&Desk.command)Desk.command(op,String(value),s.token,req.id)
  else send(op,value)
 }catch(error){
  finishRequest();render();notice('요청을 보내지 못했습니다. 머신 상태를 확인해 주세요.')
 }
}
const link=()=>'<div class="status '+(s.online&&!s.busy?'ok':'')+'"><i class="dot"></i>'+(s.online?(s.busy?'머신 사용 중':'연결됨'):s.registering?'등록 중':s.saved?'연결 확인 중':'머신 미등록')+'</div>'
const page=(body,back='뒤로',side=link(),cls='')=>{
 const mark='<img class="brand" src="'+brandImg+'" alt="NC AX" draggable="false">'
 const canManage=back&&cls!=='settings'&&!s.phase
 const center=canManage?btn('logo',mark+'<span class="invitation"></span>','navLogo','aria-label="NC AX 로고, 짧게 누르면 대기 화면, 3초간 눌렀다 떼면 관리 설정"'):''
 return '<section class="page '+cls+'"><header>'+(back?btn('back',icon('back')+back,'back'):mark)+center+(canManage&&preview?badge():badge()+side)+'</header>'+body+'</section>'
}
const actionRow=v=>'<div class="actions">'+v+'</div>'
const mini=(k,text)=>'<div class="check">'+icon(k)+'<span>'+text+'</span></div>'
const filtered=()=>menu.map((r,i)=>({r,i})).filter(({r})=>roast===3||(r.m&(1<<roast)))
// End the 2027 holiday artwork at midnight on February 10 in Korea.
const newYearSeason=()=>Date.now()<Date.UTC(2027,1,9,15)
function hero(){
 const seasonal=newYearSeason()
 const scenes=seasonal?winterScenes.map(([portrait,wide])=>
  '<span class="winterFrame"><picture><source media="(min-aspect-ratio:1/1)" srcset="'+wide+'">'+
  '<img class="scenePhoto" draggable="false" src="'+portrait+'" alt=""></picture>'+
  '<canvas class="vapour" width="104" height="72"></canvas></span>').join(''):'<span class="cafe" aria-hidden="true"><span><img src="'+cupImg+'" alt="" draggable="false"><canvas class="vapour" width="104" height="72"></canvas></span></span>'
 const scene=seasonal?'<span class="sky" aria-hidden="true">'+scenes+'</span><canvas class="snow" aria-hidden="true"></canvas>':scenes
 const mark='<span class="lockup"><span class="emblem"><img draggable="false" src="'+brandImg+'" alt="NC AX"><span class="glint"></span></span><span class="group">커피콩 그룹</span>'+(checkHome?'':'<span class="greeting">'+(seasonal?'새해 복 많이 받으세요':'오늘도 좋은 하루 보내세요')+'</span>')+'</span>'
 if(checkHome)return '<section class="hero checkHome">'+btn('machineStatus',scene+mark+
  '<span class="invitation">머신 상태 보기 ›</span><span class="lockNotice"><b>본체 확인 필요 · 추출 잠김</b><span>작동 중이면 본체에서 직접 정지해 주세요.</span></span>',
  'welcome','aria-label="머신 상태 보기, 로고를 3초간 누르면 관리 설정"')+'</section>'
 return '<section class="hero">'+btn('roast',scene+mark+'<span class="invitation">화면을 터치해 시작</span>','welcome','aria-label="NC AX 커피콩 그룹, 화면을 터치해 시작"')+badge()+'</section>'
}
const extra=r=>[r.ice?'얼음 '+r.ice+' g':'',r.b?'자동 가수 '+r.b[0]+' ml':''].filter(Boolean).join(' · ')
function amounts(r){
 const items=[['원두',r.d,'g'],['주입량',water(r),'ml']]
 if(r.ice)items.push(['얼음',r.ice,'g'])
 if(r.b)items.push(['자동 가수',r.b[0],'ml'])
 return '<dl class="amounts">'+items.map(([label,value,unit])=>'<div><dt>'+label+'</dt><dd>'+value+' <small>'+unit+'</small></dd></div>').join('')+'</dl>'
}
const flavor=r=>r.ice?'iced':'hot'
const nameOf=r=>esc(menu.some(o=>o!==r&&kind(o)===kind(r)&&clean(o)===clean(r)&&o.d===r.d&&water(o)===water(r))?r.n:clean(r))
function recentButton(){
 const i=menu.findIndex(r=>r.n===s.recent)
 if(i<0)return ''
 const r=menu[i]
 return btn('recent:'+i,icon('history')+'<span>최근 추출</span><b>'+nameOf(r)+'</b>'+tag(r)+'<span>'+r.d+' g</span>'+icon('next'),'recent')
}
function roasts(){
 const names=['약배전 · 산뜻하고 향긋해요','중배전 · 고소하고 균형 있어요','강배전 · 진하고 묵직해요']
 return page(title('어떤 원두를 쓰시나요?','원두 봉투에서 배전도를 확인해 주세요.')+
 '<div class="grid">'+label.slice(0,3).map((l,i)=>{
  const available=menu.some(r=>r.m&(1<<i))
  return btn('roast:'+i,pic(i,true)+'<span class="roastCopy"><span class="eyebrow">'+en[i]+'</span><strong>'+l+'</strong><span>'+(available?names[i]:'등록된 레시피 없음')+'</span></span><span class="goArrow">'+icon('arrow')+'</span>','choice tone'+i,available?'':'disabled')
 }).join('')+'</div><div class="roastShortcuts">'+btn('roast:3','잘 모르겠어요 · 전체 보기 '+icon('next'),'allRoasts secondary')+recentButton()+'</div>','처음으로',link(),'roasts')
}
let dose=0,listTop=0
function recipes(){
 const all=filtered(),group=all.filter(({r})=>!!r.ice===cold)
 const sizes=[...new Set(group.map(({r})=>r.d))].sort((a,b)=>a-b)
 const show=group.length>5&&sizes.length>1
 if(!show||!sizes.includes(dose))dose=0
 const visible=dose?group.filter(({r})=>r.d===dose):group
 const tabs=['핫','아이스'].map((n,i)=>{
  const count=all.filter(({r})=>!!r.ice===!!i).length
  if(!count||count===all.length)return ''  // one kind leaves nothing to choose
  return btn('drink:'+i,pic(i)+'<strong>'+n+'</strong><small>'+count+'개</small>'+(cold===!!i?icon('check'):''),'drinkTab '+(i?'iced':'hot'),'aria-pressed="'+(cold===!!i)+'"')
 }).join('')
 const filter=show?'<div class="doses">'+[0,...sizes].map(n=>btn('dose:'+n,n?n+' g':'전체','dose','aria-pressed="'+(n===dose)+'"')).join('')+'</div>':''
 const single=visible.length===1
 return page('<div class="menuBody"><div class="menuTop">'+title(label[roast]+' 레시피')+(tabs?'<div class="tabs">'+tabs+'</div>':'')+'</div><div>'+filter+
 '<div class="list">'+visible.map(({r,i})=>{
   if(single)return btn('recipe:'+i,'<h3>'+nameOf(r)+'</h3><div class="facts">원두 '+r.d+' g'+(r.ice?' · 얼음 '+r.ice+' g':'')+'</div>'+chart(r)+'<div class="split continue">추출 준비하기'+icon('arrow')+'</div>','single '+flavor(r))
   const max=Math.max(...r.p.map(p=>p[0]))
   const profile=r.p.map(p=>'<i style="height:'+Math.max(10,p[0]/max*100)+'%"></i>').join('')
   return btn('recipe:'+i,'<span class="weight">'+icon('bean')+'<b>'+r.d+'</b> g</span><div class="grow">'+(s.recent===r.n?'<em class="lastCup">'+icon('history')+'최근 추출</em>':'')+'<h3>'+nameOf(r)+'</h3><div class="facts"><span>물 '+water(r)+' ml</span>'+(extra(r)?'<span>'+extra(r)+'</span>':'')+'</div></div><div class="profile"><div aria-hidden="true">'+profile+'</div>'+r.p.length+'회 주입</div>'+icon('next'),'entry '+flavor(r))
 }).join('')+'</div></div></div>'+(single?'':listGuide()),'원두 선택',link(),'catalog')
}
function chart(r){
 const max=Math.max(...r.p.map(p=>p[0]))
 const bars=r.p.map(p=>'<div><div class="column"><b>'+p[0]+'</b><i style="height:'+Math.max(5,Math.round(68*p[0]/max))+'%"></i></div><span>'+(p[1]===98?'끓는점':p[1]===20?'상온':p[1]+'°')+'</span><span>'+p[4]+'초</span></div>').join('')
 return '<div class="pane chart"><div class="split"><h2>물 주입 '+r.p.length+'회</h2><strong>'+water(r)+' ml</strong></div><div class="bars">'+bars+'</div><div class="spec"><span>'+(r.g?'분쇄도 '+r.g+' · '+r.r+' RPM':'분쇄 안 함')+'</span><span>비율 1 : '+Number((water(r)/r.d).toFixed(2))+'</span></div>'+(r.b?'<div class="bypass">'+icon('drop')+' 추출 후 자동 가수 '+r.b[0]+' ml · '+(r.b[1]===20?'상온':r.b[1]+'°C')+'</div>':'')+'</div>'
}
let showChart=false
function supplyHint(){
 if(s.stage===15)return '원두 부족 · 원두량과 투입구를 확인해 주세요'
 if(refillNeeded())return prepStep===0&&!showChart?'수위가 낮아요':'물통에 물을 보충해 주세요'
 if(s.stage===81)return '머신 본체의 경고를 확인해 주세요'
 return ''
}
// The recipe page walks through the preparation. Regulars can skip straight to the machine.
function review(){
 const r=menu[selected],last=lastStep(r),hint=supplyHint()
 const locked=s.restore?'Auto 복귀 중':s.busy?'머신 사용 중':s.sendBusy?'전송 확인 중':''
 const machine=cl=>needsCleanup()?btn('', '필터 교체 후 준비',cl,'disabled'):locked?btn('',locked,cl,'disabled'):btn('prepare',last?'머신 준비하기 '+icon('arrow'):'안내 건너뛰기',cl)
 const lost=s.saved?'머신과 연결을 확인하고 있어요.':'머신 미등록 · 상단 로고를 3초간 눌러 설정',offline='<p class="offline">'+lost+'</p>'
 return page('<div class="prepHead"><div>'+tag(r)+'<h1>'+nameOf(r)+'</h1></div>'+btn('details',showChart?'준비 순서':'레시피 정보','secondary','aria-expanded="'+showChart+'"')+'</div>'+
  (showChart?'<div class="reviewBody">'+chart(r)+'</div>':prepPage(r))+
  (retryFault===8204&&showChart?'<p class="nextHint attention">원두 '+esc(r.d)+' g · 물 '+water(r)+' ml 설정을 확인해 주세요.</p>':s.online?hint?'<p class="nextHint attention">'+hint+'</p>':'':last?'':'<p class="nextHint attention">'+lost+'</p>')+
  actionRow(last?(showChart?btn('details','준비 순서'):btn('step:-1','이전'))+(s.online?machine('primary'):offline):
   (s.online?machine('secondary'):btn('',s.saved?'연결 확인 중':'머신 미등록','secondary','disabled'))+btn('step:1','다음 '+icon('arrow'),'primary')),'뒤로',link(),'review '+flavor(r))
}
// Keep the dial and stop control mounted during scale updates.
function running(r,p,patch=false){
 const w=water(r),g=s.grams,elapsed=s.elapsed,waiting=p===7||elapsed<0,valid=!waiting&&g>=0
 const motor=p===8&&waiting&&!!r.g&&s.grinder===1
 const setup=waiting&&!!r.g&&!motor&&s.grinder!==2
 let text=!waiting?'추출 중':motor?'분쇄 중':setup?'분쇄 준비 중':'주입 준비 중'
 let acc=0,idx=valid?r.p.findIndex(a=>(acc+=a[0])>=g):-1
 if(valid&&g>0)text=g>=w?'마무리 중':idx===0&&r.p[0][4]?'뜸 들이기':'주입 '+(idx+1)+' / '+r.p.length
 // Before first water, a confirmation screen is a prompt, not a fault.
 const low=refillNeeded()
 const approval=s.stage===30&&!waiting
 if(approval&&!low&&!s.quiet)text='본체 확인 필요'
 const pct=valid?Math.min(100,g*100/w):0
 let passed=0
 const bars=patch?root.querySelectorAll('.tracks i'):null
 const tracks=r.p.map(([ml],i)=>{
  const fill=valid?Math.max(0,Math.min(100,(g-passed)*100/ml)):0
  passed+=ml
  if(patch){
   if(bars[i].style.getPropertyValue('--fill')!==fill+'%')bars[i].style.setProperty('--fill',fill+'%')
   return ''
  }
  return '<i style="flex-grow:'+ml+';--fill:'+fill+'%"></i>'
 }).join('')
 const attention=approval||p===8&&!!s.quiet||!!low
 const guide=low?'수위가 낮아요. 본체를 확인해 주세요.':
  s.quiet?'응답이 늦어요. 머신을 확인해 주세요.':
  approval?'머신의 안내를 확인해 주세요.':
  motor?'드리퍼가 왼쪽에서 원두 가루를 받고 돌아와요.':
  waiting&&s.stage===30&&s.grinder!==2?'본체에 시작 안내가 보이면 확인해 주세요.':
  setup?'분쇄도 '+r.g+' · '+r.r+' RPM으로 준비해요.':
  waiting?'첫 물 주입부터 시간을 재요.':'추출이 끝날 때까지 컵을 두세요.'
 const grinding=motor&&!attention
 const symbol=attention?'alert':setup||motor?'bean':'drop'
 const value=waiting?r.d+' g':valid?g+' g':'–'
 if(patch){
  const dial=root.querySelector('.dial')
  if(dial.style.getPropertyValue('--pct')!==pct+'%')dial.style.setProperty('--pct',pct+'%')
  const set=(node,value)=>{if(node.textContent!==value)node.textContent=value}
  dial.classList.toggle('waiting',waiting)
  dial.classList.toggle('needsHelp',attention)
  if(grinding!==dial.classList.contains('grinding')){
   dial.classList.toggle('grinding',grinding)
   const previousClip=dial.querySelector('.clip')
   release(previousClip?.querySelector('video'))
   previousClip?.remove()
   if(grinding)dial.firstElementChild.insertAdjacentHTML('afterbegin',clip('grind'))
  }
  const mark=dial.querySelector('.stageMark')
  if(mark.dataset.icon!==symbol){mark.dataset.icon=symbol;mark.innerHTML=icon(symbol)}
  set(dial.querySelector('b'),waiting?'':clock(elapsed))
  set(dial.querySelector('span'),text)
  set(root.querySelector('.readout .split em'),waiting?'원두량':'현재 무게')
  set(root.querySelector('.readout .split b'),value)
  const hint=root.querySelector('.brewHint')
  set(hint,guide);hint.classList.toggle('attention',attention)
  return
 }
 return page('<div class="pair"><div class="dial'+(waiting?' waiting':'')+(attention?' needsHelp':'')+(grinding?' grinding':'')+'" style="--pct:'+pct+'%"><div>'+(grinding?clip('grind'):'')+'<i class="stageMark" data-icon="'+symbol+'">'+icon(symbol)+'</i><small>추출 시간</small><b>'+(waiting?'':clock(elapsed))+'</b><span role="status">'+text+'</span></div></div>'+
 '<div class="readout">'+tag(r)+'<h2>'+nameOf(r)+'</h2><div class="tracks">'+tracks+'</div><div class="split"><span><em>'+(waiting?'원두량':'현재 무게')+'</em><b>'+value+'</b></span><span>주입 설정 <b>'+w+' ml</b></span></div></div></div>'+
 actionRow(btn('cancel',icon('stop')+' 추출 중지','danger')+'<p class="brewHint '+(attention?'attention':'')+'">'+guide+'</p>'),'',link(),'running '+flavor(r))
}
// Keep the selected drink and the bottom controls in place until the machine is ready.
function prepStatus(ready=false){
 const step=s.phase<=2?0:s.phase<=4?1:2
 const labels=['머신 확인','설정 전송',ready?'준비 완료':'응답 대기']
 const r=menu[s.selected]||menu[selected]||menu[0]
 const checklist='필터 · '+(r.g?'원두 ':'분쇄 원두 ')+esc(r.d)+' g · '+(r.ice?'얼음컵':'컵')+' 확인'
 const hint=ready?checklist+(s.lowWater?'<br>수위가 낮아요. 물통을 채워 주세요':''):s.phase===2?'Pro 모드 전환을 확인하고 있어요':s.lowWater?'수위가 낮아요. 물통을 채워 주세요':s.phase===6?'마지막 확인 중이에요':s.age>=4?'머신 응답을 기다리고 있어요 · '+s.age+'초':'준비되면 추출 시작 버튼이 켜져요'
 return '<div class="prepTrack" aria-hidden="true">'+labels.map((label,i)=>'<span class="'+(ready||i<step?'passed':i===step?'current':'')+'"><i></i>'+label+'</span>').join('')+'</div>'+
  '<p class="prepHint">'+hint+'</p>'
}
const waitingButton='<i class="waitRing" aria-hidden="true"></i>머신 준비 중'
function machineSetup(r,ready){
 const button=ready?btn('start',waitingButton,'primary','disabled data-token="'+s.token+'"'):btn('',waitingButton,'primary','disabled')
 return page('<div class="center">'+pic(r.ice?1:0)+'<div class="readyTitle">'+tag(r)+'<h1>'+nameOf(r)+'</h1></div>'+amounts(r)+
   '<div class="prepStatus" role="status">'+prepStatus()+'</div></div>'+
   actionRow(btn('cancel','취소')+button),'',ready?'<div class="small" id="timer"></div>':link(),'ready '+(ready?'':'preparing ')+flavor(r))
}
const faults={
 15:['원두가 부족해요','bean'],12:['물이 부족해요','drop'],
 40517:['분쇄 상태 확인','bean'],8203:['분쇄기 점검 필요','alert'],
 8204:['원두량과 물 양 확인','drop'],81:['머신 경고','alert']
}
// A shortage shows what is missing and how to refill it.
const faultArt=k=>k===15?clip('no-beans'):k===12?clip('no-water'):'<div class="alertIcon">'+icon(faults[k]?faults[k][1]:'alert')+'</div>'
function checkMachine(r){
 const fault=faults[s.fault],lost=!s.online
 const again=s.canAbort&&s.stopTried
 const late=s.startLate&&!s.fault&&!lost&&!s.stopTried
 const heading=fault?fault[0]:again?'중지 응답이 없어요':lost?'머신 연결이 끊겼어요':late?'시작 응답 대기 중':s.stage===31?'본체에서 준비를 취소해 주세요':s.linkLost?'다시 연결됐어요':'본체 확인 필요'
 const dose=s.fault===15&&r?.d?'레시피 원두량은 <b>'+esc(r.d)+' g</b>입니다.<br>':''
 const why=!late&&(fault||!s.linkLost&&!again)?dose+esc(s.reason):''
 const guide=late?'본체에서 시작 또는 취소 안내를 확인해 주세요.':again?'한 번 더 중지를 누르거나 본체에서 직접 정지해 주세요.':s.canAbort?'본체의 작동 상태를 확인해 주세요.':s.stage===31?'본체가 대기로 돌아오면 알려 드릴게요.':'작동 중이면 본체에서 직접 정지해 주세요.'
 const status=late?'머신의 시작 신호를 기다리고 있어요':lost?esc(s.line||'등록된 머신을 다시 찾는 중'):'머신 대기 신호를 기다리고 있어요'
 const actions=s.canAbort?btn('cancel',(again?'다시 ':'')+(s.stage===31?'준비 취소':again?'중지':'추출 중지'),'danger'):
  (lost?btn('bluetooth','연결 설정'):'')+(s.canAcknowledge?btn('stopped:'+s.token,'멈춤을 확인했어요','secondary'):'')
 return page('<div class="center" role="'+(late?'status':'alert')+'">'+(late?'<div class="alertIcon">'+icon('play')+'</div>':faultArt(s.fault))+'<h1>'+heading+'</h1>'+
  '<p>'+(why?why+'<br>':'')+guide+'</p><p class="faultHint">'+(lost?'같은 머신에 자동으로 다시 연결합니다.':late?'이미 작동 중이면 시작을 다시 누르지 마세요.':'추출은 자동으로 다시 시작되지 않아요.')+'</p>'+
  '<div class="recoveryStatus" role="status"><i class="waitRing" aria-hidden="true"></i><span>'+status+'</span></div></div>'+
  (actions?actionRow(actions):''),'처음으로',link(),'machineFault recovery')
}
// How long a finished screen stays before returning home. 0 keeps it until someone acts.
const closeAfter=()=>s.phase===11?30000:s.phase!==12||s.fault?0:s.canPro?60000:30000
const closingSide=()=>closeAfter()?'<div class="small" id="doneTimer"></div>':link()
function live(){
 const r=menu[s.selected]||menu[selected]||menu[0],p=s.phase
 let line=esc(s.reason),heading='머신 준비 중',acts='',body='<div class="loader"></div>'
 if(p>=1&&p<=6)return machineSetup(r,p===6)
 if(p===7||p===8)return running(r,p)
 else if(p===9){heading='중지 확인 중';line='머신이 멈출 때까지 기다려 주세요.'}
 else if(p===11){
  return page('<div class="pair"><div class="served">'+clip('clean')+'</div><div class="steps"><h1>커피가 완성됐어요</h1><p>커피를 꺼낸 뒤 다음 분을 위해 정리해 주세요</p>'+mini('filter','드리퍼를 꺼내 사용한 종이 필터만 버리기')+mini('drop','드리퍼를 헹궈 제자리에 끼우기')+mini('tray','받침대에 남은 가루 털기')+'</div></div>'+
   actionRow(btn('dismiss',icon('home')+' 처음으로','primary')),'','<div class="small" id="doneTimer"></div>','done')
 }else if(p===10)return checkMachine(r)
 else if(p===12){
  heading=!s.cancelled?'머신 안내':/취소/.test(s.reason)?'준비가 취소됐어요':'작동을 멈췄어요';body='<div class="alertIcon">'+icon('alert')+'</div>'
  const fault=faults[s.fault]
  if(fault||s.canPro){
   heading=fault?fault[0]:'레시피 준비 실패'
   const hint=s.canPro?'Pro로 다시 준비해도 추출은 직접 시작합니다.':/^(12|15)$/.test(s.fault)?'':'머신이 대기 상태일 때 다시 준비해 주세요.'
   body=faultArt(s.fault)
   if(s.fault===15)line=(r?.d?'레시피 총 원두량은 <b>'+esc(r.d)+' g</b>입니다.<br>':'')+'남은 원두와 투입구를 확인해 주세요.'
   if(s.fault===8204&&r)line='원두 <b>'+esc(r.d)+' g</b> · 물 <b>'+water(r)+' ml</b><br>레시피 설정을 확인해 주세요.'
   if(s.fault===12&&s.waterEnd)heading='추출 결과를 확인해 주세요'
   else if(s.fault===12)line='물통에 정수기 정수물을 채운 뒤 다시 준비해 주세요.'
   const actions=btn('dismiss','처음으로','secondary')+(s.canPro?btn('retryPro','Pro로 다시 준비','primary'):btn('again','다시 준비하기','primary'))
   return page('<div class="center" role="alert">'+body+'<h1>'+heading+'</h1><p>'+line+'</p><p class="faultHint">'+hint+'</p></div>'+actionRow(actions),'',closingSide(),'machineFault')
  }
  acts=r&&s.cancelled?btn('dismiss','처음으로','secondary')+btn('again','다시 준비하기','primary'):btn('dismiss','처음으로','primary')
 }
 return page('<div class="center">'+body+'<h1>'+heading+'</h1><p>'+line+'</p></div>'+actionRow(acts),'',closingSide())
}
let showUpdate=false,settingsScroll=0
function updatePage(){
 const u=s.update||{current:'2.1.13',state:'idle'},status=u.state
 const waiting=['downloading','checking','verifying'].includes(status),busy=waiting||status==='installing'
 const hint=u.blocked?'머신 작업이나 레시피 변경을 마친 뒤 확인하세요.':u.message||'대기 중 새 버전을 자동으로 확인합니다.'
 const blocked=preview||u.blocked?'disabled':''
 const size=u.size?' · '+(u.size/1048576).toFixed(1)+' MB':''
 let controls=''
 if(waiting)controls=btn('updateCancel','취소')
 else if(status==='available')controls=btn('updateDownload','다운로드'+size,'primary',blocked)
 else if(status==='ready')controls=btn('updateInstall','업데이트 설치','primary',blocked)
 else if(!busy)controls=btn('updateCheck',status==='idle'?'새 버전 확인':'다시 확인','primary',blocked)
 const pct=Math.min(100,Math.max(0,Number(u.percent)||0))
 return page(title('소프트웨어 업데이트')+
  '<div class="pane updatePane"><div class="split"><span>현재 버전</span><b>'+esc(u.current)+'</b></div>'+
  (u.latest?'<div class="split"><span>최신 버전</span><b>'+esc(u.latest)+'</b></div>':'')+
  '<div role="status" class="updateInfo '+status+'"><p>'+esc(hint)+'</p>'+
  (status==='downloading'?'<div class="row"><progress value="'+pct+'" max="100"></progress><b>'+pct+'%</b></div>':'')+
  (u.notes&&u.current!==u.latest?'<p class="releaseNotes">'+esc(u.notes.length>85?u.notes.slice(0,84)+'…':u.notes)+'</p>':'')+'</div>'+
  controls+(!busy?btn('updateWifi','Wi-Fi 설정 열기','secondary',blocked):'')+
  (status==='error'&&u.clock?btn('dateSettings','날짜 및 시간 설정','secondary'):
   status==='error'?'<p class="small">Wi-Fi가 연결돼 있다면 앱 정보에서 ‘모바일 데이터 및 Wi-Fi’를 열고 ‘네트워크 액세스 허용’과 ‘Wi-Fi 데이터’를 켜세요.</p>'+btn('appInfo','앱 정보 열기','secondary',blocked):'')+
  '</div><p class="small">'+(preview?'미리보기에서는 업데이트할 수 없습니다.':'새 버전은 자동으로 확인합니다. 다운로드와 설치에는 승인이 필요합니다.')+'</p>',
  '관리 설정','', 'settings software')
}
function displayHours(){
 const wake=s.home&&s.nextDisplay?'다음 자동 켜짐 '+esc(s.nextDisplay):s.nextDisplay?'다음 운영 시작 '+esc(s.nextDisplay):''
 return '<div class="pane"><h2>화면 운영 시간</h2><p>평일 06:00–18:00 · 한국 시간<br>주말과 공휴일에는 대기 시 꺼져요.</p>'+
  (s.displayStatus?'<p><strong>'+esc(s.displayStatus)+'</strong>'+(wake?'<br>'+wake:'')+'</p>':'')+
  (!s.home&&!preview?'<p>자동으로 켜려면 기본 런처로 설정하세요.</p>':'')+
  btn('holidays','회사 휴무일 관리'+(Number(s.companyCount)>0?' · '+esc(s.companyCount)+'일':''),'secondary',preview?'disabled':'')+
  '<div class="small">'+(s.calendarSync?'공휴일 달력 확인 · '+esc(s.calendarSync):'내장 공휴일 달력 사용 중')+'</div></div>'
}
function checkSettings(){
 return page(title('관리 설정')+'<div class="pane"><h2>본체 확인 필요</h2>'+
  '<p>작동 중이면 본체에서 직접 정지해 주세요. 확인이 끝날 때까지 추출과 업데이트가 잠겨 있어요.</p>'+
  btn('machineStatus','머신 상태 보기','primary')+btn('history','연결 기록 보기')+
  btn('bluetooth','블루투스 설정')+btn('appInfo','앱 권한 설정')+'</div>',
  '처음으로',link(),'settings')
}
function settings(){
 if(showUpdate)return updatePage()
 const controls=preview?'<p>미리보기는 실제 머신에 연결되지 않습니다.</p>':''
 let choices=Object.keys(s.choices||{}).map(addr=>btn('choose:'+addr,esc(s.choices[addr])+' '+icon('next'),'secondary')).join('')
 return page('<div class="split wrap">'+title('관리 설정')+btn('software','<span>'+(['available','ready'].includes(s.update?.state)?'새 버전':'업데이트')+'</span><b>v'+esc(['available','ready'].includes(s.update?.state)?s.update.latest:s.update?.current||'2.1.13')+'</b>'+icon('next'),'secondary softwareEntry')+'</div>'+controls+'<div class="pair"><div class="stack">'+
 '<div class="pane"><h2>xBloom Studio</h2><p aria-live="polite">'+(s.label?esc(s.label)+'<br>':'')+esc(s.line)+'</p>'+
 (s.saved?(showForget?'<p>저장된 머신을 해제할까요?</p><div class="row">'+btn('stay','유지')+btn('forget','해제','danger')+'</div>':btn('ask','머신 등록 해제')):
 s.registering?btn('cancelRegistration','등록 취소'):
 choices+btn('scan',s.scanning?'검색 중…':'머신 찾기','primary',s.scanning?'disabled':''))+
 btn('remote','팀 스튜디오 원격 진단','secondary',s.registering||s.scanning?'disabled':'')+
 btn('diagnostics','연결 기록 보기 · 공유','secondary',s.registering||s.scanning?'disabled':'')+
 btn('bluetooth','블루투스 설정')+btn('appInfo','앱 권한 설정')+'</div></div><div class="stack">'+
 '<div class="pane"><h2>홈 화면</h2>'+btn('homeRole',s.home?'기본 홈 앱 변경':'기본 런처로 설정')+btn('settings','Android 설정')+'</div>'+
 displayHours()+'<div class="pane"><h2>레시피 '+menu.length+'개</h2>'+
 (s.pending?'<p>'+esc(s.first)+' 등 '+s.pending+'개로 현재 목록을 교체할까요?</p>'+btn('discard','취소')+btn('replace','목록 교체','primary'):btn('import','JSON 불러오기')+btn('export','목록 백업'))+'</div></div></div><p class="small">CoffeeDesk Front '+esc(s.update?.current||'2.1.13')+'</p>','돌아가기',link(),'settings')
}
function render(){
 document.getElementById('idleAlert')?.remove()
 if(!menu.length)return
 const reviewing=!s.phase&&view==='review'
 if(native&&Desk.preparing&&reviewing!==preparingView){preparingView=reviewing;Desk.preparing(reviewing)}
 let old=root.scrollTop
 const playing=root.querySelector('video[data-clip]')
 if(checkHome&&view==='manage')root.innerHTML=checkSettings()
 else if(s.phase&&!checkHome)root.innerHTML=live()
 else if(view==='home'){root.innerHTML=hero();animateWinter(root.querySelector('.hero'))}
 else if(view==='roast')root.innerHTML=roasts()
 else if(view==='list')root.innerHTML=recipes()
 else if(view==='review')root.innerHTML=review()
 else root.innerHTML=settings()
 keepClip(playing)
 armSteps()
 clearTimeout(armTimer)
 const start=root.querySelector('[data-do=start]')
 if(start&&!s.sendBusy){
  const enable=()=>{
   if(!start.isConnected||request||s.phase!==6||s.sendBusy)return
   if(performance.now()<holdUntil){armTimer=setTimeout(enable,Math.ceil(holdUntil-performance.now()));return}
   root.querySelector('.prepStatus').innerHTML=prepStatus(true)
   start.innerHTML=icon('play')+' 추출 시작'
   start.disabled=false
  }
  enable()
 }
 listResize.disconnect()
 const catalog=root.querySelector('.catalog')
 if(catalog){
  listResize.observe(catalog.querySelector('.menuBody'));listResize.observe(catalog.querySelector('header'))
 }
 if(old)root.scrollTop=old
 if(catalog||root.querySelector('.roasts'))scheduleGuide()
 updateTime()
}
function go(dest){
 hideCardTap()
 if(dest==='manage'&&native&&Desk.refreshPolicy)Desk.refreshPolicy()
 showUpdate=false
 const from=view
 view=dest;lastInput=Date.now();root.scrollTop=0;showForget=false;render()
 // Scope animation to this render. Rapid taps cannot cancel the next screen.
 const returning=from==='manage'||from==='review'&&dest!=='manage'||from==='list'&&dest==='roast'
 if(!s.phase)root.firstElementChild?.classList.add(from===dest?'switching':returning?'returning':'enter')
}
// Only minimize the alert. The native CHECK state and controls stay locked.
window.checkStandby=()=>{
 if(s.phase!==10)return
 checkHome=true;go('home')
}
window.applyState=json=>{receive(json)}
let resume=null
function receive(json){
 const q=typeof json==='string'?JSON.parse(json):json
 if(q.phase||q.restore)hideCardTap()
 const newMenu=q.menu&&JSON.stringify(menu)!==JSON.stringify(q.menu)
 if(q.menu){menu=q.menu;delete q.menu;if(selected>=menu.length)selected=0}
 if(q.token!==lastToken){
  if(q.phase===6)holdUntil=performance.now()+350
  if((q.phase===11||q.phase===12)||(!q.phase&&s.phase)){lastInput=Date.now();view='home'}
  if(!q.phase&&s.phase===12&&resume&&!newMenu&&menu[resume.recipe]){
   selected=resume.recipe;retryFault=resume.fault
   prepStep=grinderRetry()?1:0
   showChart=retryFault===8204
   // Preserve the originating recent shortcut or filtered recipe list.
   view='review';guardSteps(400)
  }
  resume=null
  root.scrollTop=0;lastToken=q.token
 }
 const previous=s;s=q
 if(checkHome){
  if(s.phase!==10||s.fault&&s.fault!==previous.fault||s.canAbort&&!previous.canAbort){
   checkHome=false;view='home';root.scrollTop=0
  }else if(!newMenu){
   if(request&&q.receipt===request.id){finishRequest();notice(q.commandNotice)}
   if(view==='manage'&&s.online!==previous.online)render()
   return
  }
 }
 // Anchor this guard to the first preparation screen, even for a delayed
 // receipt. Never delay the Stop controls in START, RUN or CHECK.
 if(q.phase>=1&&q.phase<=6&&!(previous.phase>=1&&previous.phase<=6)){
  cancelUntil=performance.now()+400
 }
 if(request){
  const ack=q.receipt===request.id
  if(!ack&&q.phase===previous.phase&&q.token===request.token)return
  finishRequest();notice(ack?q.commandNotice:'')
  render();return
 }
 // Keep the software panel mounted while unrelated radio events arrive.
 if(view==='manage'&&showUpdate&&!s.phase&&!previous.phase&&!newMenu&&root.querySelector('.software')){
  if(JSON.stringify(s.update)===JSON.stringify(previous.update))return
  // Progress and network errors must not replace Back under the user's finger.
  const previousPane=root.querySelector('.updatePane')
  if(previousPane){
   const template=document.createElement('template')
   template.innerHTML=updatePage()
   previousPane.replaceWith(template.content.querySelector('.updatePane'))
   return
  }
 }
 // Status packets can arrive between down and up. Preserve active hit targets.
 if(!s.phase&&!previous.phase&&view==='review'&&pressedButton?.dataset.do==='prepare'&&!previous.sendBusy&&s.sendBusy){
  notice('머신과 통신 중이에요. 잠시 후 다시 눌러 주세요.')
 }
 if(!s.phase&&!previous.phase&&!newMenu&&view!=='manage'&&root.firstElementChild&&
    s.recent===previous.recent&&(view!=='review'||s.sendBusy===previous.sendBusy&&s.lowWater===previous.lowWater&&
     (s.stage===previous.stage||![12,15,81].includes(s.stage)&&![12,15,81].includes(previous.stage)))&&s.busy===previous.busy&&s.online===previous.online&&
    s.restore===previous.restore&&s.saved===previous.saved&&s.registering===previous.registering)return
 if(s.phase>=1&&s.phase<=5&&previous.phase>=1&&previous.phase<=5&&!newMenu&&s.selected===previous.selected){
  const status=root.querySelector('.prepStatus')
  if(status){
   if(s.phase!==previous.phase||s.lowWater!==previous.lowWater)status.innerHTML=prepStatus()
   else if(!s.lowWater&&s.phase!==2&&s.age>=4&&s.age!==previous.age)status.querySelector('.prepHint').textContent='머신 응답을 기다리고 있어요 · '+s.age+'초'
   return
  }
 }
 // Keep a held button stable only for updates to the same preparation.
 const sameSession=s.token===previous.token&&s.selected===previous.selected
 if(s.phase===6&&previous.phase===6&&sameSession&&!newMenu&&s.sendBusy===previous.sendBusy){
  if(s.lowWater!==previous.lowWater)root.querySelector('.prepStatus').innerHTML=prepStatus(!root.querySelector('[data-do=start]').disabled)
  updateTime();return
 }
 if((s.phase===10||s.phase===12)&&s.phase===previous.phase&&sameSession&&!newMenu&&
   ['fault','startLate','canPro','canAbort','stopTried','cancelled','reason','online','stage','busy','saved','canAcknowledge','linkLost'].every(k=>s[k]===previous[k])){
  if(s.phase===10&&!s.online&&s.line!==previous.line){
   const label=root.querySelector('.recoveryStatus span')
   if(label)label.textContent=s.line||'등록된 머신을 다시 찾는 중'
  }
  return
 }
 if((s.phase===7||s.phase===8)&&(previous.phase===7||previous.phase===8)&&
    s.selected===previous.selected&&!newMenu&&root.querySelector('.dial')){
  if(s.phase!==previous.phase||s.grams!==previous.grams||s.elapsed!==previous.elapsed||
     s.stage!==previous.stage||s.quiet!==previous.quiet||s.lowWater!==previous.lowWater||
     s.grinder!==previous.grinder)running(menu[s.selected]||menu[selected]||menu[0],s.phase,true)
  return
 }
 if(s.phase===11&&previous.phase===11&&sameSession)return
 if(!s.phase&&logoActive&&finger?.logo?.isConnected){refreshLogo=true;return}
 if(!s.phase&&view==='home'&&root.querySelector('.hero'))return
 render()
}
window.back=()=>{
 if(s.phase===10){
  if(checkHome&&view==='home'){checkHome=false;render()}
  else window.checkStandby()
  return
 }
 if(request)return
 if(document.getElementById('cardTap'))return hideCardTap()
 if(s.phase){if(s.phase>=11)send('dismiss');return}
 if(view==='manage'&&showUpdate){showUpdate=false;render();root.scrollTop=settingsScroll;return}
 if(view==='manage'){if(s.registering)send('cancelRegistration');if(s.pending)send('discard');go(historyView);root.scrollTop=manageTop;return}
 if(view==='review'&&prepStep>0&&!showChart)return turnStep(-1)
 if(view==='review'&&returnTo==='list'){go('list');root.scrollTop=listTop;return}
 go(view==='review'?returnTo:view==='list'?'roast':'home')
}
let finger=null,blocked=false,holdHint,holdReady,logoActive=false,refreshLogo=false
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)')
let touchLight=null,pressedButton=null
function releaseTouch(cancelled=false){
 pressedButton?.classList.remove('isDown')
 pressedButton=null
 const light=touchLight
 if(!light)return
 touchLight=null
 if(cancelled||reduceMotion.matches){light.remove();return}
 light.classList.add('released')
 setTimeout(()=>light.remove(),340)
}
function touchFeedback(e){
 const button=e.target.closest('#root button:enabled')
 if(!button||e.button!==0)return
 pressedButton=button
 button.classList.add('isDown')
 if(reduceMotion.matches||s.phase||view==='manage')return
 // Keep the touch point independent of the scrolling list and the next render.
 const light=document.createElement('span')
 light.className='touchLight'
 light.setAttribute('aria-hidden','true')
 light.style.left=e.clientX+'px';light.style.top=e.clientY+'px'
 // Avoid flushing computed styles after applying the press.
 light.classList.add(...Array.from(button.classList).filter(c=>/^tone[0-3]$/.test(c)))
 if(button.closest('.iced'))light.classList.add('iced')
 document.body.appendChild(light)
 touchLight=light
}
function resetPress(){
 logoActive=false
 if(refreshLogo){refreshLogo=false;requestAnimationFrame(()=>{if(!s.phase&&view!=='home'&&view!=='manage'&&!logoActive)render()})}
 clearTimeout(holdHint);clearTimeout(holdReady)
 const area=root.querySelector('.pressing')
 if(area){area.classList.remove('pressing');area.querySelector('.invitation').textContent=area.matches('.welcome')?(checkHome?'머신 상태 보기 ›':'화면을 터치해 시작'):''}
}
function cancelPress(){blocked=true;releaseTouch(true);resetPress()}
document.addEventListener('pointerdown',e=>{
 if(!e.target.closest('#idleAlert'))lastInput=Date.now()
 if(!e.isPrimary||request){cancelPress();return}
 releaseTouch(true);resetPress()
 const logo=e.target.closest('.lockup,.navLogo')
 const control=e.button===0?e.target.closest(commandSelector):null
 finger={x:e.clientX,y:e.clientY,at:performance.now(),button:e.target.closest('button'),logo,control,id:e.pointerId,token:s.token}
 if(control&&!control.disabled)control.setPointerCapture(e.pointerId)
 blocked=!!finger.button?.disabled||control?.dataset.do==='start'&&finger.at<holdUntil
 if(!blocked)touchFeedback(e)
 if(!logo)return
 logoActive=true
 const area=logo.closest('.welcome,.navLogo'),cue=area.querySelector('.invitation')
 holdHint=setTimeout(()=>{
  releaseTouch(true)
  area.classList.add('pressing');cue.textContent='계속 누르면 관리 설정'
 },500)
 holdReady=setTimeout(()=>{cue.textContent='손을 떼면 관리 설정이 열립니다'},3000)
})
document.addEventListener('pointermove',e=>{
 if(finger&&!blocked&&e.pointerId===finger.id&&Math.hypot(e.clientX-finger.x,e.clientY-finger.y)>(finger.control?36:22))cancelPress()
})
document.addEventListener('pointercancel',cancelPress)
window.addEventListener('blur',cancelPress)
root.addEventListener('contextmenu',e=>{if(e.target.closest('.welcome,.navLogo'))e.preventDefault()})
function releasedOnButton(e,b){
 const hit=document.elementFromPoint(e.clientX,e.clientY)
 const other=hit?.closest('button')
 if(other)return other===b
 if(!hit||!root.contains(hit)||!b.matches('.choice,.entry,.drinkTab,.single,.recent'))return false
 const r=b.getBoundingClientRect()
 return e.clientX>=r.left-8&&e.clientX<=r.right+8&&e.clientY>=r.top-8&&e.clientY<=r.bottom+8
}
document.addEventListener('pointerup',e=>{
 releaseTouch(blocked)
 resetPress()
 if(e.isPrimary&&finger?.control&&e.pointerId===finger.id){
  const {control,x,y,token}=finger
  finger=null
  if(blocked||!control.isConnected||control.disabled||Math.hypot(e.clientX-x,e.clientY-y)>36)return
  const box=control.getBoundingClientRect()
  if(e.clientX<box.left-6||e.clientX>box.right+6||e.clientY<box.top-6||e.clientY>box.bottom+6)return
  if(token!==s.token&&control.dataset.do!=='cancel')return
  submitButton(control)
  return
 }
 if(!e.isPrimary||blocked||!finger||finger.id!==e.pointerId)return
 if(view==='manage'&&finger.button?.dataset.do!=='back'&&!checkHome)return
 if(s.phase&&(!/^(back|machineStatus|stopped|bluetooth|dismiss|again|history|appInfo)(:|$)/.test(finger.button?.dataset.do)||finger.token!==s.token))return
 if(finger.logo?.isConnected){
  const duration=performance.now()-finger.at
  if(duration>=500)blocked=true
  if(duration>=3000){historyView=view;manageTop=root.scrollTop;go('manage')}
  if(blocked)return
 }
 // Dispatch on release without waiting for WebView compatibility mouse events.
 const b=finger.button
 if(e.pointerType==='touch'&&b?.isConnected&&!b.disabled&&
    /^(roast|recent|recipe|drink|dose|details|step|back|logo|machineStatus|stopped|bluetooth|dismiss|again|history|appInfo)(:|$)/.test(b.dataset.do)&&
    Math.hypot(e.clientX-finger.x,e.clientY-finger.y)<=22&&
    releasedOnButton(e,b)){
  finger=null
  b.click()
 }
})
root.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b||b.disabled)return
 const [act,...rest]=b.dataset.do.split(':'),v=rest.join(':');lastInput=Date.now()
 if(request||e.detail&&(blocked||!finger||finger.button!==b))return
 // Pointer controls already fired on release. A synthetic click must never
 // trigger a newly painted button at the old coordinates.
 if(b.matches(commandSelector)){
  if(!e.detail&&act!=='start'&&act!=='retryPro')submitButton(b)
  return
 }
 if(act==='back')return window.back()
 if(act==='step'&&view==='review'&&!s.phase&&performance.now()>=stepUntil)return turnStep(+v)
 if(act==='machineStatus'&&s.phase===10){checkHome=false;go('home');return}
 if(act==='software'){settingsScroll=root.scrollTop;showUpdate=true;root.scrollTop=0;render();return}
 if(act==='logo'){
  if(!s.phase&&view!=='manage'&&(!blocked||!e.detail))go('home')
  return
 }
 if(act==='roast'){
  if(v===''){if(!blocked||!e.detail)go('roast');return}
  roast=+v;cold=filtered().every(({r})=>!!r.ice);dose=0;return go('list')
 }
 if(act==='drink'){cold=+v===1;dose=0;return go('list')}
 if(act==='more')return nextRows(b)
 if(act==='top'){root.scrollTop=0;return}
 if(act==='dose'){dose=+v;return go('list')}
 if(act==='details'&&view==='review'&&!s.phase){showChart=!showChart;root.scrollTop=0;render();return}
 if(act==='recipe'||act==='recent'){showChart=false;retryFault=0;prepStep=0;guardSteps(400);listTop=root.scrollTop;selected=+v;returnTo=view;return go('review')}
 if(act==='ask'||act==='stay'){showForget=act==='ask';render();return}
 if(act==='replace'){historyView='home';manageTop=0}
 if(act==='homeRole'&&!preview)return send('home')
 // Go back to the step that fixes the problem instead of starting over.
 if(act==='again'&&s.phase===12){
  if(resume||!menu[s.selected])return
  resume={recipe:s.selected,fault:s.fault}
  b.disabled=true
  return send('dismiss')
 }
 if(act==='dismiss'){resume=null;view='home'}
 if(preview&&['homeRole','appInfo','settings','bluetooth','import','export','scan','forget'].includes(act)){showForget=false;render();return}
 send(act,v)
})
function listGuide(){
 return '<footer class="listGuide" hidden><span class="total"></span>'+
  btn('top',icon('arrow')+' 맨 위로','toTop','hidden')+
  btn('more','<span></span>'+icon('arrow'),'showMore')+'<span class="end" hidden></span></footer>'
}
let guideFrame=0,manageTop=0
const listResize=new ResizeObserver(()=>scheduleGuide())
function scheduleGuide(){
 if(!guideFrame)guideFrame=requestAnimationFrame(()=>{guideFrame=0;updateGuide()})
}
function updateGuide(){
 const choices=root.querySelector('.roasts,.catalog')
 if(choices)choices.classList.toggle('fitsScreen',root.scrollHeight<=root.clientHeight+1)
 const nav=root.querySelector('.listGuide')
 if(!nav)return
 const catalog=nav.parentElement,list=catalog.querySelector('.list')
 const box=list.getBoundingClientRect(),bottom=root.getBoundingClientRect().bottom
 // Measure actual content, excluding the space reserved for the navigation bar.
 const overflow=box.bottom+root.scrollTop>bottom+1 && list.children.length>1
 nav.hidden=!overflow
 catalog.classList.toggle('overflowing',overflow)
 if(!overflow)return
 nav.style.left=box.left+'px';nav.style.width=box.width+'px'
 const edge=nav.getBoundingClientRect().top
 const rows=list.children
 let first=0,last=rows.length
 while(first<last){
  const mid=(first+last)>>1
  if(rows[mid].getBoundingClientRect().bottom>edge+1)last=mid
  else first=mid+1
 }
 const count=rows.length-first,down=root.scrollTop>12
 const total=nav.querySelector('.total'),top=nav.querySelector('.toTop')
 const more=nav.querySelector('.showMore'),end=nav.querySelector('.end')
 total.hidden=down;top.hidden=!down
 total.textContent='총 '+rows.length+'개'
 more.hidden=!count;end.hidden=!!count
 if(count){
  more.querySelector('span').textContent='레시피 '+count+'개 더 보기'
  more.dataset.next=first
 }else end.textContent='총 '+rows.length+'개 · 목록 끝'
}
function nextRows(button){
 updateGuide()
 if(button.hidden)return
 const row=root.querySelector('.list').children[Number(button.dataset.next)]
 const head=root.querySelector('.catalog header').getBoundingClientRect().bottom+10
 const available=button.closest('footer').getBoundingClientRect().top-head
 let step=row.getBoundingClientRect().top-head
 if(step<4)step=Math.max(48,available-32)
 root.scrollBy({top:Math.min(step,Math.max(48,available)),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
}
root.addEventListener('scroll',()=>{
 if(view==='list'&&!s.phase){lastInput=Date.now();scheduleGuide()}
},{passive:true})
window.addEventListener('resize',scheduleGuide)
function updateTime(){
 const done=document.getElementById('doneTimer')
 const total=closeAfter()
 if(done&&total)countdown(done,Math.ceil((total-Date.now()+lastInput)/1000),total/1000,'처음으로')
 const t=document.getElementById('timer')
 if(t)countdown(t,30-s.age,30,'준비 취소')
}
function countdown(node,left,total,label){
 const seconds=Math.min(total,Math.max(0,left))
 if(node.dataset.seconds===String(seconds))return
 node.dataset.seconds=seconds
 node.style.setProperty('--left',(100*seconds/total)+'%')
 node.textContent=seconds+'초 후 '+label
 node.classList.toggle('ending',seconds<=5)
}
// Settings wait for searches, updates and Android dialogs shown over the page.
const manageBusy=()=>s.registering||s.scanning||!document.hasFocus()||
 ['checking','downloading','verifying','installing'].includes(s.update?.state)
setInterval(()=>{
 if(request){updateTime();return}
 if(view==='home'&&!s.phase&&!pressedButton&&root.querySelector('.hero')&&
    !!root.querySelector('.hero .sky')!==newYearSeason())render()
 const managing=view==='manage'&&(!s.phase||checkHome)
 if(managing&&manageBusy())lastInput=Date.now()
 const idle=Date.now()-lastInput
 const limit=managing?120000:view==='review'?300000:30000
 const browsing=managing||!s.phase&&view!=='home'
 if(browsing&&idle>=limit){
  if(managing&&s.pending)send('discard')
  go('home')
 }else if(browsing&&idle>=limit-5000){
  let a=document.getElementById('idleAlert')
  if(!a){
   a=document.createElement('button');a.id='idleAlert'
   a.innerHTML='<span><b></b>초 후 처음으로 <strong>계속하기</strong></span>'
   a.onclick=()=>{lastInput=Date.now();a.remove()}
   document.body.appendChild(a)
  }
  a.querySelector('b').textContent=Math.ceil((limit-idle)/1000)
 }else document.getElementById('idleAlert')?.remove()
 if(closeAfter()&&idle>=closeAfter()){lastInput=Date.now();send('dismiss')}
 updateTime()
},500)
// Decode the shared image sheets off the first selection path.
if(native&&window.requestIdleCallback){
 requestIdleCallback(async()=>{
  // The idle logo does not use the large Korean menu font.
  try{await document.fonts.load('500 20px Desk','원두 선택')}catch{}
  for(const src of [beansImg,drinksImg]){
   if(view!=='home'||s.phase||document.hidden)return
   const img=new Image();img.src=src
   try{await img.decode()}catch{}
  }
  if(view!=='home'||s.phase||document.hidden||pressedButton)return
  const idle=root.querySelector('.hero')
  if(!idle)return
  // Prime the first GPU draw behind the opaque idle scene once. No controls,
  // recipe data or listeners. Navigation removes this layer with the scene.
  const art=document.createElement('div')
  art.className='roastArt'
  art.setAttribute('aria-hidden','true')
  art.innerHTML='<div class="page roasts"><div class="grid">'+label.map((_,i)=>
   '<div class="choice tone'+i+'">'+pic(i,true)+'</div>').join('')+'</div></div>'
  idle.before(art)
  setTimeout(()=>art.remove(),1200)
 },{timeout:1800})
}
if(preview)demo('init')
