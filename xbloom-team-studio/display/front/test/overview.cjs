const {chromium}=require('playwright')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
 const p=await b.newPage({viewport:{width:1200,height:664}})
 const groups=[['Selection',['Roasts','Menu','Recipe']],['Extraction',['Ready','Brew','Done']]]
 if(process.argv.includes('--device'))groups.push(['Toss-Selection',['Toss-Roast','Toss-Menu','Toss-Recipe']])
 for(const [file,pages] of groups){
  const suffix=file==='Toss-Selection'?'.png':'-Front.png'
  await p.setContent('<style>body{margin:0;display:flex;align-items:center;justify-content:center;gap:24px;height:100vh;background:#222931}img{width:360px;border-radius:19px;border:1px solid #56616a;height:auto;box-shadow:0 12px 22px #05081040}</style>'+pages.map(item=>'<img src="data:image/png;base64,'+require('fs').readFileSync(item+suffix).toString('base64')+'">').join(''))
  await p.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())))
  await p.screenshot({path:file+'.png'})
 }
 }finally{await b.close()}
})()
