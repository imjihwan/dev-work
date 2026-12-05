// Static/VM checks only: never opens the app or requests private project data.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync(process.argv[2]||path.join(__dirname,'../simple_ui/story.html'),'utf8');
let source=html.match(/<script>([\s\S]*)<\/script>/)[1];source=source.replace('const storyReady=init().then(()=>true,error=>{say(error.message,true);return false;});','const storyReady=Promise.resolve(true);');
const elements=new Map();
class Element{
  constructor(tag='div'){this.tagName=tag;this.children=[];this.value='';this.hidden=false;this.disabled=false;this.style={};this.innerHTML='';this.textContent='';this.parts=new Map();this.classList={toggle:()=>{}};}
  querySelector(selector){if(selector==='video')return this.children.find(child=>child.tagName==='video')||null;if(!this.parts.has(selector))this.parts.set(selector,new Element(selector));return this.parts.get(selector);}
  querySelectorAll(selector){return selector==='video'?this.children.filter(child=>child.tagName==='video'):[];}
  replaceChildren(...children){this.children=children;}
  appendChild(child){child.parentElement=this;this.children.push(child);}
  addEventListener(){}
  pause(){this.paused=true;}
}
const get=id=>{if(!elements.has(id))elements.set(id,new Element());return elements.get(id);};
const requests=[],storage=new Map();let handler=()=>({});
const context=vm.createContext({console,structuredClone,URLSearchParams,Map,Set,JSON,Number,String,Object,Array,Date,
  document:{getElementById:get,createElement:tag=>new Element(tag),querySelector:selector=>get(selector),querySelectorAll:selector=>selector==='video'?[...elements.values()].flatMap(element=>element.children.filter(child=>child.tagName==='video')):[]},
  window:{parent:{},postMessage:()=>{},addEventListener(){}},location:{origin:'http://synthetic.invalid',search:''},
  fetch:async(url,options)=>{const body=options?.body?JSON.parse(options.body):null;requests.push({url,body});return{ok:true,json:async()=>handler(url,body)};},
  localStorage:{getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value)},setTimeout:()=>0,confirm:()=>true,navigator:{clipboard:{writeText:async()=>{}}}});
vm.runInContext(source,context);
vm.runInContext("catalog={default:{model:'test-model',steps:4,sampler:'euler',scheduler:'simple',shift_video:5,shift_audio:5},models:[],loras:[]};createCards();fill(defaults());",context);
const plain=value=>JSON.parse(JSON.stringify(value));
(async()=>{
  assert.equal(context.readDefinition().clips.length,4);
  const initial=plain(context.readDefinition());assert.equal(initial.common.aspect,'auto');assert.equal(initial.boundaries.length,5);
  get('scenario2').value='Synthetic third scenario';
  context.updateSequenceSummary();
  assert(get('sequenceSummary').textContent.includes('생성 프롬프트 작성 0/4편'));
  get('continuity_notes').value='The blue block stays in the left hand.';
  const draft={f:{summary:'Third action only.',sound:'Quiet room.',music:'N/A'},shots:[['0','The subject turns.']]};
  const definition=plain(context.readDefinition());definition.clips[2].draft=draft;
  context.window.H3ProductionBridge.afterApi('/api/story/save',{id:'a'.repeat(32),revision:1,definition,photos:[],renders:[],active:null,merged:null});
  assert.equal(get('summary2').value,'Third action only.');
  assert(get('sequenceSummary').textContent.includes('생성 프롬프트 작성 1/4편'));
  assert.equal(get('scenarioPreview2').textContent,'Synthetic third scenario');
  const existingId='b'.repeat(32);
  handler=url=>url==='/api/story/projects' ? {items:[{id:existingId,title:'Server draft'}]} :
    {id:existingId,revision:7,definition:{...definition,title:'Server draft'},photos:[],renders:[],active:null,merged:null};
  storage.clear();
  vm.runInContext("project=null;fill(defaults());",context);
  await context.restoreProject();
  assert.equal(get('summary2').value,'Third action only.');
  assert.equal(get('savedProjects').value,existingId);
  assert(get('savedProjects').innerHTML.includes('Server draft'));
  context.bind();get('newProject').onclick();
  assert.equal(get('savedProjects').value,'');
  assert.equal(storage.get('h3.story.current'),'');
  const beforeNew=requests.length;
  await context.restoreProject();
  assert.deepEqual(requests.slice(beforeNew).map(request=>request.url),['/api/story/projects']);
  assert.equal(get('summary2').value,'');
  const unsavedId='d'.repeat(32),originalHandler=handler;
  vm.runInContext("newImages=['synthetic-reference'];newBgm='synthetic-audio';",context);
  get('title').value='A new synthetic project';context.markDirty();
  handler=(url,body)=>url==='/api/story/save' ?
    {id:unsavedId,revision:1,definition:body.definition,photos:[],renders:[],active:null,merged:null} : originalHandler(url,body);
  await context.window.H3ProductionBridge.prepareComposition();
  const prepared=requests.findLast(request=>request.url==='/api/story/save').body;
  assert.deepEqual(prepared.images,['synthetic-reference']);
  assert.equal(prepared.bgm,'synthetic-audio');
  assert.equal(storage.get('h3.story.current'),unsavedId);
  assert.equal(context.window.H3ProductionBridge.context().revision,1);
  handler=originalHandler;
  await context.loadProject(existingId);
  assert(!html.includes('storyHelperEngine')&&!html.includes('aiNew')&&!html.includes('/api/prompt-helper/start'));
  assert(html.includes('그록으로 전체 구성 작성'));
  let opened=0;context.window.parent.H3ProductionAssistant={openStory(){opened++;}};
  context.bind();get('openStoryGrok').onclick();assert.equal(opened,1);
  vm.runInContext("project={id:'a'.repeat(32),definition:readDefinition(),renders:Array.from({length:4},()=>({state:'empty',approved:false,stale:false})),active:null,merged:null};dirty=false;",context);
  context.updateStatus();assert.equal(get('generate0').disabled,false);assert.equal(get('generate1').disabled,true);assert.equal(get('merge').disabled,true);
  assert.equal(get('autoGenerate').disabled,true);
  vm.runInContext("project.renders[0]={state:'done',approved:false,stale:false,has_video:true};",context);context.updateStatus();assert.equal(get('generate1').disabled,true);assert.equal(get('approve0').disabled,false);
  vm.runInContext("project.renders[1]={state:'done',approved:false,stale:true,has_video:true};",context);context.updateStatus();
  assert(get('state1').textContent.includes('1편에서 ‘확인 완료 · 이 단계 확정’'));
  vm.runInContext("project.renders[0].approved=true;",context);context.updateStatus();
  assert(get('state1').textContent.includes('이 편 다시 생성'));
  assert.equal(get('generate1').disabled,false);assert.equal(get('generate2').disabled,true);
  assert.equal(get('autoGenerate').disabled,false);
  vm.runInContext("project.active={kind:'render',index:1,auto:true};",context);context.updateStatus();
  assert.equal(get('autoGenerate').disabled,true);assert.equal(get('autoStop').hidden,false);assert.match(get('autoStatus').textContent,/2번 편/);
  vm.runInContext("project.active=null;project.auto_error={index:1,message:'Synthetic failure'};",context);context.updateStatus();
  assert.equal(get('autoStop').hidden,true);assert.match(get('autoGenerate').textContent,/계속/);assert.match(get('autoStatus').textContent,/2번 편에서 중지/);
  vm.runInContext("delete project.auto_error;",context);
  context.initDefaultPlaybackMute(context.applyPlaybackMuteDefault);context.setDefaultPlaybackMuted(true,true);
  const beforePlaybackPreference=JSON.stringify(plain(context.readDefinition()));
  context.showVideo(0,'preview0');const player=get('preview0').children[0];assert(player.muted&&player.defaultMuted);
  get('defaultMuteToggle').checked=false;get('defaultMuteToggle').onchange();assert.equal(player.muted,false);
  assert.equal(JSON.stringify(plain(context.readDefinition())),beforePlaybackPreference);
  context.updateStatus();context.updateStatus();assert.equal(get('preview0').children[0],player,'Polling must not recreate a playing video');
  assert.equal(player.playsInline,true);assert(player.src.includes('/api/story/video?'));assert(!player.src.includes('filename'));
  player.duration=5;context.showVideo(0,'preview0',true);assert.equal(player.currentTime,3.75);
  vm.runInContext("project.revision=7;project.renders[0].version='handoff-version';",context);
  context.updateStatus();assert.equal(get('handoffPanel0').hidden,false);
  const note=get('handoffText0');note.value='The blue block is still moving.';
  note.oninput({target:note});
  assert.equal(get('handoffSave0').disabled,false);
  assert.equal(vm.runInContext('dirty',context),false);
  const beforeHandoff=plain(vm.runInContext('project',context));
  handler=(url,body)=>{
    assert.equal(url,'/api/story/handoff');assert.equal(body.version,'handoff-version');assert.equal(body.revision,7);
    beforeHandoff.revision++;beforeHandoff.renders[0].observed_end=body.text;
    return beforeHandoff;
  };
  await get('handoffSave0').onclick();
  assert.equal(get('handoffSave0').disabled,true);
  assert.equal(get('handoffText0').value,'The blue block is still moving.');
  vm.runInContext("project.renders.forEach(run=>Object.assign(run,{state:'done',approved:true,stale:false}));",context);context.updateStatus();assert.equal(get('merge').disabled,false);
  vm.runInContext("project.renders[2].stale=true;",context);context.updateStatus();assert.equal(get('merge').disabled,true);assert.equal(get('generate3').disabled,true);
  // Different lengths survive resizing, reloads and Grok API saves.
  get('duration2').value='8';get('duration2').onchange();
  get('clipCount').value='6';get('defaultDuration').value='2.5';context.changeStructure();
  let flexible=plain(context.readDefinition());
  assert.equal(flexible.clips.length,6);assert.equal(flexible.boundaries.length,7);
  assert.equal(flexible.clips[2].duration,8);assert.equal(flexible.clips[2].scenario,'Synthetic third scenario');
  assert.equal(flexible.common.continuity_notes,'The blue block stays in the left hand.');
  assert.equal(flexible.clips[5].duration,2.5);assert(get('sequenceSummary').textContent.includes('6편'));
  get('defaultDuration').value='7';context.changeStructure(true);
  assert(plain(context.readDefinition()).clips.every(clip=>clip.duration===7));
  get('clipCount').value='2';context.changeStructure();assert.equal(context.readDefinition().clips.length,2);
  get('clipCount').value='25';assert.throws(()=>context.changeStructure(),/2~24/);
  vm.runInContext("newImages=['synthetic-local-photo'];newBgm='synthetic-local-music';",context);
  flexible=plain(context.readDefinition());flexible.clips[1].duration=15;
  context.window.H3ProductionBridge.afterApi('/api/story/save',{id:'a'.repeat(32),revision:99,definition:flexible,photos:[],renders:[{state:'empty'},{state:'empty'}],active:null,merged:null});
  assert.equal(context.readDefinition().clips[1].duration,15);
  assert.equal(context.window.H3ProductionBridge.context().revision,99);
  assert.equal(context.window.H3ProductionBridge.context().unsaved_files,true,'Grok saves preserve selected local files');
  get('scenario0').value='Unsaved text must survive generation status';
  context.window.H3ProductionBridge.afterApi('/api/story/generate',{id:'a'.repeat(32),definition:flexible,renders:[{state:'running'},{state:'empty'}],active:{kind:'render',index:0},merged:null});
  assert.equal(get('scenario0').value,'Unsaved text must survive generation status');
  // A direct edit or Grok save may contain more than the helper's six-shot limit.
  const many={f:{summary:'Eight synthetic actions',sound:'Room',music:'N/A'},shots:Array.from({length:8},(_,i)=>[String(i*.1),'Action '+i])};
  context.fillDraft(0,many);assert.equal(context.readDraft(0).shots.length,8);
  assert.equal(context.visibleSeconds(1,1),17/24);assert.equal(context.visibleSeconds(5,0),124/24);
  assert(get('sequenceSummary').textContent.includes('프레임 기준 예상'));
  vm.runInContext("project={id:'a'.repeat(32),revision:10,definition:readDefinition(),photos:[],renders:Array.from({length:COUNT},()=>({state:'empty',approved:false,stale:false})),active:null,merged:null};dirty=false;newImages=null;newBgm=undefined;",context);
  const savedResult=(body,revision=body.revision+1)=>({id:body.id,revision,definition:body.definition,photos:[],renders:body.definition.clips.map(()=>({state:'empty',approved:false,stale:false})),active:null,merged:null});
  let resolveSave;const delayedSave=new Promise(resolve=>{resolveSave=resolve;});
  handler=url=>url==='/api/story/save'?delayedSave:{};
  const submittedBefore=requests.filter(item=>item.url==='/api/story/generate').length;
  context.markDirty();
  const action=context.action('/api/story/generate',0);
  const submittedSave=requests.findLast(item=>item.url==='/api/story/save').body;
  get('scenario0').value='Typed during save';context.markDirty();
  vm.runInContext("newImages=['newly selected synthetic photo'];",context);
  resolveSave(savedResult(submittedSave));await action;
  assert.equal(requests.filter(item=>item.url==='/api/story/generate').length,submittedBefore,'Must not generate an outdated saved draft');
  assert.equal(get('scenario0').value,'Typed during save');
  assert.equal(vm.runInContext('dirty',context),true);
  assert.equal(context.window.H3ProductionBridge.context().unsaved_files,true);
  assert(get('notice').textContent.includes('입력이 바뀌었습니다'));
  vm.runInContext('newImages=null;dirty=false;',context);
  const revisionFromGrok=savedResult({id:'a'.repeat(32),revision:11,definition:plain(context.readDefinition())},12);
  revisionFromGrok.definition.clips[0].draft.f.summary='Latest Grok motion';
  handler=url=>url.startsWith('/api/story/project')?revisionFromGrok:{...revisionFromGrok,active:{kind:'render',index:0}};
  const savedBefore=requests.filter(item=>item.url==='/api/story/save').length;
  await Promise.all([context.action('/api/story/generate',0),context.action('/api/story/generate',0)]);
  assert.equal(requests.filter(item=>item.url==='/api/story/generate').length,submittedBefore+1,'Duplicate clicks submit once');
  assert.equal(requests.findLast(item=>item.url==='/api/story/generate').body.revision,12);
  assert.equal(requests.filter(item=>item.url==='/api/story/save').length,savedBefore,'A clean editor must never re-save an older draft before rendering');
  assert.equal(get('summary0').value,'Latest Grok motion');
  vm.runInContext('project.active=null;',context);
  // A poll dispatched before a successful save may not revert its fresh status.
  let resolvePoll;const delayedPoll=new Promise(resolve=>{resolvePoll=resolve;});
  const outdated=plain(vm.runInContext('project',context));outdated.active={kind:'render',index:1};
  handler=(url,body)=>url.startsWith('/api/story/project')?delayedPoll:savedResult(body);
  const polling=context.poll();await context.saveProject();resolvePoll(outdated);await polling;
  assert.equal(vm.runInContext('project.active',context),null);
  // Clean devices follow remote structure changes; local unsaved edits remain intact.
  const remote=plain(vm.runInContext('project',context));remote.revision++;
  remote.definition.clips.push(structuredClone(remote.definition.clips[0]));remote.definition.boundaries.push('');remote.renders.push({state:'empty'});
  handler=()=>remote;await context.poll();assert.equal(context.readDefinition().clips.length,3);
  assert.equal(context.window.H3ProductionBridge.context().revision,remote.revision);
  get('scenario0').value='Keep this unsaved local change';context.markDirty();
  const newer=structuredClone(remote);newer.revision++;newer.definition.clips[0].scenario='Remote edit';handler=()=>newer;await context.poll();
  assert.equal(get('scenario0').value,'Keep this unsaved local change');
  assert.equal(context.window.H3ProductionBridge.context().revision,remote.revision);
  assert(get('notice').textContent.includes('다른 기기'));
  // A regenerated clip has a new URL and releases the old player's media.
  vm.runInContext("project.renders[0]={state:'done',approved:true,stale:false,has_video:true,version:'v1'};",context);
  context.showVideo(0,'preview0');const oldPlayer=get('preview0').children[0];
  assert(oldPlayer.src.includes('v=v1'));
  vm.runInContext("project.renders[0].version='v2';",context);context.updateStatus();
  assert.equal(oldPlayer.paused,true);assert.equal(get('preview0').children.length,0);
  context.showVideo(0,'preview0');assert(get('preview0').children[0].src.includes('v=v2'));
  const beforeForeign=JSON.stringify(plain(context.readDefinition()));
  context.window.H3ProductionBridge.afterApi('/api/story/save',{...newer,id:'b'.repeat(32)});
  assert.equal(JSON.stringify(plain(context.readDefinition())),beforeForeign);
  const ids=[...html.matchAll(/id="([a-zA-Z0-9_-]+)"/g)].map(match=>match[1]);assert.equal(new Set(ids).size,ids.length);
  assert(html.includes('각 단계')||html.includes('각 편'));assert(html.includes('이 단계 확정'));
  // A saved sampler that is no longer in the catalog list (removed because it breaks on H3) must stay visible instead of being blanked.
  const keepSource=html.match(/function keepListed\(id,value\)\{[^\n]*\}\r?\n/)[0];
  const added=[];const select={options:[{value:'euler'}],add:option=>{added.push(option.value);select.options.push(option);}};
  const keep=vm.runInNewContext(`(${keepSource.trim().replace('function keepListed','function')})`,{$:()=>select,Option:function(text,value){this.value=value;},String});
  keep('sampler','euler');assert.deepEqual(added,[]);
  keep('sampler','euler_cfg_pp');keep('sampler','euler_cfg_pp');assert.deepEqual(added,['euler_cfg_pp']);
  keep('sampler','');keep('sampler',null);assert.deepEqual(added,['euler_cfg_pp']);
  assert(html.includes("keepListed(key,definition.common[key])")&&html.includes("keepListed(key,values[key])"));
  // Choosing another model moves steps/sampler/shift to that model's recommendation (no 8-step turbo settings on a 25-step model).
  const applySource=html.match(/function applyModelRecommended\(name\)\{[\s\S]*?\n\}\r?\n/)[0];
  const fields={steps:{value:'8'},sampler:{value:'euler'},scheduler:{value:'simple'},shift_video:{value:'10'},shift_audio:{value:'3'}};
  const apply=vm.runInNewContext(`(${applySource.trim().replace('function applyModelRecommended','function')})`,
    {$:id=>fields[id],keepListed:()=>{},String,catalog:{models:[{name:'regular',effective:{steps:25,sampler:'res_multistep',scheduler:'simple',shift_video:11,shift_audio:4}},{name:'bare'}]}});
  assert.equal(apply('regular'),true);
  assert.deepEqual(Object.fromEntries(Object.entries(fields).map(([key,field])=>[key,String(field.value)])),{steps:'25',sampler:'res_multistep',scheduler:'simple',shift_video:'11',shift_audio:'4'});
  assert.equal(apply('regular'),false,'nothing to change the second time');
  assert.equal(apply('bare'),false);assert.equal(apply('missing'),false);
  assert(html.includes("applyModelRecommended($('model').value)"));
  // Speed first (opt-in): offered only when this ComfyUI has the node, and an untouched project saves the same common settings as before
  // (a new key would make the server treat the common settings as changed and mark all four clips stale).
  const speedSource=html.slice(html.indexOf('function drawSpeedOptions()'),html.indexOf('function keepListed(id,value)'));
  const speedBox={innerHTML:'',value:''},speedHint={textContent:''};
  const speedContext=vm.createContext({$:id=>({speed:speedBox,speedHint})[id],catalog:{capabilities:{speed_modes:['sparse','sparse_cache']}}});
  vm.runInContext(speedSource,speedContext);
  assert.equal(speedContext.drawSpeedOptions(),true);
  assert.equal((speedBox.innerHTML.match(/<option/g)||[]).length,2,'default + sparse attention; the step cache is not offered for four-clip projects');
  assert(speedBox.innerHTML.includes('value="sparse"')&&!speedBox.innerHTML.includes('sparse_cache'));
  speedContext.drawSpeedHint();assert.match(speedHint.textContent,/결과를 바꾸지 않는/);
  speedBox.value='sparse';speedContext.drawSpeedHint();assert.match(speedHint.textContent,/다른 영상이 나옵니다.*이미 만든 편을 다시 생성/);
  speedContext.catalog={capabilities:{speed_modes:[]}};
  assert.equal(speedContext.drawSpeedOptions(),false);assert(!speedBox.innerHTML.includes('value="sparse"'));
  speedContext.drawSpeedHint();assert.match(speedHint.textContent,/필요한 노드가 이 ComfyUI 에 없습니다/,'a saved choice the ComfyUI cannot run is explained, not silently dropped');
  speedBox.value='';speedContext.drawSpeedHint();assert.match(speedHint.textContent,/필요한 노드가 없습니다/);
  speedContext.catalog={capabilities:{speed_modes:['sparse','sparse_cache']}};speedBox.value='sparse_cache';speedContext.drawSpeedHint();
  assert.match(speedHint.textContent,/이어 만들기에서 쓸 수 없는 속도 우선 방식/,'a value this page does not offer is not described as the default');
  speedContext.catalog={};speedContext.drawSpeedOptions();speedContext.drawSpeedHint();
  assert(html.includes("'shift_video','shift_audio','speed'];")&&html.includes('<select id="speed">')&&html.includes("key==='sampler'||key==='scheduler'||key==='speed'"));
  get('speed').value='';assert(!('speed' in context.readDefinition().common),'an unchosen speed mode adds no key to the saved settings');
  get('speed').value='sparse';assert.equal(context.readDefinition().common.speed,'sparse');get('speed').value='';
  // Regenerating an earlier clip makes the server drop later approvals and the merged file: the page asks first, and only when something would be lost.
  const done={state:'done',approved:true,has_video:true},idle={state:'idle'};
  const setProject=value=>vm.runInContext(`project=${JSON.stringify(value)};`,context),warning=index=>vm.runInContext(`regenerationWarning(${index})`,context);
  setProject({id:'p',revision:1,renders:[done,done,idle,idle],merged:null});
  assert.equal(warning(1),'','nothing after clip 2 exists yet');assert.equal(warning(3),'');
  assert.equal(warning(0),'1번을 다시 만들면 2번 편을 다시 생성해야 합니다(지금 영상은 확정할 수 없게 됩니다). 계속할까요?');
  setProject({id:'p',revision:1,renders:[done,done,{state:'done',approved:false,has_video:true},done],merged:{state:'done'}});
  assert.equal(warning(0),'1번을 다시 만들면 2번·3번·4번 편을 다시 생성해야 하고 병합 영상도 다시 만들어야 합니다(지금 영상은 확정할 수 없게 됩니다). 계속할까요?');
  assert.equal(warning(3),'4번을 다시 만들면 병합 영상을 다시 만들어야 합니다. 계속할까요?');
  // 한 번 다시 만들어 이미 낡은 뒤 편은 더 잃을 것이 없으니 다시 묻지 않는다
  const stale={state:'done',approved:false,has_video:true,stale:true};
  setProject({id:'p',revision:2,renders:[done,stale,stale,stale],merged:null});assert.equal(warning(0),'','already-stale later clips are not listed again');
  setProject({id:'p',revision:1,renders:[done,done,{state:'done',approved:false,has_video:true},done],merged:{state:'done'}});
  const asked=[],before=requests.length;context.confirm=text=>{asked.push(text);return false;};
  get('generate0').onclick();await new Promise(setImmediate);
  assert.equal(asked.length,1);assert.equal(requests.length,before,'declining leaves the project untouched: nothing is sent');
  const safeProject={id:'p',revision:1,renders:[done,idle,idle,idle],merged:null};
  setProject(safeProject);asked.length=0;
  vm.runInContext("dirty=false;newImages=null;newBgm=undefined;",context);
  handler=()=>safeProject;
  assert.equal(warning(0),'');
  await get('generate0').onclick();
  assert.deepEqual(asked,[]);
  assert.equal(requests.at(-1).url,'/api/story/generate');
  context.confirm=()=>true;setProject(null);
  console.log('Story UI checks passed: four clips, scoped AI drafts/edits, stale-source rejection, approval gates, stable inline playback, regeneration warning.');
  console.log('Story UI passed: variable lengths, complete drafts, save/poll races, cross-device conflicts, media versions, approval gates and playback.');
})().catch(error=>{console.error(error);process.exitCode=1;});
