// Finished notices and settings return home by themselves. Faults and work in progress stay.
const {chromium}=require('playwright'),assert=require('node:assert/strict')
const path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
  const p=await b.newPage({viewport:{width:492,height:788},hasTouch:true}),errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.addInitScript(()=>{window.calls=[];window.Desk={command:(...a)=>calls.push(a),act:(...a)=>calls.push(a)}})
  const dir=process.argv[2],menu=JSON.parse(fs.readFileSync(path.join(dir,'menu.json')))
  await p.goto(pathToFileURL(path.join(dir,'index.html')).href)
  let token=1
  const put=x=>p.evaluate(q=>applyState(q),{menu,selected:0,phase:0,age:0,token:++token,online:true,saved:true,...x})
  // Rewind the last touch instead of waiting for real minutes.
  const idle=async seconds=>{await p.evaluate(n=>{calls.length=0;lastInput=Date.now()-n*1000},seconds);await p.waitForTimeout(650);return p.evaluate(()=>calls.map(c=>c[0]))}
  for(const [state,stay,leave] of [[{cancelled:true},28,31],[{},28,31],[{canPro:true},58,61]]){
   await put({phase:12,reason:'안내',...state})
   assert.deepEqual(await idle(stay),[]);assert.match(await p.locator('#doneTimer').innerText(),/초 후 처음으로/)
   assert.deepEqual(await idle(leave),['dismiss'])
  }
  await put({phase:12,fault:15,reason:'원두'});assert.deepEqual(await idle(9999),[]);assert.equal(await p.locator('#doneTimer').count(),0)
  await put({phase:10,stage:16,canAbort:true});assert.deepEqual(await idle(9999),[])
  await put({phase:8,stage:16,elapsed:5});assert.deepEqual(await idle(9999),[])
  const view=()=>p.evaluate(()=>view)
  const manage=async x=>{await put({});await p.evaluate(()=>go('manage'));await put(x||{})}
  await manage();await idle(110);assert.equal(await view(),'manage')
  await idle(117);assert(await p.locator('#idleAlert').isVisible());await p.locator('#idleAlert').tap();assert.equal(await view(),'manage')
  await idle(121);assert.equal(await view(),'home')
  for(const x of [{registering:true},{scanning:true},{update:{current:'1',state:'downloading',percent:3}}]){
   await manage(x);await idle(9999);assert.equal(await view(),'manage',JSON.stringify(x))
  }
  await manage({pending:3,first:'A'});assert.deepEqual(await idle(121),['discard']);assert.equal(await view(),'home')
  await manage();await p.evaluate(()=>{document.hasFocus=()=>false});await idle(9999);assert.equal(await view(),'manage')
  await p.evaluate(()=>{delete document.hasFocus})
  await put({phase:10,stage:-1,linkLost:true,canAcknowledge:true})
  await p.evaluate(()=>{checkStandby();go('manage')});await idle(121)
  assert.equal(await view(),'home');assert(await p.locator('.checkHome').isVisible())
  assert.deepEqual(errors,[])
  console.log('PASS notices close, faults stay, settings return home, search, update and dialogs hold')
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
