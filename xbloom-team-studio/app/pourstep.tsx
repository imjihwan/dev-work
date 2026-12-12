'use client';
import {useEffect,useRef,useState} from 'react';
import {BookOpen,ChevronRight,ExternalLink,X} from 'lucide-react';
import type {Entry,Imported} from '../lib/pourstep';
import {PATTERNS} from '../lib/recipe';

export function Credit({source}:{source:any}){
 if(!source||typeof source.url!=='string'||!/^https:\/\/pourstep\.com\/r\/[\w-]+$/.test(source.url))return null;
 const author=typeof source.author==='string'&&source.author||'작성자 정보 없음';
 return <div className="ps-credit">원작 {author} · <a href={source.url} target="_blank" rel="noopener noreferrer">Pourstep 레시피 <ExternalLink size={13}/></a>
  {typeof source.original==='string'&&/^https:\/\//.test(source.original)&&<> · <a href={source.original} target="_blank" rel="noopener noreferrer">원작자 출처 <ExternalLink size={13}/></a></>}</div>;
}
export default function Pourstep({open,existing}:{open:(recipe:any)=>void;existing:string[]}){
 const dialog=useRef<HTMLDialogElement>(null),request=useRef<AbortController|null>(null);
 const [entries,setEntries]=useState<Entry[]>([]),[link,setLink]=useState(''),[preview,setPreview]=useState<Imported|null>(null);
 const [busy,setBusy]=useState(''),[error,setError]=useState(''),[checked,setChecked]=useState(false);
 useEffect(()=>()=>request.current?.abort(),[]);
 async function read(value:string|null){
  request.current?.abort();
  const task=new AbortController();request.current=task;
  setError('');setBusy(value?'공개 레시피를 확인하고 있습니다.':'최근 레시피를 불러오고 있습니다.');setPreview(null);setChecked(false);
  try{
   const response=await fetch('/api/state',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'pourstep',link:value}),signal:task.signal});
   const result=await response.json() as {error?:string;entries?:Entry[];preview?:Imported};
   if(task.signal.aborted)return;
   if(!response.ok||result.error)throw Error(result.error||'공개 페이지를 확인할 수 없습니다.');
   if(result.entries)setEntries(result.entries);
   if(result.preview){setPreview(result.preview);setLink(result.preview.url);if(dialog.current)dialog.current.scrollTop=0}
  }catch(e){if(!task.signal.aborted)setError((e as Error).message)}
  finally{if(!task.signal.aborted)setBusy('')}
 }
 const show=()=>{setPreview(null);setLink('');setError('');setChecked(false);dialog.current?.showModal();void read(null)};
 return <>
  <button className="button secondary ps-trigger" onClick={show}><BookOpen size={16}/>Pourstep 가져오기</button>
  <dialog ref={dialog} className="ps" aria-labelledby="ps-title" onClose={()=>{request.current?.abort();setBusy('')}}>
   <div className="ps-head"><h2 id="ps-title">Pourstep 가져오기</h2><button aria-label="가져오기 닫기" onClick={()=>dialog.current?.close()}><X size={20}/></button></div>
   <p>공개 레시피를 선택하거나 <a href="https://pourstep.com/recipes" target="_blank" rel="noopener noreferrer">Pourstep <ExternalLink size={13}/></a>의 레시피 주소를 붙여 넣으세요.</p>
   <form onSubmit={e=>{e.preventDefault();if(link.trim())void read(link.trim())}}>
    <input type="url" aria-label="Pourstep 공개 주소" value={link} maxLength={1500} onChange={e=>{setLink(e.target.value);setPreview(null);setError('')}} placeholder="https://pourstep.com/r/…"/>
    <button className="button primary" disabled={!link.trim()}>불러오기</button>
   </form>
   {error&&<p className="ps-error" role="alert">{error}</p>}
   {busy&&<p role="status">{busy}</p>}
   {!preview&&!busy&&<><div className="ps-head"><b>최근 공개 레시피</b><button onClick={()=>read(null)}>새로고침</button></div>
    {entries.map(item=><button key={item.url} className="ps-entry" onClick={()=>{setLink(item.url);void read(item.url)}}>
     <span><strong>{item.title}</strong><small>{item.manual?'핸드드립':'xBloom'} · {item.author||'Pourstep'}{existing.includes(item.url)?' · 라이브러리에 있음':''}</small></span><ChevronRight size={17}/></button>)}
   </>}
   {preview&&<>
    <div className="ps-head"><b>{preview.manual?'핸드드립':'xBloom Studio'}</b><button onClick={()=>setPreview(null)}>목록으로</button></div>
    <h3>{preview.title}</h3><Credit source={preview.data.pourstep}/>
    <p>{preview.dripper} · 원두 {preview.data.dose} g · 물 {preview.total} {preview.manual?'g':'ml'} · 분쇄 {preview.grind}</p>
    {existing.includes(preview.url)&&<p className="ps-error">이미 가져온 레시피입니다. 저장하면 새 사본이 추가됩니다.</p>}
    <section className="ps-pours"><strong>원본과 xBloom 설정</strong>
     <small>물 · 온도 · 유량 · 대기 시간</small>
     {preview.originalPours.map(([ml,t,f,w],i)=>{
      const p=preview.data.pourList[i],unit=preview.manual?'g':'ml';
      return <div key={i}><b>{i+1}회 · {PATTERNS.find(x=>x.value===p.pattern)?.label}{p.isEnableVibrationBefore===1?' · 전 진동':''}{p.isEnableVibrationAfter===1?' · 후 진동':''}</b>
      <small>원본　{ml} {unit} · {t}°C · {f} {unit}/s · {w}초</small>
      <small>초안　{p.volume} ml · {p.temperature}°C · {p.flowRate} ml/s · {p.pausing}초</small></div>
     })}
    </section>
    <ul>{preview.warnings.map(w=><li key={w}>{w}</li>)}</ul>
    <label><input type="checkbox" checked={checked} onChange={e=>setChecked(e.target.checked)}/>원본과 변환 제안을 확인했습니다.</label>
    <button className="button primary" disabled={!checked} onClick={()=>{dialog.current?.close();open(preview.data)}}>편집기에서 검토</button>
    <small>‘초안 저장’을 눌러야 라이브러리에 추가됩니다. 머신으로 자동 전송되지 않습니다.</small>
   </>}
  </dialog>
 </>;
}
