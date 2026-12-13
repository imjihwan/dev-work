import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PanelLink} from '../lib/panel-link.ts';
import {fromLibrary,encodeMenu} from '../lib/panel-menu.ts';
import {fakePanel} from './panel-device.mjs';
const pour={volume:100,temperature:93,flowRate:3.1,pattern:3,pausing:10,isEnableVibrationBefore:2,isEnableVibrationAfter:1};
const data={adaptedModel:1,cupType:2,dose:15,grinderSize:63,rpm:120,isEnableBypassWater:2,isSetGrinderSize:1,pourList:[pour,{...pour,pattern:2,isEnableVibrationAfter:2}]};
const recipe={data,id:'a',state:'synced',name:'정인성 4664 V2',revision:3};
const x=fromLibrary(recipe);
test('strict pour mapping, JSON and array forms',()=>{
 assert.deepEqual(x.p,[[100,93,31,4,10],[100,93,31,2,10]]);
 assert.deepEqual(fromLibrary({...recipe,data:{...data,pourList:undefined,pourDataJSONStr:JSON.stringify(data.pourList)}}),x);
 assert.equal(fromLibrary({...recipe,data:{...data,pourList:[{...pour,pattern:2},{...pour,isEnableVibrationAfter:2}]}}).p[0][3],3);
 for(const change of [{dose:22},{isEnableBypassWater:1},{adaptedModel:2},{cupType:4},{pourList:[pour,{...pour,temperature:97}]},{pourList:[pour,{...pour,pattern:0}]},{pourList:[pour,{...pour,isEnableVibrationBefore:3}]}]){
  assert.throws(()=>fromLibrary({...recipe,data:{...data,...change}}));
 }
 assert.throws(()=>fromLibrary({...recipe,state:'conflict'}));
});
test('all paths and agitation pairs remain independent',()=>{
 for(const [pattern,indices] of [[1,[5,0,6,9]],[2,[2,8,3,11]],[3,[1,7,4,10]]] as const){
  for(const [flags,index] of indices.entries()){
   const one={...pour,pattern,isEnableVibrationBefore:flags&1?1:2,isEnableVibrationAfter:flags&2?1:2};
   assert.equal(fromLibrary({...recipe,data:{...data,pourList:[one]}}).p[0][3],index);
  }
 }
});
test('Studio brewer limits, grinder off, bypass, RT/BP and nine pours',()=>{
 const d={...data,cupType:3,dose:22,isSetGrinderSize:2,isEnableBypassWater:1,bypassVolume:100,bypassTemp:96,pourList:Array.from({length:9},(_,i)=>({...pour,volume:i?20:240,temperature:i?98:20,pausing:59}))};
 const x=fromLibrary({...recipe,data:d});
 assert.deepEqual([x.c,x.d,x.g,x.b,x.p.length],[3,22,0,[100,96],9]);
 for(const bad of [{cupType:2},{dose:26},{bypassVolume:101},{bypassTemp:97},{pourList:[...d.pourList,pour]}])assert.throws(()=>fromLibrary({...recipe,data:{...d,...bad}}));
 assert.throws(()=>encodeMenu([{...x,w:[5,90]}]));
});
test('display limits, uniqueness and roast masks',()=>{
 for(const change of [{n:'가'.repeat(41)},{n:'🙂'},{m:0},{ice:301},{g:81},{r:83},{p:[]}]){
  assert.throws(()=>encodeMenu([{...x,...change}]));
 }
 assert.throws(()=>encodeMenu([x,x]));
 assert.throws(()=>encodeMenu(Array.from({length:25},(_,i)=>({...x,n:''+i}))));
});
test('encrypted round trips at minimum MTU, changed revision and full menu',async()=>{
 const p=fakePanel([x]),link=new PanelLink(()=>{});
 assert.deepEqual(await link.open(p.api,'0342'),[x]);
 assert.equal(link.clockSynced,true);assert.ok(Math.abs(p.epoch-Date.now()/1000)<5);
 const items=Array.from({length:24},(_,i)=>({...x,n:'가'.repeat(38)+i,ice:100}));
 await link.save(items);assert.deepEqual(p.menu,items);
 await link.save([x]);assert.equal(p.commits,2);link.close();
});
test('bad PIN and corrupted ciphertext fail closed',async()=>{
 for(const badTag of [false,true]){
  const p=fakePanel([x]);p.badTag=badTag;
  await assert.rejects(new PanelLink(()=>{}).open(p.api,badTag?'0342':'4321'));assert.equal(p.commits,0);
 }
});
test('stale revision, mismatched readback and lost ACK never replay',async()=>{
 for(const kind of ['reject','mismatch','cut'] as const){
  const p=fakePanel([x]);p[kind]=true;let lost=false;
  const link=new PanelLink(()=>{lost=true});await link.open(p.api,'0342');
  await assert.rejects(link.save([x]));await assert.rejects(link.save([x]));
  assert.equal(p.commits,1);assert.equal(lost,kind==='cut');
 }
});

test('older panels can reject clock sync without blocking menu reads',async()=>{
 const p=fakePanel([x]);p.legacy=true;const link=new PanelLink(()=>{});
 assert.deepEqual(await link.open(p.api,'0342'),[x]);assert.equal(link.clockSynced,false);link.close();
});

test('one pick and optional tasting note round trip over BLE v4.2',async()=>{
 const menu=[{...x,pick:true,taste:'화사한 산미 / 단맛'}];
 assert.throws(()=>encodeMenu([...menu,{...menu[0],n:'B'}]));
 for(const taste of ['가'.repeat(13),'맛🙂','  '])assert.throws(()=>encodeMenu([{...x,taste}]));
 for(const curated of [false,true]){
  const p=fakePanel([x]);Object.assign(p,{curated});
  const link=new PanelLink(()=>{},()=>{});await link.open(p.api,'0342');
  assert.equal(link.curated,curated);assert.equal(link.extended,true);
  if(curated){await link.save(menu);assert.deepEqual(p.menu,menu);}
  else {await assert.rejects(link.save(menu),/4.2/);assert.equal(p.commits,0)}
  link.close();
 }
});

test('preserve earlier synced Studio OTHER pours without changing draft limits',()=>{
 const legacy={...data,cupType:3,pourList:[{...pour,temperature:96,flowRate:4}]};
 const item=fromLibrary({...recipe,data:legacy});
 assert.deepEqual(JSON.parse(encodeMenu([item]))[0].p,[[100,96,40,4,10]]);
 assert.throws(()=>fromLibrary({...recipe,state:'draft',data:legacy}));
 assert.throws(()=>fromLibrary({...recipe,data:{...legacy,cupType:2}}));
 for(const [temperature,flowRate] of [[96,3.5],[95,4],[96,4.1],[97,4]])assert.throws(()=>fromLibrary({...recipe,data:{...legacy,pourList:[{...pour,temperature,flowRate}]}}));
});
