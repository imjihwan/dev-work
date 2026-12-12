import {newRecipe,validateRecipeSettings} from './recipe.ts';

const origin='https://pourstep.com';
const badLink='Pourstep 공개 레시피 주소를 입력하세요. 예) https://pourstep.com/r/21q91lcT';
export function publicLink(value:unknown){
 if(typeof value!=='string'||value.length>1500)throw Error(badLink);
 let url:URL;try{url=new URL(value.trim())}catch{throw Error(badLink)}
 const slug=url.pathname.match(/^\/(?:(?:ko|en|zh|ja)\/)?r\/([a-zA-Z0-9_-]{4,60})\/?$/)?.[1];
 if(url.protocol!=='https:'||!['pourstep.com','www.pourstep.com'].includes(url.hostname)||url.username||url.password||url.port||!slug)throw Error(badLink);
 return origin+'/r/'+slug;
}
export type Entry={url:string;title:string;author:string;manual:boolean};
const clean=(s:unknown,max=120)=>typeof s==='string'?s.trim().slice(0,max):'';
function decode(s:string){return clean(s.replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>'))}
export function catalogue(html:string):Entry[]{
 const list=new Map<string,Entry>();
 for(const block of html.split('<div class="rbody">').slice(1,41)){
  const part=block.slice(0,3000),a=part.match(/<a [^>]*href="(\/r\/[\w-]+)"[^>]*>([^<]+)<\/a>/);
  if(!a||part.includes('hand esp '))continue;
  const url=publicLink(origin+a[1]);
  list.set(url,{url,title:decode(a[2]),author:decode(part.match(/<span class="by">([^<]+)</)?.[1]??''),manual:part.includes('badge-x hand ')});
 }
 if(!list.size)throw Error('최신 목록을 읽지 못했습니다. 개별 레시피 링크로 불러오세요.');
 return Array.from(list.values());
}
function script(text:string,marker:string){
 const start=text.indexOf(marker);if(start<0)return;
 const content=text.indexOf('>',start)+1,end=text.indexOf('</script>',content);
 if(!content||end<=content||end-content>60000)return;
 try{return JSON.parse(text.slice(content,end))}catch{return}
}
function originalUrl(u:unknown){
 try{if(typeof u==='string'&&u.length<=500){const url=new URL(u);if(url.protocol==='https:'&&!url.username&&!url.password)return url.href}}catch{}
 return '';
}
export function parsePourstep(html:string,link:string){
 const url=publicLink(link),r=script(html,'id="recipe-json"');
 const ld=script(html,'type="application/ld+json"')?.['@graph']?.find?.((x:any)=>x?.['@type']==='Recipe');
 const title=clean(r?.title),manual=r?.brewer==='manual';
 if(!title||!Array.isArray(r?.pours)||!r.pours.length||r.pours.length>9||!['manual','xbloom',undefined].includes(r.brewer))
  throw Error('공개 핸드드립 또는 xBloom 레시피를 확인하세요. 에스프레소와 10회 이상 주입은 지원하지 않습니다.');
 const warnings=new Set<string>();
 if(manual)warnings.add('핸드드립용 물 1 g을 1 ml로 옮겼습니다. 분쇄는 외부 분쇄로 두며, 실제 주입 시간은 달라질 수 있습니다.');
 if(r.bypass||r.bypassVolume||r.bypassWater||r.ice||r.iceGrams||r.iceWeight)warnings.add('별도 가수와 얼음은 자동 적용되지 않습니다. 원본을 확인하세요.');
 const pours=r.pours.map((p:any,i:number)=>{
  if(!p||![p.volume,p.temperature,p.flowRate,p.pauseSec,p.pattern].every(Number.isFinite)||![0,1,2].includes(p.pattern)||p.volume<=0||p.flowRate<=0||p.pauseSec<0)
   throw Error((i+1)+'회차의 주입량, 온도, 유량, 패턴 또는 대기 시간을 확인할 수 없습니다.');
  if(p.swirl||p.stir||p.valve||p.immersion)warnings.add('수동 교반과 밸브 조작은 자동화되지 않습니다.');
  if(p.radius!=null&&p.radius!==1)warnings.add('주입 반경은 변환할 수 없습니다.');
  const flow=p.flowRate/10,adjust=flow<3||flow>3.5||!Number.isInteger(p.flowRate);
  if(adjust)warnings.add('지원 범위를 벗어난 유량은 3.2 ml/s로 제안합니다. 원래 시간과 대기 간격을 검토하세요.');
  if(p.pauseSec>59)warnings.add('59초를 넘는 대기는 59초로 제안합니다.');
  const temp=p.temperature===20||p.temperature===98||(p.temperature>=40&&p.temperature<=95)?p.temperature:93;
  if(temp!==p.temperature)warnings.add('지원 범위 밖 온도는 93°C로 제안합니다.');
  return {theName:i?'Pour'+i:'Bloom',volume:p.volume,temperature:temp,flowRate:adjust?3.2:flow,pattern:[1,3,2][p.pattern],pausing:Math.min(59,p.pauseSec),isEnableVibrationBefore:p.agitateBefore===true?1:2,isEnableVibrationAfter:p.agitateAfter===true?1:2};
 });
 if(!Number.isFinite(r.dose)||r.dose<1||r.dose>100)throw Error('원두량을 확인할 수 없습니다.');
 const total=pours.reduce((n:number,p:any)=>n+p.volume,0);
 const ratio=Number.isFinite(r.ratio)&&Math.trunc(r.ratio*r.dose)===total?r.ratio:total/r.dose;
 const grinder=!manual&&r.grinderOn===true;
 if(grinder&&(!Number.isFinite(r.grindSize)||!Number.isFinite(r.grindRpm)))throw Error('그라인더 설정을 확인할 수 없습니다.');
 if(!grinder)warnings.add('외부 분쇄로 가져옵니다. 내장 그라인더를 사용하려면 분쇄도와 RPM을 직접 지정하세요.');
 const pod=!manual&&ld?.tool?.some?.((v:any)=>typeof v?.name==='string'&&/\(xPod\)/i.test(v.name));
 const cupType=pod?1:3;
 warnings.add('드리퍼는 '+(pod?'xPod':'다른 드리퍼')+'로 제안합니다. 실제 도구와 가수 여부, 얼음량을 확인하세요.');
 const author=clean(ld?.author?.name),original=originalUrl(ld?.isBasedOn?.url??ld?.author?.url);
 const data={...newRecipe(),theName:title,dose:r.dose,grandWater:ratio,cupType,isSetGrinderSize:grinder?1:2,grinderSize:grinder?r.grindSize:55,rpm:grinder?r.grindRpm:120,pourList:pours,pourstep:{url,author,original}};
 try{validateRecipeSettings(data)}catch(e){warnings.add('저장 전 편집 필요 · '+(e as Error).message)}
 return {url,author,original,title,manual,dripper:clean(r.dripper),grind:manual?clean(r.grindNote):grinder?String(r.grindSize):'외부 분쇄',total,data,warnings:Array.from(warnings),
 originalPours:r.pours.map((p:any)=>[p.volume,p.temperature,p.flowRate/10,p.pauseSec]) as number[][]};
}
export type Imported=ReturnType<typeof parsePourstep>;
export async function readPourstep(input:unknown,request:typeof fetch=fetch){
 const url=input===null?origin+'/recipes':publicLink(input);
 const signal=AbortSignal.timeout(12000);
 let html='';
 try{
  const res=await request(url,{redirect:'manual',signal,headers:{accept:'text/html','user-agent':'TeamStudio/1.0 (user-requested recipe import)'}});
  if(!res.ok||!res.body||!res.headers.get('content-type')?.toLowerCase().includes('text/html'))throw Error();
  const reader=res.body.getReader(),decoder=new TextDecoder();let size=0;
  while(true){
   const {value,done}=await reader.read();if(done)break;
   size+=value.byteLength;if(size>850000){await reader.cancel();throw Error()}
   html+=decoder.decode(value,{stream:true});
  }
  html+=decoder.decode();
 }catch{throw Error('Pourstep 공개 페이지를 불러오지 못했습니다. 링크와 공개 여부를 확인하고 다시 시도하세요.')}
 return input===null?{entries:catalogue(html)}:{preview:parsePourstep(html,url)};
}
