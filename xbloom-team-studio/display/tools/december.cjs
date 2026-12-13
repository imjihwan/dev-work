// Replace the first artwork slot only. The other six screens remain byte-for-byte intact.
const fs=require('fs'),path=require('path');
const file=path.join(__dirname,'../BloomPanel/artwork.cpp'),a=fs.readFileSync(file,'utf8').trimEnd().split(/\r?\n/);
const rgb=fs.readFileSync(path.join(__dirname,'december.rgb565'));
const rows=(data)=>{
 let v=[];
 for(let n=0;n<data.length;n+=128)v.push('"'+Array.from(data.subarray(n,n+128),c=>'\\'+c.toString(8).padStart(3,'0')).join('')+'"');
 return v
};
if(a.length<12601||rgb.length!==379441+5*rgb[379440]+(160*42+128*18)/2)throw Error('Wrong asset layout');
const screens=[a[0],...rows(rgb.subarray(0,230400)),...a.slice(1801,12601)];
fs.writeFileSync(file,[...screens,'extern const unsigned char december[]=',...rows(rgb.subarray(230400))].join('\n')+';\n');
