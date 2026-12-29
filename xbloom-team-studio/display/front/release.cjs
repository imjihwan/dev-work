// Check, build and optionally publish the version named in AndroidManifest.xml.
// Usage: node release.cjs notes.md [--publish]
// Uses the Git credential already stored on this computer. It stays in memory.
const {spawn,execFileSync}=require('node:child_process')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto')
process.chdir(__dirname)
const REPO='imjihwan/dev-work',OWNER='imjihwan'
// Front installs an update only when its certificate matches this one.
const SIGNER='e49af197df53201e148208c61555cdd109f8d9a7b9ccd519bea6263e427ae174'
const [notesFile,flag]=process.argv.slice(2),publish=flag==='--publish'
const fail=m=>{throw Error(m)}
const out=(cmd,args,opt={})=>execFileSync(cmd,args,{encoding:'utf8',...opt}).trim()
const sha=b=>crypto.createHash('sha256').update(b).digest('hex')
const need=(name,fallback)=>{const v=process.env[name]||fallback;if(!v||!fs.existsSync(v))fail('Set '+name);return v}
const step=(name,cmd,args)=>new Promise((ok,no)=>{
 let log='';const p=spawn(cmd,args,{stdio:['ignore','pipe','pipe']})
 p.stdout.on('data',d=>log+=d);p.stderr.on('data',d=>log+=d);p.on('error',no)
 p.on('close',code=>{console.log((code?'FAIL ':'ok   ')+name);code?no(Error(log.trim().split('\n').slice(-30).join('\n'))):ok(log)})
})
;(async()=>{
 const manifest=fs.readFileSync('AndroidManifest.xml','utf8')
 const version=/versionName="(\d+\.\d+\.\d+)"/.exec(manifest)?.[1]||fail('No version')
 const code=/versionCode="(\d+)"/.exec(manifest)[1]
 if(!fs.readFileSync('app.js','utf8').includes(version))fail('app.js does not mention '+version)
 const notes=notesFile?fs.readFileSync(notesFile,'utf8').trim():''
 if(!notes)fail('Usage: node release.cjs notes.md [--publish]')
 const tag='coffeedesk-front-v'+version,commit=out('git',['rev-parse','HEAD'])
 if(publish){
  if(out('git',['status','--porcelain']))fail('Commit or stash local changes first')
  if(out('git',['ls-remote','origin','refs/heads/main']).split(/\s/)[0]!==commit)fail('HEAD is not the pushed main')
 }
 const android=process.env.ANDROID_HOME||''
 const java=need('JAVA_HOME'),tools=need('FRONT_TOOLS',path.join(android,'build-tools/35.0.0')),platform=need('FRONT_PLATFORM',path.join(android,'platforms/android-35'))
 if(!fs.existsSync(path.join(process.env.LOCALAPPDATA,'CoffeeDesk/Signing/panel.p12')))fail('The release signing key is not on this computer')
 await Promise.all([
  step('checks',process.execPath,['test/all.cjs']),
  step('build','powershell.exe',['-NoProfile','-ExecutionPolicy','Bypass','-File','build.ps1','-JavaHome',java,'-Tools',tools,'-Platform',platform,...(process.env.FRONT_PAYLIB?['-PayLib',process.env.FRONT_PAYLIB]:[])])
 ])
 await step('update check','powershell.exe',['-NoProfile','-ExecutionPolicy','Bypass','-File','test/RunRelease.ps1','-JavaHome',java])
 const apk=fs.readFileSync('CoffeeDesk-Front.apk')
 const cert=out(path.join(java,'bin/java.exe'),['-jar',path.join(tools,'lib/apksigner.jar'),'verify','--print-certs','CoffeeDesk-Front.apk'])
 if(!cert.includes(SIGNER))fail('Signed with a different certificate')
 const badge=out(path.join(tools,'aapt2.exe'),['dump','badging','CoffeeDesk-Front.apk'])
 if(!badge.includes("name='kr.ncax.front' versionCode='"+code+"' versionName='"+version+"'"))fail('APK version mismatch')
 const work=fs.mkdtempSync(path.join(os.tmpdir(),'coffeedesk-release-'))
 const named='CoffeeDesk-Front-v'+version+'.apk',zipName='CoffeeDesk-Front-v'+version+'-Bluetooth.zip'
 fs.writeFileSync(path.join(work,named),apk)
 out(path.join(process.env.SystemRoot,'System32/tar.exe'),['-a','-cf',path.join(work,zipName),'-C',work,named])
 const files=[['CoffeeDesk-Front.apk',apk,'application/vnd.android.package-archive'],[zipName,fs.readFileSync(path.join(work,zipName)),'application/zip']]
 fs.rmSync(work,{recursive:true,force:true})
 console.log(tag+' '+commit.slice(0,7)+' apk '+apk.length+' sha256 '+sha(apk))
 if(!publish)return console.log('Not published. Add --publish to release it.')

 const filled=out('git',['credential','fill'],{input:'protocol=https\nhost=github.com\npath='+REPO+'.git\n\n',env:{...process.env,GCM_INTERACTIVE:'never',GIT_TERMINAL_PROMPT:'0'},timeout:20000})
 const token=/^password=(.+)$/m.exec(filled)?.[1]||fail('No stored GitHub credential')
 const api=async(method,url,body,type='application/json')=>{
  const r=await fetch(url,{method,redirect:'error',signal:AbortSignal.timeout(90000),body:body&&(Buffer.isBuffer(body)?body:JSON.stringify(body)),
   headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','User-Agent':'release-script','Content-Type':type}})
  return {status:r.status,data:await r.json().catch(()=>({}))}
 }
 const base='https://api.github.com/repos/'+REPO
 if((await api('GET','https://api.github.com/user')).data.login!==OWNER)fail('Unexpected GitHub account')
 const list=await api('GET',base+'/releases?per_page=100')
 if(list.status!==200)fail('Cannot list releases: '+list.status)
 if(list.data.some(r=>r.tag_name===tag)||(await api('GET',base+'/git/ref/tags/'+tag)).status!==404)fail(tag+' already exists')
 const draft=await api('POST',base+'/releases',{tag_name:tag,target_commitish:commit,name:'CoffeeDesk Front v'+version,body:notes,draft:true,prerelease:false})
 if(draft.status!==201)fail('Draft failed: '+draft.status+' '+draft.data.message)
 for(const [name,data,type] of files){
  const a=await api('POST','https://uploads.github.com/repos/'+REPO+'/releases/'+draft.data.id+'/assets?name='+name,data,type)
  if(a.status!==201||a.data.size!==data.length||a.data.digest!=='sha256:'+sha(data))fail('Upload check failed for '+name+'. The draft was left unpublished.')
  console.log('ok   uploaded '+name)
 }
 const live=await api('PATCH',base+'/releases/'+draft.data.id,{draft:false})
 if(live.status!==200||live.data.draft||live.data.prerelease)fail('Publishing failed: '+live.status)
 // Public download, without the credential, exactly as Front gets it.
 const got=await fetch('https://github.com/'+REPO+'/releases/download/'+tag+'/CoffeeDesk-Front.apk',{signal:AbortSignal.timeout(90000)})
 if(!got.ok||sha(Buffer.from(await got.arrayBuffer()))!==sha(apk))fail('Published, but the public APK does not match')
 console.log('PUBLISHED '+live.data.html_url)
})().catch(e=>{console.error(e.message);process.exitCode=1})
