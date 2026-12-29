// Preparation as part of ordering: one moving picture and one action per page,
// in the order people do it at the machine. The clips are rendered from
// art/scene.py, a model of the machine, tank, filter case and scale cup in our room.
let prepStep=0,stepUntil=0
// The still picture stays when a clip cannot play or motion is turned off.
const clip=name=>'<div class="clip">'+(reduceMotion.matches?'<img draggable="false" alt="" src="'+guideBase+name+'.webp">':
 '<video data-clip="'+name+'" src="'+guideBase+name+'.mp4" poster="'+guideBase+name+'.webp" muted autoplay loop playsinline preload="auto" disablepictureinpicture tabindex="-1" aria-hidden="true"></video>')+'</div>'
function stepsOf(r){
 const d=esc(r.d)
 return [
  {clip:'water',name:'물통 확인하기',text:'물이 부족하면 물통을 <b>위로 들어</b> 빼고, <b>정수기 정수물</b>로 채워 주세요.'},
  {clip:'filter',name:'필터 끼우기',text:'드리퍼를 <b>내 쪽으로</b> 당겨 빼고, 필터 <b>한 장</b>을 넣어 다시 끼워 주세요.'},
  ...(r.g?[
   {clip:[15,18,20].includes(+r.d)?'weigh-'+(+r.d):'weigh',name:'원두 <em>'+d+' g</em> 담기',text:'저울컵을 켜고, 원두를 <b>'+d+' g</b> 담아 주세요.'},
   {clip:'beans',name:'원두 붓기',text:'<b>검은색 뚜껑</b>을 열고, 원두를 모두 부은 뒤 닫아 주세요.'}
  ]:[{clip:'ground',name:'분쇄 원두 <em>'+d+' g</em> 담기',text:'분쇄된 원두를 <b>필터 안에</b> 담아 주세요.'}]),
  {clip:r.ice?'cup-ice':'cup',name:r.ice?'얼음 <em>'+esc(r.ice)+' g</em> 담은 컵 놓기':'컵 놓기',text:(r.ice?'얼음을 담은 ':'')+'<b>낮은 컵</b>을 드리퍼 아래에 놓아 주세요.'}]
}
function prepPage(r){
 const steps=stepsOf(r),n=steps.length
 prepStep=Math.max(0,Math.min(prepStep,n-1))
 const q=steps[prepStep]
 return '<div class="stepBody">'+clip(q.clip)+'<div class="stepCopy"><div class="stepDots" aria-hidden="true">'+steps.map((_,i)=>'<i class="'+(i===prepStep?'on':i<prepStep?'past':'')+'"></i>').join('')+'</div>'+
  '<div role="status"><h2>'+q.name+'</h2><p>'+q.text+'</p></div></div></div>'
}
const lastStep=r=>showChart||prepStep>=stepsOf(r).length-1
function turnStep(by){prepStep+=by;stepUntil=performance.now()+450;go('review')}
// Small devices own few video decoders, so hand each one back at once.
function release(v){if(v){v.removeAttribute('src');v.load()}}
// A redraw for radio news must not restart the picture being watched.
function keepClip(old){
 const fresh=root.querySelector('video[data-clip]')
 if(fresh&&old&&old!==fresh&&old.dataset.clip===fresh.dataset.clip&&!old.error){fresh.replaceWith(old);old.play()?.catch(()=>{});release(fresh);return}
 if(old!==fresh)release(old)
}
