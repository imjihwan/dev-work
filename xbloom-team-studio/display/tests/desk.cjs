const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
 const page=await browser.newPage({viewport:{width:1260,height:1120}});
 page.setDefaultTimeout(4500);
 let errors=[];page.on('pageerror',e=>errors.push(String(e)));page.on('dialog',x=>x.accept());
 const address=pathToFileURL(path.resolve('RecipeDesk.html')).href;
 await page.goto(address);
 const name=async n=>page.fill('#name',n);
 await name('균형 잡힌 맛');await page.uncheck('#d');await page.fill('#url','https://example.org/coffee');
 await page.click('#save');assert.equal(await page.locator('.item').count(),1);
 await page.click('#clone');await name('진하게');await page.uncheck('#l');await page.check('#d');await page.click('#save');
 await page.reload();assert.equal(await page.locator('.item').count(),2);
 await page.click('.brand');await page.locator('#screen button').nth(2).click();assert.match(await page.innerText('#screen'),/진하게/);assert.doesNotMatch(await page.innerText('#screen'),/균형/);
 await page.locator('#screen button').nth(1).click();await page.click('.go');assert.match(await page.innerText('#screen'),/완료/);await page.click('.go');await page.click('.brand');
 await page.click('#plus');assert.equal(await page.locator('.step').count(),4);
 await page.locator('.step button').last().click();await page.click('#save');
 let dl=page.waitForEvent('download');await page.click('#backup');let file=await (await dl).path();
 await page.click('#remove');assert.equal(await page.locator('.item').count(),1);
 await page.setInputFiles('#restore',file);await page.waitForFunction(()=>document.querySelectorAll('.item').length===2);
 await page.screenshot({path:path.join(require('node:os').tmpdir(),'coffee-desk-test.png'),fullPage:true});
 await page.setViewportSize({width:365,height:800});
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await page.click('#clone');await name('진한 아이스');await page.selectOption('#drink','ice');await page.fill('#ice','105');
 await page.click('#save');assert.equal(await page.locator('.item').count(),3);
 await page.reload();await page.click('.brand');await page.locator('#screen button').nth(3).click();
 await page.click('.iceDrink');assert.match(await page.innerText('#screen'),/얼음 105 g/);
 await page.click('.menuOption');assert.match(await page.innerText('#screen'),/컵에 얼음 105 g 준비/);
 await page.click('.go');await page.click('.go');await page.click('.brand');await page.locator('#screen button').nth(3).click();
 await page.click('.iceDrink');assert.match(await page.innerText('#screen'),/최근/);
 await page.fill('#dose','8');await page.click('#save');assert.match(await page.innerText('#status'),/비율/);
 let sent='';
 await page.route('http://192.168.4.1/**',r=>{
 const q=r.request();if(q.url().endsWith('/menu')){
 if(q.method()==='POST'){assert.equal(q.headers()['x-panel-revision'],'abc');sent=q.postData();return r.fulfill({body:'def'})}
 return r.fulfill({body:'[]',headers:{'X-Panel-Revision':'abc','Content-Type':'application/json'}})
 }
 return r.fulfill({path:path.resolve('RecipeDesk.html')})});
 await page.goto('http://192.168.4.1/');await page.waitForFunction(()=>document.querySelector('#mode').innerText.includes('직접'));
 await name('미디엄');await page.click('#save');await page.waitForFunction(()=>document.querySelector('#status').innerText.includes('보드에 저장'));
 assert.equal(JSON.parse(sent)[0].n,'미디엄');assert.deepEqual(errors,[]);console.log('browser tests passed');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
