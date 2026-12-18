import {ownerRequest} from '../../../lib/remote-owner'
export const dynamic='force-dynamic'
export async function POST(req:Request){
 const headers={'Cache-Control':'private, no-store'}
 if(req.headers.get('Origin')!==new URL(req.url).origin||req.headers.get('X-Front')!=='1')return new Response(null,{status:403})
 try{
  const op=(await req.json() as any)?.op
  if(typeof op!=='string')return new Response(null,{status:400})
  return Response.json(await ownerRequest(op),{headers})
 }catch(e){return Response.json({error:(e as Error).message},{status:400,headers})}
}
