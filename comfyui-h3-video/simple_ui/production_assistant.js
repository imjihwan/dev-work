/* App-specific Grok assistant. No eval, injected scripts, filesystem or external URLs. */
(function(factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else api.mount(window);
})(function(){
  'use strict';
  const providerName=value=>value==='deepseek'?'DeepSeek':value==='astra'?'Astra 6.3':value==='codex'?'Codex':value==='claude'?'Claude':'Grok';
  function progressText(state,elapsed,prefix=''){
    const phases={prepare:'앱 정보 준비',model:'Grok 응답 대기',read:'필요한 정보 조회',research:'외부 레퍼런스 검색',resolve:'조작 방법 다시 찾는 중',connect_story:'이어붙이기 편집기 자동 연결',story_review:'시나리오를 원래 요청과 대조 중',validate:'변경안 검사'};
    const stages={starting:'Grok 연결 준비',waiting:'Grok 응답 대기',thinking:'추론 중',answer:'답변 작성 중',check:'응답 형식 확인'};
    const phase=state.phase==='model'&&Object.hasOwn(stages,state.cli_stage)?stages[state.cli_stage]:phases[state.phase]||'진행 상태 확인';
    const round=Math.min(5,Math.max(0,Number(state.round)||0)),parts=[prefix,phase.replace('Grok',providerName(state.provider||state.engine)),round?round+'차 응답':'',Number.isFinite(elapsed)?'전체 '+Math.max(0,Math.floor(elapsed))+'초':''];
    if(state.phase==='model'){
      if(Number.isFinite(state.cli_signals)&&state.cli_signals>0){
        parts.push('진행 신호 '+Math.floor(state.cli_signals)+'회');
        if(Number.isFinite(state.cli_idle_s))parts.push('마지막 수신 '+Math.max(0,Math.floor(state.cli_idle_s))+'초 전');
      }
      if(Number.isFinite(state.cli_limit_s))parts.push('이번 호출 제한 '+state.cli_limit_s+'초');
    }
    return parts.filter(Boolean).join(' · ');
  }
  const CHAT_STYLES='\n:root{--h3pa-width:clamp(360px,30vw,440px)}\n#h3ProductionToggle[data-unread="true"]::after{content:"";position:absolute;right:5px;top:4px;width:10px;height:10px;border-radius:50%;background:#e03131;border:2px solid white;pointer-events:none}#h3ProductionPanel .h3pa-badge{position:relative}#h3ProductionPanel[data-unread="true"] .h3pa-badge::after{content:"";position:absolute;right:-5px;top:-3px;width:8px;height:8px;border-radius:50%;background:#e03131;border:2px solid var(--pa-bg);pointer-events:none}#h3ProductionToggle{position:fixed;right:16px;bottom:max(18px,env(safe-area-inset-bottom));z-index:100010;border:0;border-radius:24px;padding:12px 18px;background:var(--acc,#245edb);color:#fff;box-shadow:0 3px 16px #0003;font:600 14px system-ui;cursor:pointer}\n#h3ProductionPanel{--pa-bg:var(--card,#fff);--pa-ink:var(--ink,#222);--pa-line:var(--line,#ddd);--pa-soft:var(--soft,#f4f5f7);--pa-muted:var(--mute,#676b74);position:fixed;right:0;top:var(--h3pa-view-top,0px);width:var(--h3pa-width);height:100vh;height:var(--h3pa-view-height,100dvh);z-index:100011;box-sizing:border-box;background:var(--pa-bg);color:var(--pa-ink);border-left:1px solid var(--pa-line);display:flex;flex-direction:column;font:14px/1.65 system-ui,sans-serif;box-shadow:-8px 0 28px #00000008;isolation:isolate}\n#h3ProductionPanel *,#h3ProductionPanel *:before,#h3ProductionPanel *:after{box-sizing:border-box}\n#h3ProductionPanel[hidden],#h3ProductionToggle[hidden],#h3ProductionPanel [hidden]{display:none!important}\n#h3ProductionPanel header{flex:none;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:14px 16px;border-bottom:1px solid var(--pa-line)}\n#h3ProductionPanel .h3pa-heading{display:flex;align-items:center;gap:8px;min-width:0}#h3ProductionPanel .h3pa-badge{font-size:11px;font-weight:600;color:var(--acc,#245edb);background:var(--acc-soft,var(--pa-soft));border-radius:6px;padding:2px 6px}\n#h3ProductionProvider{font:inherit;color:inherit;background:transparent;border:none;padding:3px 0;cursor:pointer}#h3ProductionProvider option{color:var(--pa-ink);background:var(--pa-bg)}#h3ProductionEffort{font:12px system-ui;padding:5px 2px;border:1px solid var(--pa-line);border-radius:6px;background:var(--pa-bg);color:var(--pa-ink);max-width:76px}#h3ProductionPanel .h3pa-tools{display:flex;gap:4px;align-items:center}#h3ProductionPanel button{font:inherit;font-size:12px;line-height:1.4;padding:7px 9px;border:1px solid var(--pa-line);border-radius:8px;background:var(--pa-bg);color:var(--pa-ink);cursor:pointer;white-space:nowrap}#h3ProductionPanel button:hover{border-color:var(--acc,#245edb)}#h3ProductionPanel button:focus-visible,#h3ProductionPanel textarea:focus-visible{outline:2px solid var(--acc,#245edb);outline-offset:2px}#h3ProductionPanel button:disabled{opacity:.45;cursor:default}\n#h3ProductionLog{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;padding:20px 16px;scroll-padding-block:16px;overflow-wrap:anywhere}\n#h3ProductionPanel .h3pa-welcome{padding:20px 2px 10px;color:var(--pa-muted)}#h3ProductionPanel .h3pa-welcome strong{display:block;font-size:21px;letter-spacing:-.6px;line-height:1.35;color:var(--pa-ink);margin-bottom:10px}#h3ProductionPanel .h3pa-welcome p{font-size:13px;margin:0 0 18px}#h3ProductionPanel .h3pa-suggestions{display:grid;gap:8px}#h3ProductionPanel .h3pa-suggestions button{text-align:left;white-space:normal;padding:11px 12px;background:var(--pa-soft);border-color:transparent;font-size:13px}\n#h3ProductionPanel .h3pa-message{display:flex;flex-direction:column;align-items:flex-start;margin:0 0 20px;gap:5px}#h3ProductionPanel .h3pa-message[data-role=user]{align-items:flex-end}#h3ProductionPanel .h3pa-author{font-size:11px;font-weight:600;color:var(--pa-muted)}#h3ProductionPanel .h3pa-message-body{white-space:pre-wrap;overflow-wrap:anywhere;max-width:100%;line-height:1.7}#h3ProductionPanel .h3pa-message[data-role=user] .h3pa-message-body{max-width:94%;background:var(--pa-soft);border-radius:13px 13px 3px 13px;padding:10px 13px}#h3ProductionPanel .h3pa-message[data-role=assistant] .h3pa-message-body{padding:2px 0}\n#h3ProductionPanel .h3pa-thinking{display:flex;gap:8px;align-items:center;font-size:12px;color:var(--pa-muted);margin:8px 0 20px}#h3ProductionPanel .h3pa-thinking:before{content:"";height:12px;width:12px;border:2px solid var(--pa-line);border-top-color:var(--acc,#245edb);border-radius:50%;animation:h3pa-spin .8s linear infinite}@keyframes h3pa-spin{to{transform:rotate(360deg)}}\n#h3ProductionPanel .h3pa-plan{width:100%;margin-top:8px;border:1px solid var(--pa-line);border-radius:11px;padding:12px;background:var(--pa-bg)}#h3ProductionPanel .h3pa-plan-head{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;margin-bottom:8px}#h3ProductionPanel .h3pa-plan-state{color:var(--pa-muted);font-size:11px}#h3ProductionPanel .h3pa-plan-step{font-size:13px;padding:7px 0;border-top:1px solid var(--pa-line);white-space:pre-wrap;overflow-wrap:anywhere}#h3ProductionPanel .h3pa-plan-step:first-child{border-top:0}#h3ProductionPanel details{margin:5px 0}#h3ProductionPanel summary{cursor:pointer;color:var(--pa-muted);font-size:12px}#h3ProductionPanel pre{white-space:pre-wrap;overflow-wrap:anywhere;max-height:220px;overflow:auto;background:var(--pa-soft);border-radius:7px;padding:9px;font:12px/1.6 system-ui;margin:7px 0}#h3ProductionPanel .h3pa-plan-actions{display:flex;justify-content:flex-end;gap:6px;margin-top:9px}\n#h3ProductionPanel .h3pa-composer{flex:none;border-top:1px solid var(--pa-line);padding:12px 14px max(12px,env(safe-area-inset-bottom));background:var(--pa-bg)}#h3ProductionApplyAll{display:block;width:100%;min-height:44px;margin:0 0 8px;white-space:normal!important;color:var(--acc,#245edb)!important;border-color:var(--acc,#245edb)!important}#h3ProductionBulkStatus{margin:0 0 8px;overflow-wrap:anywhere}#h3ProductionPanel .h3pa-compose-box{border:1px solid var(--pa-line);border-radius:12px;padding:4px;background:var(--pa-bg)}#h3ProductionPanel .h3pa-compose-box:focus-within{border-color:var(--acc,#245edb)}#h3ProductionPanel textarea{box-sizing:border-box;display:block;width:100%;height:72px;min-height:64px;max-height:min(200px,28vh);border:0;outline:0!important;border-radius:9px;resize:none;background:transparent;color:var(--pa-ink);padding:8px;font:14px/1.6 system-ui;overflow:auto}#h3ProductionPanel .h3pa-send-row{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:0 4px 4px}#h3ProductionPanel .h3pa-keyhint,#h3ProductionPanel .h3pa-note{font-size:11px;color:var(--pa-muted)}#h3ProductionPanel .h3pa-controls{display:flex;gap:6px;align-items:center}#h3ProductionPanel .h3pa-auto{display:flex;gap:7px;align-items:center;margin:10px 0 0;font-size:11px;color:var(--pa-muted);font-weight:400}#h3ProductionPanel .h3pa-auto input{width:auto;min-height:0;padding:0;flex:none;margin:0;accent-color:var(--acc,#245edb)}#h3ProductionStatus{font-size:11px;color:var(--pa-muted);margin:7px 0 0;min-height:16px;overflow-wrap:anywhere}#h3ProductionSend,#h3ProductionExecute{background:var(--acc,#245edb)!important;color:#fff!important;border-color:var(--acc,#245edb)!important}#h3ProductionLatest{align-self:center;margin:0 0 8px!important;box-shadow:0 2px 10px #0001}\n@media(min-width:1280px){body.h3pa-open:not(.h3pa-full){padding-right:var(--h3pa-width)}body.h3pa-full #h3ProductionPanel{width:100%;border:0}body.h3pa-full #h3ProductionLog{padding:24px max(24px,calc((100vw - 850px)/2))}body.h3pa-full #h3ProductionPanel .h3pa-composer{padding-left:max(24px,calc((100vw - 850px)/2));padding-right:max(24px,calc((100vw - 850px)/2))}}\n@media(max-width:1279px){#h3ProductionPanel{width:100%;border:0}#h3ProductionExpand{display:none}#h3ProductionPanel textarea{font-size:16px}#h3ProductionPanel header{padding:11px 14px}#h3ProductionLog{padding:16px}#h3ProductionPanel .h3pa-keyhint{font-size:10px}}\n@media(prefers-reduced-motion:reduce){#h3ProductionPanel .h3pa-thinking:before{animation:none}}\n';
  const tidy=value=>String(value??'').replace(/\s+/g,' ').trim();
  function valueOf(node){return ['checkbox','radio'].includes(node.type)?String(!!node.checked):String(node.value??'');}
  function replaceOne(original,before,value){
    if(before===''){if(original!=='')throw Error('비어 있지 않은 칸은 덮어쓰지 않았습니다.');return value;}
    const at=original.indexOf(before);
    if(at<0||original.indexOf(before,at+before.length)>=0)throw Error('원문이 바뀌었거나 수정 위치가 여러 곳입니다. 다시 요청해 주세요.');
    return original.slice(0,at)+value+original.slice(at+before.length);
  }
  const LORA_ACTION='/api/ui/loras';      // 서버로 보내지 않고 화면의 LoRA 선택에 적용한다
  function bindArgs(template,bindings){
    if(typeof template==='string'&&template.startsWith('$current_')){
      const key=template.slice(1);if(!Object.hasOwn(bindings,key))throw Error('현재 탭에서 사용할 수 없는 입력입니다. 필요한 탭을 열어 주세요.');
      return structuredClone(bindings[key]);
    }
    if(Array.isArray(template))return template.map(item=>bindArgs(item,bindings));
    if(template&&typeof template==='object')return Object.fromEntries(Object.entries(template).map(([key,value])=>[key,bindArgs(value,bindings)]));
    return template;
  }
  function blocked(node,win){
    for(let parent=node;parent;parent=parent.parentElement){
      if(parent.id==='singleApp')continue;
      if(parent.hidden)return true;
      if(win.getComputedStyle&&win.getComputedStyle(parent).display==='none')return true;
    }
    return false;
  }
  function canReveal(node,win){
    for(let parent=node;parent;parent=parent.parentElement){
      if(parent.id==='singleApp')continue;
      if(parent.hidden)return false;
      if(win.getComputedStyle&&win.getComputedStyle(parent).display==='none'&&!parent.classList?.contains('make-col')&&!parent.classList?.contains('hist-col'))return false;
    }
    return true;
  }
  function revealControl(record){
    const {node,win,entry}=record;
    let root=win;try{if(win.top?.location?.origin===win.location.origin)root=win.top;}catch{}
    if(entry.page==='story'||entry.page==='gallery')root.document.getElementById(entry.page+'Tab')?.click();
    for(let parent=node.parentElement;parent;parent=parent.parentElement){
      if(parent.id==='singleApp'&&parent.hidden)win.document.getElementById('singleTab')?.click();
      if(parent.tagName==='DETAILS')parent.open=true;
      const view=parent.classList?.contains('make-col')?'make':parent.classList?.contains('hist-col')?'hist':null;
      if(view&&win.getComputedStyle?.(parent).display==='none')win.document.querySelector('#mobileViews [data-view="'+view+'"]')?.click();
    }
  }
  function wantsStory(message){
    if(/이어\s*(?:붙|만들|생성)|긴\s*영상|(?:클립|구간)\s*병합/.test(message))return true;
    if(/일반\s*영상|단일\s*영상|영상\s*1편/.test(message))return false;
    if(/\b(?:[2-9]|1\d|2[0-4])\s*편(?:으)?로|(?:몇|다음|나머지|첫)\s*편|편별\s*(?:길이|프롬프트)|\d+\s*개\s*(?:클립|구간)/.test(message))return true;
    const duration=message.match(/(?:총|전체)\s*(\d+(?:\.\d+)?)\s*(초|분)/);
    return !!duration&&Number(duration[1])*(duration[2]==='분'?60:1)>15;
  }
  function isWholeStoryBrief(message){
    return !/(?:검토|제안|추천|설명)만|(?:저장|적용|반영|수정)(?:은|은\s*일단)?\s*(?:하지\s*마|하지\s*말|하지\s*않|없이)|(?:먼저|일단)\s*(?:검토|제안|추천|설명)|(?:어떻게|가능해|가능한가)[?？]?\s*$/.test(message)
      && !/^\s*\d+\s*(?:번(?:\s*(?:편|클립))?|편|클립)\s*(?:만|의|에서)/.test(message);
  }

  async function ensureStoryEditor(win){
    const frame=win.document.getElementById('storyFrame');
    if(!frame)return;
    const bridge=await new Promise((resolve,reject)=>{
      let timer;
      const finish=(value,error)=>{
        frame.removeEventListener('load',onLoad);win.clearTimeout(timer);
        if(error)reject(error);else resolve(value);
      };
      const onLoad=()=>{
        try{
          const current=frame.contentWindow;
          const editor=current?.location.origin===win.location.origin?current.H3ProductionBridge:null;
          if(editor)Promise.resolve(editor.ready).then(
            ready=>ready===false?finish(null,Error('이어붙이기 편집기를 초기화하지 못했습니다. 잠시 뒤 다시 요청해 주세요.')):finish(editor),
            ()=>finish(null,Error('이어붙이기 편집기를 초기화하지 못했습니다. 잠시 뒤 다시 요청해 주세요.')));
        }catch{}
      };
      frame.addEventListener('load',onLoad);
      timer=win.setTimeout(()=>finish(null,Error('이어붙이기 편집기 연결이 지연되고 있습니다. 잠시 뒤 다시 요청해 주세요.')),12000);
      if(!frame.getAttribute('src'))frame.src='/story';
      else onLoad();
    });
    return bridge;
  }

  function collect(win,refs,includeHiddenStory=true,onlyPage=null){
    const controls=[],nodes=new Map(),documents=[{win,page:win.H3ProductionBridge?.page||'main',scope:win.document.body}];
    // Main controls remain addressable when a gallery/story tab is active.
    for(const frame of win.document.querySelectorAll('iframe')){
      if(frame.id==='storyFrame'&&frame.hidden&&!includeHiddenStory)continue;
      try{if(frame.contentWindow.location.origin===win.location.origin&&frame.contentDocument?.body)documents.push({win:frame.contentWindow,page:frame.id==='storyFrame'?'story':'gallery',scope:frame.contentDocument.body});}catch{}
    }
    const bridges=[],contexts=[];
    for(const doc of documents){
      if(onlyPage&&doc.page!==onlyPage)continue;
      const actionMode=doc.page==='main'?doc.win.document.getElementById('actionMode')?.value:null;
      if(doc.win.H3ProductionBridge){doc.win.H3ProductionBridge.beforeSnapshot?.();bridges.push({page:doc.page,bridge:doc.win.H3ProductionBridge});contexts.push({page:doc.page,...(doc.win.H3ProductionBridge.context?.()||{}),statuses:[...doc.scope.querySelectorAll('[role=status],.status,#queueFeedback')].filter(node=>!node.closest('#h3ProductionPanel')&&!blocked(node,doc.win)).slice(0,20).map(node=>({id:node.id||'',text:tidy(node.textContent).slice(0,2000)}))});}
      for(const node of doc.scope.querySelectorAll('input,textarea,select,button,a[href]')){
        if(node.closest('#h3ProductionPanel,#h3ProductionToggle')||node.type==='password'||node.type==='hidden'||node.id?.startsWith('handoff')||['cancel','restartCurrent','histClear','openStoryGrok'].includes(node.id))continue;
        const shot=node.closest('.shot'),inShots=!!node.closest('#shots');
        if(doc.page==='main'&&(actionMode==='single'&&(inShots||node.id==='summary'||node.id==='addShot')||actionMode==='timeline'&&node.id==='actionText'))continue;
        const tag=node.tagName.toLowerCase();
        let type=tag==='textarea'?'textarea':tag==='select'?'select':tag==='button'?'button':tag==='a'?'link':node.type||'text';
        if(['submit','reset'].includes(type))type='button';
        if(['email','url','search','tel','range'].includes(type))type=type==='range'?'number':'text';
        if(!['text','textarea','number','checkbox','radio','select','button','link','file'].includes(type))continue;
        if(type==='link'){
          let url;try{url=new URL(node.href,win.location.href);}catch{continue;}
          if(url.origin!==win.location.origin)continue;
        }
        if(!refs.map.has(node))refs.map.set(node,++refs.next);
        const ref=doc.page+':'+refs.map.get(node);
        const labels=node.labels?[...node.labels].map(label=>tidy(label.textContent)).join(' '):'';
        const fieldLabels={subject:'누가/무엇이 나오나 · 참조 대상과 역할',summary:'2. 내용 한 줄 요약',actionText:'2. 영상 프롬프트 · 동작, 대사와 이후 유지할 상태',style:'장소·분위기·카메라와 구도',keep:'사진에서 그대로 유지할 것 · 처음부터 끝까지 변하지 않는 원본 특징',sound:'환경음·효과음',music:'배경음악',final:'최종 프롬프트'};
        const shotNumber=shot?[...shot.parentElement.children].indexOf(shot)+1:0;
        const clipIndex=doc.page==='story'&&shotNumber?/^(?:shots)(\d+)$/.exec(shot.parentElement.id)?.[1]:null;
        const shotId=(clipIndex==null?'shot-':'story-shot-'+clipIndex+'-')+shotNumber+'-'+(type==='textarea'?'action':type==='number'?'time':'delete');
        const fieldId=node.id||(shotNumber?shotId:'');
        const shotLabel=shotNumber?'2. 장면 '+shotNumber+' '+(type==='textarea'?'동작':type==='number'?'시작 시각(초)':'삭제'):'';
        const label=(shotLabel||fieldLabels[fieldId]||labels||node.getAttribute('aria-label')||node.title||(type==='button'||type==='link'?tidy(node.textContent):node.id||node.placeholder||type)).slice(0,200);
        const row=node.closest('[data-l],[data-m],[data-id]');
        const itemId=node.getAttribute('data-id')||row?.getAttribute('data-l')||row?.getAttribute('data-m')||row?.getAttribute('data-id')||'';
        const entry={ref,id:fieldId,item_id:itemId,action:node.getAttribute('data-action')||'',page:doc.page,type,label,value:['button','link','file'].includes(type)?'':valueOf(node),readonly:!!node.readOnly,disabled:!!node.disabled,hidden:blocked(node,doc.win)};
        if(['button','link'].includes(type)&&entry.hidden&&canReveal(node,doc.win))entry.revealable=true;
        if(type==='number')for(const key of ['min','max','step'])if(node.getAttribute(key)!==null)entry[key]=node.getAttribute(key);
        if(type==='select')entry.options=[...node.options].map(option=>({value:String(option.value),label:tidy(option.textContent).slice(0,120),disabled:!!option.disabled}));
        controls.push(entry);nodes.set(ref,{node,entry,win:doc.win});
      }
      if(actionMode&&contexts.at(-1)?.page===doc.page)contexts.at(-1).action_mode=actionMode;
    }
    if(controls.length>1500)throw Error('화면에 조작 항목이 많습니다. 필요한 탭이나 목록 범위를 줄여 주세요.');
    return {controls,nodes,bridges,contexts};
  }
  function sourceGuard(snapshot){
    return snapshot.bridges.map(item=>({page:item.page,bridge:item.bridge,fingerprint:item.bridge.fingerprint?.(),images:item.bridge.imageRefs?.()}));
  }
  function checkSources(guard){
    for(const item of guard){
      if(item.fingerprint!==undefined&&item.fingerprint!==item.bridge.fingerprint?.())throw Error('요청 후 입력값이 바뀌었습니다. 현재 내용으로 다시 요청해 주세요.');
      const now=item.bridge.imageRefs?.();
      if(item.images&&(item.images.length!==now?.length||item.images.some((image,index)=>image!==now[index])))throw Error('요청 후 사진 선택이 바뀌었습니다. 다시 요청해 주세요.');
    }
  }
  function isPromptInput(record){
    const entry=record?.entry;
    return entry?.page==='main'&&entry.type==='textarea'&&
      (['subject','summary','style','keep','sound','music','actionText','final'].includes(entry.id)||/^shot-\d+-action$/.test(entry.id));
  }
  function checkActionEditor(record,snapshot){
    if(record.entry.page!=='main'||!(/^(actionText|summary$|shot-)/.test(record.entry.id)))return;
    const mode=snapshot.contexts?.find(context=>context.page==='main')?.action_mode;
    if(mode&&record.win.document.getElementById('actionMode')?.value!==mode)throw Error('동작 입력 방식이 바뀌었습니다. 다시 요청해 주세요.');
  }
  function usesSource(actions,snapshot){
    return actions.some(action=>action.kind==='set'&&!isPromptInput(snapshot.nodes.get(action.target))||
      action.kind==='api'&&(action.path===LORA_ACTION||action.args.includes('$current_'))||
      action.kind==='click'&&['go','priorityGo','sequenceGo','settingsSave','saveProject','autoGenerate','bulkEditAll','bulkEdit'].includes(snapshot.nodes.get(action.target)?.entry.id));
  }
  function preflight(actions,snapshot,guard){
    if(usesSource(actions,snapshot))checkSources(guard);
    if(actions.some(action=>action.kind==='api'&&action.path==='/api/story/save'))checkSources(guard.filter(entry=>entry.page==='story'));
    const sourceEdit=actions.find(action=>{
      const record=snapshot.nodes.get(action.target);
      return action.kind==='set'&&isPromptInput(record)&&record.entry.id!=='final';
    });
    if(sourceEdit){
      const previous=snapshot.contexts?.find(context=>context.page==='main')?.final_mode;
      const editor=snapshot.bridges?.find(entry=>entry.page==='main')?.bridge;
      const current=editor?.context?.()?.final_mode;
      const final=snapshot.controls?.find(control=>control.page==='main'&&control.id==='final');
      const finalNode=snapshot.nodes.get(sourceEdit.target).win.document.getElementById('final');
      if(previous&&current&&(previous!==current||current==='manual'&&finalNode&&final&&valueOf(finalNode)!==final.value)){
        throw Error('요청 후 최종 프롬프트 편집 상태가 바뀌었습니다. 현재 내용으로 다시 요청해 주세요.');
      }
    }
    for(const action of actions){
      if(action.kind==='api')continue;
      const record=snapshot.nodes.get(action.target);
      if(!record||record.node.isConnected===false||record.node.disabled||action.kind==='click'&&blocked(record.node,record.win)&&!canReveal(record.node,record.win))throw Error('조작 대상이 없어졌거나 비활성화됐습니다. 현재 상태로 다시 요청해 주세요.');
      if(action.kind==='set'){
        checkActionEditor(record,snapshot);
        if(record.node.readOnly)throw Error('입력 대상이 읽기 전용으로 바뀌었습니다.');
        if(valueOf(record.node)!==record.entry.value)throw Error('수정할 원문이 바뀌었습니다. 다시 요청해 주세요.');
      }
    }
  }
  function fingerprint(text){
    let first=2166136261,second=2654435761;
    const value=String(text??'');
    for(let index=0;index<value.length;index++){
      const code=value.charCodeAt(index);
      first=Math.imul(first^code,16777619);
      second=Math.imul(second^code,1597334677);
    }
    return [value.length,first,second].join(':');
  }
  function controlKey(entry){
    return entry.id||entry.item_id ? JSON.stringify([entry.page,entry.id,entry.item_id,entry.action,entry.type,entry.label]) : null;
  }
  function guardKey(item){
    return JSON.stringify([fingerprint(item.fingerprint),item.images?.map(fingerprint)]);
  }
  function setControl(record,action,expected=record.entry.value){
    const {node,win,entry}=record;
    if(node.isConnected===false||node.disabled||node.readOnly)throw Error('입력 대상이 없어졌거나 수정할 수 없는 상태입니다.');
    const original=valueOf(node);
    if(original!==expected)throw Error('수정할 원문이 바뀌었습니다. 다시 요청해 주세요.');
    const value=replaceOne(original,action.before,action.value);
    if(original===value)return value;
    if(entry.type==='number'&&value!==''&&!Number.isFinite(Number(value)))throw Error('숫자 입력 형식을 확인해 주세요.');
    if(['checkbox','radio'].includes(entry.type)){
      if(!['true','false'].includes(value))throw Error('체크 상태를 확인해 주세요.');node.checked=value==='true';
    }else{
      if(entry.type==='select'&&![...node.options].some(option=>option.value===value&&!option.disabled))throw Error('선택할 값이 현재 목록에 없습니다.');
      node.value=value;
      if(String(node.value)!==value){node.value=original;throw Error('입력 형식을 확인해 주세요.');}
    }
    node.dispatchEvent(new win.Event('input',{bubbles:true}));
    node.dispatchEvent(new win.Event('change',{bubbles:true}));
    if(isPromptInput(record)&&valueOf(node)!==value)throw Error('입력칸에서 변경된 값을 확인하지 못했습니다.');
    return valueOf(node);
  }
  function clickControl(record){
    const {node,win}=record;
    revealControl(record);
    if(node.isConnected===false||node.disabled||blocked(node,win))throw Error('버튼 대상이 바뀌었습니다.');
    node.click(); // The app's own validation and any native confirmation remain intact.
  }
  function mount(win){
    if(win.top!==win.self||win.document.getElementById('h3ProductionPanel'))return;
    const doc=win.document,style=doc.createElement('style');
    style.textContent=CHAT_STYLES;
    doc.head.appendChild(style);
    const toggle=doc.createElement('button');toggle.id='h3ProductionToggle';toggle.textContent='제작 도우미 · Codex';doc.body.appendChild(toggle);
    const panel=doc.createElement('section');panel.id='h3ProductionPanel';panel.hidden=true;panel.setAttribute('aria-label','영상 제작 도우미');
    panel.innerHTML='<header><div class="h3pa-heading"><strong>제작 도우미</strong><span class="h3pa-badge"><select id="h3ProductionProvider" aria-label="제작 도우미 모델" title="Codex GPT-6.2 Sol · GPT-6.3 Astra · Claude Opus 4.8 · Grok 4.7 · DeepSeek V4.1 Flash 1214 (집)"><option value="codex" selected>Sol 6.2</option><option value="astra">Astra 6.3</option><option value="claude">Opus 4.8</option><option value="grok">Grok 4.7</option><option value="deepseek">DeepSeek</option></select></span><select id="h3ProductionEffort" aria-label="응답 방식" title="선택한 모델의 추론 강도"><option value="low">빠르게</option><option value="medium" selected>균형</option><option value="high">정밀</option><option value="xhigh">최대</option></select></div><div class="h3pa-tools"><button id="h3ProductionNew" title="입력과 작업은 유지하고 새 대화 시작">새 대화</button><button id="h3ProductionExpand" aria-label="대화 전체 화면" aria-pressed="false">넓게</button><button id="h3ProductionClose" aria-label="대화를 접고 작업 화면 보기">접기</button></div></header><div id="h3ProductionLog" role="log" aria-live="polite" aria-label="제작 도우미 대화"><div class="h3pa-welcome" id="h3ProductionWelcome"><strong>영상 작업을<br>대화로 이어가세요</strong><p>프롬프트를 다듬고, 설정과 대기열을 관리하세요. 질문부터 시작해도 됩니다.</p><div class="h3pa-suggestions"><button id="h3ProductionExample1">현재 프롬프트와 설정 설명해줘</button><button id="h3ProductionExample2">대기 항목과 비교하고 싶어</button><button id="h3ProductionExample3">동작과 시간 흐름을 검토해줘</button></div></div><div id="h3ProductionThinking" class="h3pa-thinking" hidden><span id="h3ProductionThinkingText">도우미가 확인하고 있어요</span></div></div><button id="h3ProductionLatest" hidden>최신 대화로 ↓</button><div id="h3ProductionPlanHome" hidden><div id="h3ProductionPlan" class="h3pa-plan" hidden><div class="h3pa-plan-head"><strong>변경안</strong><span id="h3ProductionPlanState" class="h3pa-plan-state">확인 대기</span></div><div id="h3ProductionPlanSteps"></div><div id="h3ProductionPlanActions" class="h3pa-plan-actions"><button id="h3ProductionExecute" hidden>변경안 실행</button></div></div></div><div class="h3pa-composer"><button type="button" id="h3ProductionApplyAll" disabled>현재 프롬프트·설정 전체 대기에 적용</button><div id="h3ProductionBulkStatus" class="h3pa-note" role="status" hidden></div><label for="h3ProductionInput" class="h3pa-note">이어 할 말이나 수정 요청</label><div class="h3pa-compose-box"><textarea id="h3ProductionInput" rows="3" maxlength="8000" placeholder="예: 마지막 동작만 더 천천히 바꿔줘"></textarea><div class="h3pa-send-row"><span class="h3pa-keyhint" id="h3ProductionKeyHint">Enter 전송 · Shift+Enter 줄바꿈</span><div class="h3pa-controls"><button id="h3ProductionCancel" hidden>응답 중지</button><button id="h3ProductionSend">보내기 ↑</button></div></div></div><label class="h3pa-auto"><input type="checkbox" id="h3ProductionApplyPrompt" checked>요청한 프롬프트 수정 바로 적용</label><label class="h3pa-auto"><input type="checkbox" id="h3ProductionAuto">그 외 명확한 요청도 바로 실행</label><div id="h3ProductionStatus" role="status">선택한 AI에 요청과 필요한 편집 정보를 보냅니다.</div><div id="h3ProductionStorage" class="h3pa-note">최근 대화·입력은 이 브라우저에 저장됩니다. 새 대화로 지울 수 있습니다.</div></div>';
    doc.body.appendChild(panel);
    const $=id=>doc.getElementById(id),refs={map:new WeakMap(),next:0};
    let conversation=[],job=null,pending=null,busy=false,executing=false,preparing=false,storyComposer=false;
    const chatKey='h3simple.productionAssistant.chat.v1',draftKey=chatKey+'.draft',rowEntries=new WeakMap();
    let transcript=[],restoring=false;
    const providerPicker=$('h3ProductionProvider'),providerKey='h3simple.productionAssistant.provider.v2';
    const currentProvider=()=>providerPicker.value;
    const toggleLabel=()=>'제작 도우미 · '+providerName(currentProvider());
    providerPicker.value='codex';
    try{
      const saved=win.localStorage.getItem(providerKey);
      if(['codex','astra','claude','grok','deepseek'].includes(saved))providerPicker.value=saved;
      else if(win.localStorage.getItem('h3simple.productionAssistant.provider.v1')==='grok')providerPicker.value='grok';
    }catch{}
    toggle.textContent=toggleLabel();
    function matchingTurns(){
      let first=conversation.length;
      while(first>0&&(conversation[first-1].provider||'grok')===currentProvider())first--;
      return conversation.slice(first).map(({role,text})=>({role,text}));
    }
    providerPicker.addEventListener('input',event=>event.stopImmediatePropagation?.());
    providerPicker.onchange=event=>{
      event?.stopImmediatePropagation?.();
      try{win.localStorage.setItem(providerKey,currentProvider());}catch{}
      toggle.textContent=toggleLabel();updateBadge();
      say(currentProvider()==='deepseek'?'집의 DeepSeek V4.1 Flash에 요청과 필요한 편집 정보를 보냅니다. 웹 검색은 지원하지 않습니다.':providerName(currentProvider())+'에 요청과 필요한 편집 정보를 보냅니다. 다른 모델과 나눈 대화는 전달하지 않습니다.');
    };
    let sharedMode=null,sharedRevision=null,sharedSession=null,remoteBusy=false,syncPromise=null,sharedActiveId=null;
    const resumeKey=chatKey+'.pending';
    let recovery=null,latestSharedPlan=null;
    try{
      const saved=JSON.parse(win.sessionStorage?.getItem(resumeKey)||'null');
      if(saved&&typeof saved.id==='string'&&Date.now()-saved.created<25*60*1000)recovery=saved;
    }catch{}
    const readKey='h3simple.productionAssistant.read.v1';
    let readMarker=null,pointerInside=false,localMessageId=0;
    function loadReadMarker(){try{const value=JSON.parse(win.localStorage.getItem(readKey)||'null');readMarker=value&&typeof value.id==='string'&&typeof value.session==='string'?value:null;}catch{readMarker=null;}}
    loadReadMarker();
    function reading(){return !panel.hidden&&!doc.hidden&&doc.hasFocus?.()!==false&&follow&&(pointerInside||panel.contains?.(doc.activeElement));}
    function updateBadge(){
      const latest=transcript.filter(entry=>entry.role==='assistant').at(-1),session=sharedSession||'local';
      const unread=!!latest&&(readMarker?.id!==latest.id||readMarker?.session!==session);
      toggle.setAttribute('data-unread',String(unread));panel.setAttribute('data-unread',String(unread));
      toggle.setAttribute('aria-label',unread?'제작 도우미 · 새 답변 도착':toggleLabel());
    }
    function acknowledge(){
      const latest=transcript.filter(entry=>entry.role==='assistant').at(-1);
      if(latest){readMarker={session:sharedSession||'local',id:latest.id};try{win.localStorage.setItem(readKey,JSON.stringify(readMarker));}catch{}}
      updateBadge();
    }
    function replyArrived(){if(reading())acknowledge();else updateBadge();}
    panel.addEventListener('pointerenter',()=>{pointerInside=true;if(reading())acknowledge();});
    panel.addEventListener('pointerleave',()=>{pointerInside=false;});
    panel.addEventListener('focusin',()=>{if(reading())acknowledge();});
    win.addEventListener?.('focus',()=>{if(reading())acknowledge();});
    win.addEventListener?.('storage',event=>{if(event.key===readKey){loadReadMarker();updateBadge();}});
    const effortLabels={low:'빠르게',medium:'균형',high:'정밀',xhigh:'최대'};
    try{const saved=win.localStorage.getItem('h3simple.productionAssistant.effort.v2');$('h3ProductionEffort').value=Object.hasOwn(effortLabels,saved)?saved:'medium';}catch{$('h3ProductionEffort').value='medium';}
    $('h3ProductionEffort').addEventListener('input',event=>event.stopImmediatePropagation?.());
    $('h3ProductionEffort').onchange=event=>{event?.stopImmediatePropagation?.();try{win.localStorage.setItem('h3simple.productionAssistant.effort.v2',$('h3ProductionEffort').value);}catch{}};
    const post=async(path,body)=>{const response=await win.fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const value=await response.json();if(!response.ok)throw Error(value.error||'앱 요청을 처리하지 못했습니다.');return value;};
    let follow=true,full=false,activePlanView=null,scrollRevision=0;
    const say=text=>{$('h3ProductionStatus').textContent=text;};
    let applyingBulk=false;
    function syncBulkButton(){
      const source=$('bulkEditAll'),button=$('h3ProductionApplyAll');
      button.hidden=!source;button.disabled=applyingBulk||!source||source.disabled||typeof source.onclick!=='function';
    }
    $('h3ProductionApplyAll').onclick=async()=>{
      const source=$('bulkEditAll');
      if(applyingBulk||!source||source.disabled||typeof source.onclick!=='function')return;
      applyingBulk=true;syncBulkButton();
      const status=$('h3ProductionBulkStatus');status.hidden=false;status.textContent='현재 프롬프트·설정을 전체 대기항목에 적용 중…';
      try{
        // Run the existing editor action directly; no Grok request or chat turn.
        const task=source.onclick.call(source),submitted=source.disabled;
        await task;
        const feedback=$('queueFeedback');
        status.textContent=submitted&&feedback&&!feedback.hidden?feedback.textContent:($('status')?.textContent||'화면의 적용 결과를 확인해 주세요.');
      }catch(error){status.textContent='적용 실패: '+error.message;}
      finally{applyingBulk=false;syncBulkButton();}
    };
    if(win.MutationObserver&&$('bulkEditAll'))new win.MutationObserver(syncBulkButton).observe($('bulkEditAll'),{attributes:true,attributeFilter:['disabled']});
    syncBulkButton();
    function scrollChat(force=false){
      if(force)follow=true;
      if(follow){$('h3ProductionLog').scrollTop=$('h3ProductionLog').scrollHeight;$('h3ProductionLatest').hidden=true;}else $('h3ProductionLatest').hidden=false;
    }
    $('h3ProductionLog').addEventListener('scroll',()=>{scrollRevision++;const node=$('h3ProductionLog');follow=node.scrollHeight-node.scrollTop-node.clientHeight<64;if(follow){$('h3ProductionLatest').hidden=true;if(reading())acknowledge();}});
    $('h3ProductionLatest').onclick=()=>scrollChat(true);
    const log=(role,text,forceUser=true,id=null,provider=currentProvider())=>{
      $('h3ProductionWelcome').hidden=true;
      const row=doc.createElement('article');row.className='h3pa-message';row.setAttribute('data-role',role);
      const author=doc.createElement('div');author.className='h3pa-author';author.textContent=role==='user'?'나':providerName(provider);row.appendChild(author);
      const body=doc.createElement('div');body.className='h3pa-message-body';body.textContent=text;row.appendChild(body);
      $('h3ProductionLog').appendChild(row);scrollChat(role==='user'&&forceUser);conversation.push({role,provider,text:String(text).slice(0,8000)});conversation=conversation.slice(-12);
      const entry={id:id||'local-'+Date.now().toString(36)+'-'+(++localMessageId),role,provider,text:String(text).slice(0,8000)};transcript.push(entry);transcript=transcript.slice(-100);rowEntries.set(row,entry);saveChat();if(!restoring)replyArrived();return row;
    };
    function showUsage(row,usage){
      if(!Number.isSafeInteger(usage?.calls)||usage.calls<1)return;
      const fmt=n=>Number.isSafeInteger(n)?n.toLocaleString('ko-KR'):'미보고';
      const note=doc.createElement('details');note.className='h3pa-note';
      const summary=doc.createElement('summary');summary.style.cursor='pointer';
      summary.textContent='토큰 · 입력 '+fmt(usage.input_tokens)+' · 출력 '+fmt(usage.output_tokens)
        +(usage.reported<usage.calls?' (일부 미보고)':'');
      const detail=doc.createElement('div');
      detail.textContent='CLI 호출 '+fmt(usage.calls)+'회 · 세션 재사용 '+fmt(usage.resumed)+'회 · 캐시 읽기 '+fmt(usage.cached_tokens)
        +' · 전송 '+fmt(Math.ceil(usage.request_bytes/1024))+' KB. CLI 보고량이며 구독 차감량과 다를 수 있습니다.';
      note.appendChild(summary);note.appendChild(detail);row.appendChild(note);
    }
    function planSummary(plan){
      return plan.actions.slice(0,24).map(action=>{
        let changes=action.kind==='set'?[{before:action.before,after:action.value}]:[];
        if(action.kind==='api')try{const args=JSON.parse(action.args);if(Array.isArray(args.edits))changes=args.edits.filter(edit=>typeof edit.before==='string'&&typeof edit.after==='string');}catch{}
        return {label:String(action.label||'').slice(0,600),changes:changes.slice(0,24).map(change=>({before:String(change.before??'').slice(0,8000),after:String(change.after??'').slice(0,8000)}))};
      });
    }
    function summarySteps(container,steps){
      container.replaceChildren();
      steps.forEach((action,index)=>{
        const step=doc.createElement('div');step.className='h3pa-plan-step';const label=doc.createElement('div');label.textContent=`${index+1}. ${action.label}`;step.appendChild(label);
        const changes=action.changes;
        if(changes.length){const detail=doc.createElement('details'),summary=doc.createElement('summary');summary.textContent='변경 내용 보기';detail.appendChild(summary);const content=doc.createElement('pre');content.textContent=changes.map(change=>`기존: ${change.before||'(비어 있음)'}\n변경: ${change.after||'(삭제)'}`).join('\n\n');detail.appendChild(content);step.appendChild(detail);}
        container.appendChild(step);
      });
    }
    function planSteps(container,plan){summarySteps(container,planSummary(plan));}
    function readonlyPlan(row,steps,state){
      const card=doc.createElement('div');card.className='h3pa-plan';
      const heading=doc.createElement('div');heading.className='h3pa-plan-head';heading.textContent=`변경안 · ${state}`;card.appendChild(heading);
      const content=doc.createElement('div');summarySteps(content,steps);card.appendChild(content);row.appendChild(card);
      return card;
    }
    function forgetRecovery(){
      recovery=null;
      try{win.sessionStorage?.removeItem(resumeKey);}catch{}
    }
    function rememberRecovery(id,snapshot,guard){
      if(!sharedMode||!sharedSession)return;
      recovery={id,session:sharedSession,created:recovery?.id===id?recovery.created:Date.now(),
        guards:guard.map(item=>({page:item.page,key:guardKey(item)})),
        controls:snapshot.controls.flatMap(entry=>{
          const key=controlKey(entry);
          return key?[{ref:entry.ref,key,value:fingerprint(entry.value)}]:[];
        })};
      try{win.sessionStorage?.setItem(resumeKey,JSON.stringify(recovery));}catch{}
    }
    async function restorePending(){
      const saved=recovery,latest=latestSharedPlan;
      if(!saved||pending||busy||executing||preparing||remoteBusy)return;
      if(saved.session!==sharedSession)return forgetRecovery();
      if(!latest||latest.state!=='확인 대기')return;
      const current=()=>recovery===saved&&latestSharedPlan===latest&&!pending&&!busy&&!executing&&!preparing&&!remoteBusy;
      const query=new URLSearchParams({id:saved.id,proposal:latest.id});
      const reply=await win.fetch('/api/production-assistant/status?'+query,{cache:'no-store'});
      if(!current())return;
      if(!reply.ok){
        if(reply.status===400||reply.status===404)forgetRecovery();
        return;
      }
      const state=await reply.json(),plan=state.production;
      if(!current()||state.state!=='done')return;
      if(state.chat_message_id!==latest.id||!plan?.actions?.length)return forgetRecovery();
      if(Number.isFinite(state.created)&&Number.isFinite(state.elapsed_s)&&Date.now()/1000-state.created-state.elapsed_s>900)return forgetRecovery();
      try{
        await win.H3ProductionBridge?.resumeReady?.();
        if(saved.guards.some(item=>item.page==='story')&&$('storyFrame'))await ensureStoryEditor(win);
        if(!current())return;
        const snapshot=collect(win,refs),guard=sourceGuard(snapshot),matching=new Map();
        for(const record of snapshot.nodes.values()){
          const key=controlKey(record.entry);
          if(key)matching.set(key,matching.has(key)?null:record);
        }
        const previous=new Map(saved.controls.map(entry=>[entry.ref,entry]));
        snapshot.nodes=new Map();
        for(const action of plan.actions){
          if(action.kind==='api')continue;
          const entry=previous.get(action.target),record=entry&&matching.get(entry.key);
          if(!record||entry.value!==fingerprint(record.entry.value))throw Error('수정할 원문이나 조작 대상이 바뀌었습니다.');
          snapshot.nodes.set(action.target,record);
        }
        const broad=usesSource(plan.actions,snapshot);
        const story=plan.actions.some(action=>action.kind==='api'&&action.path==='/api/story/save');
        const manualSourceEdit=snapshot.contexts.some(context=>context.page==='main'&&context.final_mode==='manual')&&plan.actions.some(action=>{
          const record=snapshot.nodes.get(action.target);
          return action.kind==='set'&&isPromptInput(record)&&record.entry.id!=='final';
        });
        for(const prior of saved.guards){
          if(!broad&&!(story&&prior.page==='story')&&!(manualSourceEdit&&prior.page==='main'))continue;
          const entry=guard.find(item=>item.page===prior.page);
          if(!entry||guardKey(entry)!==prior.key)throw Error('요청 후 입력값이나 사진이 바뀌었습니다.');
        }
        preflight(plan.actions,snapshot,guard);
        pending={plan,snapshot,guard};
        latest.row.replaceChildren(...Array.from(latest.row.children).filter(child=>child!==latest.card));
        showPlan(plan,latest.row);
        say('변경안을 복원했습니다. 내용을 확인하고 실행하세요.');
      }catch(error){
        if(!current())return;
        forgetRecovery();
        say(error.message+' 현재 내용으로 다시 요청해 주세요.');
      }
    }
    function showSavedStory(row,id){
      if(typeof id!=='string'||!/^[0-9a-f]{32}$/.test(id))return;
      rowEntries.get(row).story_project=id;
      const button=doc.createElement('button');button.textContent='저장된 긴 영상 프로젝트 열기';row.appendChild(button);
      button.onclick=async()=>{
        button.disabled=true;
        try{
          const editor=win.H3ProductionBridge?.page==='story'?win.H3ProductionBridge:await ensureStoryEditor(win);
          if(!editor?.openProject)throw Error('이어붙이기 편집기를 열지 못했습니다.');
          if(await editor.openProject(id)){
            $('storyTab')?.click();
            openPanel(false);
          }
        }catch(error){say(error.message);}
        finally{button.disabled=false;}
      };
    }
    function saveChat(){
      if(restoring)return;
      const draft=$('h3ProductionInput').value.slice(0,8000),inFlight=busy||executing;
      let messages=transcript.slice(-100);
      while(messages.length>1&&JSON.stringify(messages).length>750000)messages=messages.slice(1);
      if(JSON.stringify(messages).length>750000)messages=messages.map(entry=>({...entry,...(entry.plan?{plan:{...entry.plan,steps:entry.plan.steps.map(step=>({label:step.label,changes:[]}))}}:{})}));
      try{
        if(!messages.length&&!draft&&!inFlight)win.localStorage.removeItem(chatKey);
        else {
          // Store display text only: never persist executable plans, DOM targets or bindings.
          for(;;)try{win.localStorage.setItem(chatKey,JSON.stringify({version:1,messages,draft,inFlight}));break;}catch(error){if(messages.length<=1)throw error;messages=messages.slice(Math.max(1,Math.floor(messages.length/2)));}
        }
        $('h3ProductionStorage').textContent=sharedMode?'대화는 서버에 공유됩니다. 작성 중인 입력은 이 기기에만 저장합니다.':'최근 대화·입력은 이 브라우저에 저장됩니다. 새 대화로 지울 수 있습니다.';
      }catch{$('h3ProductionStorage').textContent='브라우저에 대화를 저장하지 못했습니다. 새로고침하면 최근 대화가 사라질 수 있습니다.';}
    }
    function setPlanState(state){
      $('h3ProductionPlanState').textContent=state;
      if(activePlanView?.entry?.plan)activePlanView.entry.plan.state=state;
      saveChat();
    }
    function restoreChat(){
      try{
        const raw=win.localStorage.getItem(chatKey);if(!raw)return;
        if(raw.length>1000000)throw Error('Stored chat too large');
        const data=JSON.parse(raw);if(data?.version!==1||!Array.isArray(data.messages))return;
        restoring=true;
        for(const saved of data.messages.slice(-100)){
          if(!saved||!['user','assistant'].includes(saved.role)||typeof saved.text!=='string')continue;
          const row=log(saved.role,saved.text.slice(0,8000),true,saved.id,saved.provider||'grok'),entry=rowEntries.get(row);
          if(saved.role==='assistant'){showSavedStory(row,saved.story_project);showUsage(row,saved.usage);}
          if(saved.role==='assistant'&&Array.isArray(saved.plan?.steps)){
            const steps=saved.plan.steps.slice(0,24).filter(step=>step&&typeof step.label==='string').map(step=>({label:step.label.slice(0,600),changes:(Array.isArray(step.changes)?step.changes:[]).slice(0,24).filter(change=>change&&typeof change.before==='string'&&typeof change.after==='string').map(change=>({before:change.before.slice(0,8000),after:change.after.slice(0,8000)}))}));
            const prior=String(saved.plan.state||'').slice(0,100),state=prior==='확인 대기'?'읽기 전용 · 다시 검토 필요':prior==='실행 중'?'새로고침 전 실행 중 · 상태 확인':prior||'읽기 전용';
            entry.plan={steps,state};readonlyPlan(row,steps,state);
          }
        }
        conversation=transcript.slice(-12).map(entry=>({role:entry.role,provider:entry.provider,text:(entry.text+(entry.plan?'\n[이전 변경안 기록 · '+entry.plan.state+']\n'+entry.plan.steps.map(step=>step.label+'\n'+step.changes.map(change=>'기존: '+change.before+'\n변경: '+change.after).join('\n')).join('\n'):'')).slice(0,8000)}));
        $('h3ProductionInput').value=typeof data.draft==='string'?data.draft.slice(0,8000):'';resizeComposer();scrollChat(true);
        if(data.inFlight)say('대화를 복원했습니다. 이전 요청은 자동 재실행하지 않습니다. 앱에서 처리 상태를 확인하세요.');
        else if(transcript.length)say('이 브라우저의 이전 대화를 복원했습니다. 이어서 이야기하세요.');
      }catch{say('저장된 대화를 복원하지 못했습니다. 새 대화를 시작할 수 있습니다.');}
      finally{restoring=false;}
    }
    function archivePlan(replaced=false){
      if(activePlanView){
        const state=$('h3ProductionPlanState').textContent,recorded=replaced&&state==='확인 대기'?'새 요청으로 대체됨':state;
        if(activePlanView.entry?.plan)activePlanView.entry.plan.state=recorded;
        readonlyPlan(activePlanView.row,planSummary(activePlanView.plan),recorded);
      }
      $('h3ProductionPlanHome').appendChild($('h3ProductionPlan'));$('h3ProductionPlan').hidden=true;$('h3ProductionExecute').hidden=true;activePlanView=null;saveChat();
    }
    function renderShared(data){
      restoring=true;
      try{
        archivePlan();pending=null;latestSharedPlan=null;conversation=[];transcript=[];
        $('h3ProductionLog').replaceChildren($('h3ProductionWelcome'),$('h3ProductionThinking'));$('h3ProductionWelcome').hidden=true;
        for(const saved of data.messages.slice(-100)){
          if(!saved||!['user','assistant'].includes(saved.role)||typeof saved.text!=='string')continue;
          const row=log(saved.role,saved.text.slice(0,8000),false,saved.id,saved.provider||'grok'),entry=rowEntries.get(row);entry.id=String(saved.id||'').slice(0,80);
          if(saved.role==='assistant'){showSavedStory(row,saved.story_project);showUsage(row,saved.usage);}
          if(saved.role==='assistant'&&Array.isArray(saved.plan?.steps)){
            const steps=saved.plan.steps.slice(0,24).filter(step=>step&&typeof step.label==='string').map(step=>({label:step.label.slice(0,600),changes:(Array.isArray(step.changes)?step.changes:[]).slice(0,24).filter(change=>change&&typeof change.before==='string'&&typeof change.after==='string').map(change=>({before:change.before.slice(0,8000),after:change.after.slice(0,8000)}))}));
            const prior=String(saved.plan.state||'').slice(0,100),state=prior==='확인 대기'?'읽기 전용 · 다시 검토 필요':prior;
            entry.plan={steps,state};
            const card=readonlyPlan(row,steps,state);
            if(saved===data.messages.at(-1))latestSharedPlan={id:saved.id,state:prior,row,card};
          }
        }
        $('h3ProductionWelcome').hidden=transcript.length>0;
        conversation=transcript.slice(-12).map(entry=>({role:entry.role,provider:entry.provider,text:(entry.text+(entry.plan?'\n[이전 변경안 기록 · '+entry.plan.state+']\n'+entry.plan.steps.map(step=>step.label+'\n'+step.changes.map(change=>'기존: '+change.before+'\n변경: '+change.after).join('\n')).join('\n'):'')).slice(0,8000)}));
        sharedRevision=data.revision;sharedSession=data.session_id;
        if(data.revision>0&&!data.messages.length)try{win.localStorage.removeItem(chatKey);}catch{}
      }finally{restoring=false;}
      showSharedActive(data.active);saveChat();scrollChat();replyArrived();
    }
    function showSharedActive(active){
      const wasBusy=remoteBusy;
      sharedActiveId=active&&typeof active.id==='string'?active.id:null;
      remoteBusy=!!active&&!busy&&!executing;
      if(!busy&&!executing){
        $('h3ProductionThinking').hidden=!remoteBusy;
        $('h3ProductionCancel').hidden=!remoteBusy||!sharedActiveId;
        if(remoteBusy){
          const created=Number(active.created),elapsed=Number.isFinite(created)&&created>0?Math.max(0,Math.floor(Date.now()/1000-created)):null;
          $('h3ProductionLog').appendChild($('h3ProductionThinking'));
          $('h3ProductionThinkingText').textContent=progressText(active,elapsed,'진행 중인 요청 이어보기');
          say('이전에 시작한 요청을 이어서 확인하고 있습니다. 완료되면 답변을 자동으로 표시합니다.');
        }else if(wasBusy)say('요청 처리가 끝났습니다. 대화에서 결과를 확인하고 이어서 요청하세요.');
        for(const id of ['h3ProductionSend','h3ProductionNew','h3ProductionExecute','h3ProductionEffort','h3ProductionProvider'])$(id).disabled=remoteBusy;
      }
    }
    async function getShared(){
      const query=Number.isInteger(sharedRevision)&&sharedSession?'?revision='+sharedRevision+'&session='+encodeURIComponent(sharedSession):'';
      const response=await win.fetch('/api/production-assistant/conversation'+query,{cache:'no-store'});
      if(response.status===404)return null;
      const data=await response.json();
      const unchanged=data.unchanged===true&&data.revision===sharedRevision&&data.session_id===sharedSession;
      if(!response.ok||!Number.isInteger(data.revision)||!unchanged&&!Array.isArray(data.messages)||typeof data.session_id!=='string')throw Error('공유 대화를 불러오지 못했습니다. 연결을 확인해 주세요.');
      return data;
    }
    async function bootShared(){
      try{
        let data=await getShared();if(data===null){sharedMode=false;replyArrived();return;}
        sharedMode=true;
        if(data.revision===0&&!data.messages.length&&transcript.length){
          try{data=await post('/api/production-assistant/conversation',{operation:'import',revision:0,messages:transcript});}
          catch{data=await getShared();if(!data)throw Error('공유 대화를 불러오지 못했습니다.');}
        }
        renderShared(data);
        if(!data.active)say('서버의 공통 대화를 불러왔습니다. 다른 기기에서도 이어서 볼 수 있습니다.');
        try{await restorePending();}catch{}
      }catch{sharedMode=true;$('h3ProductionStorage').textContent='공유 대화를 불러오지 못했습니다. 연결되면 다시 동기화합니다.';}
    }
    async function syncShared(){
      if(sharedMode===false)return true;
      if(busy||executing)return false;
      if(syncPromise)return syncPromise;
      syncPromise=(async()=>{
        try{
          let data=await getShared();if(!data)throw Error('공유 대화를 사용할 수 없습니다.');
          if(busy||executing||preparing)return false;
          if(sharedRevision===null&&data.revision===0&&!data.messages.length&&transcript.length){
            try{data=await post('/api/production-assistant/conversation',{operation:'import',revision:0,messages:transcript});}
            catch{data=await getShared();if(!data)throw Error('공유 대화를 사용할 수 없습니다.');}
          }
          sharedMode=true;
          if(data.session_id===sharedSession&&data.revision<sharedRevision)return true;
          if(data.revision!==sharedRevision||data.session_id!==sharedSession)renderShared(data);else showSharedActive(data.active);
          try{await restorePending();}catch{}
          return true;
        }catch{$('h3ProductionStorage').textContent='서버 연결을 확인해 주세요. 대화를 덮어쓰지 않았습니다.';return false;}
        finally{syncPromise=null;}
      })();
      return syncPromise;
    }
    function showPlan(plan,row){
      activePlanView={plan,row,entry:rowEntries.get(row)};activePlanView.entry.plan={steps:planSummary(plan),state:'확인 대기'};setPlanState('확인 대기');planSteps($('h3ProductionPlanSteps'),plan);
      $('h3ProductionPlanActions').appendChild($('h3ProductionExecute'));row.appendChild($('h3ProductionPlan'));$('h3ProductionPlan').hidden=false;$('h3ProductionExecute').hidden=false;scrollChat();
    }
    const setBusy=value=>{
      busy=value;for(const id of ['h3ProductionSend','h3ProductionNew','h3ProductionExecute','h3ProductionEffort','h3ProductionProvider'])$(id).disabled=value||remoteBusy;
      $('h3ProductionCancel').hidden=!value||executing;$('h3ProductionThinking').hidden=!value;
      $('h3ProductionThinkingText').textContent=executing?'앱에 변경을 전달하고 있어요':'도우미가 확인하고 있어요';
      if(value){$('h3ProductionLog').appendChild($('h3ProductionThinking'));scrollChat();}
      toggle.textContent=value?providerName(currentProvider())+' · 처리 중':toggleLabel();
      saveChat();
    };
    function resizeComposer(){const input=$('h3ProductionInput');input.style.height='auto';input.style.height=Math.max(64,Math.min(200,Number(input.scrollHeight)||64))+'px';}
    $('h3ProductionInput').addEventListener('input',event=>{resizeComposer();saveChat();event.stopImmediatePropagation?.();});
    $('h3ProductionInput').addEventListener('change',event=>event.stopImmediatePropagation?.());
    for(const id of ['h3ProductionApplyPrompt','h3ProductionAuto'])$(id).addEventListener('input',event=>event.stopImmediatePropagation?.());
    panel.addEventListener('input',event=>event.stopPropagation?.());panel.addEventListener('change',event=>event.stopPropagation?.());
    const coarse=()=>!!win.matchMedia?.('(pointer: coarse)').matches;
    if(coarse())$('h3ProductionKeyHint').textContent='여러 줄 입력 · 보내기 버튼으로 전송';
    function viewport(){
      const view=win.visualViewport;
      if(view){panel.style.setProperty?.('--h3pa-view-height',view.height+'px');panel.style.setProperty?.('--h3pa-view-top',view.offsetTop+'px');}
    }
    function openPanel(open,persist=true){
      syncBulkButton();
      panel.hidden=!open;toggle.hidden=open;doc.body.classList?.toggle('h3pa-open',open);toggle.setAttribute('aria-expanded',String(open));
      viewport();if(open){scrollChat();acknowledge();}if(persist)try{win.localStorage.setItem('h3simple.productionAssistant.open.v1',String(open));}catch{}
      win.dispatchEvent?.(new win.Event('resize'));
    }
    win.visualViewport?.addEventListener('resize',viewport);win.visualViewport?.addEventListener('scroll',viewport);win.addEventListener?.('resize',viewport);
    $('h3ProductionApplyPrompt').checked=true;
    try{$('h3ProductionApplyPrompt').checked=win.localStorage.getItem('h3simple.productionAssistant.applyPrompt.v1')!=='false';}catch{}
    $('h3ProductionApplyPrompt').onchange=event=>{event?.stopImmediatePropagation?.();try{win.localStorage.setItem('h3simple.productionAssistant.applyPrompt.v1',String($('h3ProductionApplyPrompt').checked));}catch{}};
    try{$('h3ProductionAuto').checked=win.localStorage.getItem('h3simple.productionAssistant.auto.v1')==='true';}catch{}
    $('h3ProductionAuto').onchange=event=>{event?.stopImmediatePropagation?.();try{win.localStorage.setItem('h3simple.productionAssistant.auto.v1',String($('h3ProductionAuto').checked));}catch{}};
    toggle.setAttribute('aria-controls','h3ProductionPanel');
    toggle.onclick=()=>{openPanel(true);if(!coarse())$('h3ProductionInput').focus?.({preventScroll:true});};
    const composer=$('h3ProductionInput'),defaultPlaceholder=composer.placeholder;
    win.H3ProductionAssistant={
      openStory(){
        storyComposer=true;
        openPanel(true);
        composer.placeholder='목표 길이와 원하는 흐름을 적어 주세요. 예: 총 30초, 첫 장면부터 마지막 장면까지…';
        if(!coarse())composer.focus?.({preventScroll:true});
      }
    };
    $('h3ProductionClose').onclick=()=>openPanel(false);
    $('h3ProductionExpand').onclick=()=>{full=!full;doc.body.classList?.toggle('h3pa-full',full);$('h3ProductionExpand').textContent=full?'분할 보기':'넓게';$('h3ProductionExpand').setAttribute('aria-pressed',String(full));win.dispatchEvent?.(new win.Event('resize'));scrollChat();};
    let opened=Number(win.innerWidth||0)>=1280;try{const saved=win.localStorage.getItem('h3simple.productionAssistant.open.v1');if(saved==='true'||saved==='false')opened=saved==='true';}catch{}openPanel(opened,false);
    for(const [id,message] of [['h3ProductionExample1','현재 최종 프롬프트와 설정을 설명해줘.'],['h3ProductionExample2','대기 1번의 최종 프롬프트를 가져와 현재 내용과 비교해줘. 변경하지 마.'],['h3ProductionExample3','현재 동작이 영상 길이 안에서 자연스럽게 가능한지 검토해줘.']])$(id).onclick=()=>{const input=$('h3ProductionInput');input.value=input.value.trim()?input.value+'\n'+message:message;resizeComposer();saveChat();input.focus?.({preventScroll:true});};
    $('h3ProductionNew').onclick=async()=>{
      await sharedInit;if(busy||executing)return;
      if(sharedMode){
        try{const data=await post('/api/production-assistant/conversation',{operation:'clear',revision:sharedRevision});renderShared(data);}
        catch(error){await syncShared();return say(error.message);}
      }
      forgetRecovery();archivePlan();conversation=[];transcript=[];pending=null;$('h3ProductionInput').value='';resizeComposer();saveChat();$('h3ProductionLog').replaceChildren($('h3ProductionWelcome'),$('h3ProductionThinking'));$('h3ProductionWelcome').hidden=false;follow=true;$('h3ProductionLatest').hidden=true;say('새 대화를 시작합니다. 화면 입력과 대기열은 그대로입니다.');
    };
    $('h3ProductionCancel').onclick=async()=>{const id=job||sharedActiveId;if(id){$('h3ProductionCancel').disabled=true;try{await post('/api/prompt-helper/cancel',{id});say('도우미 요청을 취소하고 있습니다. 영상 생성은 유지합니다.');if(!busy&&!executing)await syncShared();}catch(error){say(error.message);}finally{$('h3ProductionCancel').disabled=false;}}};
    async function applyPromptEdits(item){
      const batch=item.plan.actions.length>1;
      const claim={plan_id:item.plan.plan_id,...(batch?{batch:true}:{index:0})};
      const reply=await post('/api/production-assistant/claim',claim);
      if(reply.already_claimed)throw Error('이미 실행 요청한 변경안입니다. 상태를 확인해 주세요.');
      const actions=batch?reply.actions:[reply.action],changes=new Map();
      try{
        preflight(actions,item.snapshot,item.guard);
        for(const action of actions){
          const record=item.snapshot.nodes.get(action.target);
          const previous=changes.get(record)??record.entry.value;
          changes.set(record,replaceOne(previous,action.before,action.value));
        }
        for(const [record,value] of changes)setControl(record,{before:record.entry.value,value});
        item.snapshot.bridges.find(entry=>entry.page==='main')?.bridge.flushPromptEdits?.();
      }catch(error){
        try{await post('/api/production-assistant/finish',{...claim,ok:false});}catch{}
        throw error;
      }
      await post('/api/production-assistant/finish',{...claim,ok:true});
      return changes.size;
    }
    async function execute(){
      if(!pending||busy||executing)return;
      await sharedInit;if(sharedMode&&!(await syncShared()))return say('공유 대화를 확인한 뒤 다시 실행해 주세요.');
      if(!pending||remoteBusy)return say('다른 기기에서 대화가 갱신됐습니다. 새 변경안을 요청해 주세요.');
      const item=pending;pending=null;executing=true;setPlanState('실행 중');setBusy(true);$('h3ProductionExecute').hidden=true;
      let completed=0,keptCurrentStory=false;
      const appliedValues=new Map();
      const promptOnly=item.plan.actions.every(action=>action.kind==='set'&&isPromptInput(item.snapshot.nodes.get(action.target)));
      try{
        preflight(item.plan.actions,item.snapshot,item.guard);
        forgetRecovery();
        if(promptOnly){
          const changed=await applyPromptEdits(item);
          setPlanState('입력에 반영됨');log('assistant',`${changed}개 입력칸에 변경을 반영했습니다.`);say('입력에 반영했습니다.');
          return;
        }
        for(let index=0;index<item.plan.actions.length;index++){
          const claimed=await post('/api/production-assistant/claim',{plan_id:item.plan.plan_id,index});
          if(claimed.already_claimed)throw Error('이미 실행 요청한 변경안입니다. 상태를 확인해 주세요.');
          const action=claimed.action;
          try{
            if(action.kind==='api'&&action.path===LORA_ACTION){
              const args=JSON.parse(action.args),editor=item.snapshot.bridges.find(entry=>entry.page===args.page)?.bridge;
              if(!editor?.applyLoras)throw Error('LoRA를 바꿀 화면을 찾지 못했습니다. 화면을 새로고침한 뒤 다시 요청해 주세요.');
              await editor.applyLoras(args);
              await post('/api/production-assistant/finish',{plan_id:item.plan.plan_id,index,ok:true});
            }else if(action.kind==='api'){
              const bindings={};for(const entry of item.snapshot.bridges){const values=entry.bridge.bindings?.()||{};Object.defineProperties(bindings,Object.getOwnPropertyDescriptors(values));}
              const args=bindArgs(JSON.parse(action.args),bindings);
              if(index===0&&action.path==='/api/story/save')checkSources(item.guard.filter(entry=>entry.page==='story'));
              const storyGuard=action.path==='/api/story/save'?sourceGuard({bridges:item.snapshot.bridges.filter(entry=>entry.page==='story')}):[];
              const bulk=action.path==="/api/queue/bulk-edit"||action.path==="/api/production-assistant/patch-queue"&&(args.all_pending||Array.isArray(args.ids));
              if(bulk)win.H3BulkProgress?.prepare();
              const result=await post('/api/production-assistant/execute',{plan_id:item.plan.plan_id,index,args});
              if(!result.ok)throw Error(result.receipt?.message||'실행 결과를 확인하지 못했습니다.');
              if(bulk)win.H3BulkProgress?.complete(result.result||{});
              if(result.result?.failed?.length)throw Error(`일부 항목 ${result.result.failed.length}건은 적용하지 못했습니다. 앱의 대상별 상태를 확인해 주세요.`);
              try{checkSources(storyGuard);}catch{keptCurrentStory=true;}
              for(const entry of item.snapshot.bridges)if(!keptCurrentStory||entry.page!=='story')entry.bridge.afterApi?.(action.path,result.result);
            }else{
              const record=item.snapshot.nodes.get(action.target);
              if(!record||record.node.isConnected===false)throw Error('화면의 대상이 사라졌습니다.');
              if(action.kind==='set'){
                checkActionEditor(record,item.snapshot);
                appliedValues.set(action.target,setControl(record,action,appliedValues.get(action.target)??record.entry.value));
              }else clickControl(record);
              await post('/api/production-assistant/finish',{plan_id:item.plan.plan_id,index,ok:true});
            }
          }catch(error){win.H3BulkProgress?.uncertain();if(action.kind!=='api'||action.path===LORA_ACTION)try{await post('/api/production-assistant/finish',{plan_id:item.plan.plan_id,index,ok:false});}catch{}throw error;}
          completed++;say(`${completed}/${item.plan.actions.length} 요청 전달`);
        }
        for(const entry of item.snapshot.bridges)entry.bridge.refresh?.();
        setPlanState('앱에 전달됨');log('assistant',`${completed}개 변경·실행 요청을 앱에 전달했습니다. 생성·재생·파일 선택은 화면의 진행 상태를 확인하세요.`);say(keptCurrentStory?'서버에 저장했습니다. 저장 중 바꾼 화면 입력은 유지했습니다.':'처리했습니다.');
      }catch(error){setPlanState('중단 · 상태 확인');say(`중단: ${error.message} 이미 전달된 요청은 앱 상태를 확인하세요.`);log('assistant',`실행 결과: ${error.message} 일부 요청이 이미 처리됐을 수 있으므로 자동 재시도하지 않습니다.`);}
      finally{executing=false;setBusy(false);}
    }
    $('h3ProductionExecute').onclick=execute;
    $('h3ProductionSend').onclick=async()=>{
      const startScrollRevision=scrollRevision;await sharedInit;if(busy||executing||preparing)return;if(sharedMode&&!(await syncShared()))return say('공유 대화를 확인한 뒤 다시 요청해 주세요.');if(remoteBusy||preparing)return say('현재 응답이 끝난 뒤 이어서 요청해 주세요.');const message=$('h3ProductionInput').value.trim();if(!message)return say('요청을 적어 주세요.');
      const frame=$('storyFrame');
      const followup=/^(?:응|ㅇㅇ?|그래|좋아|그렇게(?:\s*(?:해줘|해|적용해줘))?|계속(?:해줘)?|(?:그대로\s*)?(?:반영|적용)(?:해줘|해)?)[.!\s]*$/;
      const prior=matchingTurns().findLast(turn=>turn.role==='user'&&!followup.test(turn.text));
      const story=storyComposer||!!frame&&!frame.hidden||win.H3ProductionBridge?.page==='story'||wantsStory(message)||(followup.test(message)&&wantsStory(prior?.text||''));
      let snapshot,guard;
      preparing=true;providerPicker.disabled=true;
      try{
        if(story&&frame){
          if(!frame.contentWindow?.H3ProductionBridge)say('이어붙이기 편집기를 연결하고 있습니다…');
          await ensureStoryEditor(win);
        }
        if(win.H3ProductionBridge?.page==='story'&&await win.H3ProductionBridge.ready===false)
          throw Error('이어붙이기 편집기를 초기화하지 못했습니다. 잠시 뒤 다시 요청해 주세요.');
        const compose=storyComposer&&isWholeStoryBrief(message);
        if(compose){
          const editor=frame?frame.contentWindow?.H3ProductionBridge:win.H3ProductionBridge;
          say('현재 프로젝트를 저장한 뒤 제작 도우미에게 전달합니다.');
          await editor?.prepareComposition?.();
        }
        snapshot=collect(win,refs,story,compose?'story':null);
        if(story){
          const context=snapshot.contexts.find(item=>item.page==='story');
          if(context){
            context.requested_story=true;
            if(compose)context.compose_story=true;
          }
        }
        guard=sourceGuard(snapshot);
      }catch(error){return say(error.message);}
      finally{preparing=false;providerPicker.disabled=busy||remoteBusy;}
      const previous=matchingTurns(),auto=$('h3ProductionAuto').checked,autoPrompt=$('h3ProductionApplyPrompt').checked,effort=$('h3ProductionEffort').value||'medium',began=Date.now();let proposal=null;if(pending&&previous.length){try{preflight(pending.plan.actions,pending.snapshot,pending.guard);proposal={actions:pending.plan.actions};}catch{}}
      forgetRecovery();archivePlan(true);pending=null;
      const sentRow=log('user',message,startScrollRevision===scrollRevision);$('h3ProductionInput').value='';resizeComposer();setBusy(true);say('현재 화면과 필요한 앱 정보를 확인하고 있습니다…');
      let reconnect=false;
      try{
        const storyDefinition=snapshot.bridges.find(entry=>entry.page==='story')?.bridge.storyDefinition?.();
        let storyTarget=null;
        if(frame&&!storyDefinition)try{storyTarget=win.localStorage.getItem('h3.story.current');}catch{}
        const started=await post('/api/production-assistant/start',{message,provider:currentProvider(),effort,story_connector:!!frame,...(storyTarget!==null?{story_target:storyTarget}:{}),...(storyDefinition?{story_definition:storyDefinition}:{}),...(sharedMode?{chat_revision:sharedRevision}:{}),controls:snapshot.controls,contexts:snapshot.contexts,conversation:previous,...(proposal?{proposal}:{})});job=started.id;if(sharedMode&&Number.isInteger(started.chat_revision)){sharedRevision=started.chat_revision;rowEntries.get(sentRow).id=started.chat_user_id;}
        rememberRecovery(job,snapshot,guard);
        storyComposer=false;composer.placeholder=defaultPlaceholder;
        let storyAttached=false;
        while(job){
          const response=await win.fetch('/api/production-assistant/status?id='+encodeURIComponent(job),{cache:'no-store'}),state=await response.json();
          if(!response.ok)throw Error(state.error||'도우미 상태를 확인하지 못했습니다.');
          if(!['done','error','cancelled'].includes(state.state)){const status=progressText(state,(Date.now()-began)/1000,effortLabels[effort]);$('h3ProductionThinkingText').textContent=status;say(status);}
          if(state.phase==='connect_story'&&!storyAttached&&state.state==='generating'){
            storyAttached=true;
            const id=job;
            try{
              await ensureStoryEditor(win);
              const connected=collect(win,refs,true,'story');
              const context=connected.contexts.find(item=>item.page==='story');
              const bridge=connected.bridges.find(item=>item.page==='story');
              if(!context||!bridge)throw Error('이어붙이기 편집기를 불러오지 못했어요.');
              const controls=connected.controls.filter(item=>item.page==='story');
              const storySnapshot={controls,contexts:[context],bridges:[bridge],
                nodes:new Map(controls.map(item=>[item.ref,connected.nodes.get(item.ref)]))};
              const storyGuard=sourceGuard(storySnapshot);
              const reply=await post('/api/production-assistant/attach-story',{id,controls,contexts:[context],story_definition:bridge.bridge.storyDefinition?.()});
              if(reply.attached){
                snapshot={controls:snapshot.controls.filter(item=>item.page!=='story').concat(controls),
                  contexts:snapshot.contexts.filter(item=>item.page!=='story').concat(context),
                  bridges:snapshot.bridges.filter(item=>item.page!=='story').concat(bridge),
                  nodes:new Map([...snapshot.nodes].filter(([,record])=>record.entry.page!=='story').concat([...storySnapshot.nodes]))};
                guard=guard.filter(item=>item.page!=='story').concat(storyGuard);
                rememberRecovery(job,snapshot,guard);
              }
            }catch{
              await post('/api/production-assistant/attach-story',{id,unavailable:true});
            }
          }
          if(state.state==='done'){
            const plan=state.production,row=log('assistant',plan.reply,true,state.chat_message_id);if(sharedMode&&Number.isInteger(state.chat_revision)){sharedRevision=state.chat_revision;rowEntries.get(row).id=state.chat_message_id;}
            showUsage(row,state.usage);
            if(plan.actions.length){pending={plan,snapshot,guard};showPlan(plan,row);}
            else forgetRecovery();
            say(plan.actions.length?'변경안을 확인하거나 실행하세요.':'답변을 받았습니다.');
            if(state.story_result){
              showSavedStory(row,state.story_result.id);
              say('긴 영상 초안을 프로젝트에 저장했습니다.');
              const editor=guard.find(entry=>entry.page==='story');
              if(editor)try{checkSources([editor]);editor.bridge.afterApi?.('/api/story/save',state.story_result);}catch{
                say('서버에 저장했습니다. 화면에서 수정 중인 입력은 유지했습니다.');
              }
              saveChat();
            }
            if(state.chat_error)$('h3ProductionStorage').textContent=state.chat_error;
            if(plan.actions.length&&(auto&&plan.auto_eligible||autoPrompt&&plan.auto_prompt)){setBusy(false);await execute();}
            break;
          }
          if(['error','cancelled'].includes(state.state)){
            forgetRecovery();throw Error(state.error||'도우미 요청이 중단됐습니다.');
          }
          await new Promise(resolve=>win.setTimeout(resolve,600));
        }
      }catch(error){
        if(job&&recovery?.id===job){
          reconnect=true;say('연결을 다시 확인하는 중입니다. 기존 요청을 이어서 불러옵니다.');
        }else{
          say(error.message);log('assistant',error.message);
          if(!$('h3ProductionInput').value.trim()){$('h3ProductionInput').value=message;resizeComposer();saveChat();}
        }
      }
      finally{job=null;setBusy(false);if(reconnect)syncShared();}
    };
    restoreChat();try{const draft=win.localStorage.getItem(draftKey);if(draft!==null){$('h3ProductionInput').value=draft.slice(0,8000);resizeComposer();}}catch{}const sharedInit=bootShared();win.addEventListener?.('pagehide',saveChat);
    win.setInterval?.(()=>{if(!doc.hidden&&!busy&&!executing)syncShared();},2000);
    doc.addEventListener?.('visibilitychange',()=>{if(!doc.hidden&&!busy&&!executing)syncShared();});
    $('h3ProductionInput').addEventListener('keydown',event=>{if(event.isComposing||event.keyCode===229||busy||event.key!=='Enter')return;if(event.ctrlKey||event.metaKey||!event.shiftKey&&!coarse()){event.preventDefault();event.stopPropagation?.();$('h3ProductionSend').click();}});
    return {ready:sharedInit,sync:syncShared};
  }
  return {CHAT_STYLES,progressText,valueOf,replaceOne,bindArgs,collect,sourceGuard,checkSources,preflight,setControl,clickControl,mount};
});
