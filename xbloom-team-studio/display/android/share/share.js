let incoming=null,requestInFlight=false;
$('importKind').onchange=()=>{$('importGrams').hidden=$('importKind').value!=='ice'};
function importReset(){
 incoming=null;$('importForm').hidden=true;$('details').textContent='';
 $('importKind').value='';$('importIce').value='';$('importKind').onchange()
}
window.offerLink=s=>{
 if(requestInFlight)return;
 importReset();$('publicLink').value=s;$('links').scrollIntoView({block:'start'})
};
$('publicLink').oninput=importReset;
$('fetch').onclick=()=>{
 if(requestInFlight)return;
 importReset();requestInFlight=true;$('publicLink').disabled=$('fetch').disabled=true;$('details').textContent='공유 레시피 확인 중…';
 Importer.fetch($('publicLink').value.trim())
};
function fromPublic(r){
 const need=(ok,why)=>{if(!ok)throw Error(why)};
 need(r&&typeof r.theName==='string'&&r.theName.trim(),'레시피 이름이 없습니다.');
 need(r.isEnableBypassWater===2,'가수 기능이 켜져 있거나 설정을 확인할 수 없습니다. 이 패널에서는 지원하지 않습니다.');
 need(r.isSetGrinderSize===1&&[1,2,3].includes(r.cupType),'내장 그라인더용 커피 레시피만 지원합니다.');
 need(Number.isInteger(r.dose)&&r.dose>=8&&r.dose<=18,'원두 '+r.dose+' g은 지원 범위 밖입니다. 8~18 g만 지원합니다.');
 const ps=Array.isArray(r.pourList)?r.pourList:JSON.parse(r.pourDataJSONStr);
 need(Array.isArray(ps)&&ps.length===r.pourCount&&ps.length>=2&&ps.length<=6,'주입 단계는 2~6회만 지원합니다.');
 const p=ps.map((a,i)=>{
  let bad=(i+1)+'회차의 주입 패턴 또는 흔들기 설정을 지원하지 않습니다.';
  need(a.isEnableVibrationBefore===2&&[1,2].includes(a.isEnableVibrationAfter)&&[1,2,3].includes(a.pattern),bad);
  let pattern=({2:2,3:1})[a.pattern];need(pattern!==undefined,bad);
  if(a.isEnableVibrationAfter===1){pattern=a.pattern===2?3:4}
  need(typeof a.flowRate==='number','유량이 없습니다.');
  return [a.volume,a.temperature,a.flowRate*10,pattern,a.pausing]
 });
 const x={n:r.theName,m:7,d:r.dose,r:r.rpm,g:r.grinderSize,p,src:'',ice:0};
 need(valid({...x,n:'Check'}),'주입량, 온도, 분쇄, 회전수, 대기 시간 또는 유량이 패널 범위를 벗어납니다.');
 return x
}
window.showRecipe=(error,raw)=>{
 requestInFlight=false;$('publicLink').disabled=$('fetch').disabled=false;
 try{
  if(error)throw Error(error);
  const r=JSON.parse(raw);incoming=fromPublic(r);
  const x=incoming;
  $('details').textContent=x.n+'\n원두 '+x.d+' g  ·  물 '+total(x)+' ml  ·  분쇄 '+x.g+'  ·  '+x.r+' RPM\n'+
    x.p.map((p,i)=>(i+1)+'회    '+p[0]+' ml    '+p[1]+'도    '+(p[2]/10).toFixed(1)+' ml/s    '+patterns[p[3]]+'    '+p[4]+'초').join('\n')+
    '\n원본과 주입 패턴, 흔들기, 가수 여부를 확인하세요. 이름의 얼음·가수 표기는 자동 적용되지 않습니다.';
  $('importForm').hidden=false;
 }catch(e){incoming=null;$('details').textContent=e.message}
};
$('draft').onclick=()=>{
 const x=incoming,kind=$('importKind').value,ice=kind==='ice'?Number($('importIce').value):0;
 if(!x)return;
 if(!ready||busy){$('mode').textContent='먼저 아래 4자리 코드로 패널을 연결하세요.';$('pair').scrollIntoView();return}
 if(!kind){$('importKind').focus();return}
 if(kind==='ice'&&(!Number.isInteger(ice)||ice<1||ice>300)){$('importIce').focus();return}
 if(recipes.length>=24){info('현재 24개입니다. 레시피를 정리한 후 다시 시도하세요.');$('status').scrollIntoView();return}
 if(!canLeave())return;
 edit(-1,{...x,ice});dirty=true;
 $('verifyImport').hidden=false;$('verified').required=true;$('verified').checked=false;
 info('원본을 확인하고 배전을 고른 후 저장하세요. 이름은 40자 이내로 입력하세요.');
 if(!valid({...x,ice}))$('name').focus();
};
