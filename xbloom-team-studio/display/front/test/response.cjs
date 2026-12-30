const {chromium}=require('playwright'),assert=require('node:assert/strict')
const path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
  const p=await b.newPage({viewport:{width:492,height:788},hasTouch:true})
  p.setDefaultTimeout(3000)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.addInitScript(()=>{
   window.calls=[]
   window.Desk={command:(...args)=>calls.push(args),act:(...args)=>calls.push(args)}
  })
  const dir=process.argv[2],menu=JSON.parse(fs.readFileSync(path.join(dir,'menu.json')))
  await repeatTaps(b,dir,menu)
  await p.goto(pathToFileURL(path.join(dir,'index.html')).href)
  await p.evaluate(menu=>{applyState({menu,selected:-1,online:true,phase:0,token:1});prepStep=9;go('review')},menu)
  await p.evaluate(()=>document.fonts.ready)
  const put=extra=>p.evaluate(x=>applyState({...s,...x}),extra)
  const log=()=>p.evaluate(()=>calls.map(c=>c[0]))
  const id=()=>p.evaluate(()=>calls.filter(c=>c.length===4).at(-1)[3])
  const key=k=>p.locator('[data-do="'+k+'"]')
  const center=async k=>{
   const r=await key(k).boundingBox()
   return [r.x+r.width/2,r.y+r.height/2]
  }
  const dev=await p.context().newCDPSession(p)
  const touch=(type,x,y)=>dev.send('Input.dispatchTouchEvent',{type,touchPoints:x==null?[]:[{x,y}]})
  const [x,y]=await center('prepare')
  await touch('touchStart',x,y);await touch('touchMove',x,y-48);await touch('touchEnd')
  await touch('touchStart',x,y);await touch('touchCancel')
  assert.deepEqual(await log(),[])
  await touch('touchStart',x,y)
  await put({stage:65,age:1})
  assert(await key('prepare').evaluate(el=>el.classList.contains('isDown')))
  await touch('touchMove',x,y-23);await touch('touchEnd')
  await put({stage:1,age:2})
  assert.equal(await key('prepare').textContent(),'준비 확인 중')
  await p.touchscreen.tap(x,y)
  assert.deepEqual(await log(),['prep'])
  await put({receipt:await id(),commandNotice:'다시 확인해 주세요.'})
  assert(await key('prepare').isEnabled())
  assert(await p.locator('#commandNotice').isVisible())
  await p.touchscreen.tap(x,y)
  const second=await id()
  await p.waitForTimeout(4200)
  assert.deepEqual(await log(),['prep','prep','resync'])
  await put({phase:1,token:2,selected:0,receipt:second,commandNotice:'',age:0})
  await p.touchscreen.tap(x,y)
  await put({phase:5,age:5,token:5})
  assert.match(await p.locator('.prepHint').textContent(),/5초/)
  await put({phase:6,age:0,token:6,sendBusy:true})
  assert(await key('start').isDisabled())
  await put({sendBusy:false})
  await p.waitForTimeout(450)
  const start=await center('start')
  await p.touchscreen.tap(...start);await p.touchscreen.tap(...start)
  await put({phase:7,token:7,receipt:await id(),elapsed:-1,stage:31})
  await p.touchscreen.tap(...start)
  // The wait for the first report must not look like a fault.
  for(const x of [{stage:30,age:1},{stage:30,age:20},{stage:31,age:12}]){
   await put({phase:7,token:7,elapsed:-1,...x})
   assert.equal(await p.locator('.needsHelp,.brewHint.attention,.stageMark[data-icon=alert]').count(),0)
   assert.match(await p.locator('.dial').textContent(),/분쇄 준비 중/)
  }
  assert.match(await p.locator('.brewHint').textContent(),/분쇄도 .*RPM/)
  await p.evaluate(()=>window.grindStop=root.querySelector('[data-do=cancel]'))
  // Waiting for the grinder is a whole phase, not a short debounce.
  for(const [stage,age] of [[34,0],[30,2],[30,15],[30,32]]){
   await put({phase:8,token:8,stage,age,grinder:0})
   assert.equal(await p.locator('.needsHelp,.brewHint.attention,.dial video').count(),0)
   assert.equal(await p.locator('.dial span').innerText(),'분쇄 준비 중')
   if(stage===30)assert.match(await p.locator('.brewHint').innerText(),/시작 안내/)
  }
  await put({stage:34,grinder:1})
  await p.evaluate(()=>window.grind=root.querySelector('.dial video'))
  await put({stage:30,age:33})
  assert.equal(await p.locator('.dial span').innerText(),'분쇄 중')
  assert(await p.evaluate(()=>grind.isConnected&&window.grindStop===root.querySelector('[data-do=cancel]')&&!window.grindStop.disabled))
  await put({stage:34,grinder:2})
  assert.equal(await p.locator('.dial span').innerText(),'주입 준비 중')
  assert(await p.locator('.dial b').isHidden())
  assert(await p.evaluate(()=>!grind.isConnected&&window.grindStop.isConnected))
  assert.deepEqual(await log(),['prep','prep','resync','start'])
  await p.evaluate(()=>{window.dialNode=root.querySelector('.dial');window.stopNode=root.querySelector('[data-do=cancel]')})
  for(let i=0;i<50;i++)await put({stage:16,elapsed:Math.floor(i/3),grams:i})
  assert(await p.evaluate(()=>window.dialNode===root.querySelector('.dial')&&window.stopNode===root.querySelector('[data-do=cancel]')))
  assert.equal(await p.locator('.dial b').textContent(),'00:16')
  assert.equal(await p.locator('.readout .split b').first().textContent(),'49 g')
  await key('cancel').tap()
  await put({stage:16,elapsed:1,grams:3})
  assert(await key('cancel').isDisabled())
  await put({phase:9,token:9,receipt:await id()})
  assert.deepEqual(await log(),['prep','prep','resync','start','cancel'])
  assert.deepEqual(errors,[])
  console.log('PASS drift, cancelled gesture, live updates, rejection recovery, late receipt, no replay, repeat taps and stop')
 }finally{await b.close()}
})()

// Tap absolute coordinates, not locators: auto-wait would bypass the
// moment a new control appears under the previous one.
async function repeatTaps(browser,dir,menu){
 const p=await browser.newPage({hasTouch:true})
 try{
  p.setDefaultTimeout(3500)
  // Drive the gap on the browser clock. A busy host can otherwise turn
  // a requested 300ms interval into a legitimate second tap after 400ms.
  await p.clock.install({time:new Date('2026-01-01T10:00:00Z')})
  await p.clock.pauseAt(new Date('2026-01-01T10:00:10Z'))
  await p.addInitScript(()=>{
   window.trace=[]
   window.Desk={act(){},command(op,value,token,receipt){
    trace.push(op)
    if(op==='prep')setTimeout(()=>applyState({...s,phase:1,token:token+1,receipt,selected:+value}),40)
   }}
  })
  await p.goto(pathToFileURL(path.join(dir,'index.html')).href)
  const init=view=>p.evaluate(({menu,view})=>{
   applyState({menu,phase:0,selected:-1,online:true,saved:true,token:(s.token||0)+1,recent:menu[5].n})
   selected=5;prepStep=stepUntil=0;go(view);trace.length=0
  },{menu,view})
  const hit=async (selector,ratio,delay)=>{
   const box=await p.locator(selector).boundingBox()
   const x=box.x+box.width*ratio,y=box.y+box.height/2
   await p.touchscreen.tap(x,y)
   await p.clock.runFor(delay)
   assert(await p.locator(selector==='.recent'?'.review':'.ready').isVisible())
   await p.touchscreen.tap(x,y)
   await p.clock.runFor(50)
   return p.evaluate(()=>[trace.slice(),prepStep])
  }
  const failures=[]
  for(const [width,height] of [[492,788],[788,492],[800,1280]]){
   await p.setViewportSize({width,height})
   for(const ms of [100,200,300]){
    await init('review')
    const [log]=await hit('[data-do=prepare]',.5,ms)
    if(log.join()!=='prep')failures.push({width,ms,log})
   }
   for(const ms of [120,250])for(const side of [.2,.8]){
    await init('roast')
    const [log,step]=await hit('.recent',side,ms)
    if(log.length||step!==0)failures.push({width,ms,side,log,step})
   }
  }
  await p.clock.resume()
  assert.deepEqual(failures,[],JSON.stringify(failures))
  await init('review')
  await p.locator('[data-do=prepare]').tap()
  await p.locator('[data-do=cancel]:enabled').waitFor()
  await p.locator('[data-do=cancel]').tap()
  assert.deepEqual(await p.evaluate(()=>trace),['prep','cancel'])
  await init('review')
  await p.locator('[data-do=prepare]').tap()
  await p.locator('.ready').waitFor()
  await p.evaluate(()=>applyState({...s,phase:8,stage:34,token:s.token+1}))
  assert(await p.locator('[data-do=cancel]').isEnabled())
  await p.locator('[data-do=cancel]').tap()
  assert.deepEqual(await p.evaluate(()=>trace),['prep','cancel'])
  console.log('PASS rapid taps on recent and prepare, manual cancel and immediate stop')
 }finally{await p.close()}
}
