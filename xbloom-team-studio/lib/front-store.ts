// One owner-controlled Front per workspace. Only hashes are stored.
export class Failure extends Error {
  status:number
  constructor(status: number, message: string) {super(message);this.status=status}
}
export const operations = ['status','scan','reconnect','update']
const reject = () => new Failure(401,'기기 인증을 확인하세요.')
async function digest(value:string) {
  const raw = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))
  return Array.from(new Uint8Array(raw),b=>b.toString(16).padStart(2,'0')).join('')
}
function clean(v:unknown,limit:number) {
  return typeof v==='string' ? v.slice(0,limit).replace(/(?:[0-9a-f]{2}:){5}[0-9a-f]{2}|[0-9a-f]{24,}/gi,'…').replace(/[\x00-\x1f]/g,' ') : ''
}
export async function exchange(db:D1Database,b:any,now=Date.now()) {
  if(typeof b?.token!=='string'||!/^[a-f0-9]{64}$/.test(b.token)) throw reject()
  const token=await digest(b.token)
  if(b.code!==undefined) {
    if(typeof b.code!=='string'||!/^[A-F0-9]{12}$/.test(b.code)) throw reject()
    const code=await digest(b.code)
    const result=await db.prepare(`UPDATE front SET token=?, code=NULL, until_ms=0, seen=0, snapshot=NULL,
      task=NULL, result=NULL, expires=0 WHERE id=1 AND code=? AND until_ms>?`).bind(token,code,now).run()
    if(!result.meta.changes && !await db.prepare('SELECT id FROM front WHERE id=1 AND token=?').bind(token).first()) throw reject()
    return {ok:true}
  }
  const row=await db.prepare('SELECT seen,task,expires,snapshot FROM front WHERE id=1 AND token=?').bind(token).first<any>()
  if(!row) throw reject()
  const p=b.panel
  if(!p || typeof p.confirmed!=='boolean'||typeof p.busy!=='boolean'||typeof p.saved!=='boolean') throw new Failure(400,'상태 형식 오류')
  const previous=JSON.parse(row.snapshot||'{}')
  const events=Array.isArray(p.events)?p.events.slice(-192).map((s:unknown)=>clean(s,220)):previous.events
  const panel={version:clean(p.version,24),api:Number(p.api)||0,confirmed:p.confirmed,busy:p.busy,
    saved:p.saved,stage:clean(p.stage,32),candidates:Number(p.candidates)||0,update:clean(p.update,40),events:events||[]}
  const task=row.task?JSON.parse(row.task):null
  const ack=task && task.id===b.ack?.id ? clean(b.ack.result,100) : ''
  const lost=now-row.seen>45000||b.continuous!==true
  const result=ack || (task && (lost||now>=row.expires)?'만료 · 실행 확인 안 됨':'')
  // Compare-and-swap protects new tasks, replacement tokens and revocation.
  const changed=await db.prepare(`UPDATE front SET seen=?,snapshot=?,
    result=CASE WHEN ?='' THEN result ELSE ? END,task=CASE WHEN ?='' THEN task ELSE NULL END
    WHERE id=1 AND token=? AND task IS ? AND seen=?`).bind(now,JSON.stringify(panel),result,result,result,token,row.task,row.seen).run()
  if(!changed.meta.changes) throw new Failure(409,'다시 동기화하세요.')
  return {ok:true,task:result||!task?null:{...task,ttl:row.expires-now}}
}
export async function admin(db:D1Database,op:string,now=Date.now()) {
  let code
  if(op==='pair'){
    code=crypto.randomUUID().replaceAll('-','').slice(0,12).toUpperCase()
    await db.prepare(`INSERT INTO front(id,code,until_ms) VALUES(1,?,?)
      ON CONFLICT(id) DO UPDATE SET code=excluded.code,until_ms=excluded.until_ms`).bind(await digest(code),now+300000).run()
  } else if(op==='revoke'){
    await db.prepare('DELETE FROM front WHERE id=1').run()
  } else if(operations.includes(op)){
    const task=JSON.stringify({id:crypto.randomUUID(),op})
    const r=await db.prepare(`UPDATE front SET task=?,expires=?,result=NULL WHERE id=1 AND token IS NOT NULL
      AND seen>? AND (task IS NULL OR expires<=?)`).bind(task,now+45000,now-45000,now).run()
    if(!r.meta.changes) throw new Failure(409,'기기가 오프라인이거나 이전 요청이 진행 중입니다.')
  } else if(op!=='read') throw new Failure(400,'허용되지 않은 요청입니다.')
  const r=await db.prepare('SELECT token IS NOT NULL AS paired,until_ms,seen,snapshot,task,expires,result FROM front WHERE id=1').first<any>()
  const age=r?.seen?Math.max(0,now-r.seen):null
  return {paired:!!r?.paired,code,pairUntil:r?.until_ms||0,online:age!==null&&age<45000,seen:r?.seen||0,
    panel:JSON.parse(r?.snapshot||'null'),pending:r?.task&&now<r.expires?JSON.parse(r.task).op:null,
    result:r?.task&&now>=r.expires?'만료 · 실행 확인 안 됨':r?.result||''}
}
