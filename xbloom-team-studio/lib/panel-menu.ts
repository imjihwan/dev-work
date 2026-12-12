import {getPours} from './recipe.ts';

export type SourceRecipe = {id:string; name:string; revision:number; state:string; data:any};
export type Pour = [number,number,number,number,number];
export type Item = {n:string;m:number;d:number;g:number;r:number;p:Pour[];src:string;ice?:number};
export const roasts = ['라이트','미디엄','다크'];
export const patterns = ['중앙','원형','나선','나선 + 흔들기','원형 + 흔들기'];
export const volume = (v:Item)=>v.p.reduce((sum,p)=>sum+p[0],0);
const int = (v:number,min:number,max:number)=>Number.isInteger(v)&&v>=min&&v<=max;
export const validName = (s:string)=>typeof s==='string'&&/^[가-힣 -~]{1,40}$/.test(s)&&s.trim()===s;
export function recipeIssue(x:Item):string {
 if(!x||!validName(x.n))return '이름은 앞뒤 공백 없이 한글·영문·숫자·기본 기호로 1~40자까지 입력하세요.';
 if(!int(x.m,1,7))return '배전을 한 가지 이상 선택하세요.';
 if(x.ice!==undefined&&!int(x.ice,0,300))return '얼음은 1~300 g으로 입력하세요.';
 if(!int(x.d,8,18))return '원두는 8~18 g만 지원합니다.';
 if(!int(x.g,1,80)||!int(x.r,60,120)||x.r%10)return '분쇄도 1~80, 회전수 60~120 RPM(10 단위)만 지원합니다.';
 if(typeof x.src!=='string'||(x.src&&!/^https?:\/\/[\x21-\x7e]+$/.test(x.src))||x.src.length>350)return '출처 링크를 확인하세요.';
 if(!Array.isArray(x.p)||!int(x.p.length,2,6))return '주입은 2~6회만 지원합니다.';
 for(const [i,p] of x.p.entries()){
  if(!Array.isArray(p)||p.length!==5||!int(p[0],5,200)||!int(p[1],40,95)||!int(p[2],30,35)||!int(p[3],0,4)||!int(p[4],0,120))
   return (i+1)+'회차 설정을 확인하세요. 5~200 ml, 40~95°C, 3.0~3.5 ml/s, 대기 0~120초만 지원합니다.';
 }
 const ml=volume(x);
 return ml>300||ml<x.d*6||ml>x.d*20?'총 주입량은 300 ml 이하, 비율은 1대 6~20이어야 합니다.':'';
}
export function encodeMenu(items:Item[]){
 if(!Array.isArray(items)||items.length>24)throw Error('레시피는 최대 24개까지 저장할 수 있습니다.');
 const names=new Set<string>();
 for(const x of items){
  const issue=recipeIssue(x);if(issue)throw Error(issue);
  if(names.has(x.n))throw Error('중복 이름을 바꿔 주세요. '+x.n);
  names.add(x.n);
 }
 const json=JSON.stringify(items);
 if(new TextEncoder().encode(json).length>24576)throw Error('메뉴 저장 용량을 초과했습니다.');
 return json;
}
// Map only settings the installed firmware can represent. Never approximate a pour.
export function fromLibrary(source:SourceRecipe):Item {
 if(!['draft','synced'].includes(source.state))throw Error('먼저 라이브러리에서 동기화 상태를 확인하세요.');
 const d=source.data;
 if(!d||d.adaptedModel!==1||![1,2,3].includes(d.cupType))throw Error('Studio 커피 레시피만 지원합니다.');
 if(d.isSetGrinderSize!==1)throw Error('내장 그라인더 사용을 확인하세요.');
 if(d.isEnableBypassWater!==2)throw Error('자동 가수가 켜져 있거나 설정을 확인할 수 없습니다.');
 let pours:any[];
 try{pours=getPours(d)}catch{throw Error('주입 단계를 읽을 수 없습니다.')}
 if(d.pourCount!=null&&source.state==='synced'&&d.pourCount!==pours.length)throw Error('주입 횟수와 상세 단계가 다릅니다.');
 const p=pours.map((a,i):Pour=>{
  if(!a||a.isEnableVibrationBefore!==2||![1,2].includes(a.isEnableVibrationAfter)||![2,3].includes(a.pattern))
   throw Error((i+1)+'회차는 지원하지 않는 주입 패턴 또는 진동 설정입니다.');
  const pattern=a.pattern===2?(a.isEnableVibrationAfter===1?3:2):(a.isEnableVibrationAfter===1?4:1);
  return [a.volume,a.temperature,typeof a.flowRate==='number'?a.flowRate*10:NaN,pattern,a.pausing];
 });
 const item={n:source.name,d:d.dose,m:7,g:d.grinderSize,r:d.rpm,p,src:typeof d.pourstep?.url==='string'&&/^https:\/\/pourstep\.com\/r\/[\w-]+$/.test(d.pourstep.url)?d.pourstep.url:''};
 const issue=recipeIssue({...item,n:'Test'});if(issue)throw Error(issue);
 return item;
}
