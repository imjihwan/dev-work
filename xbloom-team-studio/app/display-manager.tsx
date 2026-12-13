'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import {ArrowDown,ArrowUp,Bluetooth,Check,ChevronDown,Download,Monitor,Plus,Star,Search,Trash2,X} from 'lucide-react';
import {encodeMenu,fromLibrary,patterns,recipeIssue,roasts,volume,type SourceRecipe,type Item} from '../lib/panel-menu';
import {PanelLink,type PanelBluetooth} from '../lib/panel-link';

type Row={key:string;item:Item;original?:string;source?:SourceRecipe;kind?:'hot'|'ice'};
type Props={recipes:SourceRecipe[];canEdit:boolean;active:boolean};
const temperature=(t:number,bypass=false)=>t===20?'RT':t===(bypass?96:98)?'BP':t+'°C';
const grinder=(x:Item)=>x.g?'분쇄 '+x.g+' · '+x.r+' RPM':'외부 분쇄';
const water=(x:Item)=>volume(x)+' ml'+(x.b?' + 가수 '+x.b[0]+' ml ('+temperature(x.b[1],true)+')':'');
const cup=(x:Item)=>['기존 설정','xPod','Omni','기타 드리퍼'][x.c??0];
async function panelSettings(source:SourceRecipe){
 const response=await fetch('/api/state',{method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(18000),
   body:JSON.stringify({action:'panelCup',id:source.id,revision:source.revision})});
 const data=await response.json() as {w?:[number,number];recipeCode?:string;error?:string};
 if(!response.ok||!data.w||!data.recipeCode)throw Error(source.name+' · '+(data.error||'드리퍼 설정 조회 실패'));
 return {w:data.w,recipeCode:data.recipeCode};
}
function CheckSettings({source}:{source:SourceRecipe}){
 const [result,setResult]=useState<Awaited<ReturnType<typeof panelSettings>>>();
 const [loading,setLoading]=useState(false),[error,setError]=useState('');
 async function check(){
  setLoading(true);setError('');setResult(undefined);
  try{setResult(await panelSettings(source))}catch(e){setError(friendly(e))}finally{setLoading(false)}
 }
 return <div><button type="button" disabled={loading} onClick={check}>{loading?'확인 중…':'xBloom 기기 설정 조회'}</button>
  {error&&<p role="alert">{error}</p>}
  {result&&<div role="status"><p>드리퍼 범위 {result.w[1]}~{result.w[0]} g · 추출하지 않고 설정만 조회했습니다.</p>
   <details><summary>기기용 레시피 코드</summary><code style={{overflowWrap:'anywhere'}}>{result.recipeCode}</code></details></div>}
 </div>
}
function browser(){
 if(typeof navigator==='undefined'||!window.isSecureContext||!window.crypto?.subtle)return;
 const policy=(document as any).permissionsPolicy??(document as any).featurePolicy;
 if(policy?.features?.().includes('bluetooth')&&!policy.allowsFeature('bluetooth'))return;
 return (navigator as Navigator & {bluetooth?:PanelBluetooth}).bluetooth;
}
const rowsFor=(items:Item[]):Row[]=>items.map((item,i)=>({item,key:'panel-'+i,original:item.n,kind:item.ice?'ice':'hot'}));
function checkRevision(row:Row,recipes:SourceRecipe[]){
 const s=row.source;if(!s)return true;
 const r=recipes.find(x=>x.id===s.id);
 return r?.revision===s.revision&&r.state===s.state&&JSON.stringify(r.data)===JSON.stringify(s.data);
}
function rowIssue(row:Row,rows:Row[],recipes:SourceRecipe[]){
 if(!checkRevision(row,recipes))return '원본이 변경됐습니다. 목록에서 빼고 다시 선택하세요.';
 if(!row.kind)return 'HOT 또는 ICE를 선택하세요.';
 if(row.kind==='ice'&&!row.item.ice)return '컵에 넣을 얼음 무게를 입력하세요.';
 if(rows.some(r=>r!==row&&r.item.n===row.item.n))return '중복된 이름입니다. 표시 이름을 바꾸거나 기존 항목을 빼세요.';
 return recipeIssue(row.item);
}
function friendly(error:unknown){
 if(error instanceof DOMException){
  if(error.name==='NotFoundError')return '기기 선택을 취소했거나 디스플레이를 찾지 못했습니다.';
  if(error.name==='SecurityError'||error.name==='NotAllowedError')return 'Chrome에서 사이트를 직접 열고 블루투스 접근을 허용하세요.';
  return '블루투스 통신을 확인하고 다시 연결하세요.';
 }
 return error instanceof Error?error.message:'연결을 확인하세요.';
}
export default function DisplayManager({recipes,canEdit,active}:Props){
 const root=useRef<HTMLElement>(null);
 const link=useRef<PanelLink|null>(null);
 const dialog=useRef<HTMLDialogElement>(null);
 const [supported,setSupported]=useState<boolean|null>(null);
 const [code,setCode]=useState(''),[connected,setConnected]=useState(''),[busy,setBusy]=useState(''),[pct,setPct]=useState(0);
 const [search,setSearch]=useState(''),[error,setError]=useState(''),[message,setMessage]=useState('');
 const [base,setBase]=useState<Item[]>([]),[rows,setRows]=useState<Row[]>([]);
 const [pane,setPane]=useState('library'),[expanded,setExpanded]=useState('');
 const [checked,setChecked]=useState(false);
 const candidates=useMemo(()=>recipes.map(source=>{
  try{return {source,item:fromLibrary(source),issue:''}}catch(e){return {source,item:null,issue:friendly(e)}}
 }),[recipes]);
 const choices=candidates.filter(x=>x.source.name.toLowerCase().includes(search.toLowerCase().trim()));
 const items=rows.map(x=>x.item);
 const dirty=JSON.stringify(base)!==JSON.stringify(items);
 const unsupported=connected&&!link.current?.curated&&items.some(x=>x.pick||x.taste);
 const problems=rows.map(r=>rowIssue(r,rows,recipes));
 const deleted=base.filter(x=>!rows.some(r=>r.original===x.n));
 const pending=rows.filter(x=>x.source);
 const locked=!!busy;
 useEffect(()=>{setSupported(!!browser());return ()=>{link.current?.close();link.current=null}},[]);
 useEffect(()=>{if(!active){dialog.current?.close();setCode('')}},[active]);
 useEffect(()=>{
  if(!canEdit){
   link.current?.close();link.current=null;setRows([]);setBase([]);setConnected('');setBusy('');setCode('');
  }
 },[canEdit]);
 useEffect(()=>{
  if(!dirty&&!locked)return;
  const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=true};
  window.addEventListener('beforeunload',warn);return ()=>window.removeEventListener('beforeunload',warn);
 },[dirty,locked]);
 function update(next:Row[]){setRows(next);setMessage('');setError('');setChecked(false)}
 function disconnect(){
  link.current?.close();link.current=null;setConnected('');setBase([]);
  setRows(r=>r.filter(x=>x.source));setCode('');setBusy('');dialog.current?.close();
 }
 async function connect(){
  const api=browser();if(!canEdit||!api||link.current||locked||code.length!==4)return;
  setMessage('');setError('');setBusy('기기 선택 및 메뉴 읽기');
  const session=new PanelLink(()=>{
   if(link.current!==session)return;
   disconnect();setError('연결이 끊어졌습니다. 다시 연결해 저장된 메뉴를 확인하세요. 자동으로 재전송하지 않습니다.');
  },setPct);
  link.current=session;
  try{
   const menu=await session.open(api,code);
   if(link.current!==session)return;
   setConnected(session.name);setBase(menu);
   const picked=pending.some(r=>r.item.pick);
   setRows([...rowsFor(menu).map(r=>picked&&r.item.pick?{...r,item:{...r.item,pick:undefined}}:r),...pending]);
   setMessage('기기에 저장된 '+menu.length+'개를 읽었습니다. 변경 후 전송을 눌러 주세요.');
   setPane('menu');
  }catch(e){if(link.current===session){disconnect();setError(friendly(e))}}
  finally{if(link.current===session){setBusy('');setCode('')}}
 }
 async function save(){
  const session=link.current;
  if(!session||!connected||!canEdit||!checked||!dirty||locked||!rows.length||problems.some(Boolean))return;
  dialog.current?.close();root.current?.scrollIntoView({block:'start'});setChecked(false);setBusy('권한과 원본 확인 중');setError('');setMessage('');setPct(0);
  let transmitting=false;
  try{
   encodeMenu(items);
   const res=await fetch('/api/state',{cache:'no-store',signal:AbortSignal.timeout(12000)});
   if(!res.ok)throw Error('권한을 확인할 수 없습니다. 로그인과 인터넷 연결을 확인하세요.');
   const fresh=await res.json() as {role:string;recipes:SourceRecipe[];connected:boolean};
   if(!['editor','owner'].includes(fresh.role)||!rows.every(r=>checkRevision(r,fresh.recipes)))throw Error('권한 또는 원본이 변경되어 전송을 취소했습니다. 라이브러리를 다시 확인하세요.');
   if(link.current!==session)return;
   const synced=rows.filter(r=>r.source?.state==='synced');
   if(synced.length&&!fresh.connected)throw Error('동기화된 레시피의 드리퍼 설정을 확인하려면 xBloom 계정을 연결하세요.');
   for(const [j,row] of synced.entries()){
    if(link.current!==session)return;
    setBusy('드리퍼 설정 확인 중 '+(j+1)+' / '+synced.length);
    const data=await panelSettings(row.source!);
    items[rows.indexOf(row)]={...row.item,w:data.w};
   }
   if(link.current!==session)return;
   encodeMenu(items);
   setBusy('전송 중');transmitting=true;
   await session.save(items);
   if(link.current!==session)return;
   setBase(items);setRows(rowsFor(items));setExpanded('');
   setMessage(items.length+'개 저장 확인 완료 · 디스플레이에서 ‘종료’를 누르면 머신에 다시 연결됩니다.');
  }catch(e){
   if(link.current!==session)return;
   if(transmitting)disconnect();
   setError(friendly(e)+(transmitting?' 다시 연결해 실제 저장 목록을 확인하세요.':''));
  }finally{if(link.current===session)setBusy('')}
 }
 function backup(){
  const url=URL.createObjectURL(new Blob([encodeMenu(base)],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download='CoffeeDesk-'+new Date().toISOString().slice(0,10)+'.json';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 if(!canEdit)return <section className="panel">디스플레이는 관리자와 편집자만 관리할 수 있습니다.</section>;
 const blocked=!!unsupported||locked||!connected||!link.current?.extended||!dirty||!rows.length||rows.length>24||problems.some(Boolean);
 return <section ref={root} className="dm" aria-label="패널 메뉴 관리">
  <div className="dm-connect">
   <div className="dm-pair"><span className="dm-icon"><Bluetooth size={23}/></span>
    <div><strong>{connected||'NC AX 커피 디스플레이'}</strong>
     <p>{connected?'연결됨 · 머신 연결 일시 중지':'로고를 3초 누른 뒤 ‘레시피 관리’를 선택하세요.'}</p></div></div>
   {connected&&<span className="dm-support">{link.current?.clockSynced?'한국 시각 동기화 완료 · 18시~06시 대기 화면 꺼짐':'시각 동기화 미지원 · 메뉴 관리 가능'}</span>}
   {connected?<div className="dm-tools">
    <button onClick={backup} disabled={locked}><Download size={16}/>원본 백업</button>
    <button disabled={locked} onClick={()=>{if(!dirty||confirm('미전송 기기 편집을 취소하고 연결을 해제할까요?')){disconnect();setMessage('패널에서 종료를 누르세요.')}}}>연결 해제</button></div>:
    supported===false?<span className="dm-support">갤럭시 Chrome에서 이 사이트를 직접 열고 블루투스 권한을 허용하세요.</span>:
    <form onSubmit={e=>{e.preventDefault();void connect()}}>
     <input aria-label="패널 연결 코드" autoComplete="off" type="password" inputMode="numeric" maxLength={4} placeholder="숫자 4자리" disabled={locked} value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,''))}/>
     <button className="button" disabled={!supported||code.length!==4||locked}>디스플레이 연결</button>
    </form>}
  </div>
  {connected&&!link.current?.extended&&<div className="dm-error">전체 주입 패턴과 가수를 지원하려면 패널을 v4.0으로 업데이트하세요. 원본 백업은 가능합니다.</div>}
  {unsupported&&<div className="dm-error" role="alert">추천과 맛 설명을 보내려면 디스플레이를 v4.2 이상으로 업데이트하거나 두 설정을 지워 주세요.</div>}
  {error&&<div className="dm-error" role="alert">{error}</div>}
  {(busy||message)&&<div className="dm-info" role="status">{busy?(busy==='전송 중'?(pct===99?'메뉴를 다시 읽어 확인 중…':busy+' '+pct+'%'):busy+'…'):message}</div>}
  <fieldset disabled={locked}>
   <div className="dm-switch">{['library','menu'].map((id,i)=><button key={id} aria-pressed={pane===id} onClick={()=>setPane(id)}>{i?'패널 메뉴 '+rows.length:'라이브러리 '+recipes.length}</button>)}</div>
   <div className="dm-grid" data-pane={pane}>
    <section className="dm-box dm-library">
     <div className="dm-head"><h2>라이브러리</h2><span>{recipes.length}개</span></div>
     <div className="dm-search"><Search size={17}/><input type="search" placeholder="레시피 이름 검색" aria-label="레시피 이름 검색" value={search} onChange={e=>setSearch(e.target.value)}/></div>
     <div className="dm-scroll">
      {!choices.length&&<p className="dm-empty">{recipes.length?'검색한 이름이 없습니다.':'라이브러리에서 레시피를 만들거나 xBloom 계정을 연결해 가져오세요.'}</p>}
      {choices.map(({source,item,issue})=>{
       const selected=rows.find(r=>r.source?.id===source.id);
       return <button className="dm-choice" key={source.id} aria-pressed={!!selected} disabled={!selected&&(!item||rows.length>=24)}
        onClick={()=>{
         if(selected){update(rows.filter(r=>r!==selected));return}
         if(item){const key='new-'+source.id;update([...rows,{key,item,source}]);setExpanded(key)}
        }}>
        <span><strong>{source.name}</strong><small>{source.state==='draft'?'초안 · ':''}{item?[item.d+' g',water(item),grinder(item),item.p.length+'회 주입'].join('  ·  '):issue}</small></span>
        {item&&(selected?<Check size={18}/>:<Plus size={18}/>)}
       </button>
      })}
     </div>
     {pending.length>0&&<button className="dm-mobile-select" onClick={()=>{setPane('menu');requestAnimationFrame(()=>root.current?.querySelector('.is-open')?.scrollIntoView({block:'center'}))}}>{pending.length}개 선택 · 패널 메뉴 설정</button>}
    </section>
    <section className="dm-box dm-menu">
     <div className="dm-head"><h2><Monitor size={19}/>패널 메뉴</h2><span>{rows.length} / 24</span></div>
     <p className="dm-note">{connected?'이름을 눌러 오늘의 추천과 맛 설명을 설정하세요. 메뉴 순서는 그대로 유지됩니다.':'연결하면 기존 메뉴를 먼저 읽고 선택한 레시피를 뒤에 추가합니다.'}</p>
     <div className="dm-list">
     {!rows.length&&<p className="dm-empty">라이브러리에서 보낼 레시피를 선택하세요.</p>}
     {rows.map((row,i)=>{
      const x=row.item,open=expanded===row.key;
      function patch(change:Partial<Item>,kind=row.kind){update(rows.map(r=>r===row?{...r,item:{...x,...change},kind}:r))}
      function move(by:number){const next=rows.slice();next.splice(i,1);next.splice(i+by,0,row);update(next)}
      return <article key={row.key} className={'dm-item'+(open?' is-open':'')}>
       <div className="dm-line">
        <button className="dm-title" aria-expanded={open} onClick={()=>setExpanded(open?'':row.key)}>
         <span className="dm-num">{String(i+1).padStart(2,'0')}</span>
         <span><strong>{x.pick&&<em className="dm-featured">추천</em>}{x.n||'이름 입력'}</strong><small>{row.source?'추가 · ':''}{roasts.filter((_,k)=>x.m&(1<<k)).join(' / ')} · {row.kind==='ice'?'ICE '+(x.ice||0)+' g':row.kind?'HOT':'음료 선택'} · {x.d} g · {water(x)}{x.taste&&' · '+x.taste}</small></span>
         <ChevronDown size={16}/></button>
        <div className="dm-actions">
         <button disabled={!i} aria-label={x.n+' 위로'} onClick={()=>move(-1)}><ArrowUp size={16}/></button>
         <button disabled={i===rows.length-1} aria-label={x.n+' 아래로'} onClick={()=>move(1)}><ArrowDown size={16}/></button>
         <button aria-label={x.n+' 메뉴에서 빼기'} onClick={()=>update(rows.filter(r=>r!==row))}><X size={17}/></button>
        </div>
       </div>
       {problems[i]&&<p className="dm-issue">{problems[i]}</p>}
       {open&&<div className="dm-edit">
        <label>패널 표시 이름 · {x.n.length}/40<input value={x.n} maxLength={40} onChange={e=>patch({n:e.target.value})}/></label>
        <div className="dm-curate">
         <button type="button" aria-pressed={!!x.pick} onClick={()=>update(rows.map(r=>r===row?{...r,item:{...x,pick:x.pick?undefined:true}}:r.item.pick?{...r,item:{...r.item,pick:undefined}}:r))}>
          <Star size={17} fill={x.pick?'currentColor':'none'}/>{x.pick?'오늘의 추천 해제':'오늘의 추천으로 지정'}
         </button>
         <p>{x.pick?'배전 화면에서 바로 열 수 있어요.':items.some(i=>i.pick)?'지정하면 기존 추천이 해제됩니다.':'한 개만 지정할 수 있어요. 다음 변경까지 유지됩니다.'}</p>
         <label>맛 설명 · 선택 ({x.taste?.length||0}/12)<input value={x.taste??''} maxLength={12} placeholder="예) 화사한 산미 / 단맛" onChange={e=>patch({taste:e.target.value.replaceAll('·','/')||undefined})}/></label>
        </div>
        <b>배전 · 복수 선택</b>
        <div className="dm-chips">{roasts.map((s,k)=><button key={s} aria-pressed={!!(x.m&(1<<k))} onClick={()=>patch({m:x.m^(1<<k)})}>{s}</button>)}</div>
        <b>음료</b>
        <div className="dm-chips"><button aria-pressed={row.kind==='hot'} onClick={()=>patch({ice:0},'hot')}>HOT</button><button aria-pressed={row.kind==='ice'} onClick={()=>patch({ice:x.ice||0},'ice')}>ICE</button></div>
        {row.kind==='ice'&&<label>컵에 넣을 얼음 (g) · 주입량 제외<input type="number" inputMode="numeric" min={1} max={300} value={x.ice||''} onChange={e=>patch({ice:Number(e.target.value)})}/></label>}
        {x.p.some(p=>p[1]===96&&p[2]===40)&&<p>이전 버전의 원본 설정 · 패널 v4.6.1 이상 필요</p>}
        {row.source?.state==='synced'&&checkRevision(row,recipes)&&<CheckSettings key={row.source.id+'-'+row.source.revision} source={row.source}/>}
        <details><summary>{cup(x)} · {grinder(x)} · 주입 설정</summary>
         {x.p.map(([ml,t,f,p,w],j)=><p key={j}>{j+1}회 · {ml} ml · {temperature(t)} · {(f/10).toFixed(1)} ml/s · {patterns[p]} · 대기 {w}초</p>)}
        </details>
       </div>}
      </article>
     })}
     </div>
     {deleted.length>0&&<p className="dm-issue"><Trash2 size={14}/> 제외 예정 · {deleted.map(x=>x.n).join(', ')}</p>}
     {rows.length>24&&<p className="dm-issue">24개 이하로 줄여 주세요.</p>}
     <div className="dm-bottom">
      <button disabled={!dirty} onClick={()=>{if(confirm('전송하지 않은 변경을 모두 취소할까요?')){update(rowsFor(base));setExpanded('')}}}>변경 취소</button>
      <button className="button primary" disabled={blocked} onClick={()=>{setChecked(false);dialog.current?.showModal()}}>전송 내용 확인</button>
     </div>
    </section>
   </div>
  </fieldset>
  <dialog ref={dialog} aria-labelledby="dm-review">
   <h2 id="dm-review">메뉴 {rows.length}개 전송</h2>
   <p>{connected}에 아래 목록을 저장합니다. 동기화된 레시피는 xBloom에서 드리퍼 무게 범위를 확인합니다. 초안은 기본 무게 설정을 사용합니다. xBloom 계정과 머신의 A/B/C는 그대로 유지됩니다.</p>
   <ol>{rows.map(({key,item:x})=><li key={key}>{x.pick?'[오늘의 추천] ':''}{x.n}{x.taste&&' · '+x.taste} · {cup(x)} · {grinder(x)} · {x.ice?'ICE '+x.ice+' g':'HOT'} · {x.d} g · {water(x)}</li>)}</ol>
   {deleted.length>0&&<p className="dm-issue">기기에서 삭제 · {deleted.map(x=>x.n).join(', ')}</p>}
   <label><input type="checkbox" checked={checked} onChange={e=>setChecked(e.target.checked)}/>메뉴 변경과 주입 설정을 확인했습니다.</label>
   <div className="dm-bottom"><button onClick={()=>dialog.current?.close()}>돌아가기</button><button className="button primary" disabled={blocked||!checked} onClick={save}>패널에 저장</button></div>
  </dialog>
 </section>
}
