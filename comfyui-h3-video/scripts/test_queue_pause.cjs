// Synthetic DOM and pause state only. Never connects to the app or reads media.
const assert=require('node:assert/strict'),P=require('../simple_ui/queue-pause.js');
class Element{constructor(){this.children=[];this.textContent='';this.disabled=false;this.style={};this.attributes={};}appendChild(node){this.children.push(node);}setAttribute(key,value){this.attributes[key]=value;}}
const host=new Element(),doc={hidden:false,getElementById:()=>host,createElement:()=>new Element(),addEventListener(){}};
let state={supported:true,paused:false,state:'running'},release=null;const requests=[];
const win={document:doc,clearTimeout(){},setTimeout(){},fetch:async(url,options)=>{requests.push(options||{});if(options?.method==='POST'){await new Promise(resolve=>release=resolve);state={supported:true,paused:JSON.parse(options.body).paused,state:'finishing'};}return {ok:true,json:async()=>state};}};
(async()=>{
 const ui=P.mount(win);await new Promise(setImmediate);assert.equal(ui.button.textContent,'작업 일시정지');
 const pending=ui.button.onclick();assert(ui.button.disabled);await ui.button.onclick();assert.equal(requests.filter(r=>r.method==='POST').length,1);
 release();await pending;assert.equal(ui.button.textContent,'작업 재개');assert(ui.status.textContent.includes('현재 작업 완료 후'));
 state={supported:true,paused:true,state:'paused'};await ui.poll();assert(ui.status.textContent.includes('일시정지됨'));
 const resume=ui.button.onclick();release();await resume;assert.deepEqual(JSON.parse(requests.at(-1).body),{paused:false});
 assert.equal(ui.button.hidden,false,'a usable pause button is shown');
 state={supported:false,state:'unsupported'};await ui.poll();assert(ui.button.disabled);assert(ui.status.textContent.includes('ComfyUI 재시작'));
 assert.equal(ui.button.hidden,true,'a button that cannot be pressed does not take a row: only the reason is shown');
 state={supported:true,paused:true,state:'finishing',story_priority:true,story_running:1,story_pending:0};await ui.poll();
 assert.equal(ui.button.textContent,'일반 작업 재개');assert(ui.status.textContent.includes('이어 만들기 실행 중'));
 state={...state,state:'paused',story_running:0,story_pending:1};await ui.poll();assert(ui.status.textContent.includes('이어 만들기 우선 대기'));
 state={...state,story_pending:0};await ui.poll();assert(ui.status.textContent.includes('이어 만들기는 실행 가능'));
 state={supported:true,paused:false,state:'running'};await ui.poll();assert.equal(ui.button.hidden,false,'it comes back when pausing becomes available');assert.equal(ui.button.textContent,'작업 일시정지');
 console.log('Queue pause UI passed: explicit state, duplicate taps, finish-current status and unsupported activation.');
})().catch(error=>{console.error(error);process.exitCode=1;});
