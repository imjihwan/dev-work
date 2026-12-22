const {chromium}=require('playwright'),assert=require('node:assert/strict')
const path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
  const p=await b.newPage({viewport:{width:492,height:788},hasTouch:true,deviceScaleFactor:1.625})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(3200)
  await p.addInitScript(()=>{window.calls=[];window.Desk={command:(...args)=>calls.push(args),act:(...args)=>calls.push(args)}})
  const dir=process.argv[2],menu=JSON.parse(fs.readFileSync(path.join(dir,'menu.json')))
  await p.goto(pathToFileURL(path.join(dir,'index.html')).href)
  const put=x=>p.evaluate(q=>applyState(q),{menu,selected:0,phase:0,age:0,token:1,online:true,sendBusy:false,...x})
  const key=k=>p.locator('[data-do="'+k+'"]').first()
  await put({});await p.evaluate(()=>document.fonts.ready)
  const dev=await p.context().newCDPSession(p)
  const touch=(type,x,y)=>dev.send('Input.dispatchTouchEvent',{type,touchPoints:x==null?[]:[{x,y}]})
  for(const [view,k,next] of [['roast','roast:0','list'],['list','recipe:0','review']]){
   for(const drift of [0,16,44]){
    await put({});await p.evaluate(v=>{roast=0;go(v)},view)
    await p.waitForTimeout(240)
    const r=await key(k).boundingBox(),x=r.x+r.width/2,y=r.y+r.height/2
    await touch('touchStart',x,y);await put({sendBusy:true})
    assert(await key(k).evaluate(el=>el.classList.contains('isDown')))
    if(drift)await touch('touchMove',x,y+drift)
    await touch('touchEnd')
    assert.equal(await p.evaluate(()=>view),drift>22?view:next,view+' drift '+drift)
   }
  }
  await put({phase:8,stage:16,elapsed:1,token:2})
  await p.evaluate(()=>window.stopButton=root.querySelector('[data-do=cancel]'))
  await put({phase:8,stage:12,elapsed:2,lowWater:true,token:2})
  assert.match(await p.locator('.brewHint').innerText(),/수위/)
  assert(await key('cancel').evaluate(el=>el===window.stopButton))
  await put({phase:8,stage:16,elapsed:3,lowWater:false,token:2})
  assert.doesNotMatch(await p.locator('.brewHint').innerText(),/수위/)
  for(const [width,height] of [[492,788],[788,492],[360,640],[800,480],[800,1280]]){
   await p.setViewportSize({width,height})
   for(const [fault,title] of [[15,'원두가 부족해요'],[12,'물이 부족해요'],[40517,'분쇄 상태 확인'],[8203,'분쇄기 점검 필요'],[8204,'원두량과 물 양 확인'],[81,'머신 경고']]){
    const reason=fault===15?'원두량과 투입구를 확인해 주세요.':'본체에 표시된 경고를 확인해 주세요.'
    await put({phase:10,token:3,stage:15,fault,reason})
    assert.equal(await p.locator('h1').textContent(),title)
    assert.equal(await key('start').count(),0)
    assert.equal(await key('retryPro').count(),0)
    if(width===492&&fault===15&&process.argv[3])await p.screenshot({path:path.join(process.argv[3],'beans.png')})
    const rect=await key('recheck').boundingBox()
    assert(rect.y+rect.height<=height+1,'action clipped '+width+' '+fault)
    await put({phase:12,token:4,stage:65,fault,reason})
    assert.equal(await p.locator('h1').textContent(),title)
    assert(await key('dismiss').isVisible())
   }
  }
  await put({phase:12,token:5,stage:65,canPro:true,reason:'Auto에서 준비가 끝나기 전에 대기로 돌아왔습니다.'})
  assert.deepEqual(await p.evaluate(()=>calls),[])
  await key('retryPro').tap()
  assert(await key('retryPro').isDisabled())
  assert.deepEqual(await p.evaluate(()=>calls.map(c=>[c[0],c[2]])),[['retryPro',5]])
  assert.deepEqual(errors,[])
  console.log('PASS touch drift, live water warning, preserved stop, 6 fault screens in 5 sizes and explicit Pro retry')
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
