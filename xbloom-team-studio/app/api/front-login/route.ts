import {getChatGPTUser,chatGPTSignInPath} from '../../chatgpt-auth'
export const dynamic='force-dynamic'
export async function GET(req:Request){
 if(!await getChatGPTUser())return Response.redirect(new URL(chatGPTSignInPath('/api/front-login'),req.url),302)
 const nonce=crypto.randomUUID()
 return new Response(`<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>토스 프론트</title><body>로그인 완료 · 기기로 돌아갑니다.
 <script nonce="${nonce}">
 window.frontReady=true
 window.addEventListener('message',async e=>{
   const port=e.ports[0]
   if(!port||typeof e.data!=='string'||e.data.length>65536)return
   const ctl=new AbortController()
   const timer=setTimeout(()=>ctl.abort(),9000)
   try{
    const r=await fetch('/api/front-sync',{method:'POST',headers:{'Content-Type':'application/json'},body:e.data,redirect:'error',signal:ctl.signal,cache:'no-store'})
    if(r.status===401&&r.headers.get('X-Front-Auth')==='1')port.postMessage('revoked')
    else if(r.status===403)port.postMessage('login')
    else port.postMessage(r.ok?await r.text():'retry')
   }catch{port.postMessage('retry')}
   finally{clearTimeout(timer);port.close()}
 })
 </script></body></html>`,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store',
  'Content-Security-Policy':`default-src 'none'; script-src 'nonce-${nonce}'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'`}})
}
