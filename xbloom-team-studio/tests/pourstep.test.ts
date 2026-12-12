import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parsePourstep,publicLink,readPourstep,catalogue} from '../lib/pourstep.ts';
import {recipePayload} from '../lib/xbloom.ts';
import {validateRecipeSettings} from '../lib/recipe.ts';
const link='https://pourstep.com/r/AB12xxxx';
const pour={volume:80,temperature:93,flowRate:32,pattern:2,agitateBefore:false,agitateAfter:true,pauseSec:10};
const r={title:'Sample',grindSize:56,grindRpm:120,grinderOn:true,dose:15,ratio:16,pours:[pour,{...pour,pattern:1},{...pour,pattern:0}]};
const html=(recipe:any)=>'<script type="application/ld+json">'+JSON.stringify({'@graph':[{'@type':'Recipe',author:{name:'Barista'},isBasedOn:{url:'https://example.org/source'}}]})+'</script><script type="application/json" id="recipe-json">'+JSON.stringify(recipe)+'</script>';
test('public URLs are reconstructed on a fixed origin without query or fragment',()=>{
 assert.equal(publicLink(link.replace('/r/','/en/r/')+'?key=a#b'),link);
 for(const bad of [link.replace('https','http'),link.replace('.com','.com.example.org'),link+'/scaled',link.replace('pourstep','u:p@pourstep'),'https://pourstep.com/api/test','file:///r/AB12xxxx'])assert.throws(()=>publicLink(bad));
});
test('xBloom pours preserve pattern, flow, vibration and provenance without sending provenance to vendor',()=>{
 const x=parsePourstep(html(r),link);
 assert.deepEqual(x.data.pourList.map((p:{pattern:number})=>p.pattern),[2,3,1]);
 assert.equal(x.data.pourList[0].flowRate,3.2);assert.equal(x.data.pourList[0].isEnableVibrationAfter,1);
 assert.equal(x.author,'Barista');assert.equal(x.data.pourstep.url,link);
 validateRecipeSettings(x.data);assert.equal('pourstep' in recipePayload(x.data),false);
});
test('manual conversion explicitly warns when settings differ and refuses unsupported sources',()=>{
 const x=parsePourstep(html({...r,brewer:'manual',pours:[{...pour,flowRate:60},pour,pour]}),link);
 assert.equal(x.originalPours[0][2],6);assert.ok(x.warnings.some(s=>s.includes('3.2 ml/s')));assert.equal(x.data.isSetGrinderSize,2);
 for(const o of [{brewer:'espresso'},{pours:[]},{pours:[{...pour,pattern:8}]}])assert.throws(()=>parsePourstep(html({...r,...o}),link));
 assert.throws(()=>parsePourstep('<html>',link));
});
test('catalogue links, no arbitrary redirects and bounded responses',async()=>{
 const card='<div class="rbody"><span class="badge-x hand sm"></span><a class="cover t" href="/r/AB12xxxx">One &amp; Two</a><span class="by">Tester</span>';
 assert.deepEqual(catalogue(card+card),[{url:link,author:'Tester',manual:true,title:'One & Two'}]);
 for(const status of [302,200]){
  const request=(async(url:string,opts:any)=>{assert.equal(url,link);assert.equal(opts.redirect,'manual');return new Response('x'.repeat(850001),{status,headers:{'content-type':'text/html'}})}) as typeof fetch;
  await assert.rejects(readPourstep(link,request));
 }
});
