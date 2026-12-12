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
 for(const change of [{dose:22},{isEnableBypassWater:1},{adaptedModel:2},{cupType:4},{pourList:[pour,{...pour,temperature:98}]},{pourList:[pour,{...pour,pattern:1}]},{pourList:[pour,{...pour,isEnableVibrationBefore:1}]}]){
  assert.throws(()=>fromLibrary({...recipe,data:{...data,...change}}));
 }
 assert.throws(()=>fromLibrary({...recipe,state:'conflict'}));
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
