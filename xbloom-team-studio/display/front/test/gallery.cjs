const {chromium}=require('playwright'),path=require('path'),{pathToFileURL}=require('url'),fs=require('fs'),assert=require('assert')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
 const a=process.argv[2],menu=JSON.parse(fs.readFileSync(path.join(a,'menu.json')))
 const p=await b.newPage({viewport:{width:720,height:1152},deviceScaleFactor:process.argv[3]?1.625:1,hasTouch:true})
 const errors=[];p.on('pageerror',e=>errors.push(e.message))
 await p.addInitScript(()=>{window.Desk={act(){}}})
 await p.emulateMedia({reducedMotion:'reduce'})
 await p.goto(pathToFileURL(path.join(a,'index.html')).href)
 const base={menu,phase:0,token:1,selected:-1,age:0,online:true,saved:true,choices:{},recent:menu[5].n,line:'xBloom Studio 연결됨'}
 const put=async ext=>p.evaluate(x=>applyState(JSON.stringify(x)),{...base,...ext})
 const tap=k=>p.locator('[data-do="'+k+'"]').first().tap({timeout:2500})
 const snap=async name=>{
  await p.evaluate(async()=>{await document.fonts.ready;await Promise.all(Array.from(document.images,i=>i.decode()))})
  const over=await p.evaluate(()=>[root.scrollHeight-root.clientHeight,root.scrollWidth-root.clientWidth])
  assert(over.every(n=>n<=1),name+' overflow '+over)
  await p.screenshot({path:name+'.png'})
 }
 for(let [width,height,suffix] of process.argv[3]?[[492,788,'-Front'],[788,492,'-Front-wide']]:[[720,1152,''],[1152,720,'-wide'],[360,640,'-small'],[800,480,'-compact']]){
  await p.setViewportSize({width,height})
  await put({});await p.evaluate(()=>go('roast'));await snap('Roasts'+suffix)
  await tap('roast:0');await snap('Menu'+suffix)
  await tap('recipe:6');await snap('Multi'+suffix)
  await tap('back');await tap('recipe:5');await snap('Hot'+suffix)
  await tap('back');await tap('drink:1');await snap('Single'+suffix);await tap('recipe:7');await snap('Recipe'+suffix)
  await put({phase:6,token:6,selected:7,age:6});await p.locator('[data-do=start]:enabled').waitFor();await snap('Ready'+suffix)
  await put({phase:8,token:9,selected:7,elapsed:48,stage:16,grams:96});await snap('Brew'+suffix)
  await put({phase:11,token:10,selected:7});await snap('Done'+suffix)
 }
 assert.deepEqual(errors,[])
 }finally{await b.close()}
})()
