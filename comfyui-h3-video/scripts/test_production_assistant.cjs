// Fake DOM, fake API and synthetic values only. Never opens a browser or real app.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const P=require(process.argv[2]||path.join(__dirname,'../simple_ui/production_assistant.js'));
class Node{
  constructor(tag,doc){this.tagName=tag.toUpperCase();this.ownerDocument=doc;this.children=[];this.listeners={};this.style={};this.attributes={};this.value='';this.checked=false;this.disabled=false;this.readOnly=false;this.hidden=false;this.isConnected=true;this.options=[];this.labels=[];this.type=tag==='button'?'button':'';this._text='';this.id='';this.classList={values:new Set(),toggle:(key,on)=>{if(on)this.classList.values.add(key);else this.classList.values.delete(key);},contains:key=>this.classList.values.has(key)};}
  set innerHTML(html){this._html=html;for(const match of html.matchAll(/<(\w+)\b[^>]*\bid="([^"]+)"[^>]*>/g)){const node=new Node(match[1],this.ownerDocument);node.id=match[2];node.parentElement=this;this.ownerDocument.nodes.set(node.id,node);if(match[0].includes(' hidden'))node.hidden=true;}}
  get innerHTML(){return this._html||'';}
  get textContent(){return this._text+this.children.map(child=>child.textContent).join('');}
  set textContent(value){this._text=String(value);this.children=[];}
  appendChild(node){if(node.parentElement)node.parentElement.children=node.parentElement.children.filter(child=>child!==node);this.children.push(node);node.parentElement=this;if(node.id)this.ownerDocument.nodes.set(node.id,node);return node;}
  replaceChildren(...nodes){for(const child of this.children)child.parentElement=null;this.children=[];this._text='';for(const node of nodes)this.appendChild(node);}
  setAttribute(key,value){this.attributes[key]=value;}
  getAttribute(key){return this.attributes[key]??null;}
  closest(){return this.id.startsWith('h3Production')?this:null;}
  addEventListener(type,fn){(this.listeners[type]??=[]).push(fn);}
  dispatchEvent(event){let stopped=false;const previous=event.stopImmediatePropagation;event.stopImmediatePropagation=()=>{stopped=true;previous?.();};this['on'+event.type]?.(event);for(const fn of this.listeners[event.type]||[]){if(stopped)break;fn(event);}}
  click(){if(!this.disabled){this.clicks=(this.clicks||0)+1;return this.onclick?.();}}
  querySelectorAll(){return this.ownerDocument.appControls;}
}
function app(options={}){
  const doc={nodes:new Map(),appControls:[],frames:[],createElement(tag){return new Node(tag,this);},getElementById(id){return this.nodes.get(id)||null;},querySelectorAll(selector){return selector==='iframe'?this.frames:this.appControls;},querySelector(){return null;}};
  doc.head=new Node('head',doc);doc.body=new Node('body',doc);
  function field(id,type,value,label){const node=new Node(type==='textarea'?'textarea':type==='select'?'select':'input',doc);node.id=id;node.type=type;node.value=value;node.labels=[{textContent:label||id}];doc.nodes.set(id,node);doc.appControls.push(node);return node;}
  const duration=field('duration','number','7','영상 길이'),final=field('final','textarea','summary: Synthetic block slides.','최종 프롬프트');
  const button=new Node('button',doc);button.id='go';button.textContent='대기열 추가';doc.appControls.push(button);doc.nodes.set(button.id,button);
  field('password','password','PRIVATE_SECRET');field('photos','file','PRIVATE_FILE_PATH');
  const requests=[],delays=[],progressText=[],storage=options.storage||new Map();let handler=(url,body)=>url.endsWith('/start')?{id:'fake-job'}:url.includes('/status')?{state:'done',production:{plan_id:'fake-plan',reply:'합성 답변',intent:'execute',reads:[],actions:[],auto_eligible:true}}:{ok:true};
  const shared=options.shared,origin=options.origin||'http://fake.invalid';
  const win={document:doc,innerWidth:options.width||900,matchMedia:()=>({matches:!!options.coarse}),location:{origin,href:origin+'/'},localStorage:{getItem:key=>storage.get(key)??null,setItem:(key,value)=>{if(options.storageFail)throw Error("Storage unavailable");storage.set(key,value);},removeItem:key=>storage.delete(key)},setTimeout:(fn,delay)=>{delays.push(delay);progressText.push(doc.getElementById("h3ProductionThinkingText")?.textContent);fn();return 0;},Event:class{constructor(type){this.type=type;}},fetch:async(url,options)=>{url=url.split('?revision=')[0];const body=options?.body?JSON.parse(options.body):null;if(url==='/api/production-assistant/conversation')return shared?shared.fetch(url,body,handler):{ok:false,status:404,json:async()=>({error:'Legacy synthetic server'})};requests.push({url,body});return shared?shared.fetch(url,body,handler):{ok:true,json:async()=>handler(url,body)};}};win.top=win.self=win;doc.defaultView=win;
  if(options.session){
    win.sessionStorage={getItem:key=>options.session.get(key)??null,setItem:(key,value)=>options.session.set(key,value),removeItem:key=>options.session.delete(key)};
  }
  if(options.duration)duration.value=options.duration;
  let generationReads=0;
  win.H3ProductionBridge={fingerprint:()=>JSON.stringify({duration:duration.value,final:final.value}),imageRefs:()=>['PRIVATE_PHOTO_BYTES'],bindings:()=>{const value={current_settings:{f:{duration:duration.value},images:['PRIVATE_PHOTO_BYTES']},current_prompt:final.value};Object.defineProperty(value,'current_generation',{enumerable:true,get:()=>{generationReads++;throw Error('Unused photo generation binding must not be read');}});return value;},refresh(){}};
  let bulkSource=null;const bulkObservers=[];
  if(options.bulk){
    bulkSource=new Node('button',doc);bulkSource.id='bulkEditAll';bulkSource.onclick=async()=>{};doc.nodes.set(bulkSource.id,bulkSource);doc.appControls.push(bulkSource);
    for(const id of ['queueFeedback','status']){const node=new Node('div',doc);node.id=id;node.hidden=id==='queueFeedback';doc.nodes.set(id,node);}
    win.MutationObserver=class{constructor(callback){this.callback=callback;bulkObservers.push(this);}observe(node,settings){this.node=node;this.settings=settings;}};
  }
  const edit={kind:'set',target:'main:1',before:'7',value:'5',path:'',args:'{}',label:'길이를 5초로 수정'};
  const mounted=P.mount(win);
  const $=id=>doc.getElementById(id);
  function respond(actions,extra={},savedResult){const {pendingStates=[],storyResult,...plan}=extra,states=[...pendingStates];handler=(url,body)=>url.endsWith('/start')?{id:'fake-job'}:url.includes('/status')?(states.length?states.shift():{state:'done',story_result:storyResult,production:{plan_id:'fake-plan',reply:'합성 답변 <img src=x onerror=alert(1)>',intent:'execute',reads:[],actions,auto_eligible:true,...plan}}):url.endsWith('/attach-story')?{attached:!body.unavailable}:url.endsWith('/claim')?(body.batch?{actions}:{action:actions[body.index]}):url.endsWith('/execute')?{ok:true,result:savedResult}:{ok:true};}
  return {win,doc,$,duration,final,button,bulkSource,bulkObservers,requests,storage,edit,respond,delays,progressText,mounted,getGenerationReads:()=>generationReads};
}
class SharedServer{
  constructor(){this.data={revision:0,session_id:'synthetic-session',messages:[],active:null};this.next=0;this.blocked=false;}
  reply(value,ok=true){return {ok,status:ok?200:409,json:async()=>structuredClone(value)};}
  fetch(url,body,handler){
    if(this.blocked)return this.reply({error:'Synthetic network unavailable'},false);
    if(url==='/api/production-assistant/conversation'){
      if(!body)return this.reply(this.data);
      if(body.revision!==this.data.revision)return this.reply({error:'다른 기기에서 대화가 갱신됐습니다.'},false);
      if(body.operation==='import'){
        if(this.data.revision||this.data.messages.length)return this.reply({error:'Already imported'},false);
        this.data.messages=body.messages.map(row=>({...row,id:'import-'+(++this.next)}));this.data.revision++;return this.reply(this.data);
      }
      if(body.operation==='clear'){
        if(this.data.active)return this.reply({error:'Busy'},false);
        this.data.messages=[];this.data.session_id+='-new';this.data.revision++;return this.reply(this.data);
      }
    }
    if(url.includes('/status?')&&url.includes('proposal=')){
      const query=new URL(url,'http://fake.invalid').searchParams;
      const last=this.data.messages.at(-1);
      return this.proposal?.id===query.get('id')&&last?.id===query.get('proposal')?
        this.reply(this.proposal.state):{ok:false,status:400,json:async()=>({})};
    }
    const value=handler(url,body);
    if(url.endsWith('/start')){
      if(body.chat_revision!==this.data.revision||this.data.active)return this.reply({error:'Conversation changed'},false);
      this.data.messages.push({id:'user-'+(++this.next),role:'user',provider:body.provider,text:body.message});this.data.active={id:value.id,provider:body.provider,phase:'model',round:1};this.data.revision++;
      return this.reply({...value,chat_revision:this.data.revision,chat_user_id:this.data.messages.at(-1).id});
    }
    if(url.includes('/status')&&value.state==='done'&&this.data.active){
      const row={id:'assistant-'+(++this.next),role:'assistant',text:value.production.reply};
      if(value.production.actions.length)row.plan={state:'확인 대기',steps:value.production.actions.map(action=>({label:action.label,changes:action.kind==='set'?[{before:action.before,after:action.value}]:[]}))};
      const id=this.data.active.id;
      row.provider=this.data.active?.provider;this.data.messages.push(row);this.data.active=null;this.data.revision++;
      const state={...value,chat_revision:this.data.revision,chat_message_id:row.id};
      this.proposal={id,state};
      return this.reply(state);
    }
    return this.reply(value);
  }
}
(async()=>{
  {
    // LoRA changes are applied by the page itself after review, then reported to the server.
    const vm=require('node:vm'),read=name=>fs.readFileSync(path.join(__dirname,'../simple_ui',name),'utf8');
    const box=vm.createContext({window:{},localStorage:{getItem:()=>null,setItem(){}},URL});vm.runInContext(read('lora-library.js'),box);
    const H3Lora=box.window.H3Lora,cards=[{name:'a',auto:{h3:true}},{name:'b',auto:{h3:true},guide:{modes:['FL2VA']}},{name:'c',auto:{h3:true},guide:{profile:'eros_max_v1'}}];
    const plain=value=>JSON.parse(JSON.stringify(value));
    assert.deepEqual(plain(H3Lora.change(cards,[{name:'b',strength:1},{name:'gone',strength:1}],{set:[{name:'a',strength:0.5},{name:'b',strength:0.4}],remove:['gone']},'REF2VA','')),
      [{name:'b',strength:0.4},{name:'a',strength:0.5}],'Unlisted LoRAs stay and an already selected one can be weakened');
    for(const [edit,mode] of [[{set:[{name:'b',strength:1}]},'REF2VA'],[{set:[{name:'c',strength:1}]},'REF2VA'],[{set:[{name:'none',strength:1}]},'REF2VA'],[{set:[{name:'a',strength:2.1}]},'REF2VA']])
      assert.throws(()=>H3Lora.change(cards,[],edit,mode,''));
    assert.equal(H3Lora.change(cards,[],{set:[{name:'b',strength:1}]},'I2VA','').length,1);
    assert.throws(()=>H3Lora.change(cards,Array.from({length:10},(_,i)=>({name:'x'+i,strength:1})),{set:[{name:'a',strength:1}]},'REF2VA',''),/10/);
    const args={page:'main',set:[{name:'a',strength:0.5}],remove:[]},step={kind:'api',target:'',before:'',value:'',path:'/api/ui/loras',args:JSON.stringify(args),label:'LoRA · 추가 a 0.5'};
    for(const mode of ['ok','changed','fail']){
      const page=app(),applied=[];await page.mounted.ready;
      page.win.H3ProductionBridge.applyLoras=async edit=>{if(mode==='fail')throw Error('합성 호환 오류');applied.push(edit);};
      page.respond([step],{auto_eligible:false,intent:'propose'});page.$('h3ProductionInput').value='LoRA 넣어줘';await page.$('h3ProductionSend').onclick();
      assert.equal(applied.length,0,'Nothing changes before review');
      if(mode==='changed')page.duration.value='9';
      await page.$('h3ProductionExecute').onclick();
      const calls=page.requests.filter(request=>/\/(execute|finish)$/.test(request.url||request[0]||''));
      assert(!JSON.stringify(page.requests).includes('/production-assistant/execute'),'The app API is never called for LoRA');
      if(mode==='ok'){assert.deepEqual(applied,[args]);assert.equal(calls.length,1);}
      else assert.equal(applied.length,0,mode);
    }
    for(const name of ['index.html','story.html']){const html=read(name);assert(html.includes('async applyLoras(edit)')&&html.includes('H3Lora.change(')&&html.includes('lora_profile:'),name);}
    // The dialog and the assistant share one apply path, including the turbo step adjustment.
    const script=read('index.html'),start=script.indexOf('function applyLoraItems('),body=script.slice(start,script.indexOf('$("loraAdd").onclick',start));
    const S={loras:{old:1},steps:25,manual:{steps:true}},notes=[],turbo={name:'t',auto:{turbo:true},effective:{steps:8}};
    const ui=vm.createContext({S,note:text=>notes.push(text),curModel:()=>({auto:{}}),turboLora:()=>S.loras.t!==undefined?turbo:undefined,applyModelDefaults(){S.steps=25;},drawModelCard(){},render(){},Object});
    vm.runInContext(body,ui);ui.applyLoraItems([{name:'t',strength:1}]);assert.equal(S.steps,8);assert.equal(notes.length,1);assert.deepEqual(plain(S.loras),{t:1});
    ui.applyLoraItems([]);assert.equal(S.steps,25);
  }
  const bulkApp=app({bulk:true,width:390});await bulkApp.mounted.ready;
  const bulkButton=bulkApp.$('h3ProductionApplyAll');assert(!bulkButton.hidden);assert(!bulkButton.disabled);
  let releaseBulk,calls=0;const bulkWait=new Promise(resolve=>releaseBulk=resolve);
  bulkApp.bulkSource.onclick=async()=>{calls++;bulkApp.bulkSource.disabled=true;await bulkWait;bulkApp.$('queueFeedback').hidden=false;bulkApp.$('queueFeedback').textContent='600개 적용 완료 · 인물 보호 2건 미적용';bulkApp.bulkSource.disabled=false;};
  bulkApp.$('h3ProductionInput').value='보내지 않은 합성 초안';
  const requestsBefore=bulkApp.requests.length,bulkAction=bulkButton.click();
  assert(bulkButton.disabled);assert(bulkApp.$('h3ProductionBulkStatus').textContent.includes('적용 중'));
  await bulkButton.click();assert.equal(calls,1,'Repeated taps cannot submit another bulk edit');
  releaseBulk();await bulkAction;
  assert.equal(bulkApp.requests.length,requestsBefore,'The shortcut must not ask Grok to run the edit');
  assert.equal(bulkApp.$('h3ProductionBulkStatus').textContent,bulkApp.$('queueFeedback').textContent);
  assert.equal(bulkApp.$('h3ProductionInput').value,'보내지 않은 합성 초안');assert.equal(bulkApp.getGenerationReads(),0);assert(!bulkButton.disabled);
  bulkApp.bulkSource.disabled=true;bulkApp.bulkObservers[0].callback();assert(bulkButton.disabled);assert.equal(bulkApp.bulkObservers[0].node,bulkApp.bulkSource);
  bulkApp.bulkSource.disabled=false;bulkApp.bulkObservers[0].callback();assert(!bulkButton.disabled);
  bulkApp.bulkSource.onclick=async()=>{bulkApp.$('status').textContent='현재 최종 프롬프트를 먼저 작성해 주세요.';};await bulkButton.click();
  assert.equal(bulkApp.$('h3ProductionBulkStatus').textContent,'현재 최종 프롬프트를 먼저 작성해 주세요.','Validation failure must not repeat a stale success summary');
  bulkApp.bulkSource.onclick=async()=>{throw Error('Synthetic apply failure');};await bulkButton.click();assert(bulkApp.$('h3ProductionBulkStatus').textContent.includes('Synthetic apply failure'));assert(!bulkButton.disabled);
  assert(app().$('h3ProductionApplyAll').hidden,'Standalone pages without the current editor hide the shortcut');
  assert.equal(P.replaceOne('  Before.\nKeep this.  ','Before','After'),'  After.\nKeep this.  ');
  assert.throws(()=>P.replaceOne('same same','same','other'));assert.throws(()=>P.replaceOne('not empty','','other'));
  for(const name of ['index.html','story.html','gallery.html']){
    const html=fs.readFileSync(path.join(__dirname,'../simple_ui',name),'utf8');
    const loader=html.match(/<script src="\/production-assistant.js" defer>([\s\S]*?)<\/script>/);
    assert(loader&&loader[1].trim()==='', 'External loader must not swallow inline app bindings');
    const inline=html.match(/<script>([\s\S]*)<\/script>/)[1];assert(inline.includes('window.H3ProductionBridge='),'Native app bindings must run in the inline app context');
  }
  let a=app(),snapshot=P.collect(a.win,{map:new WeakMap(),next:0});
  assert(snapshot.controls.some(item=>item.id==='final'),'Final prompt remains available even inside collapsed UI');
  assert(!JSON.stringify(snapshot.controls).includes('PRIVATE'),'Passwords, photo bytes and file-picker names never go into model context');
  assert.equal(snapshot.controls.find(item=>item.type==='file').value,'');
  // Hidden duplicate action editors must never be targets: render copies the
  // active editor over them. Only the canonical active input is exposed.
  const editor=app(),mode=new Node('select',editor.doc),joined=new Node('textarea',editor.doc),shots=new Node('div',editor.doc),shot=new Node('div',editor.doc),shotText=new Node('textarea',editor.doc),shotTime=new Node('input',editor.doc);
  mode.id='actionMode';mode.value='single';joined.id='actionText';joined.value='Current joined action.';shots.id='shots';shots.appendChild(shot);shot.appendChild(shotTime);shot.appendChild(shotText);shotText.value='Shadow action.';shotTime.type='number';
  for(const node of [shotText,shotTime])node.closest=selector=>selector==='#shots'?shots:selector==='.shot'?shot:null;
  editor.doc.nodes.set('actionMode',mode);editor.doc.nodes.set('actionText',joined);const oldSummary=new Node('textarea',editor.doc);oldSummary.id='summary';editor.doc.appControls.push(mode,joined,shotText,shotTime,oldSummary);
  let editorSnapshot=P.collect(editor.win,{map:new WeakMap(),next:0});
  assert(editorSnapshot.controls.some(item=>item.id==='actionText'));assert(!editorSnapshot.controls.some(item=>item.id==='summary'));assert(!editorSnapshot.controls.some(item=>item.id.startsWith('shot-')));assert.equal(editorSnapshot.contexts[0].action_mode,'single');
  mode.value='timeline';editorSnapshot=P.collect(editor.win,{map:new WeakMap(),next:0});
  assert(!editorSnapshot.controls.some(item=>item.id==='actionText'));assert(editorSnapshot.controls.some(item=>item.id==='summary'));assert(editorSnapshot.controls.some(item=>item.id==='shot-1-action'&&item.label.includes('동작')));assert(editorSnapshot.controls.some(item=>item.id==='shot-1-time'));
  let hiddenPage=app();hiddenPage.duration.hidden=true;
  let hiddenSnapshot=P.collect(hiddenPage.win,{map:new WeakMap(),next:0});
  let hiddenRecord=[...hiddenSnapshot.nodes.values()].find(record=>record.entry.id==='duration');
  let hiddenAction={...hiddenPage.edit,target:hiddenRecord.entry.ref};
  assert(hiddenRecord.entry.hidden);P.preflight([hiddenAction],hiddenSnapshot,[]);P.setControl(hiddenRecord,hiddenAction);
  assert.equal(hiddenPage.duration.value,'5');assert(hiddenPage.duration.hidden,'A writable background field need not be forcibly unhidden');

  const mobile=app({width:390});const main=new Node('div',mobile.doc);main.id='singleApp';main.hidden=true;main.classList.toggle('view-hist',true);
  const makeColumn=new Node('div',mobile.doc);makeColumn.classList.toggle('make-col',true);main.appendChild(makeColumn);makeColumn.appendChild(mobile.button);
  const mainTab=new Node('button',mobile.doc);mainTab.onclick=()=>{main.hidden=false;};mobile.doc.nodes.set('singleTab',mainTab);
  const makeTab=new Node('button',mobile.doc);makeTab.onclick=()=>main.classList.toggle('view-hist',false);
  mobile.doc.querySelector=selector=>selector.includes('[data-view="make"]')?makeTab:null;
  mobile.win.getComputedStyle=node=>({display:node.classList?.contains('make-col')&&main.classList.contains('view-hist')?'none':'block'});
  const mobileSnapshot=P.collect(mobile.win,{map:new WeakMap(),next:0}),mobileRecord=[...mobileSnapshot.nodes.values()].find(record=>record.entry.id==='go');
  assert(mobileRecord.entry.hidden&&mobileRecord.entry.revealable);P.preflight([{...mobile.edit,kind:'click',target:mobileRecord.entry.ref}],mobileSnapshot,[]);P.clickControl(mobileRecord);
  assert(!main.hidden);assert(!main.classList.contains('view-hist'));assert.equal(mobile.button.clicks,1);

  const host=app(),embedded=app();embedded.win.top=host.win;
  const frame={id:'storyFrame',hidden:true,contentWindow:embedded.win,contentDocument:embedded.doc};host.doc.frames.push(frame);
  const storyTab=new Node('button',host.doc);storyTab.onclick=()=>{frame.hidden=false;};host.doc.nodes.set('storyTab',storyTab);
  const crossSnapshot=P.collect(host.win,{map:new WeakMap(),next:0}),crossRecord=[...crossSnapshot.nodes.values()].find(record=>record.entry.page==='story'&&record.entry.id==='go');
  assert(crossRecord,'Already-loaded inactive tabs stay addressable');P.clickControl(crossRecord);assert(!frame.hidden);assert.equal(embedded.button.clicks,1);
  const background=app(),storyEditor=app(),storyFrame=new Node('iframe',background.doc);
  storyFrame.id='storyFrame';storyFrame.hidden=true;
  background.doc.nodes.set(storyFrame.id,storyFrame);background.doc.frames.push(storyFrame);
  let finishStoryLoad,connects=0;
  storyEditor.win.H3ProductionBridge.context=()=>({mode:'story',active_tab:false,project_id:'synthetic-project',revision:4});
  storyEditor.win.H3ProductionBridge.ready=new Promise(resolve=>{finishStoryLoad=resolve;});
  storyFrame.removeEventListener=(name,fn)=>{storyFrame.listeners[name]=(storyFrame.listeners[name]||[]).filter(item=>item!==fn);};
  Object.defineProperty(storyFrame,'src',{set(value){
    connects++;storyFrame.setAttribute('src',value);
    storyFrame.contentWindow=storyEditor.win;storyFrame.contentDocument=storyEditor.doc;
    storyFrame.dispatchEvent({type:'load'});
  }});
  const originalTimeout=background.win.setTimeout;
  background.win.setTimeout=(fn,delay)=>delay===12000?1:originalTimeout(fn,delay);
  background.win.clearTimeout=()=>{};
  background.$('h3ProductionInput').value='긴 영상 시나리오를 총 30초로 구성해줘';
  const backgroundRequest=background.$('h3ProductionSend').click();
  await new Promise(setImmediate);
  assert.equal(connects,1);assert.equal(background.requests.length,0,'Wait for the hidden project to load');
  finishStoryLoad(true);await backgroundRequest;
  assert(storyFrame.hidden,'Connecting the story editor must not switch tabs');
  const storyTarget=background.requests.find(item=>item.url.endsWith('/start')).body.contexts.find(item=>item.page==='story');
  assert.equal(storyTarget.requested_story,true);assert.equal(storyTarget.project_id,'synthetic-project');
  background.$('h3ProductionInput').value='그대로 반영해줘';await background.$('h3ProductionSend').click();
  assert(background.requests.findLast(item=>item.url.endsWith('/start')).body.contexts.some(item=>item.requested_story));
  background.$('h3ProductionInput').value='일반 영상 길이를 5초로 바꿔줘';await background.$('h3ProductionSend').click();
  assert(!background.requests.findLast(item=>item.url.endsWith('/start')).body.contexts.some(item=>item.page==='story'));
  assert.equal(connects,1);
  let prepared=0;
  storyEditor.win.H3ProductionBridge.prepareComposition=async()=>{prepared++;};
  background.$('h3ProductionInput').value='30초. 책상을 지나 블록을 내려놓는다.';
  background.win.H3ProductionAssistant.openStory();
  assert.equal(background.$('h3ProductionInput').value,'30초. 책상을 지나 블록을 내려놓는다.');
  await background.$('h3ProductionSend').click();
  const dedicated=background.requests.findLast(item=>item.url.endsWith('/start')).body;
  assert.equal(prepared,1);
  assert(dedicated.contexts.some(item=>item.compose_story===true));
  assert(dedicated.controls.every(item=>item.page==='story'));
  background.win.H3ProductionAssistant.openStory();
  background.$('h3ProductionInput').value='전체 구성은 검토만 해줘. 저장하지 마.';
  await background.$('h3ProductionSend').click();
  assert.equal(prepared,1);
  assert(!background.requests.findLast(item=>item.url.endsWith('/start')).body.contexts.some(item=>item.compose_story===true));
  const baseline={common:{model:'fixture-model'},clips:[{scenario:'초안'}]};
  const storySave={kind:'api',target:'',before:'',value:'',path:'/api/story/save',label:'긴 영상 저장',
    args:JSON.stringify({id:'synthetic-project',revision:4,definition:'$current_story',composition:{clips:[{scenario:'새 초안'}]}})};
  const savedStory={id:'synthetic-project',revision:5,definition:{...baseline,clips:[{scenario:'새 초안'}]}};
  storyEditor.win.H3ProductionBridge.bindings=()=>({current_story:baseline});
  let editorResult;
  storyEditor.win.H3ProductionBridge.afterApi=(path,result)=>{editorResult={path,result};};
  const beforeLateRequest=background.requests.filter(item=>item.url.endsWith('/start')).length;
  background.respond([storySave],{pendingStates:[{state:'generating',phase:'connect_story',round:1}]},savedStory);
  background.$('h3ProductionInput').value='아까 얘기한 내용으로 해줘';await background.$('h3ProductionSend').click();
  const lateStart=background.requests.findLast(item=>item.url.endsWith('/start')).body;
  assert(lateStart.story_connector&&!lateStart.contexts.some(item=>item.page==='story'));
  const attached=background.requests.findLast(item=>item.url.endsWith('/attach-story')).body;
  assert.equal(attached.id,'fake-job');assert.equal(attached.contexts[0].project_id,'synthetic-project');
  assert(attached.controls.every(item=>item.page==='story'));
  assert.equal(background.requests.filter(item=>item.url.endsWith('/start')).length,beforeLateRequest+1);
  assert(!background.requests.some(item=>item.url.endsWith('/execute')));
  await background.$('h3ProductionExecute').click();
  const sentSave=background.requests.findLast(item=>item.url.endsWith('/execute')).body;
  assert.deepEqual(sentSave.args.definition,baseline);
  assert.equal(sentSave.args.revision,4);
  assert.deepEqual(editorResult,{path:'/api/story/save',result:savedStory});
  assert(storyFrame.hidden,'Applying a saved story from chat must not switch tabs');
  const serverSaved={...savedStory,id:'8'.repeat(32)};
  storyEditor.win.H3ProductionBridge.storyDefinition=()=>baseline;
  let openedProject;
  storyEditor.win.H3ProductionBridge.openProject=async id=>{openedProject=id;return true;};
  let shownStory=false;
  const openStoryTab=new Node('button',background.doc);openStoryTab.onclick=()=>{shownStory=true;};background.doc.nodes.set('storyTab',openStoryTab);
  const executesBefore=background.requests.filter(item=>item.url.endsWith('/execute')).length;
  background.respond([],{storyResult:serverSaved,pendingStates:[{state:'generating',phase:'connect_story',round:1}]});
  background.$('h3ProductionInput').value='아까 얘기한 내용으로 해줘';await background.$('h3ProductionSend').click();
  assert.deepEqual(background.requests.findLast(item=>item.url.endsWith('/attach-story')).body.story_definition,baseline);
  assert.equal(background.requests.filter(item=>item.url.endsWith('/execute')).length,executesBefore);
  assert.deepEqual(editorResult,{path:'/api/story/save',result:serverSaved});
  assert(background.$('h3ProductionExecute').hidden);
  const savedButton=background.$('h3ProductionLog').children.flatMap(row=>row.children).find(node=>node.textContent==='저장된 긴 영상 프로젝트 열기');
  await savedButton.click();assert.equal(openedProject,serverSaved.id);assert(shownStory);
  const slider=new Node('input',a.doc);slider.type='range';slider.value='0.5';slider.title='강도';slider.setAttribute('min','0');slider.setAttribute('max','2');slider.setAttribute('step','0.05');slider.closest=selector=>selector.includes('[data-l]')?{getAttribute:key=>key==='data-l'?'SyntheticLoRA.safetensors':null}:null;a.doc.appControls.push(slider);
  const lora=P.collect(a.win,{map:new WeakMap(),next:0}).controls.find(item=>item.item_id==='SyntheticLoRA.safetensors');assert(lora&&lora.type==='number');assert.equal(lora.step,'0.05');assert.equal(lora.max,'2');

  assert.throws(()=>P.bindArgs('$current_missing',{}));
  a.respond([a.edit]);a.$('h3ProductionInput').value='길이만 5초로 바꿔줘';await a.$('h3ProductionSend').click();
  assert.equal(a.duration.value,'7','Review mode does not change the page');assert(!a.$('h3ProductionExecute').hidden);assert(!a.requests.some(item=>item.url.endsWith('/claim')));
  assert(!JSON.stringify(a.requests.find(item=>item.url.endsWith('/start')).body).includes('PRIVATE'));
  await a.$('h3ProductionExecute').click();assert.equal(a.duration.value,'5');
  await a.$('h3ProductionExecute').click();assert.equal(a.requests.filter(item=>item.url.endsWith('/claim')).length,1,'A plan cannot replay');
  assert(a.$('h3ProductionLog').children.some(item=>item.textContent.includes('<img')));assert(!a.$('h3ProductionLog').innerHTML.includes('<img'),'Provider text is literal, not HTML');
  a=app();a.respond([a.edit]);a.$('h3ProductionInput').value='길이를 5초로 바꿔줘';await a.$('h3ProductionSend').click();a.duration.value='6';await a.$('h3ProductionExecute').click();
  assert.equal(a.duration.value,'6');assert(!a.requests.some(item=>item.url.endsWith('/claim')),'Stale input blocks execution before claiming');
  const promptPage=app();
  const newInput=(id,value)=>{const node=new Node('textarea',promptPage.doc);node.id=id;node.value=value;promptPage.doc.appControls.push(node);promptPage.doc.nodes.set(id,node);return node;};
  const summary=newInput('summary','A block slides slowly.'), style=newInput('style','Flat lighting.');
  let finalMode='automatic',flushes=0;
  promptPage.win.H3ProductionBridge.context=()=>({final_mode:finalMode});
  promptPage.win.H3ProductionBridge.flushPromptEdits=()=>{flushes++;};
  const promptControls=P.collect(promptPage.win,{map:new WeakMap(),next:0}).controls;
  const edit=(field,before,value)=>({...promptPage.edit,target:promptControls.find(control=>control.id===field).ref,before,value});
  const edits=[edit('summary','slowly','quickly'),edit('style','Flat','Soft'),edit('summary','quickly','smoothly')];
  promptPage.respond(edits);promptPage.$('h3ProductionInput').value='동작과 조명을 수정해줘';await promptPage.$('h3ProductionSend').click();
  await promptPage.$('h3ProductionExecute').click();
  assert.equal(summary.value,'A block slides smoothly.');assert.equal(style.value,'Soft lighting.');assert.equal(flushes,1);
  assert.deepEqual(promptPage.requests.filter(item=>item.url.endsWith('/claim')||item.url.endsWith('/finish')).map(({url,body})=>[url.split('/').at(-1),body.batch]),[['claim',true],['finish',true]]);
  promptPage.respond([edit('summary','smoothly','slowly')]);promptPage.$('h3ProductionInput').value='동작을 느리게 수정해줘';await promptPage.$('h3ProductionSend').click();
  finalMode='manual';promptPage.final.value='A different custom final prompt.';
  await promptPage.$('h3ProductionExecute').click();
  assert.equal(summary.value,'A block slides smoothly.');assert.equal(flushes,1);
  assert.equal(promptPage.requests.filter(item=>item.url.endsWith('/claim')).length,1,'A new manual prompt blocks the older source change');
  a=app();a.respond([a.edit]);a.$('h3ProductionAuto').checked=true;a.$('h3ProductionInput').value='길이를 5초로 바꿔줘';await a.$('h3ProductionSend').click();assert.equal(a.duration.value,'5');
  a=app();a.respond([a.edit],{auto_eligible:false,intent:'propose'});a.$('h3ProductionAuto').checked=true;a.$('h3ProductionInput').value='어떻게 바꾸면 좋을까?';await a.$('h3ProductionSend').click();assert.equal(a.duration.value,'7','Advice never auto-executes');
  a=app();const save={...a.edit,kind:'api',target:'',before:'',value:'',path:'/api/settings/save',args:'{"name":"Synthetic","data":"$current_settings"}',label:'현재 설정 묶음 저장'};a.respond([save]);a.$('h3ProductionInput').value='설정 묶음을 저장해줘';await a.$('h3ProductionSend').click();await a.$('h3ProductionExecute').click();
  const executed=a.requests.find(item=>item.url.endsWith('/execute'));assert.equal(executed.body.args.data.images[0],'PRIVATE_PHOTO_BYTES','Media remains local to the existing save API');assert.equal(a.getGenerationReads(),0,'Unused generation binding stays lazy');
  assert(!JSON.stringify(a.requests.find(item=>item.url.endsWith('/start')).body).includes('PRIVATE_PHOTO_BYTES'));
  a=app();a.respond([a.edit]);a.$('h3ProductionInput').value='길이를 바꿔줘';await a.$('h3ProductionSend').click();a.respond([],{intent:'explain'});a.$('h3ProductionInput').value='이 수정안을 더 보완해줘';await a.$('h3ProductionSend').click();assert(a.requests.filter(item=>item.url.endsWith('/start')).at(-1).body.proposal.actions.length===1,'Follow-up carries the latest unapplied proposal');
  await a.$('h3ProductionNew').click();assert.equal(a.duration.value,'7');assert(a.$('h3ProductionPlan').hidden);
  // New prompt bindings are resolved after each preceding input edit, and again
  // on the next request. No first-request prompt is cached for whole-queue apply.
  const bulkPage=app();bulkPage.$('h3ProductionAuto').checked=true;
  for(const revised of ['First revised scene.','Second revised scene.','Third revised scene.']){
    const promptRef=P.collect(bulkPage.win,{map:new WeakMap(),next:0}).controls.find(item=>item.id==='final').ref;
    const edits=[{...bulkPage.edit,target:promptRef,before:bulkPage.final.value,value:revised},{...bulkPage.edit,kind:'api',target:'',before:'',value:'',path:'/api/production-assistant/patch-queue',args:JSON.stringify({all_pending:true,prompt:'$current_prompt'})}];
    bulkPage.respond(edits);bulkPage.$('h3ProductionInput').value='수정하고 전체 반영';await bulkPage.$('h3ProductionSend').click();
    const applied=bulkPage.requests.filter(item=>item.url.endsWith('/execute')).at(-1);
    assert.equal(bulkPage.final.value,revised);assert.deepEqual(applied.body.args,{all_pending:true,prompt:revised});
  }
  a=app();a.respond([{...a.edit,kind:'click',target:'main:3',before:'',value:'',label:'대기열 추가'}]);a.$('h3ProductionInput').value='대기열에 추가해줘';await a.$('h3ProductionSend').click();await a.$('h3ProductionExecute').click();assert.equal(a.button.clicks,1);
  a=app({width:1440});assert(!a.$('h3ProductionPanel').hidden,'Desktop opens as an embedded chat sidebar');assert(a.doc.body.classList.contains('h3pa-open'));
  a.$('h3ProductionClose').click();assert(a.$('h3ProductionPanel').hidden);assert(!a.doc.body.classList.contains('h3pa-open'));assert(!a.$('h3ProductionToggle').hidden);
  const preference=a.storage;a=app({width:1440,storage:preference});assert(a.$('h3ProductionPanel').hidden,'Fold preference survives a new page');a.$('h3ProductionToggle').click();assert(!a.$('h3ProductionPanel').hidden);
  a.$('h3ProductionExpand').click();assert(a.doc.body.classList.contains('h3pa-full'));assert.equal(a.$('h3ProductionExpand').getAttribute('aria-pressed'),'true');a.$('h3ProductionExpand').click();assert(!a.doc.body.classList.contains('h3pa-full'));
  a=app({width:390,coarse:true});assert(a.$('h3ProductionPanel').hidden,'Mobile starts with the compact launcher');a.$('h3ProductionToggle').click();assert(!a.$('h3ProductionPanel').hidden);assert(a.$('h3ProductionKeyHint').textContent.includes('보내기 버튼'));
  a.$('h3ProductionExample1').click();assert(a.$('h3ProductionInput').value.includes('설명'));assert.equal(a.requests.length,0,'Example chips only fill the composer');
  a=app({width:1440});a.respond([a.edit]);a.$('h3ProductionInput').value='길이를 바꿔줘';await a.$('h3ProductionSend').click();
  const messages=a.$('h3ProductionLog').children.filter(node=>node.getAttribute('data-role'));assert.equal(messages[0].getAttribute('data-role'),'user');assert.equal(messages[1].getAttribute('data-role'),'assistant');assert.equal(a.$('h3ProductionPlan').parentElement,messages[1],'Active proposal is attached to its assistant reply');assert(a.$('h3ProductionPlanSteps').textContent.includes('기존: 7'));assert(a.$('h3ProductionPlanSteps').textContent.includes('변경: 5'));
  await a.$('h3ProductionExecute').click();assert.equal(a.$('h3ProductionPlanState').textContent,'앱에 전달됨');
  a.respond([],{intent:'explain'});a.$('h3ProductionInput').value='현재 상황 설명해줘';await a.$('h3ProductionSend').click();assert(messages[1].children.some(node=>node.className==='h3pa-plan'&&node.textContent.includes('앱에 전달됨')),'Previous proposals retain a read-only execution receipt');
  a=app({width:1440});a.respond([],{intent:'explain'});let prevented=0;const key={type:'keydown',key:'Enter',preventDefault:()=>prevented++};a.$('h3ProductionInput').value='합성 질문';a.$('h3ProductionInput').dispatchEvent({...key,isComposing:true});a.$('h3ProductionInput').dispatchEvent({...key,shiftKey:true});assert.equal(a.requests.length,0,'IME composition and Shift+Enter never submit');
  a.$('h3ProductionInput').dispatchEvent(key);await new Promise(resolve=>setImmediate(resolve));assert(a.requests.some(item=>item.url.endsWith('/start')));assert.equal(prevented,1);
  a=app({width:390,coarse:true});a.$('h3ProductionInput').value='합성 질문';a.$('h3ProductionInput').dispatchEvent(key);assert.equal(a.requests.length,0,'Mobile Enter keeps multiline drafting');
  a=app({width:1440});let unintendedDirty=0;a.$('h3ProductionInput').addEventListener('input',()=>unintendedDirty++);a.$('h3ProductionAuto').addEventListener('input',()=>unintendedDirty++);a.$('h3ProductionInput').value='텍스트';a.$('h3ProductionInput').dispatchEvent({type:'input'});a.$('h3ProductionAuto').dispatchEvent({type:'input'});assert.equal(unintendedDirty,0,'Chat input must not dirty the host editor or story project');
  a=app({width:1440});a.respond([],{intent:'explain'});a.$('h3ProductionInput').value='합성 질문';const waiting=a.$('h3ProductionSend').click();const chat=a.$('h3ProductionLog');chat.scrollHeight=2000;chat.clientHeight=300;chat.scrollTop=200;chat.dispatchEvent({type:'scroll'});await waiting;assert.equal(chat.scrollTop,200,'New replies preserve an older reading position');assert(!a.$('h3ProductionLatest').hidden);a.$('h3ProductionLatest').click();assert.equal(chat.scrollTop,2000);assert(a.$('h3ProductionLatest').hidden);
  a=app();assert.equal(a.$('h3ProductionEffort').value,'medium','Balanced is the default');a.respond([]);a.$('h3ProductionInput').value='합성 질문';await a.$('h3ProductionSend').click();assert.equal(a.requests.find(item=>item.url.endsWith('/start')).body.effort,'medium');
  const legacy=app({storage:new Map([['h3simple.productionAssistant.effort.v1','high']])});assert.equal(legacy.$('h3ProductionEffort').value,'medium','Old precision preference migrates once to the new balanced default');
  a.$('h3ProductionEffort').value='xhigh';a.$('h3ProductionEffort').onchange({stopImmediatePropagation(){}});a=app({storage:a.storage});assert.equal(a.$('h3ProductionEffort').value,'xhigh');a.respond([],{pendingStates:[{state:'generating',phase:'read',round:2}]});a.$('h3ProductionInput').value='다음 합성 질문';await a.$('h3ProductionSend').click();assert.equal(a.requests.find(item=>item.url.endsWith('/start')).body.effort,'xhigh');assert(a.delays.includes(600));assert(a.progressText.some(text=>text.includes('필요한 정보 조회')&&text.includes('2차 응답')));assert.equal(a.duration.value,'7');
  a=app();a.respond([],{pendingStates:[{state:'generating',phase:'model',round:1,cli_limit_s:600,cli_elapsed_s:181}]});a.$('h3ProductionInput').value='합성 긴 대기';await a.$('h3ProductionSend').click();assert(a.progressText.some(text=>text.includes('제한 600초')),'The UI shows the actual per-call timeout budget');
  const chatKey='h3simple.productionAssistant.chat.v1';
  a=app();a.respond([a.edit]);a.$('h3ProductionInput').value='합성 길이 요청';await a.$('h3ProductionSend').click();
  a.$('h3ProductionInput').value='아직 보내지 않은 합성 초안';a.$('h3ProductionInput').dispatchEvent({type:'input'});
  const savedChat=JSON.parse(a.storage.get(chatKey));assert.equal(savedChat.messages.length,2);assert.equal(savedChat.draft,'아직 보내지 않은 합성 초안');
  assert(!JSON.stringify(savedChat).includes('PRIVATE'),'Local transcript never includes snapshots, photo bindings or passwords');assert(!JSON.stringify(savedChat).includes('fake-plan'),'Executable plan IDs must not be persisted');assert(!JSON.stringify(savedChat).includes('main:1'),'Live DOM targets must not be persisted');
  const restored=app({storage:a.storage});assert.equal(restored.requests.length,0,'Restoring chat makes no API calls');assert.equal(restored.$('h3ProductionInput').value,savedChat.draft);assert(restored.$('h3ProductionLog').textContent.includes('합성 길이 요청'));assert(restored.$('h3ProductionLog').textContent.includes('기존: 7'));assert(restored.$('h3ProductionLog').textContent.includes('읽기 전용'));assert(restored.$('h3ProductionExecute').hidden);assert(!restored.$('h3ProductionLog').innerHTML.includes('<img'));
  await restored.$('h3ProductionExecute').click();assert.equal(restored.requests.length,0,'Restored proposals cannot replay even by invoking their handler');
  restored.respond([],{intent:'explain'});restored.$('h3ProductionInput').value='이어서 설명해줘';await restored.$('h3ProductionSend').click();const resumed=restored.requests.find(item=>item.url.endsWith('/start')).body;assert(resumed.conversation.some(item=>item.text==='합성 길이 요청'));assert(resumed.conversation.some(item=>item.text.includes('길이를 5초로 수정')));assert(!resumed.proposal,'Only a fresh plan can become executable');
  await restored.$('h3ProductionNew').click();assert(!restored.storage.has(chatKey),'New chat removes persisted conversation and draft');assert.equal(restored.$('h3ProductionInput').value,'');assert.equal(restored.duration.value,'7');const empty=app({storage:restored.storage});assert(empty.$('h3ProductionWelcome').hidden===false);assert.equal(empty.requests.length,0);
  a=app();a.respond([a.edit]);a.$('h3ProductionInput').value='합성 변경';await a.$('h3ProductionSend').click();await a.$('h3ProductionExecute').click();const receipt=app({storage:a.storage});assert(receipt.$('h3ProductionLog').textContent.includes('앱에 전달됨'));await receipt.$('h3ProductionExecute').click();assert.equal(receipt.requests.length,0);
  const interrupted=new Map([[chatKey,JSON.stringify({version:1,messages:[{role:'user',text:'합성 요청'},{role:'assistant',text:'합성 제안',plan:{state:'실행 중',steps:[{label:'합성 변경',changes:[]}]}}],draft:'',inFlight:true})],['h3simple.productionAssistant.auto.v1','true']]);a=app({storage:interrupted});assert(a.$('h3ProductionLog').textContent.includes('상태 확인'));assert(a.$('h3ProductionStatus').textContent.includes('자동 재실행하지'));assert.equal(a.requests.length,0,'An interrupted request must not auto-resume execution');
  a=app({storage:new Map([[chatKey,'{broken']])});assert(a.$('h3ProductionStatus').textContent.includes('복원하지 못'));a.respond([]);a.$('h3ProductionInput').value='새 합성 요청';await a.$('h3ProductionSend').click();assert.equal(JSON.parse(a.storage.get(chatKey)).version,1,'New messages recover from corrupt saved data');
  a=app({storageFail:true});a.respond([]);a.$('h3ProductionInput').value='합성 질문';await a.$('h3ProductionSend').click();assert(a.$('h3ProductionLog').textContent.includes('합성 답변'));assert(a.$('h3ProductionStorage').textContent.includes('저장하지 못'),'Unavailable storage must not block chat or silently claim persistence');
  const longHistory=Array.from({length:120},(_,index)=>({role:index%2?'assistant':'user',text:'합성 '+index}));const legacyStorage=new Map([[chatKey,JSON.stringify({version:1,messages:longHistory,draft:''})]]);
  a=app({storage:new Map(legacyStorage)});
  assert.equal(a.$('h3ProductionProvider').value,'codex');
  const home=app({storage:new Map(legacyStorage)});
  home.$('h3ProductionProvider').value='deepseek';home.$('h3ProductionProvider').onchange();
  const reopened=app({storage:home.storage});
  assert.equal(reopened.$('h3ProductionProvider').value,'deepseek');
  reopened.respond([]);reopened.$('h3ProductionInput').value='합성 질문';await reopened.$('h3ProductionSend').click();
  const homeRequest=reopened.requests.find(item=>item.url.endsWith('/start')).body;
  assert.equal(homeRequest.provider,'deepseek');assert.equal(homeRequest.conversation.length,0);
  reopened.$('h3ProductionProvider').value='astra';reopened.$('h3ProductionProvider').onchange();
  const astra=app({storage:reopened.storage});
  assert.equal(astra.$('h3ProductionProvider').value,'astra');
  astra.respond([]);astra.$('h3ProductionInput').value='합성 질문';await astra.$('h3ProductionSend').click();
  const astraRequest=astra.requests.find(item=>item.url.endsWith('/start')).body;
  assert.equal(astraRequest.provider,'astra');assert.equal(astraRequest.conversation.length,0);
  const previousOpus=app({storage:new Map([['h3simple.productionAssistant.provider.v1','claude']])});
  assert.equal(previousOpus.$('h3ProductionProvider').value,'codex');
  previousOpus.$('h3ProductionProvider').value='claude';previousOpus.$('h3ProductionProvider').onchange();
  assert.equal(app({storage:previousOpus.storage}).$('h3ProductionProvider').value,'claude');
  a.respond([]);a.$('h3ProductionInput').value='합성 질문';await a.$('h3ProductionSend').click();
  const firstCodex=a.requests.find(item=>item.url.endsWith('/start')).body;
  assert.equal(firstCodex.provider,'codex');assert.equal(firstCodex.conversation.length,0);
  a.$('h3ProductionProvider').value='grok';a.$('h3ProductionProvider').onchange();
  assert.equal(app({storage:a.storage}).$('h3ProductionProvider').value,'grok');
  legacyStorage.set('h3simple.productionAssistant.provider.v1','grok');
  a=app({storage:legacyStorage});assert.equal(a.$('h3ProductionLog').children.filter(node=>node.getAttribute('data-role')).length,100);a.respond([]);a.$('h3ProductionInput').value='후속 합성 질문';await a.$('h3ProductionSend').click();assert.equal(a.requests.find(item=>item.url.endsWith('/start')).body.conversation.length,12,'Restored context stays within backend conversation limits');assert(JSON.parse(a.storage.get(chatKey)).messages.length<=100);
  assert(P.CHAT_STYLES.includes('min-width:1280px')&&P.CHAT_STYLES.includes('max-width:1279px')&&P.CHAT_STYLES.includes('min-height:0'),'Sidebar and full mobile chat have independent bounded scroll areas');
  const metered=new SharedServer();
  metered.data.revision=1;metered.data.messages=[{role:'assistant',id:'example',text:'Synthetic result',usage:{calls:2,reported:2,resumed:1,input_tokens:2800,output_tokens:70,cached_tokens:1500,request_bytes:4096}}];
  const measured=app({shared:metered});await measured.mounted.ready;
  assert(measured.$('h3ProductionLog').textContent.includes('입력 2,800'));
  assert(measured.$('h3ProductionLog').textContent.includes('세션 재사용 1회'));
  assert(measured.$('h3ProductionLog').textContent.includes('캐시 읽기 1,500'));
  const server=new SharedServer();let desktop=app({shared:server,width:1440,origin:'http://192.0.2.10:8190'}),phone=app({shared:server,width:390,coarse:true,origin:'http://tailscale.example:8190'});await Promise.all([desktop.mounted.ready,phone.mounted.ready]);
  desktop.respond([desktop.edit]);desktop.$('h3ProductionInput').value='PC 합성 질문';await desktop.$('h3ProductionSend').click();assert(!desktop.$('h3ProductionExecute').hidden,'The originating page retains its reviewed execution button');
  phone.$('h3ProductionInput').value='휴대폰 미전송 초안';phone.$('h3ProductionInput').dispatchEvent({type:'input'});await phone.mounted.sync();assert(phone.$('h3ProductionLog').textContent.includes('PC 합성 질문'));assert(phone.$('h3ProductionLog').textContent.includes('기존: 7'));assert(phone.$('h3ProductionExecute').hidden,'Other devices restore proposals read-only');assert.equal(phone.$('h3ProductionInput').value,'휴대폰 미전송 초안');
  phone.respond([],{intent:'explain'});phone.$('h3ProductionInput').value='휴대폰 후속 질문';await phone.$('h3ProductionSend').click();assert(phone.requests.find(item=>item.url.endsWith('/start')).body.conversation.some(row=>row.text==='PC 합성 질문'));
  await desktop.$('h3ProductionExecute').click();assert(!desktop.requests.some(item=>item.url.endsWith('/claim')),'A new turn from another device invalidates the old executable card');assert.equal(desktop.duration.value,'7');assert(desktop.$('h3ProductionLog').textContent.includes('휴대폰 후속 질문'));
  desktop.$('h3ProductionInput').value='PC 별도 초안';desktop.$('h3ProductionInput').dispatchEvent({type:'input'});await phone.$('h3ProductionNew').click();await desktop.mounted.sync();assert(!desktop.$('h3ProductionLog').textContent.includes('PC 합성 질문'));assert.equal(desktop.$('h3ProductionInput').value,'PC 별도 초안','Remote reset keeps this device draft');
  const renewed=app({shared:server,storage:desktop.storage});await renewed.mounted.ready;assert.equal(renewed.$('h3ProductionInput').value,'PC 별도 초안');assert(!renewed.$('h3ProductionLog').textContent.includes('PC 합성 질문'),'A cleared server chat cannot be resurrected by old browser history');
  const importedServer=new SharedServer(),oldStorage=new Map([[chatKey,JSON.stringify({version:1,messages:[{role:'user',text:'기존 합성 대화'}],draft:'기존 초안'})]]);const migrated=app({shared:importedServer,storage:oldStorage});await migrated.mounted.ready;const other=app({shared:importedServer});await other.mounted.ready;assert(other.$('h3ProductionLog').textContent.includes('기존 합성 대화'));assert.equal(migrated.$('h3ProductionInput').value,'기존 초안');
  server.data.active={id:'another-device',phase:'model',round:1};server.data.revision++;await desktop.mounted.sync();assert(desktop.$('h3ProductionSend').disabled);assert(!desktop.$('h3ProductionThinking').hidden);server.data.messages.push({id:'background',role:'assistant',text:'다른 기기에서 완료한 합성 응답'});server.data.active=null;server.data.revision++;await desktop.mounted.sync();assert(desktop.$('h3ProductionLog').textContent.includes('완료한 합성 응답'));assert(!desktop.$('h3ProductionEffort').disabled);
  const beforeClear=server.data.messages.length;desktop.$('h3ProductionInput').value='오프라인 초안';server.blocked=true;await desktop.$('h3ProductionNew').click();assert.equal(server.data.messages.length,beforeClear);assert.equal(desktop.$('h3ProductionInput').value,'오프라인 초안');assert(desktop.$('h3ProductionStorage').textContent.includes('덮어쓰지'));server.blocked=false;
  a=app({width:390});await a.mounted.ready;a.respond([],{intent:'explain'});a.$('h3ProductionToggle').click();
  a.$('h3ProductionInput').value='합성 알림 질문';const notified=a.$('h3ProductionSend').click();a.$('h3ProductionClose').click();await notified;
  assert.equal(a.$('h3ProductionToggle').getAttribute('data-unread'),'true');assert(a.$('h3ProductionToggle').getAttribute('aria-label').includes('새 답변'));
  a.$('h3ProductionToggle').click();assert.equal(a.$('h3ProductionToggle').getAttribute('data-unread'),'false');
  a.$('h3ProductionPanel').dispatchEvent({type:'pointerenter'});a.$('h3ProductionInput').value='확인 중인 합성 질문';await a.$('h3ProductionSend').click();assert.equal(a.$('h3ProductionPanel').getAttribute('data-unread'),'false','Replies being read do not remain unread');
  a.$('h3ProductionPanel').dispatchEvent({type:'pointerleave'});a.doc.hidden=true;a.$('h3ProductionInput').value='백그라운드 합성 질문';await a.$('h3ProductionSend').click();assert.equal(a.$('h3ProductionPanel').getAttribute('data-unread'),'true');
  const recoveryServer=new SharedServer(),session=new Map();
  const requesting=app({shared:recoveryServer,session});
  requesting.respond([requesting.edit],{auto_eligible:false});
  await requesting.mounted.ready;
  requesting.$('h3ProductionInput').value='합성 변경안을 만들어줘';
  await requesting.$('h3ProductionSend').click();
  assert(!JSON.stringify([...session.values()]).includes('PRIVATE'));
  assert(!JSON.stringify([...session.values()]).includes('fake-plan'));
  const changed=app({shared:recoveryServer,session:new Map(session),duration:'8'});
  await changed.mounted.ready;
  assert(changed.$('h3ProductionExecute').hidden,'Changed fields cannot reuse a proposal');
  const sameTab=app({shared:recoveryServer,session});
  sameTab.respond([sameTab.edit],{auto_eligible:false});
  await sameTab.mounted.ready;
  assert(!sameTab.$('h3ProductionExecute').hidden,'The original tab can recover the pending action');
  assert.equal(sameTab.duration.value,'7');
  assert(!sameTab.requests.some(item=>item.url.endsWith('/start')||item.url.endsWith('/claim')));
  await sameTab.$('h3ProductionExecute').click();
  assert.equal(sameTab.duration.value,'5',sameTab.$('h3ProductionStatus').textContent);
  assert.equal(sameTab.requests.filter(item=>item.url.endsWith('/claim')).length,1);
  assert.equal(session.size,0,'Execution removes the restoration marker before claiming');
  const unreadServer=new SharedServer();unreadServer.data.messages=[{id:'reply-one',role:'assistant',text:'합성 공유 답변'}];unreadServer.data.revision=1;
  let receiver=app({width:390,shared:unreadServer});await receiver.mounted.ready;assert.equal(receiver.$('h3ProductionToggle').getAttribute('data-unread'),'true');receiver.$('h3ProductionToggle').click();receiver.$('h3ProductionClose').click();
  const marker=JSON.parse(receiver.storage.get('h3simple.productionAssistant.read.v1'));assert.equal(marker.id,'reply-one');assert(!JSON.stringify(marker).includes('합성'),'Read markers contain IDs only, not conversation text');
  receiver=app({width:390,shared:unreadServer,storage:receiver.storage});await receiver.mounted.ready;assert.equal(receiver.$('h3ProductionToggle').getAttribute('data-unread'),'false','An acknowledged shared reply stays read after reload');
  unreadServer.data.messages.push({id:'reply-two',role:'assistant',text:'다른 기기에서 도착한 합성 답변'});unreadServer.data.revision++;await receiver.mounted.sync();assert.equal(receiver.$('h3ProductionToggle').getAttribute('data-unread'),'true','A new shared reply creates an unread dot');
  const resumedServer=new SharedServer();resumedServer.data.revision=1;resumedServer.data.active={id:'synthetic-existing-job',phase:'model',round:2,created:Date.now()/1000-181};
  const resumedPage=app({shared:resumedServer,width:390});await resumedPage.mounted.ready;
  assert(resumedPage.$('h3ProductionThinkingText').textContent.includes('Grok 응답 대기'));assert(resumedPage.$('h3ProductionThinkingText').textContent.includes('2차 응답'));assert(resumedPage.$('h3ProductionThinkingText').textContent.includes('초'));
  assert(!resumedPage.$('h3ProductionThinkingText').textContent.includes('다른 기기'));assert(!resumedPage.$('h3ProductionCancel').hidden);assert(resumedPage.$('h3ProductionSend').disabled);assert(resumedPage.$('h3ProductionStatus').textContent.includes('이어서 확인'));
  assert(!resumedPage.requests.some(item=>item.url.endsWith('/start')||item.url.endsWith('/claim')),'Refreshing follows the existing request without replay');
  Object.assign(resumedServer.data.active,{cli_stage:'thinking',cli_signals:42,cli_idle_s:2,cli_limit_s:600,thought:'PRIVATE_THOUGHT'});
  await resumedPage.mounted.sync();assert(resumedPage.$('h3ProductionThinkingText').textContent.includes('추론 중'));assert(resumedPage.$('h3ProductionThinkingText').textContent.includes('진행 신호 42회'));assert(resumedPage.$('h3ProductionThinkingText').textContent.includes('마지막 수신 2초 전'));
  assert(!resumedPage.$('h3ProductionThinkingText').textContent.includes('PRIVATE'));
  resumedServer.data.active.cli_stage='answer';await resumedPage.mounted.sync();assert(resumedPage.$('h3ProductionThinkingText').textContent.includes('답변 작성 중'));
  await resumedPage.$('h3ProductionCancel').click();assert.equal(resumedPage.requests.find(item=>item.url.endsWith('/cancel')).body.id,'synthetic-existing-job','Reloaded page cancellation targets only the known helper request');
  resumedServer.data.active=null;resumedServer.data.messages.push({id:'restored-completion',role:'assistant',text:'새로고침 후 완료된 합성 답변',story_project:'a'.repeat(32)});resumedServer.data.revision++;await resumedPage.mounted.sync();
  assert(resumedPage.$('h3ProductionThinking').hidden);assert(resumedPage.$('h3ProductionCancel').hidden);assert(!resumedPage.$('h3ProductionSend').disabled);assert(resumedPage.$('h3ProductionStatus').textContent.includes('처리가 끝났'));assert(resumedPage.$('h3ProductionLog').textContent.includes('완료된 합성 답변'));
  assert(resumedPage.$('h3ProductionLog').textContent.includes('저장된 긴 영상 프로젝트 열기'));
  assert(!P.progressText({phase:'read',cli_stage:'thinking',cli_signals:42},12).includes('추론 중'),'App reads do not show an old model stage');
  assert(!P.progressText({phase:'model',cli_stage:'PRIVATE_THOUGHT',cli_signals:'PRIVATE'},12).includes('PRIVATE'));
  console.log('Production assistant UI passed: live stages, shared progress, resumed request progress/cancel/completion, unread notifications and non-replayed actions.');
})().catch(error=>{console.error(error);process.exitCode=1;});
