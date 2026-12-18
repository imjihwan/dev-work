'use client'
import {useEffect,useState,useRef} from 'react'
import {Radio,ChevronDown} from 'lucide-react'
const labels:Record<string,string>={status:'상태 갱신',scan:'머신 검색',reconnect:'재연결',update:'업데이트 확인'}
type View={paired:boolean,online:boolean,seen:number,code?:string,pairUntil:number,pending:string,result:string,panel?:{version:string,api:number,confirmed:boolean,saved:boolean,busy:boolean,stage:string,events:string[],candidates:number,update:string}}
export default function RemoteDiagnostics(){
 const [view,setView]=useState<View>(),[busy,setBusy]=useState(false),[msg,message]=useState('')
 const [pin,setPin]=useState<{code:string,until:number}>()
 const running=useRef(false)
 async function call(op='read'){
  if(running.current)return
  if(op==='revoke'&&!window.confirm('기기 연동을 해제하고 서버의 마지막 진단 기록과 발급한 코드도 삭제할까요?'))return
  running.current=true
  if(op!=='read')setBusy(true)
  try{
   const r=await fetch('/api/remote',{method:'POST',headers:{'X-Front':'1','Content-Type':'application/json'},body:JSON.stringify({op}),signal:AbortSignal.timeout(10000)})
   const v=await r.json() as View & {error?:string}
   if(!r.ok)throw Error(v.error||'진단 서버에 연결할 수 없습니다.')
   setView(v);message('')
   setPin(old=>v.code?{code:v.code,until:v.pairUntil}:old&&old.until===v.pairUntil&&v.pairUntil>Date.now()?old:undefined)
  }catch(e){message((e as Error).message)}
  finally{running.current=false;setBusy(false)}
 }
 useEffect(()=>{void call();const id=setInterval(()=>{if(!document.hidden)void call()},10000);return()=>clearInterval(id)},[])
 const p=view?.panel,live=view?.online&&!msg
 return <section className="frontDiag" aria-label="토스 프론트 원격 진단">
  <div className="frontRow"><Radio size={20}/><h2>토스 프론트</h2>
  <span className={live?'live':''}>{msg?'통신 확인 필요':!view?'확인 중':!view.paired?'미연동':live?'온라인':'오프라인'}</span>
  {p&&<small>v{p.version} · 마지막 수신 {new Date(view!.seen).toLocaleString('ko-KR')}</small>}</div>
  {p&&<div className="frontStats"><div>머신<strong>{p.confirmed?'연결 확인':p.saved?'등록됨':'미등록'} · {p.stage}</strong></div><div>검색 후보<strong>{p.candidates}대</strong></div><div>기기 상태<strong>{p.busy?'사용 중':'대기'}</strong></div><div>업데이트<strong>{({idle:'대기',current:'최신',available:'새 버전',checking:'확인 중',error:'확인 실패'} as Record<string,string>)[p.update]||p.update}</strong></div></div>}
  {!view?.paired&&<p>기기 한 대를 연결해 최근 블루투스 기록을 확인하세요. 인터넷이 끊겨도 기기에서 커피를 내릴 수 있습니다.</p>}
  <div className="frontActions">
  {view?.paired&&Object.entries(labels).map(([op,title])=><button className="button secondary" key={op} disabled={busy||!live||!!view.pending||(op!=='status'&&p?.busy)||(op==='scan'&&p?.saved)||(op==='reconnect'&&(!p?.saved||p?.confirmed))} onClick={()=>call(op)}>{title}</button>)}
  {view&&!view.paired&&<button className="button" disabled={busy} onClick={()=>call('pair')}>{pin?'코드 재발급':'연결 코드 발급'}</button>}
  {(view?.paired||pin)&&<button className="unlink" disabled={busy} onClick={()=>call('revoke')}>{view?.paired?'연동 해제 및 기록 삭제':'코드 취소'}</button>}
  </div>
  {pin&&<div className="frontPin"><b>{pin.code.match(/.{4}/g)?.join(' ')}</b>토스 프론트의 관리 설정 → 팀 스튜디오 원격 진단에서 로그인한 후 5분 안에 입력하세요.</div>}
  <div role="status">{msg||(view?.pending?labels[view.pending]+' 요청 중 · 최대 45초':view?.result)}</div>
  {p&&<details><summary><ChevronDown size={16}/>최근 BLE 기록 · {p.events.length}건</summary><pre>{p.events.slice().reverse().join('\n')}</pre></details>}
 </section>
}
