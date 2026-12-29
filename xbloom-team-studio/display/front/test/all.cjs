// Every check that needs neither a device nor an APK. Usage: node test/all.cjs
// Independent groups run together. Nothing here talks to a real machine.
const {spawn,execFileSync}=require('node:child_process')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto')
process.chdir(path.join(__dirname,'..'))
const work=fs.mkdtempSync(path.join(os.tmpdir(),'coffeedesk-test-'))
const bin=n=>process.env.JAVA_HOME?path.join(process.env.JAVA_HOME,'bin',n):n
const platform=process.env.FRONT_PLATFORM||path.join(process.env.ANDROID_HOME||'','platforms','android-35')
const android=path.join(platform,'android.jar')
if(!fs.existsSync(android))throw Error('Set ANDROID_HOME or FRONT_PLATFORM. Missing '+android)
const JSON_SHA='3ea61b2a06e31edf1c91134fe9106b0ebb16628be169f3db75bc7a2b06b45796'
const fetchFile=async(url,file)=>{
 const r=await fetch(url,{signal:AbortSignal.timeout(30000)})
 if(!r.ok)throw Error(url+' '+r.status)
 fs.writeFileSync(file,Buffer.from(await r.arrayBuffer()))
}
let failed=0
const run=(name,cmd,args)=>new Promise(done=>{
 const began=Date.now(),p=spawn(cmd,args,{stdio:['ignore','pipe','pipe']})
 let out='';p.stdout.on('data',d=>out+=d);p.stderr.on('data',d=>out+=d)
 const timer=setTimeout(()=>{out+='\ntimed out';p.kill()},150000)
 p.on('error',e=>{out+=e});p.on('close',code=>{
  clearTimeout(timer);if(code)failed++
  console.log((code?'FAIL ':'ok   ')+name+' '+((Date.now()-began)/1000).toFixed(1)+'s')
  if(code)console.log(out.trim().split('\n').slice(-25).join('\n'))
  done()
 })
})
const pool=async(jobs,limit)=>{const next=async()=>{while(jobs.length)await run(...jobs.shift())};await Promise.all(Array.from({length:limit},next))}
;(async()=>{
 try{
  const json=process.env.FRONT_JSON||path.join(work,'json.jar'),days=path.join(work,'basic.json')
  await Promise.all([process.env.FRONT_JSON?0:fetchFile('https://repo.maven.apache.org/maven2/org/json/json/20250517/json-20250517.jar',json),
   fetchFile('https://holidays.hyunbin.page/basic.json',days)])
  if(crypto.createHash('sha256').update(fs.readFileSync(json)).digest('hex')!==JSON_SHA)throw Error('Unexpected JSON library checksum')
  const a=path.join(work,'a'),b=path.join(work,'b'),assets=path.join(work,'assets')
  execFileSync(process.execPath,['bundle.cjs',assets])
  const compile=(out,cp,files)=>execFileSync(bin('javac'),['-encoding','UTF-8','-nowarn','-cp',cp,'-d',out,...files],{stdio:['ignore','ignore','pipe']})
  compile(a,android,['test/Test.java','test/TestRadio.java','test/Hours.java','PanelHours.java','Radio.java','Studio.java'])
  // Compiled apart: TestRadio brings its own stand-ins for Android classes.
  const f=path.join(work,'f')
  compile(f,[a,android].join(path.delimiter),['Faults.java','test/TestFaults.java'])
  compile(b,json,['PanelHours.java','HolidayFeed.java','test/TestHolidayFeed.java','FrontRelease.java','test/TestRelease.java'])
  const java=(cp,...args)=>[bin('java'),['-Dfile.encoding=UTF-8','-cp',cp.join(path.delimiter),...args]]
  const jobs=[...['Test','TestRadio','Hours'].map(n=>[n,...java([a],'kr.ncax.front.'+n)]),
   ['TestFaults',...java([f,a],'kr.ncax.front.TestFaults')],
   ['TestRelease',...java([b,json],'kr.ncax.front.TestRelease')],
   ['TestHolidayFeed',...java([b,json],'kr.ncax.front.TestHolidayFeed',days)],
   ...['alerts','idle','update','motion','response','card','flows','list','packed','readouts'].map(n=>[n,process.execPath,['test/'+n+'.cjs',assets]]),
   ['card-reader',process.execPath,['test/card-reader.cjs']]]
  await pool(jobs,Math.max(2,Math.min(6,os.availableParallelism()>>1)))
 }finally{fs.rmSync(work,{recursive:true,force:true})}
 console.log(failed?failed+' failed':'ALL PASS');process.exitCode=failed?1:0
})().catch(e=>{console.error(e.stderr?String(e.stderr):e);process.exitCode=1})
