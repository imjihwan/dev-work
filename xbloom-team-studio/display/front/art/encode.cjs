// Turns rendered frames into the clips the app ships. Usage: node art/encode.cjs FRAMES
const {execFileSync}=require('node:child_process'),fs=require('node:fs'),path=require('node:path')
const from=process.argv[2],out=path.join(__dirname,'..','assets','guide');fs.mkdirSync(out,{recursive:true})
// Seconds into each clip whose frame explains the step on its own.
const still={water:2.5,filter:2.7,'weigh-15':3.6,'weigh-18':3.6,'weigh-20':3.6,weigh:3.6,beans:2,cup:1.4,'cup-ice':1.4,grind:2.1,clean:3.1,ground:1.7,'no-beans':1.2,'no-water':0.7}
const run=(...a)=>execFileSync('ffmpeg',['-v','error','-y',...a],{stdio:'inherit'})
let total=0
for(const [name,at] of Object.entries(still)){
 const src=path.join(from,name,'%04d.png');if(!fs.existsSync(path.join(from,name,'0000.png'))){console.log('skip '+name);continue}
 // Baseline-friendly 8-bit 4:2:0 for old hardware decoders. No audio track.
 run('-framerate','30','-start_number','0','-i',src,'-c:v','libx264','-profile:v','main','-level','3.1','-pix_fmt','yuv420p','-preset','veryslow','-crf','23','-g','60','-movflags','+faststart','-an',
  '-vf','scale=out_color_matrix=bt709:out_range=tv','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',path.join(out,name+'.mp4'))
 run('-i',path.join(from,name,String(Math.round(at*30)).padStart(4,'0')+'.png'),'-c:v','libwebp','-quality','82',path.join(out,name+'.webp'))
 const size=['mp4','webp'].map(x=>fs.statSync(path.join(out,name+'.'+x)).size);total+=size[0]+size[1];console.log(name,size.map(x=>Math.round(x/1024)+' KB').join(' / '))
}
console.log('total',(total/1048576).toFixed(2)+' MB')
