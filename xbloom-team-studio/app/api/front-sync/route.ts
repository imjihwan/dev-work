import {env} from 'cloudflare:workers'
import {exchange,Failure} from '../../../lib/front-store'
import {getChatGPTUser} from '../../chatgpt-auth'
export const dynamic='force-dynamic'
export async function POST(req:Request){
 const headers={'Cache-Control':'private, no-store'}
 if(!(await getChatGPTUser()))return new Response(null,{status:403,headers})
 if(req.headers.get('Content-Type')!=='application/json'||Number(req.headers.get('Content-Length'))>65536)return new Response(null,{status:400,headers})
 try{
  const raw=await req.text()
  if(raw.length>65536)return new Response(null,{status:413,headers})
  return Response.json(await exchange(env.DB!,JSON.parse(raw)),{headers})
 }catch(err){
  if(err instanceof Failure)return Response.json({error:err.message},{status:err.status,headers:{...headers,'X-Front-Auth':'1'}})
  return new Response(null,{status:400,headers})
 }
}
