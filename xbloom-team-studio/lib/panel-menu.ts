import {getPours} from './recipe.ts';

export type SourceRecipe = {id:string; name:string; revision:number; state:string; data:any};
export type Pour = [number,number,number,number,number];
export type Item = {n:string;m:number;d:number;g:number;r:number;p:Pour[];src:string;ice?:number;c?:number;b?:[number,number];w?:[number,number];pick?:boolean;taste?:string};
export const roasts = ['라이트','미디엄','다크'];
export const patterns=["중앙 · 전 진동","원형","나선","나선 · 후 진동","원형 · 후 진동","중앙","중앙 · 후 진동","원형 · 전 진동","나선 · 전 진동","중앙 · 전후 진동","원형 · 전후 진동","나선 · 전후 진동"];
export const volume = (v:Item)=>v.p.reduce((sum,p)=>sum+p[0],0);
const int = (v:number,min:number,max:number)=>Number.isInteger(v)&&v>=min&&v<=max;
export const validName = (s:string)=>typeof s==='string'&&/^[가-힣 -~]{1,40}$/.test(s)&&s.trim()===s;
export function recipeIssue(x:Item):string {
 if(!x||!validName(x.n))return '이름은 앞뒤 공백 없이 한글·영문·숫자·기본 기호로 1~40자까지 입력하세요.';
 if(x.pick!==undefined&&typeof x.pick!=='boolean')return '추천 설정을 확인하세요.';
 if(x.taste!==undefined&&(typeof x.taste!=='string'||!/^[가-힣 -~]{1,12}$/.test(x.taste)||x.taste.trim()!==x.taste))return '맛 설명은 앞뒤 공백 없이 한글·영문·숫자·기본 기호로 12자까지 입력하세요.';
 if(!int(x.m,1,7))return '배전을 한 가지 이상 선택하세요.';
 if(x.ice!==undefined&&!int(x.ice,0,300))return '얼음은 1~300 g으로 입력하세요.';
 if(x.c!==undefined&&!int(x.c,1,3))return '드리퍼 설정을 확인하세요.';
 const low=x.c===1?1:5,high=x.c===1?15:x.c===2?18:25;
 if(!int(x.d,low,high))return (['기존','xPod','Omni','기타'][x.c??0])+' 드리퍼 원두량은 '+low+'~'+high+' g입니다.';
 if(!int(x.g,0,80)||((x.g!==0||x.r!==0)&&(!int(x.r,60,120)||x.r%10)))return '분쇄도 1~80, 회전수 60~120 RPM(10 단위)을 확인하세요.';
 if(x.b!==undefined&&(!Array.isArray(x.b)||x.b.length!==2||!int(x.b[0],5,100)||!(x.b[1]===20||int(x.b[1],40,96))))return '가수는 5~100 ml, RT·40~95°C·BP를 지원합니다.';
 if(x.w!==undefined&&(!Array.isArray(x.w)||x.w.length!==2||!x.w.every(Number.isFinite)||x.w[1]<0||x.w[0]<=x.w[1]||x.w[0]>2000))return '드리퍼 무게 범위를 확인하세요.';
 if(typeof x.src!=='string'||(x.src&&!/^https?:\/\/[\x21-\x7e]+$/.test(x.src))||x.src.length>350)return '출처 링크를 확인하세요.';
 if(!Array.isArray(x.p)||!int(x.p.length,1,9))return '주입은 1~9회만 지원합니다.';
 for(const [i,p] of x.p.entries()){
  const label=(i+1)+'회차 ';
  if(!Array.isArray(p)||p.length!==5)return label+'주입 정보가 누락됐습니다.';
  if(!int(p[0],1,240))return label+'주입량은 1~240 ml입니다.';
  // Earlier Studio OTHER recipes store this pair together. Keep the raw units.
  const legacy=x.c===3&&p[1]===96&&p[2]===40;
  if(!legacy&&!int(p[1],40,95)&&![20,98].includes(p[1]))return label+'온도는 RT, 40~95°C 또는 BP입니다.';
  if(!legacy&&!int(p[2],30,35))return label+'유량은 3.0~3.5 ml/s입니다.';
  if(!int(p[3],0,11))return label+'주입 패턴을 확인하세요.';
  if(!int(p[4],0,x.c?59:120))return label+'대기 시간은 0~'+(x.c?59:120)+'초입니다.';
 }
 const ml=volume(x);
 return ml<x.d*5||ml>x.d*25?'주입량과 원두량의 비율은 1:5~1:25입니다. 가수량은 제외됩니다.':'';
}
export function encodeMenu(items:Item[]){
 if(!Array.isArray(items)||items.length>24)throw Error('레시피는 최대 24개까지 저장할 수 있습니다.');
 const names=new Set<string>();
 for(const x of items){
  const issue=recipeIssue(x);if(issue)throw Error(issue);
  if(names.has(x.n))throw Error('중복 이름을 바꿔 주세요. '+x.n);
  names.add(x.n);
 }
 if(items.filter(x=>x.pick).length>1)throw Error('오늘의 추천은 한 개만 지정할 수 있습니다.');
 const json=JSON.stringify(items);
 if(new TextEncoder().encode(json).length>24576)throw Error('메뉴 저장 용량을 초과했습니다.');
 return json;
}
// Map only settings the installed firmware can represent. Never approximate a pour.
export function fromLibrary(source:SourceRecipe):Item {
 if(!['draft','synced'].includes(source.state))throw Error('먼저 라이브러리에서 동기화 상태를 확인하세요.');
 const d=source.data;
 if(!d||d.adaptedModel!==1||![1,2,3].includes(d.cupType))throw Error('Studio 커피 레시피만 지원합니다.');
 if(![1,2].includes(d.isSetGrinderSize))throw Error('그라인더 설정을 확인하세요.');
 if(![1,2].includes(d.isEnableBypassWater))throw Error('가수 설정을 확인하세요.');
 let pours:any[];
 try{pours=getPours(d)}catch{throw Error('주입 단계를 읽을 수 없습니다.')}
 if(d.pourCount!=null&&source.state==='synced'&&d.pourCount!==pours.length)throw Error('주입 횟수와 상세 단계가 다릅니다.');
 const p=pours.map((a,i):Pour=>{
  if(!a||![1,2,3].includes(a.pattern))throw Error((i+1)+'회차의 주입 패턴을 확인하세요.');
  if(![1,2].includes(a.isEnableVibrationBefore)||![1,2].includes(a.isEnableVibrationAfter))throw Error((i+1)+'회차의 전후 진동 값을 확인하세요.');
  // Rows: cloud Center/Spiral/Circular. Columns: none/before/after/both.
  const vibration=(a.isEnableVibrationBefore===1?1:0)|(a.isEnableVibrationAfter===1?2:0);
  const pattern=[[5,0,6,9],[2,8,3,11],[1,7,4,10]][a.pattern-1][vibration];
  return [a.volume,a.temperature,typeof a.flowRate==='number'?a.flowRate*10:NaN,pattern,a.pausing];
 });
 if(d.isSetGrinderSize===1&&(!int(d.grinderSize,1,80)||!int(d.rpm,60,120)))throw Error('분쇄도와 회전수를 확인하세요.');
 if(source.state!=='synced'&&p.some(a=>a[1]===96&&a[2]===40))throw Error('이전 버전의 온도와 유량은 동기화된 원본만 지원합니다.');
 const item:Item={n:source.name,d:d.dose,c:d.cupType,m:7,g:d.isSetGrinderSize===1?d.grinderSize:0,r:d.rpm??0,p,src:typeof d.pourstep?.url==='string'&&/^https:\/\/pourstep\.com\/r\/[\w-]+$/.test(d.pourstep.url)?d.pourstep.url:''};
 if(d.isEnableBypassWater===1)item.b=[d.bypassVolume,d.bypassTemp];
 const issue=recipeIssue({...item,n:'Test'});if(issue)throw Error(issue);
 return item;
}
