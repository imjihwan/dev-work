// Preparation as part of ordering: one moving picture and one action per page,
// in the order people do it at the machine. The clips are rendered from
// art/scene.py, a model of the machine, tank, filter case and scale cup in our room.
let prepStep=0,stepUntil=0,cancelUntil=0,stepTimer,retryFault=0
// Start the guard when the replacement controls are shown, not on the
// previous screen. A slow Android acknowledgement must not consume it.
function guardSteps(ms){
 stepUntil=performance.now()+ms
}
function armSteps(){
 clearTimeout(stepTimer)
 const preparing=s.phase>=1&&s.phase<=6
 const until=preparing?cancelUntil:stepUntil
 if((!preparing&&(view!=='review'||s.phase))||performance.now()>=until)return
 const buttons=root.querySelectorAll(preparing?'.ready .actions [data-do="cancel"]':
  '.actions [data-do="prepare"],.actions [data-do^="step:"]')
 for(const b of buttons){b.disabled=true;b.classList.add('stepWait')}
 const enable=()=>{
  const left=until-performance.now()
  if(left>0){stepTimer=setTimeout(enable,Math.ceil(left));return}
  for(const b of buttons)if(b.isConnected){b.disabled=false;b.classList.remove('stepWait')}
 }
 enable()
}
// The still picture stays when a clip cannot play or motion is turned off.
const clip=name=>'<div class="clip">'+(reduceMotion.matches?'<img draggable="false" alt="" src="'+guideBase+name+'.webp">':
 '<video data-clip="'+name+'" src="'+guideBase+name+'.mp4" poster="'+guideBase+name+'.webp" muted autoplay loop playsinline preload="auto" disablepictureinpicture tabindex="-1" aria-hidden="true"></video>')+'</div>'
const grinderRetry=()=>[15,40517,8203].includes(retryFault)
const needsCleanup=()=>grinderRetry()&&prepStep<=1
// Office setup: the first slot always belongs to the removable tank.
const refillNeeded=()=>s.lowWater??(s.stage===12)
function stepsOf(r){
 const d=esc(r.d)
 return [
  refillNeeded()?{clip:'no-water',name:'물 보충하기',text:'물통을 <b>위로 들어</b> 빼고 정수기 정수물을 채운 뒤 제자리에 끼워 주세요.'}:
  {clip:'water',name:'물통 확인하기',text:'물통에 물이 충분한지 확인해 주세요. 부족하면 <b>정수기 정수물</b>로 채워 주세요.'},
  grinderRetry()?{clip:'clean',name:'드리퍼 비우기',text:'본체가 멈추면 드리퍼의 <b>남은 가루와 종이 필터</b>를 버리고 새 필터를 끼워 주세요.'}:
  {clip:'filter',name:'필터 끼우기',text:'드리퍼를 <b>내 쪽으로</b> 당겨 빼고, 필터 <b>한 장</b>을 넣어 다시 끼워 주세요.'},
  ...(r.g?[
   {clip:[15,18,20].includes(+r.d)?'weigh-'+(+r.d):'weigh',name:'원두 <em>'+d+' g</em> 담기',text:'저울컵을 켜고, 원두를 <b>'+d+' g</b> 담아 주세요.'},
   {clip:'beans',name:'원두 붓기',text:'<b>검은색 뚜껑</b>을 열고, 원두를 모두 부은 뒤 닫아 주세요.'}
  ]:[{clip:'ground',name:'분쇄 원두 <em>'+d+' g</em> 담기',text:'분쇄된 원두를 <b>필터 안에</b> 담아 주세요.'}]),
  {clip:r.ice?'cup-ice':'cup',name:r.ice?'얼음 <em>'+esc(r.ice)+' g</em> 담은 컵 놓기':'컵 놓기',text:(r.ice?'얼음을 담은 ':'')+'<b>낮은 컵</b>을 드리퍼 아래에 놓아 주세요.'}]
}
function prepPage(r){
 const steps=stepsOf(r)
 prepStep=Math.max(0,Math.min(prepStep,steps.length-1))
 let q=steps[prepStep]
 if(prepStep===2&&r.g&&retryFault===15)
  q={symbol:'bean',name:'원두 부족 확인하기',text:'레시피 총량은 <b>'+esc(r.d)+' g</b>입니다. 남은 원두와 투입구를 확인해 주세요.'}
 if(prepStep===2&&r.g&&retryFault===40517)
  q={symbol:'bean',name:'원두와 투입구 확인하기',text:'투입구와 남은 원두를 확인하고 총 <b>'+esc(r.d)+' g</b>에 맞춰 주세요.'}
 if(prepStep===2&&r.g&&retryFault===8203)
  q={symbol:'alert',name:'분쇄기 점검하기',text:'<b>분쇄도 조절 장치</b>와 본체 안내를 확인한 뒤 진행해 주세요.'}
 const art=q.symbol?'<div class="clip stepSymbol">'+icon(q.symbol)+'</div>':clip(q.clip)
 return '<div class="stepBody">'+art+'<div class="stepCopy"><div class="stepDots" aria-hidden="true">'+steps.map((_,i)=>'<i class="'+(i===prepStep?'on':i<prepStep?'past':'')+'"></i>').join('')+'</div>'+
  '<div role="status"><h2>'+q.name+'</h2><p>'+q.text+'</p></div></div></div>'
}
const lastStep=r=>showChart||prepStep>=stepsOf(r).length-1
function turnStep(by){
 prepStep+=by
 guardSteps(lastStep(menu[selected])?350:260)
 go('review')
}
// Small devices own few video decoders, so hand each one back at once.
function release(v){if(v){v.removeAttribute('src');v.load()}}
// A redraw for radio news must not restart the picture being watched.
function keepClip(old){
 const fresh=root.querySelector('video[data-clip]')
 if(fresh&&old&&old!==fresh&&old.dataset.clip===fresh.dataset.clip&&!old.error){fresh.replaceWith(old);old.play()?.catch(()=>{});release(fresh);return}
 if(old!==fresh)release(old)
}
