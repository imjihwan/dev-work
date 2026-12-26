/* Shared video LoRA browser. Selections stay local until Apply. */
window.H3Lora = (() => {
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const key = 'h3.videoLora.v1';
  const prefs = () => { try {return JSON.parse(localStorage.getItem(key)) || {};} catch {return {};} };
  const remember = v => {try {localStorage.setItem(key,JSON.stringify(v));} catch {}};
  // 즐겨찾기·그룹은 서버에 두어 PC와 휴대폰이 함께 쓴다. 정렬·표시 방식은 브라우저별로 둔다.
  const shared = {rev:null,favorites:new Set(),groups:new Map()};
  const pairs = items => (items||[]).map(x=>Array.isArray(x)?x:[x,null]);      // 예전 그룹에는 강도가 없다
  function adopt(data){
    shared.rev=data.rev;shared.favorites=new Set(data.favorites||[]);
    shared.groups=new Map((data.groups||[]).map(([name,items])=>[name,pairs(items)]));
  }
  async function send(){
    const response=await fetch('/api/lora-prefs',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({rev:shared.rev,favorites:[...shared.favorites],groups:[...shared.groups].map(([n,items])=>[n,items.map(([x,v])=>[x,v??1])])})});
    const data=await response.json();
    if(response.status===409){adopt(data);return false;}
    if(!response.ok)throw Error(data.error||'즐겨찾기를 저장하지 못했습니다.');
    shared.rev=data.rev;return true;
  }
  let saving=Promise.resolve();
  function change(edit){
    edit();
    const result=saving.then(async()=>{
      if(shared.rev===null)throw Error('서버의 즐겨찾기를 아직 읽지 못했습니다. 창을 다시 열어 주세요.');
      edit();      // 앞선 조회가 목록을 바꿨을 수 있다. 모든 변경은 두 번 적용해도 결과가 같다
      for(let attempt=0;attempt<3;attempt++){
        if(await send())return;
        edit();      // 다른 기기가 먼저 바꿨다: 최신 목록에 이번 변경만 다시 적용한다
      }
      throw Error('다른 기기에서 계속 변경 중입니다. 잠시 뒤 다시 시도해 주세요.');
    });
    saving=result.catch(()=>{});
    return result;
  }
  async function loadShared(strength){
    // 저장과 같은 줄에 세운다: 늦게 온 조회 결과가 방금 바꾼 내용을 되돌리지 않는다
    const loading=saving.then(async()=>{
      const response=await fetch('/api/lora-prefs',{cache:'no-store'});
      const data=await response.json();if(!response.ok)throw Error(data.error||'즐겨찾기를 읽지 못했습니다.');
      adopt(data);
    });
    saving=loading.catch(()=>{});
    await loading;
    const old=prefs();
    if(!old.shared&&(old.favorites?.length||old.groups?.length)){      // 이 브라우저에만 있던 목록을 한 번 합친다
      await change(()=>{
        for(const n of old.favorites||[])shared.favorites.add(n);
        for(const [name,items] of old.groups||[])if(!shared.groups.has(name))shared.groups.set(name,pairs(items).map(([n,v])=>[n,v??strength(n)]));
      });
    }
    remember({...prefs(),shared:true});
  }
  const title = c => c.guide?.title || c.civitai?.model_name || c.name.split(/[\\/]/).pop().replace(/\.safetensors$/i,'');
  const cat = c => c.guide?.category || '기타';
  const summary = c => c.guide?.summary || '';
  const tags = c => [...new Set([...(c.guide?.words||[]),...(c.civitai?.trained_words||[]),...(c.user?.trigger||'').split(',')].map(t=>t.trim()).filter(Boolean))];
  function link(c){
    const url=c?.guide?.url || c?.civitai?.url;
    if(!/^https:\/\/(civitai\.(?:com|red)|huggingface\.co)\//i.test(url||''))return '';
    return '<a class="hl-link" target="_blank" rel="noopener noreferrer" href="'+esc(url)+'">'+(url.includes('huggingface.co/')?'배포처':'원본·예제')+' ↗</a>';
  }
  function fits(c,mode,profile){
    const g=c.guide||{},m=g.modes||c.auto?.modes;
    return c.auto?.h3===true && (!m?.length || m.includes(mode==='I2VA'?'FL2VA':mode)) && (!g.profile||g.profile===profile);
  }
  // 제작 도우미가 제안한 변경을 현재 선택에 합친다. 적지 않은 LoRA는 그대로 둔다
  function change(cards,selected,edit,mode,profile){
    const next=new Map(selected.map(x=>[x.name,x.strength]));
    for(const name of edit.remove||[])next.delete(name);
    for(const {name,strength} of edit.set||[]){
      const card=cards.find(c=>c.name===name);
      if(!next.has(name)){
        if(!card)throw Error('설치된 LoRA에서 찾지 못했습니다. '+name);
        if(!fits(card,mode,profile))throw Error('지금 모델이나 생성 방식과 맞지 않는 LoRA입니다. '+title(card));
      }
      if(!Number.isFinite(strength)||strength<0||strength>2)throw Error('LoRA 강도는 0에서 2 사이로 지정해 주세요.');
      next.set(name,strength);
    }
    if(next.size>10)throw Error('LoRA는 최대 10개까지 쓸 수 있습니다.');
    return [...next].map(([name,strength])=>({name,strength}));
  }
  function meta(c){
    const g=c.guide||{}, modes=g.modes||c.auto?.modes||[];
    return [g.profile==='eros_max_v1'?'Eros Max V1':'H3',modes.length===1?(modes[0]==='REF2VA'?'참조 사진':'첫·끝 장면'):'',c.auto?.turbo?'가속':''].filter(Boolean).join(' · ');
  }
  function stats(c){
    const s=c.guide?.stats||{}, n=v=>Number(v).toLocaleString('ko-KR');
    return [s.rank?'종합 '+s.rank+'위':'',s.batch?s.batch+'차 '+s.position+'위':'',s.likes!=null?'👍 '+n(s.likes):'',s.dislikes!=null?'👎 '+n(s.dislikes):'',s.downloads!=null?'다운로드 '+n(s.downloads):'',s.released?'공개 '+s.released:'',s.updated?'업데이트 '+s.updated:''].filter(Boolean).map(t=>'<span>'+esc(t)+'</span>').join('');
  }
  const sortValue = (c,by) => {
    const s=c.guide?.stats||{};
    if(by==='rank')return s.rank??Infinity;
    if(by==='name')return 0;
    if(by==='released'||by==='updated')return s[by] ? -Number(String(s[by]).replace('.','')) : Infinity;
    return s[by]==null?Infinity:-Number(s[by]);
  };
  function order(a,b,by){
    return sortValue(a,by)-sortValue(b,by)||title(a).localeCompare(title(b),'ko',{numeric:true})||a.name.localeCompare(b.name);
  }
  function open(opts){
    // The story iframe grows to match its document. Use the actual viewport for the picker.
    if(window.parent!==window && window.parent===window.top){
      let host;
      try { host=window.parent.H3Lora; } catch {}
      if(host)return host.open(opts);
    }
    if(document.querySelector('.hl-dialog'))return;
    const conf=prefs(),openDetails=new Set();
    const chosen=new Map(opts.selected.map(x=>[x.name,x.strength]));
    const dlg=document.createElement('dialog');
    dlg.className='hl-dialog';dlg.setAttribute('aria-label','영상 LoRA 라이브러리');
    dlg.innerHTML=`<div class="hl-shell"><header><div><b>LoRA 라이브러리</b><small>${esc(opts.mode==='REF2VA'?'참조 사진':'첫·끝 장면')} · 호환 파일만 표시</small></div>
      <button type="button" class="hl-cancel" aria-label="닫기">✕</button></header>
      <div class="hl-tools">
       <input type="search" class="hl-q" placeholder="이름, 용도, 트리거, 파일명 검색" aria-label="LoRA 검색">
       <select class="hl-sort" aria-label="정렬"><option value="rank">종합 순위순</option><option value="likes">좋아요순</option><option value="downloads">다운로드순</option><option value="released">공개일순</option><option value="updated">업데이트순</option><option value="name">이름순</option></select>
       <select class="hl-group" aria-label="그룹 표시"><option value="none">한 목록</option><option value="category">용도별 그룹</option><option value="batch">목록별 그룹</option></select>
       <div class="hl-tabs"></div></div>
      <div class="hl-line"><span class="hl-count"></span><button class="hl-use" hidden>그룹 추가</button><button class="hl-save">그룹 저장</button><button class="hl-delete" hidden>그룹 삭제</button><button class="hl-install">파일 설치</button><input type="file" accept=".safetensors" multiple hidden></div>
      <div class="hl-msg" role="status" hidden></div><div class="hl-results"></div>
      <footer><div class="hl-tray"></div><div class="hl-actions"><span class="hl-qty"></span><button class="hl-reset">선택 해제</button><button class="hl-apply">적용</button></div></footer></div>`;
    document.body.append(dlg);
    const $=s=>dlg.querySelector(s), results=$('.hl-results'),sort=$('.hl-sort'),group=$('.hl-group'),q=$('.hl-q');
    const say=t=>{$('.hl-msg').textContent=t;$('.hl-msg').hidden=!t;};
    let tab='all', cards=[], all=[], closed=new Set();
    function sync(){
      all=opts.cards(); cards=all.filter(c=>fits(c,opts.mode,opts.profile));
    }
    sync();
    sort.value=conf.sort||'rank';group.value=conf.group||'none';
    const save=()=>remember({...prefs(),sort:sort.value,group:group.value});
    const strengthOf=n=>all.find(c=>c.name===n)?.effective?.strength??1;
    const store=edit=>change(edit).catch(error=>say(error.message)).finally(()=>{if(dlg.isConnected)draw();});
    const matchTab=(c,k)=> k==='all'||(k==='fav'&&shared.favorites.has(c.name))||(k==='on'&&chosen.has(c.name))||
      (k==='top'&&c.guide?.stats?.rank)||(k==='cat:'+cat(c))||(k.startsWith('g:')&&shared.groups.get(k.slice(2))?.some(([n])=>n===c.name));
    function draw(reset=false){
      const top=reset?0:results.scrollTop;
      const filters=[['all','전체'],['on','선택'],['fav','★ 즐겨찾기'],['top','종합 30'],...[...shared.groups.keys()].map(n=>['g:'+n,'▣ '+n]),...[...new Set(cards.map(cat))].sort().map(n=>['cat:'+n,n])];
      const tabs=$('.hl-tabs'),old=tabs.scrollLeft;
      tabs.innerHTML=filters.map(([k,t])=>`<button data-tab="${esc(k)}" aria-pressed="${k===tab}">${esc(t)} ${cards.filter(c=>matchTab(c,k)).length}</button>`).join('');
      tabs.scrollLeft=old;
      $('.hl-use').hidden=$('.hl-delete').hidden=!tab.startsWith('g:');
      $('.hl-install').hidden=tab.startsWith('g:');
      const query=q.value.toLowerCase().trim().split(/\s+/);
      const filtered=cards.filter(c=>matchTab(c,tab)&&query.every(s=>[title(c),c.name,cat(c),summary(c),meta(c),...tags(c)].join(' ').toLowerCase().includes(s))).sort((a,b)=>order(a,b,sort.value));
      $('.hl-count').textContent=filtered.length+'개';
      $('.hl-qty').textContent='선택 '+chosen.size+' / 10';
      const invalid=[...chosen.keys()].filter(n=>!cards.some(c=>c.name===n));
      $('.hl-tray').innerHTML=[...chosen].map(([n,v])=>{const c=all.find(x=>x.name===n),bad=invalid.includes(n),label=esc(c?title(c):n);
        return `<span class="hl-chip${bad?' hl-bad':''}"><span>${bad?'호환 안 됨 · ':''}${label}</span><input type="number" data-strength="${esc(n)}" value="${esc(v)}" min="0" max="2" step="0.05" aria-label="${label} 강도"><button data-remove="${esc(n)}" aria-label="${label} 선택 해제">×</button></span>`;}).join('');
      $('.hl-apply').disabled=invalid.length>0 || chosen.size>10;
      const sets=new Map();
      for(const c of filtered){
        const s=c.guide?.stats||{};
        const k=group.value==='category'?cat(c):group.value==='batch'?(s.batch?s.batch+'차 목록':s.rank?'종합 목록':'기존 및 기타'):'';
        if(!sets.has(k))sets.set(k,[]);sets.get(k).push(c);
      }
      const row=c=>{
        const g=c.guide||{},n=esc(c.name),on=chosen.has(c.name),favorite=shared.favorites.has(c.name),words=tags(c);
        const desc=c.civitai?.description;
        return `<article class="hl-card ${on?'hl-picked':''}"><div class="hl-heading">
          <button data-fav="${n}" aria-pressed="${favorite}" aria-label="${esc(title(c))} 즐겨찾기">${favorite?'★':'☆'}</button>
          <strong>${esc(title(c))}</strong><button data-pick="${n}" aria-pressed="${on}">${on?'✓ 선택됨':'+ 선택'}</button></div>
          <div class="hl-tags">${esc(cat(c))} · ${esc(meta(c))}</div>
          <p>${esc(summary(c))}</p><div class="hl-stats">${stats(c)}</div>
          <div class="hl-bottom"><details data-details="${n}" ${openDetails.has(c.name)?'open':''}><summary>상세 정보</summary><small>${n}</small>
          <p>기본 강도 ${esc(c.effective?.strength??1)}</p>
          ${words.length?'<p>트리거 · '+esc(words.join(', '))+'</p>':''}
          ${g.example?'<p>공개 예제</p><pre>'+esc(g.example)+'</pre>':''}
          ${desc?'<pre>'+esc(desc)+'</pre>':''}</details>${link(c)}</div></article>`;
      };
      results.innerHTML=[...sets].map(([k,items])=>`<section>${k?`<button class="hl-collapse" data-collapse="${esc(k)}" aria-expanded="${!closed.has(k)}">${closed.has(k)?'▸':'▾'} ${esc(k)} · ${items.length}</button>`:''}${closed.has(k)?'':'<div class="hl-grid">'+items.map(row).join('')+'</div>'}</section>`).join('')||'<p class="hl-empty">조건에 맞는 LoRA가 없습니다.</p>';
      results.insertAdjacentHTML('beforeend','<small class="hl-footnote">순위와 통계는 등록 시점 기준입니다. 날짜나 수치가 없는 항목은 뒤에 표시됩니다.</small>');
      results.scrollTop=top;
    }
    q.oninput=()=>draw(true);
    results.addEventListener('toggle',e=>{const n=e.target.dataset?.details;if(n)e.target.open?openDetails.add(n):openDetails.delete(n);},true);
    $('.hl-tray').addEventListener('change',e=>{
      const n=e.target.dataset?.strength;if(!n||!chosen.has(n))return;
      const value=e.target.valueAsNumber;
      if(Number.isFinite(value))chosen.set(n,Math.min(2,Math.max(0,value)));
      e.target.value=chosen.get(n);
    });
    sort.onchange=group.onchange=()=>{save();closed.clear();draw(true);};
    dlg.addEventListener('click',e=>{
      const btn=e.target.closest('button');if(!btn)return;
      const d=btn.dataset;
      if(d.tab){tab=d.tab;closed.clear();say('');draw(true);return;}
      if(d.collapse){closed.has(d.collapse)?closed.delete(d.collapse):closed.add(d.collapse);}
      else if(d.fav){const on=!shared.favorites.has(d.fav);store(()=>{on?shared.favorites.add(d.fav):shared.favorites.delete(d.fav);});}
      else if(d.remove){chosen.delete(d.remove);}
      else if(d.pick){
        if(chosen.has(d.pick))chosen.delete(d.pick);
        else if(chosen.size>=10)return say('한 영상에 최대 10개까지 선택할 수 있어요.');
        else chosen.set(d.pick,cards.find(c=>c.name===d.pick)?.effective?.strength??1);
      }else return;
      say('');draw();
    });
    $('.hl-reset').onclick=()=>{chosen.clear();say('');draw();};
    $('.hl-use').onclick=()=>{
      const names=shared.groups.get(tab.slice(2))||[],saved=new Map(names);
      const available=names.map(([n])=>cards.find(c=>c.name===n)).filter(Boolean);
      const add=available.filter(c=>!chosen.has(c.name));
      if(chosen.size+add.length>10)return say('그룹을 추가하면 10개를 넘습니다. 기존 선택을 일부 해제하세요.');
      for(const c of add)chosen.set(c.name,saved.get(c.name)??strengthOf(c.name));
      q.value='';draw(true);
      say(add.length+'개 추가 · 이미 선택한 강도 유지'+(names.length>available.length?' · 미설치 또는 호환되지 않는 '+(names.length-available.length)+'개 제외':''));
    };
    $('.hl-save').onclick=()=>{
      if(!chosen.size)return say('그룹으로 묶을 LoRA를 먼저 선택하세요.');
      const name=prompt('저장할 그룹 이름(선택한 강도도 함께 저장)',tab.startsWith('g:')?tab.slice(2):'')?.trim().slice(0,40);
      if(!name||shared.groups.has(name)&&!confirm('기존 그룹을 현재 선택으로 바꿀까요?'))return;
      const items=[...chosen];tab='g:'+name;q.value='';say('그룹과 강도를 저장했습니다.');store(()=>shared.groups.set(name,items));draw(true);
    };
    $('.hl-delete').onclick=()=>{if(tab.startsWith('g:')&&confirm('그룹만 삭제할까요? 파일과 선택은 유지됩니다.')){const name=tab.slice(2);tab='all';store(()=>shared.groups.delete(name));draw(true);}};
    $('.hl-cancel').onclick=()=>dlg.close();
    $('.hl-apply').onclick=()=>{opts.apply([...chosen].map(([name,strength])=>({name,strength})));dlg.close();};
    const install=$('.hl-install'),files=$('input[type=file]');
    install.onclick=()=>{if(!['localhost','127.0.0.1','[::1]'].includes(location.hostname))return say('설치는 PC의 http://127.0.0.1:8190 에서 가능합니다.');files.click();};
    files.onchange=async()=>{
      const selected=Array.from(files.files);files.value='';if(!selected.length)return;
      install.disabled=true;let ok=0;const errors=[];
      try{
        for(const [i,file] of selected.entries()){
          say('설치 중 '+(i+1)+' / '+selected.length+' · '+file.name);
          try{
            await new Promise((resolve,reject)=>{
              const request=new XMLHttpRequest();
              request.open('POST','/api/loras/install');
              request.setRequestHeader('Content-Type','application/octet-stream');
              request.setRequestHeader('X-H3-Lora',encodeURIComponent(file.name));
              request.upload.onprogress=e=>{if(e.lengthComputable)say('설치 중 '+(i+1)+' / '+selected.length+' · '+file.name+' · '+Math.floor(e.loaded/e.total*100)+'%');};
              request.upload.onload=()=>say('파일 확인 중 '+(i+1)+' / '+selected.length+' · '+file.name);
              request.onerror=()=>reject(Error('연결이 끊겼습니다.'));
              request.onload=()=>{
                let info={};try{info=JSON.parse(request.responseText);}catch{}
                if(request.status<200||request.status>=300)reject(Error(info.error||'설치 실패'));else resolve(info);
              };
              request.send(file);
            });
            ok++;
          }catch(err){errors.push(file.name+' · '+err.message);}
        }
        if(ok){await opts.reload();sync();tab='all';q.value='';draw(true);}
        say(['설치 '+ok+'개',...errors].join(' / '));
      }catch{say('설치 후 목록을 갱신하지 못했습니다. 폴더를 다시 읽어 주세요.');}
      finally{install.disabled=false;}
    };
    dlg.onclose=()=>dlg.remove();
    draw();dlg.showModal();
    loadShared(strengthOf).then(()=>{if(dlg.isConnected)draw();}).catch(error=>{if(dlg.isConnected)say(error.message);});
    if(innerWidth<680) $('.hl-cancel').focus();
  }
  return {open,fits,change,link,title,summary,stats,order};
})();
