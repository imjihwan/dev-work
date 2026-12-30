const {chromium}=require('playwright'),path=require('path'),{pathToFileURL}=require('url'),fs=require('fs'),assert=require('assert')
;(async()=>{const b=await chromium.launch({channel:'chrome',headless:true});try{
 const p=await b.newPage({viewport:{width:720,height:1152},hasTouch:true})
 const errors=[];p.on('pageerror',e=>errors.push(e.message))
 await p.addInitScript(()=>{window.traces=[];window.seasonTime=Date.UTC(2027,1,9,14,59,59);window.realNow=Date.now;Date.now=()=>seasonTime;window.Desk={act:(op,v)=>traces.push([op,v])}})
 const a=process.argv[2],menu=JSON.parse(fs.readFileSync(path.join(a,'menu.json')))
 await p.goto(pathToFileURL(path.join(a,'index.html')).href)
 const m={menu,phase:0,token:1,selected:-1,age:0,online:false,saved:false,choices:{},recent:'',line:'머신을 등록해 주세요'}
 const put=async ext=>p.evaluate(x=>applyState(JSON.stringify(x)),{...m,...ext})
 const tap=k=>p.locator('[data-do="'+k+'"]').first().tap({timeout:2300})
 const snap=async name=>{
  await p.evaluate(()=>Promise.all(Array.from(document.images,i=>i.decode())))
  assert(await p.evaluate(()=>[...document.images].every(i=>i.naturalWidth>0)),name)
  await p.waitForTimeout(280);await p.screenshot({path:name+'.png'})
 }
 // Seek the real CSS animations. All three photos rotate behind one
 // stable touch target. Frame 1 must stay opaque throughout the loop.
 const rotation=async wide=>{
  const snapshot=await p.evaluate(async()=>{
   const frames=[...document.querySelectorAll('.winterFrame')]
   const logo=document.querySelector('.lockup'),invite=document.querySelector('.invitation')
   const box=e=>{const b=e.getBoundingClientRect();return [b.x,b.y,b.width,b.height]}
   const photos=frames.map(f=>f.querySelector('img'))
   await document.fonts.ready
   await Promise.all(photos.map(i=>i.decode()))
   const animations=frames.flatMap(f=>f.getAnimations())
   const states=[100,11250,16000,23250,28000,35250,36100].map(t=>{
    for(const a of animations){a.pause();a.currentTime=t}
    return {opacity:frames.map(f=>Math.round(2*Number(getComputedStyle(f).opacity))),box:[...box(logo),...box(invite)]}
   })
   for(const a of animations){a.currentTime=0;a.play()}
   return {images:photos.map(i=>i.currentSrc.split('/').pop()),states}
  })
  assert.deepEqual(snapshot.images,['snow','hanok','lamb'].map(key=>key+(wide?'-wide':'')+'.webp'))
  assert.deepEqual(snapshot.states.map(s=>s.opacity),[[2,0,0],[2,1,0],[2,2,0],[2,2,1],[2,0,2],[2,0,1],[2,0,0]])
  for(const stage of snapshot.states)assert.deepEqual(stage.box,snapshot.states[0].box)
 }
 await put({});await snap('Home');await rotation(false)
 assert.equal(await p.locator('.status,#clock,.hero [data-do="manage"]').count(),0)
 assert.equal(await p.locator('.group').textContent(),'커피콩 그룹')
 await p.evaluate(()=>{window.originalNow=Date.now;Date.now=()=>Date.UTC(2026,11,15,12,0);lastInput=Date.now()-32000})
 await p.waitForTimeout(1100);await put({})
 assert(await p.locator('.hero').isVisible())
 assert.equal(await p.locator('.blank').count(),0)
 await p.evaluate(()=>{Date.now=originalNow;lastInput=Date.now()})
 assert.deepEqual(await p.evaluate(()=>traces.splice(0)),[])
 await p.touchscreen.tap(50,75);await tap('logo')
 assert(await p.locator('.hero').isVisible())
 for(const screen of ['list','review']){
  await tap('roast');await tap('roast:0')
  if(screen==='review')await tap('recipe:0')
  assert(await p.locator(screen==='review'?'.review':'.catalog').isVisible())
  await tap('logo')
  assert(await p.locator('.hero').isVisible())
 }
 assert.deepEqual(await p.evaluate(()=>traces),[])
 await tap('roast')
 const box=await p.locator('.navLogo').boundingBox()
 await p.mouse.move(box.x+box.width/2,box.y+box.height/2)
 await p.mouse.down();await p.waitForTimeout(3100);await p.mouse.up()
 assert(await p.locator('.settings').isVisible())
 assert.equal(await p.locator('[data-do=kiosk],[data-do=changePin],.systemLock').count(),0)
 await put({})
 await tap('back');await tap('back')
 await put({recent:menu[0].n});await tap('roast');await tap('recent:0')
 assert.equal(await p.locator('[data-do="manage"]').count(),0);assert.match(await p.locator('.nextHint.attention').textContent(),/머신/);await p.evaluate(()=>{prepStep=9;go('review')});assert(await p.locator('.offline').isVisible());await p.evaluate(()=>{prepStep=0;go('review')})
 await tap('back');await tap('back')

 await p.setViewportSize({width:1152,height:720});await p.waitForTimeout(150);await snap('Home-wide');await rotation(true)
 await p.evaluate(()=>{seasonTime=Date.UTC(2027,1,9,15)})
 await p.locator('.hero .cafe').waitFor({timeout:2500})
 await snap('Cafe-wide')
 assert.equal(await p.locator('.winterFrame,.snow').count(),0)
 await p.setViewportSize({width:720,height:1152})
 await snap('Cafe')
 assert.equal(await p.locator('.greeting').textContent(),'오늘도 좋은 하루 보내세요')
 await p.evaluate(()=>{Date.now=realNow;lastInput=Date.now()})
 const mark=p.locator('.emblem')
 await mark.tap();await tap('back')
 const logoBox=await mark.boundingBox()
 await p.mouse.move(logoBox.x+logoBox.width/2,logoBox.y+logoBox.height/2);await p.mouse.down();await p.waitForTimeout(650)
 assert(await p.locator('.pressing').count());await p.mouse.up()
 assert(await p.locator('.hero').count())
 await p.mouse.down();await p.waitForTimeout(3100);await p.mouse.up()
 await tap('scan');await put({choices:{'AB:CD:01':'XBLOOM CAFE'}});await tap('choose:AB:CD:01')
 await put({registering:true,label:'XBLOOM CAFE',line:'Studio 서비스 확인 중',choices:{'AB:CD:01':'XBLOOM CAFE'}})
 assert.equal(await p.locator('.status').textContent(),'등록 중')
 assert.equal(await p.locator('[data-do="scan"],[data-do^="choose:"]').count(),0)
 assert(await p.locator('[data-do="cancelRegistration"]').isVisible())
 m.online=true;m.saved=true
 await put({label:'XBLOOM CAFE',line:'xBloom Studio 연결됨'});await tap('back');await tap('roast');await snap('Roasts')
 await tap('roast:2');await tap('drink:1');await tap('recipe:4');await snap('Recipe')
 await tap('prepare');await put({phase:6,selected:4,token:8});await p.waitForTimeout(550)
 assert.equal(await p.locator('.navLogo').count(),0)
 assert.match(await p.locator('.prepHint').innerText(),new RegExp('필터 · 원두 '+menu[4].d+' g · 얼음컵 확인'))
 await tap('start');await put({phase:8,token:9,selected:4,elapsed:-1,stage:34,grams:-1});await put({phase:8,token:9,selected:4,elapsed:24,stage:16,grams:48})
 await snap('Brew');await tap('cancel')
 assert.deepEqual(await p.evaluate(()=>traces),[['scan',''],['choose','AB:CD:01'],['prep','4'],['start','8'],['cancel','']])
 assert.deepEqual(errors,[]);console.log('PASS APK assets decoded, native command bridge mock')
}finally{await b.close()}})()
