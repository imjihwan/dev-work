const {chromium}=require('playwright')
const {pathToFileURL}=require('node:url')
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 try{
  const dir=process.argv[2],menu=JSON.parse(fs.readFileSync(path.join(dir,'menu.json')))
  const p=await browser.newPage({viewport:{width:492,height:788},reducedMotion:'reduce'})
  await p.addInitScript(()=>{window.Desk={act(){throw Error('Unexpected device command')}}})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.goto(pathToFileURL(path.join(dir,'index.html')).href)
  const put=async (selected,phase,extra={})=>p.evaluate(q=>applyState(q),{
   menu,selected,online:true,saved:true,age:0,phase,token:phase*100+selected,...extra
  })
  await put(0,0)
  await p.evaluate(async()=>{go('roast');await document.fonts.ready})
  for(const [width,height] of [[492,788],[788,492]]){
   await p.setViewportSize({width,height})
   for(const [i,r] of menu.entries()){
    await put(i,0)
    await p.evaluate(i=>{selected=i;showChart=false;go('review')},i)
    const main=p.locator('.actions .primary')
    const frame=await main.boundingBox()
    const stable=async()=>{
     const r=await main.boundingBox()
     for(const k of ['x','y','width','height'])assert(Math.abs(r[k]-frame[k])<1,JSON.stringify({width,i,frame,r}))
     assert(await p.evaluate(()=>root.scrollHeight<=root.clientHeight+1))
    }
    assert.equal(await p.locator('.chart').count(),0)
    await p.locator('[data-do=details]').click()
    assert(await p.locator('.chart').isVisible());await stable()
    await put(i,1);await stable()
    await put(i,5,{age:5});await stable()
    assert(await main.isDisabled())
    assert.equal(await p.locator('.readyTitle h1').textContent(),await p.evaluate(i=>clean(menu[i]),i))
    assert.match(await p.locator('.prepHint').textContent(),/5초/)
    assert(!(await p.locator('.prepTrack').textContent()).includes('준비 완료'))
    await put(i,6,{age:7})
    await p.locator('[data-do=start]:enabled').waitFor()
    assert.match(await p.locator('.prepTrack').textContent(),/준비 완료/)
    await stable()
    const expected=[['원두',r.d+' g'],['주입량',r.p.reduce((t,v)=>t+v[0],0)+' ml']]
    if(r.ice)expected.push(['얼음',r.ice+' g'])
    if(r.b)expected.push(['자동 가수',r.b[0]+' ml'])
    assert.deepEqual(await p.locator('.amounts div').evaluateAll(nodes=>nodes.map(n=>Array.from(n.children,c=>c.textContent))),expected)
    assert(await p.evaluate(()=>root.scrollHeight<=root.clientHeight+1&&[...document.querySelectorAll('dd')].every(n=>n.scrollWidth<=n.clientWidth+1)),width+' '+r.n)
    assert.equal(await p.locator('#timer').textContent(),'23초 후 준비 취소')
    await put(i,6,{age:26})
    assert.equal(await p.locator('#timer.ending').textContent(),'4초 후 준비 취소')
   }
  }
  const idx=menu.findIndex(r=>r.ice&&r.p.length===5)
  await put(idx,7,{stage:31,elapsed:-1,grams:-1})
  assert(await p.locator('.dial b').isHidden())
  await put(idx,8,{stage:34,elapsed:-1,grams:-1})
  assert.equal(await p.locator('.dial span').textContent(),'분쇄 준비 중')
  await put(idx,8,{stage:34,grinder:1,elapsed:-1,grams:-1})
  assert(await p.locator('.dial b').isHidden())
  assert.equal(await p.locator('.dial span').textContent(),'분쇄 중')
  const fills=async grams=>{
   await put(idx,8,{stage:16,elapsed:48,grams})
   return p.locator('.tracks i').evaluateAll(nodes=>nodes.map(n=>parseFloat(n.style.getPropertyValue('--fill'))))
  }
  assert.deepEqual(await fills(-1),[0,0,0,0,0])
  assert(await p.locator('.dial b').isVisible())
  assert.deepEqual(await fills(110),[100,100,100,50,0])
  assert.deepEqual(await fills(190),[100,100,100,100,100])
  await put(idx,11)
  assert.equal(await p.locator('#doneTimer').textContent(),'30초 후 처음으로')
  assert.deepEqual(errors,[])
  console.log('PASS ready summaries, countdowns, per-pour progress and clipping on both orientations')
 }finally{await browser.close()}
})()
