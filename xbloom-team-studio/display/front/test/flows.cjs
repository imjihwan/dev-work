const {chromium}=require('playwright'),path=require('path'),{pathToFileURL}=require('url'),fs=require('fs'),assert=require('assert')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
 const a=process.argv[2],menu=JSON.parse(fs.readFileSync(path.join(a,'menu.json')))
 const p=await b.newPage({viewport:{width:720,height:1152},hasTouch:true})
 const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(3500)
 await p.addInitScript(()=>{window.actions=[];window.Desk={act:(...args)=>actions.push(args)}})
 const put=async ext=>p.evaluate(x=>applyState(JSON.stringify(x)),{menu,phase:0,token:1,selected:-1,age:0,online:true,saved:true,choices:{},recent:menu[5].n,...ext})
 const tap=k=>p.locator('[data-do="'+k+'"]').first().tap()
 await p.goto(pathToFileURL(path.join(a,'index.html')).href)
 const items=Array.from({length:100},(_,i)=>({...menu[6],d:15+i%6,n:(i%2?'가나다라마바사 아침 커피 ':'A').repeat(100).slice(0,77)+String(i).padStart(3,'0')}))
 await put({menu:items});await tap('roast');await tap('roast:0')
 assert.equal(await p.locator('.entry').count(),100)
 await tap('dose:20');assert.equal(await p.locator('.entry').count(),16)
 await tap('dose:0');await tap('recipe:98');assert.equal(await p.locator('.prepHead h1').textContent(),items[98].n)
 await tap('back');assert(await p.evaluate(()=>root.scrollTop>root.clientHeight))
 await tap('top');assert.equal(await p.evaluate(()=>root.scrollTop),0)
 await tap('recipe:99')
 await p.evaluate(()=>{lastInput=Date.now()-40000})
 await p.waitForTimeout(600);assert.equal(await p.locator('.review').count(),1)
 await p.evaluate(()=>{lastInput=Date.now()-296000})
 await p.locator('#idleAlert').waitFor();await p.locator('#idleAlert').tap()
 assert.equal(await p.locator('.review').count(),1)
 await p.evaluate(()=>{lastInput=Date.now()-301000})
 await p.locator('.hero').waitFor()
 assert.deepEqual(await p.evaluate(()=>actions),[])
 for(const [width,height] of [[492,788],[788,492],[720,1152],[1152,720],[360,640],[800,480],[412,732],[800,1280],[1280,800],[600,960],[1024,600]]){
  await p.setViewportSize({width,height})
  await put({});await p.evaluate(()=>{roast=0;go('roast')})
  const fits=async name=>{
   assert(await p.evaluate(()=>root.scrollWidth<=innerWidth+1),name+' width '+width)
   const issue=await p.evaluate(()=>{
    const els=[...document.querySelectorAll('button:not([disabled]),.drinkTab strong,.drinkTab small,.bars span,.readout h2')].filter(el=>el.clientWidth)
    return els.filter(el=>el.scrollWidth>el.clientWidth+2||el.tagName==='BUTTON'&&el.clientHeight<44).map(el=>el.className+' '+el.clientWidth+' / '+el.scrollWidth+' '+el.clientHeight)
   })
   assert.deepEqual(issue,[],width+' '+name+' '+issue)
  }
  const front=width===492||width===788
  const target=async (key,min)=>{
   if(!front)return
   const rect=await p.locator('[data-do="'+key+'"]').first().boundingBox()
   assert(rect&&rect.height>=min&&rect.width>=min&&rect.y>=0&&rect.y+rect.height<=height+1,key+' '+JSON.stringify(rect))
  }
  const typeSize=async (selector,minimum)=>{
   if(!front)return
   const sizes=await p.locator(selector).evaluateAll(els=>els.map(el=>parseFloat(getComputedStyle(el).fontSize)))
   assert(sizes.length&&sizes.every(x=>x>=minimum),selector+' '+sizes)
  }
  const nav=width===492?64:56,primary=width===492?80:68
  await target('back',nav);await target('logo',nav);await target('recent:5',width===492?68:60)
  await fits('roast')
  assert(await p.evaluate(()=>root.scrollHeight<=root.clientHeight+1&&[...root.querySelectorAll('.choice,.recent,.allRoasts')].every(b=>b.scrollHeight<=b.clientHeight+1)),width+' roast height')
  await tap('roast:3')
  assert.equal(await p.locator('.entry').count(),menu.filter(r=>!r.ice).length)
  await tap('drink:1');assert.equal(await p.locator('.entry').count(),menu.filter(r=>r.ice).length)
  await tap('back');await tap('roast:0');await fits('menu');await typeSize('.entry h3',width===492?24:20)
  await tap('drink:1');await fits('ice');await tap('recipe:7');await fits('review');await typeSize('.stepCopy h2',width===492?28:24);await typeSize('.stepCopy p',width===492?21:18);await target('step:1',primary);await target('prepare',primary);await tap('details');await fits('details');await typeSize('.bars span',width===492?18:16)
  await tap('back');await tap('drink:0');await tap('recipe:6');await fits('multi')
  await tap('details');await typeSize('.bars span',width===492?16:14);await tap('details')
  for(let i=1;i<5;i++){await tap('step:1');await fits('step '+i)}
  await target('prepare',primary)
  await put({phase:6,token:6,selected:6})
  await target('start',primary);await target('cancel',primary)
  await p.locator('[data-do=start]:enabled').waitFor()
  await put({phase:6,token:6,selected:6,lowWater:true})
  assert.match(await p.locator('.prepHint').innerText(),/필터.*원두.*컵[\s\S]*수위/)
  assert(await p.evaluate(()=>root.querySelector('.prepHint').getBoundingClientRect().bottom<=root.querySelector('.actions').getBoundingClientRect().top+1),'checklist clipped '+width)
  await put({menu:items,phase:8,token:8,selected:99,stage:16,grams:90,elapsed:42})
  await fits('brew');await target('cancel',primary)
  assert(await p.locator('[data-do=cancel]').evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight+1),'stop offscreen '+width)
  await put({phase:11,token:11,selected:7})
  await fits('done');await typeSize('.check',width===492?21:18);await target('dismiss',primary)
 }
 await p.evaluate(()=>{lastInput=Date.now()-31000});await p.waitForFunction(()=>actions.some(a=>a[0]==='dismiss'))
 assert.deepEqual(errors,[]);console.log('PASS 100 recipes, 80 characters, filters, scroll, timeout, touch targets and stop in 11 sizes')
 }finally{await b.close()}
})()
