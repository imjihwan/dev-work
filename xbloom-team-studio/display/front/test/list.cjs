const {chromium}=require('playwright'),path=require('path'),{pathToFileURL}=require('url'),fs=require('fs'),assert=require('assert')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
 const a=process.argv[2],menu=JSON.parse(fs.readFileSync(path.join(a,'menu.json'))).map(r=>({...r,m:r.m|4}))
 const p=await b.newPage({viewport:{width:492,height:788},hasTouch:true,deviceScaleFactor:1.625})
 const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(3200)
 await p.addInitScript(()=>{window.actions=[];window.Desk={act:(...args)=>actions.push(args)}})
 const put=async ext=>p.evaluate(x=>applyState(JSON.stringify(x)),{menu,phase:0,token:1,selected:-1,age:0,online:true,saved:true,choices:{},recent:'',...ext})
 const tap=k=>p.locator('[data-do="'+k+'"]').first().tap()
 const nav=p.locator('.listGuide'),more=p.locator('.showMore')
 const wait=async()=>{await p.waitForTimeout(110)}
 const shot=async name=>{await p.evaluate(()=>document.fonts.ready);await p.screenshot({path:name+'.png'})}
 await p.emulateMedia({reducedMotion:'reduce'})
 await p.goto(pathToFileURL(path.join(a,'index.html')).href)
 await put({});await tap('roast');await tap('roast:0');await wait()
 assert(!await nav.isVisible());await tap('back');await tap('roast:2');await wait()
 assert(await nav.isVisible())
 const check=async()=>{
  const values=await p.evaluate(()=>{
   const footer=document.querySelector('footer'),rect=footer.getBoundingClientRect()
   const count=[...document.querySelectorAll('.entry')].filter(r=>r.getBoundingClientRect().bottom>rect.top+1).length
   return {count,more:document.querySelector('.showMore').innerText,atEnd:document.querySelector('.showMore').hidden,width:rect.width,overflow:footer.scrollWidth-footer.clientWidth}
  })
  assert.equal(values.atEnd,!values.count);assert(values.width>0&&values.overflow<=1)
  if(values.count)assert(values.more.includes(values.count+'개'))
  return values.count
 }
 const initial=await check();assert(initial>0)
 await shot('List-Front')
 await tap('more');await wait()
 assert((await check())<initial);await shot('List-End')
 await tap('top');await wait();assert.equal(await check(),initial)
 await tap('drink:1');await wait();assert(!await nav.isVisible())
 await tap('drink:0');await tap('dose:15');await wait()
 await tap('dose:0');await wait();assert.equal(await check(),initial)
 await p.mouse.move(238,545);await p.mouse.wheel(0,240);await p.waitForTimeout(380)
 assert((await check())<initial)
 const pos=await p.evaluate(()=>root.scrollTop)
 const box=await p.locator('.navLogo').boundingBox()
 await p.mouse.move(box.x+box.width/2,box.y+box.height/2);await p.mouse.down();await p.waitForTimeout(780)
 await shot('Logo-Hold');await p.mouse.up();assert(await nav.isVisible())
 await p.mouse.down();await p.waitForTimeout(600);await put({online:false});await p.waitForTimeout(2500);await p.mouse.up()
 assert(await p.locator('.settings').isVisible());await tap('back');await wait()
 assert(Math.abs(await p.evaluate(()=>root.scrollTop)-pos)<=1)
 await tap('top')
 for(const [width,height] of [[788,492],[360,640],[800,480],[720,1152],[492,788]]){
  await p.setViewportSize({width,height});await wait()
  if(width===788)await shot('List-Wide')
  if(await nav.isVisible()){
   let count=await check()
   for(let j=0;count&&j<8;j++){
    await tap('more');await wait()
    const remaining=await check();assert(remaining<count,width+' count '+remaining);count=remaining
   }
   assert.equal(count,0);await tap('top');await wait()
  }
 }
 const items=Array.from({length:4},(_,i)=>({...menu[0],n:'긴 레시피 이름 '.repeat(7)+i}))
 await put({menu:items});await wait();assert(await nav.isVisible());await check()
 await put({menu:items.slice(0,1)});await wait();assert(!await nav.isVisible())
 assert.deepEqual(await p.evaluate(()=>actions),[]);assert.deepEqual(errors,[])
 console.log('PASS scroll cue, tap and drag, rotation, filters, overflow, hold, return and no device commands')
 }finally{await b.close()}
})()
