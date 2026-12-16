// Compare the Java port with the existing panel encoder, using an offline menu.
const fs=require('fs'),path=require('path'),{execFileSync:run}=require('child_process'),os=require('os')
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'front-test-'))
const [jdk,zig]=process.argv.slice(2)
const menu=JSON.parse(fs.readFileSync('menu.json','utf8').replace(/^\ufeff/,''))
const cpp=['#include <cstdio>','#include "'+path.resolve('../BloomPanel/recipe.h').replaceAll('\\','/')+'"','int main(){']
const java=['package kr.ncax.front;import java.util.HexFormat; class Compare {public static void main(String[] args){']
for(const r of menu){
 const fields={dose:r.d,rpm:r.r,grind:r.g,cup:r.c||0,bypass:r.b?.[0]||0,temp:r.b?.[1]||0,max:r.w?.[0]||110,min:r.w?.[1]??90}
 const init=Object.entries(fields).map(([k,v])=>'r.'+k+'='+v+(['max','min'].includes(k)?'f':'')+';').join('').replace(/(\d+)f;/g,'$1.0f;')
 cpp.push('{Recipe r={"X",7};'+init.replace('r.temp','r.bypassTemp').replace('r.max','r.cupMax').replace('r.min','r.cupMin')+
 r.p.map(p=>'r.p[r.count++]={'+p.join(',')+'};').join('')+
 'for(int j=2;j<=4;j++){auto packet=Packet::stage(j,r);if(!packet.n)return 1;for(int k=0;k<packet.n;k++)printf("%02x",packet.b[k]);puts("");}}')
 java.push('{Studio.Recipe r=new Studio.Recipe();'+init+'r.pours=new int[][]'+JSON.stringify(r.p).replaceAll('[','{').replaceAll(']','}')+
 ';for(byte[] p:new byte[][]{r.doseFrame(),r.cupFrame(),r.loadFrame()})System.out.println(HexFormat.of().formatHex(p));}')
}
fs.writeFileSync(tmp+'/ref.cpp',cpp.join('\n')+'}')
fs.writeFileSync(tmp+'/Compare.java',java.join('\n')+'}}')
run(zig,['c++','-std=c++17',tmp+'/ref.cpp','-o',tmp+'/ref.exe'])
run(jdk+'/bin/javac',['-encoding','UTF-8','-d',tmp,'Studio.java',tmp+'/Compare.java'])
const ref=run(tmp+'/ref.exe').toString().trim().split(/\r?\n/)
const got=run(jdk+'/bin/java',['-cp',tmp,'kr.ncax.front.Compare']).toString().trim().split(/\r?\n/)
require('assert').deepStrictEqual(got,ref)
console.log('PASS',menu.length,'recipes and',got.length,'identical settings frames')
