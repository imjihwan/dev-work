window.sampleMenu=/*RECIPES*/
let seq=0,task
function demo(op,v){
 clearTimeout(task)
 const change=(phase,extra={})=>window.applyState({...s,phase,token:++seq,age:0,...extra})
 if(op==='init')change(0,{menu:sampleMenu,online:true,saved:true,line:'모의 연결',label:'Studio',selected:-1})
 if(op==='prep'){
  change(1,{selected:v,elapsed:-1,stage:1,grams:-1})
  task=setTimeout(()=>{
   change(3)
   task=setTimeout(()=>{
    change(5)
    task=setTimeout(()=>change(6),1400)
   },900)
  },1000)
 }
 if(op==='cancel')change(12,{reason:s.phase===8?'머신이 멈췄습니다. 드리퍼를 확인하세요.':'준비를 취소했습니다.'})
 if(op==='dismiss')change(0,{reason:''})
 if(op==='start'){
  change(7,{stage:31,grinder:0})
  let t=0
  function draw(){
   change(8,{stage:16,elapsed:t,grams:Math.round(water(menu[s.selected])*t/6)})
   if(++t<=6)task=setTimeout(draw,1000)
   else task=setTimeout(()=>change(11,{recent:menu[s.selected].n}),800)
  }
  task=setTimeout(()=>{
   change(8,{stage:34,grinder:1})
   task=setTimeout(()=>{change(8,{grinder:2});task=setTimeout(draw,600)},1600)
  },1450)
 }
}
