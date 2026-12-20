const {chromium}=require('playwright'),path=require('path'),{pathToFileURL}=require('url'),assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true})
 try{
 const page=await b.newPage({viewport:{width:800,height:1280},hasTouch:true})
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(3500)
 await page.goto(pathToFileURL(path.resolve('CoffeeDesk-Front-preview.html')).href)
 const tap=k=>page.locator('[data-do="'+k+'"]').first().tap()
 const check=async name=>{
  assert(await page.evaluate(()=>root.scrollWidth<=root.clientWidth+1&&[...document.images].every(i=>i.complete&&i.naturalWidth>0)),name)
 }
 await tap('roast');await tap('roast:0');await tap('drink:0');await tap('recipe:0')
 await tap('prepare');await page.getByText('머신 준비 중').waitFor();await page.locator('[data-do=start]:enabled').waitFor({timeout:7000});await tap('start')
 await page.getByText('시작 확인 중').waitFor();await page.getByText('분쇄 중').waitFor();assert(await page.locator('.dial b').isHidden())
 await page.getByText('추출 중',{exact:true}).waitFor();await page.waitForTimeout(1100);assert.equal(await page.locator('.dial b').textContent(),'00:01')
 await tap('cancel');await page.getByText('머신이 멈췄습니다.',{exact:false}).waitFor();await tap('dismiss')
 for(let [width,height] of [[800,1280],[1280,800],[720,1280],[600,960],[1024,600],[412,732],[800,480],[360,640]]){
  await page.setViewportSize({width,height})
  for(const view of ['home','roast','list','review','manage']){
   await page.evaluate(view=>{selected=6;go(view)},view);await page.waitForTimeout(60)
   await check(width+' '+view)
  }
  for(let phase of [1,6,8,10,11]){
   await page.evaluate(phase=>applyState({...s,phase,selected:6,token:s.token+1,age:0,stage:16,elapsed:12,grams:96}),phase)
   await page.waitForTimeout(60);await check(width+' phase '+phase)
  }
  await page.evaluate(()=>{applyState({...s,phase:0});go('home')})
  console.log('PASS',width,height)
 }
 assert.deepEqual(errors,[])
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
