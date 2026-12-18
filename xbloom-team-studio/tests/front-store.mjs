import {DatabaseSync} from 'node:sqlite'
import {readFileSync,readdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {admin,exchange} from '../lib/front-store.ts'
const sql=new DatabaseSync(':memory:')
sql.exec(readFileSync('drizzle/'+readdirSync('drizzle').find(s=>s.startsWith('0002_')),'utf8'))
const db={prepare(s){
 const stmt=sql.prepare(s);let args=[]
 return {bind(...a){args=a;return this},first(){return stmt.get(...args)},run(){return {meta:stmt.run(...args)}}}
}}
const t=1000000,token='b'.repeat(64),panel={confirmed:false,busy:false,saved:true,events:Array(199).fill('AB:CD:EF:12:34:56')}
const data={token,panel,continuous:true}
assert.equal((await admin(db,'read')).paired,false)
const {code}=await admin(db,'pair',t)
await assert.rejects(exchange(db,{token,code},t+300001))
await exchange(db,{token,code},t)
await exchange(db,{token,code},t+3)
await assert.rejects(exchange(db,{token:'c'.repeat(64),code},t+4))
await assert.rejects(exchange(db,{...data,token:'c'.repeat(64)},t+4))
await assert.rejects(admin(db,'reconnect',t+5))
await exchange(db,data,t+6)
const view=await admin(db,'read',t+7)
assert.equal(view.panel.events.length,192)
assert.equal(view.panel.events[0],'…')
assert(!JSON.stringify(view).includes(token))
await assert.rejects(admin(db,'brew',t+7))
await admin(db,'scan',t+8)
await assert.rejects(admin(db,'update',t+9))
const {task}=await exchange(db,data,t+10)
assert.equal(task.op,'scan')
assert.equal((await exchange(db,data,t+11)).task.id,task.id)
assert.equal((await exchange(db,{...data,ack:{id:task.id,result:'완료'}},t+12)).task,null)
assert.equal((await admin(db,'read',t+13)).result,'완료')
await admin(db,'update',t+14)
assert.equal((await exchange(db,{...data,continuous:false},t+15)).task,null)
await admin(db,'reconnect',t+16)
assert.equal((await admin(db,'read',t+60000)).online,false)
assert.equal((await exchange(db,data,t+61000)).task,null)
await admin(db,'revoke')
await assert.rejects(exchange(db,data))
assert.equal((await admin(db,'read')).panel,null)
console.log('PASS enrolment, expiry, authentication, bounded history, allowlist, receipt, lost link, revocation')
