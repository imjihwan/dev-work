// The preparation walk-through is part of ordering: order, real amounts, shortcuts,
// steady pictures, accidental double taps and every screen shape.
const {chromium}=require('playwright'),path=require('path'),{pathToFileURL}=require('url'),fs=require('fs'),assert=require('assert/strict')
;(async()=>{const b=await chromium.launch({channel:'chrome'});try{
 const a=process.argv[2],menu=JSON.parse(fs.readFileSync(path.join(a,'menu.json')))
 const ice=menu.findIndex(r=>r.ice),hot=menu.findIndex(r=>!r.ice),errors=[]
 // Every picture any recipe can ask for ships with the app.
 for(const n of ['water','filter','weigh','weigh-15','weigh-18','weigh-20','beans','ground','cup','cup-ice','grind','clean','no-beans','no-water'])for(const x of ['mp4','webp'])
  assert(fs.statSync(path.join(a,'guide',n+'.'+x)).size>2000,n+'.'+x)
 const open=async(width,height,opt={})=>{
  const p=await b.newPage({viewport:{width,height},hasTouch:true,...opt});p.on('pageerror',e=>errors.push(e.message))
  await p.addInitScript(()=>{window.sent=[];window.Desk={act:(...x)=>sent.push(x),command:(...x)=>sent.push(x)}})
  await p.goto(pathToFileURL(path.join(a,'index.html')).href)
  const base={menu,phase:0,token:1,online:true,saved:true,choices:{}}
  const put=x=>p.evaluate(q=>applyState(q),{...base,...x});await put({})
  const start=i=>p.evaluate(i=>{selected=i;prepStep=0;showChart=false;returnTo='list';go('review')},i)
  return {p,put,start,tap:k=>p.locator('[data-do="'+k+'"]').first().tap({timeout:2500}),name:()=>p.locator('.stepCopy h2').textContent(),
   sent:()=>p.evaluate(()=>sent.map(x=>x[0]).filter(x=>x!=='resync'))}
 }
 await Promise.all([[492,788],[788,492],[360,640],[640,360],[720,1152],[1152,720]].map(async([w,h])=>{
  const {p,put,start,tap,sent}=await open(w,h),long={...menu[ice],n:'아주 긴 이름의 겨울 한정 콜드 레시피 '.repeat(3)}
  for(const m of [menu,menu.map((r,i)=>i===ice?long:r)]){
   await put({menu:m});await start(ice)
   for(let i=0;i<5;i++){
    const q=await p.evaluate(()=>{const box=s=>root.querySelector(s).getBoundingClientRect(),pic=box('.clip'),copy=box('.stepCopy'),act=box('.actions')
     return {over:root.scrollHeight-root.clientHeight,wide:root.scrollWidth-root.clientWidth,pic:pic.height,clear:copy.bottom<=act.top+1&&(copy.top>=pic.bottom-1||copy.left>=pic.right-1),low:Math.min(...[...root.querySelectorAll('button')].map(e=>e.getBoundingClientRect().height))}})
    assert(q.over<=1&&q.wide<=1&&q.pic>=140&&q.clear&&q.low>=44,w+'x'+h+' step '+(i+1)+' '+JSON.stringify(q))
    if(i<4)await tap('step:1')
   }
  }
  assert.deepEqual(await sent(),[]);await p.close()
 }))
 await Promise.all([(async()=>{
  const {p,put,start,tap,name,sent}=await open(492,788),r=menu[ice]
  await start(ice);const names=[await name()]
  for(let i=0;i<4;i++){await tap('step:1');names.push(await name())}
  assert.deepEqual(names,['물통 확인하기','필터 끼우기','원두 '+r.d+' g 담기','원두 붓기','얼음 '+r.ice+' g 담은 컵 놓기'])
  // The last page turns the same button into machine preparation. A double tap must not reach it.
  await tap('step:-1');await tap('step:1')
  const prep=p.locator('[data-do=prepare]'),rect=await prep.boundingBox()
  assert(await prep.isDisabled())
  await p.touchscreen.tap(rect.x+rect.width/2,rect.y+rect.height/2)
  assert.deepEqual(await sent(),[])
  await p.waitForTimeout(500);await tap('prepare');assert.deepEqual(await sent(),['prep'])
  await p.close()
 })(),(async()=>{
  const {p,put,start,tap,name,sent}=await open(492,788)
  // Back walks the steps before leaving the recipe.
  await start(hot);await p.evaluate(()=>window.past=root.querySelector('video'));await tap('step:1');await tap('step:1')
  assert.equal(await p.evaluate(()=>past.readyState+past.networkState),0)
  assert((await p.locator('.stepCopy p').textContent()).includes(menu[hot].d+' g'))
  assert.equal(await p.locator('video').getAttribute('data-clip'),'weigh-'+menu[hot].d)
  await tap('back');assert.match(await name(),/필터/);await tap('back');assert.match(await name(),/물통/)
  assert.match(await p.locator('.stepCopy p').textContent(),/정수기 정수물로 채워/)
  // Pictures decode, move, and survive radio news.
  await p.waitForFunction(()=>{const v=root.querySelector('video');return v.readyState>=2&&!v.paused&&v.currentTime>.1},null,{timeout:6000})
  await p.evaluate(()=>window.kept=root.querySelector('video'))
  await put({stage:65});assert(await p.evaluate(()=>window.kept===root.querySelector('video')))
  await put({busy:true});assert.equal(await p.locator('[data-do=prepare]').count(),0);await put({online:false})
  assert(await p.evaluate(()=>window.kept===root.querySelector('video')&&!window.kept.paused))
  await put({});await tap('back');assert(await p.locator('.catalog').isVisible())
  // Regulars go straight to the machine from the first page.
  await start(hot);await p.waitForTimeout(460);await tap('prepare');assert.deepEqual(await sent(),['prep']);await p.close()
 })(),(async()=>{
  const {p,put,start,tap,name,sent}=await open(492,788)
  // The office tank check is universal. A refill replaces only this step.
  await put({directFeed:true});await start(hot)
  assert.equal(await name(),'물통 확인하기')
  assert.equal(await p.locator('.stepDots i').count(),5)
  assert.equal(await p.locator('.stepDots i:first-child.on').count(),1)
  assert.equal(await p.locator('video').getAttribute('data-clip'),'water')
  await put({directFeed:true,stage:12,lowWater:true})
  assert.equal(await name(),'물 보충하기')
  assert.equal(await p.locator('video').getAttribute('data-clip'),'no-water')
  await p.waitForFunction(()=>root.querySelector('video').currentTime>0)
  assert.match(await p.locator('.nextHint').innerText(),/수위/)
  assert.doesNotMatch(await p.locator('main').innerText(),/직수/)
  await put({directFeed:true,stage:12,lowWater:false})
  assert.equal(await name(),'물통 확인하기')
  assert.equal(await p.locator('.nextHint.attention').count(),0)
  await tap('step:1')
  await put({lowWater:true})
  assert.equal(await name(),'필터 끼우기')
  assert.match(await p.locator('.nextHint').innerText(),/물통에 물을 보충/)
  await put({lowWater:false})
  assert.equal(await name(),'필터 끼우기')
  assert.equal(await p.locator('.nextHint.attention').count(),0)
  assert.deepEqual(await sent(),[])
  // Grinding shows the dripper; the first water report brings the dial back.
  const brew=x=>put({phase:8,token:3,selected:hot,stage:34,grinder:1,elapsed:-1,grams:-1,...x})
  await brew({});assert.equal(await p.locator('.dial.grinding video').getAttribute('data-clip'),'grind')
  await brew({stage:30,age:0,grinder:0,lowWater:true})
  assert.match(await p.locator('.brewHint.attention').innerText(),/수위/)
  await brew({stage:30,age:0,elapsed:0})
  assert.equal(await p.locator('.dial.needsHelp span').innerText(),'본체 확인 필요')
  await brew({})
  await p.evaluate(()=>window.grindClip=root.querySelector('.dial video'))
  await brew({quiet:true});assert(await p.evaluate(()=>!window.grindClip.hasAttribute('src')));assert.equal(await p.locator('.dial video').count(),0);assert(await p.locator('.dial.needsHelp').isVisible())
  await brew({});assert.equal(await p.locator('.dial video').count(),1)
  await brew({stage:16,elapsed:3,grams:10});assert.equal(await p.locator('.dial video').count(),0);assert(await p.locator('.dial b').isVisible())
  await put({phase:11,token:4,selected:hot});assert.equal(await p.locator('.done video').getAttribute('data-clip'),'clean')
  // Unusual recipes: no grinding, and a dose without its own scale picture.
  await put({token:5,menu:menu.map((r,i)=>i?r:{...r,g:0,r:0})});await start(0);await tap('step:1');await tap('step:1')
  assert.match(await name(),/분쇄 원두/);assert.equal(await p.locator('.stepDots i').count(),4)
  await put({token:6,menu:menu.map((r,i)=>i?r:{...r,d:16.5})});await start(0);await tap('step:1');await tap('step:1')
  assert.equal(await p.locator('video').getAttribute('data-clip'),'weigh');assert.match(await p.locator('.stepCopy p').textContent(),/16\.5/)
  await p.close()
 })(),(async()=>{
  const {p,put,start,tap,name,sent}=await open(492,788),shown={selected:hot}
  // A shortage leads back to the step that fixes it, not to the first screen.
  for(const [fault,line,step] of [[15,'no-beans',/드리퍼 비우기/],[12,'no-water',/물통/]]){
   await put({phase:12,token:fault,...shown,fault,reason:'확인'});assert.equal(await p.locator('.machineFault video').getAttribute('data-clip'),line);await tap('again');assert.equal((await sent()).pop(),'dismiss')
   await put({token:fault+50});assert.match(await name(),step)
  }
  await start(hot)
  // A stopped machine and a cancelled preparation are named for what they are.
  for(const [reason,title] of [['준비를 취소했습니다.','준비가 취소됐어요'],['머신이 멈췄습니다. 드리퍼를 확인하세요.','작동을 멈췄어요']]){await put({phase:12,token:80+title.length,...shown,cancelled:true,reason});assert.equal(await p.locator('main h1,h1').last().textContent(),title)}
  await put({token:99});await start(hot)
  // The time-out notice must lie above every button.
  await p.evaluate(()=>{lastInput=Date.now()-296500});await p.locator('#idleAlert').waitFor()
  assert(await p.evaluate(()=>{const q=document.querySelector('#idleAlert strong').getBoundingClientRect();return !!document.elementFromPoint(q.x+q.width/2,q.y+q.height/2).closest('#idleAlert')}))
  await p.close()
 })(),(async()=>{
  const {p,put,tap,sent}=await open(492,788)
  const last={recent:menu[ice].n},box=async k=>p.locator('[data-do="'+k+'"]').first().boundingBox()
  await put(last);await tap('roast');await tap('recent:'+ice)
  await p.locator('[data-do="step:1"]:enabled').waitFor()
  const next=await box('step:1')
  await p.clock.install({time:new Date('2026-01-01T10:00:00Z')})
  await p.clock.pauseAt(new Date('2026-01-01T10:00:10Z'))
  const hit=r=>p.touchscreen.tap(r.x+r.width/2,r.y+r.height/2)
  await hit(next);await p.clock.runFor(105);await hit(next);await p.clock.runFor(50)
  assert.equal(await p.evaluate(()=>prepStep),1)
  let token=100
  for(const [fault,txt] of [[40517,'원두와 투입구'],[8203,'분쇄기 점검'],[8204,'물 주입'],[81,'물통 확인'],[0,'물통 확인'],[15,'원두 부족 확인하기'],[12,'물통 확인']]){
   const directFeed=fault===12
   await put({...last,token:++token,phase:12,selected:ice,reason:'확인',cancelled:!fault,fault,directFeed})
   if(directFeed){
    assert.equal(await p.locator('video').getAttribute('data-clip'),'no-water')
    assert.match(await p.locator('main').innerText(),/물통에 정수기 정수물/)
   }
   const pos=await box('again')
   await hit(pos)
   await p.locator('[data-do=again]:disabled').waitFor({timeout:2000})
   await p.clock.runFor(45);await put({...last,token:++token})
   await p.clock.runFor(115);await hit(pos);await p.clock.runFor(50)
   if([15,40517,8203].includes(fault)){
    assert.equal(await p.evaluate(()=>prepStep),1)
    assert.match(await p.locator('.stepCopy').innerText(),/남은 가루와 종이 필터/)
    await p.clock.runFor(450)
    assert.equal(await p.locator('[data-do=prepare]').count(),0)
    await hit(await box('details'));await p.clock.runFor(50)
    assert.equal(await p.locator('[data-do=prepare]').count(),0)
    await hit(await box('details'));await p.clock.runFor(50)
    await hit(await box('step:1'));await p.clock.runFor(350)
   }
   assert((await p.locator('main').innerText()).includes(txt),'resume '+fault)
   assert.equal(await p.evaluate(()=>prepStep),[15,40517,8203].includes(fault)?2:0)
   if(directFeed)assert.equal(await p.locator('video').getAttribute('data-clip'),'water')
   assert.deepEqual(await sent(),Array((token-100)/2).fill('dismiss'))
  }
  await p.clock.resume()
  await tap('back');assert(await p.locator('.roasts').isVisible())
  await tap('roast:0');await tap('drink:1');await tap('recipe:7')
  await put({phase:12,selected:7,token:++token,fault:12,reason:'물통'})
  await tap('again');await put({token:++token});await tap('back')
  assert(await p.locator('[data-do="drink:1"][aria-pressed=true]').isVisible())
  assert(await p.locator('[data-do="recipe:7"]').isVisible())
  // A lost "again" receipt must not override a subsequent trip home.
  await put({phase:12,token:++token,selected:ice,fault:15})
  await tap('again');await tap('dismiss');await put({token:++token})
  assert(await p.locator('.hero').isVisible())
  await p.close()
 })(),(async()=>{
  const {p,start}=await open(492,788,{reducedMotion:'reduce'});await start(hot)
  assert.equal(await p.locator('video').count(),0);assert(await p.locator('.clip img').evaluate(i=>i.decode().then(()=>i.naturalWidth>0)));await p.close()
 })()])
 assert.deepEqual(errors,[])
 console.log('PASS 5 steps on 6 screens, amounts, shortcut, double tap, back, steady video, grinding, clean-up, still pictures and way back from shortages')
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1})
