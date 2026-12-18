import {env} from 'cloudflare:workers'
import {actor} from './server'
import {admin,Failure} from './front-store'
export async function ownerRequest(op:string){
  if((await actor()).role!=='owner')throw new Error('관리자 권한이 필요합니다.')
  try{return await admin(env.DB!,op)}
  catch(err){throw new Error(err instanceof Failure?err.message:'진단 저장소를 확인하세요.')}
}
