// Offline 3x artwork atlas. Each tile maps exactly to the panel's LCD coordinates.
const fs=require('fs'),{chromium}=require('playwright'),{PNG}=require('pngjs');
async function art(n){
 const canvas=document.createElement('canvas');canvas.width=1920;canvas.height=540;
 const c=canvas.getContext('2d');c.scale(3,3);c.lineCap='round';c.lineJoin='round';c.imageSmoothingQuality='high';
 const bg='#0a0c0e',ivory='#fff8ec',gold='#f4c48a',cool='#addbfb',mist='#cac6bf',steel='#24292d';
 function grad(x,y,X,Y,...colors){const g=c.createLinearGradient(x,y,X,Y);colors.forEach((a,i)=>g.addColorStop(i/(colors.length-1),a));return g}
 function rect(x,y,w,h,r,fill,stroke){c.beginPath();c.roundRect(x,y,w,h,r);if(fill){c.fillStyle=fill;c.fill()}if(stroke){c.lineWidth=1;c.strokeStyle=stroke;c.stroke()}}
 function icon(x,y,s,d,col,w=2.2,fill=null){c.save();c.translate(x,y);c.scale(s,s);let q=new Path2D(d);if(fill){c.fillStyle=fill;c.fill(q)}if(col){c.strokeStyle=col;c.lineWidth=w;c.stroke(q)}c.restore()}
 function txt(x,y,str,sz,color=ivory,weight=600,align='center',sp=0){
   c.font=weight+' '+sz+'px "KR"';c.fillStyle=color;c.textBaseline='middle';c.textAlign=align;c.letterSpacing=sp+'px';c.fillText(str,x,y-1);c.letterSpacing='0px';
 }
 function halo(x,y,r,tint){
  let g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,tint);g.addColorStop(1,tint.slice(0,7)+'00');rect(x-r,y-r,2*r,2*r,0,g)
 }
 function photo(im,k,x,y,w,h=w){
   const dx=im.width/2,dy=im===window.beans?im.height/2:im.height;
   c.save();c.globalCompositeOperation='screen';c.drawImage(im,k%2*dx,Math.floor(k/2)*dy,dx,dy,x-w/2,y-h/2,w,h);c.restore();
 }
 function back(){icon(23,23,1,'M4 -8L-4 0 4 8',gold,2.7)}
 function arrow(x,y,d=1,col=mist){icon(x,y,d,'M-4 -8L4 0 -4 8',col,2.5)}
 const close='M-9 -9L9 9M9 -9L-9 9';
 const home='M-14 -1L0 -13L14 -1 M-11 -3V12H-3V3H3V12H11V-3';
 const phone='M-8 -15H8Q11 -15 11 -12V12Q11 15 8 15H-8Q-11 15 -11 12V-12Q-11 -15 -8 -15ZM-3 11H3';
 const wifi='M-17 -6Q0 -21 17 -6 M-11 1Q0 -9 11 1 M-5 8Q0 3 5 8 M0 13h.01';
 const machine='M-14 14H14 M-11 13V-14H11V-5H-11 M-3 -4V0 M-2 4H9L7 10H0Z M5 -10H7';
 const drop='M0 -10C-2 -6 -7 -1 -7 3A7 7 0 1 0 7 3C7 -1 2 -6 0 -10Z';
 const bean='M-6 6C-11 1 -5 -10 3 -9C13 -8 10 4 2 8Q-3 10 -6 6ZM-6 6Q0 6 0 -1T6 -8';
 const clock='M0 -10A10 10 0 1 0 .01 -10M0 -6V0L4 2';
 const go='M-6 -10L10 0 -6 10Z';
 rect(0,0,640,180,0,bg);
 if(n===1){
   back();txt(57,23,'홈',19,gold,550);
   rect(92,15,1,17,0,'#454342');txt(111,23,'배전 선택',20,ivory,590,'left');
   rect(12,45,616,1,0,'#292a2a');
   for(let i=0;i<4;i++){
     const x=80+160*i;
     if(i)rect(x-80,58,1,106,0,grad(0,57,0,165,'#1d1e1f','#4c4540','#222427'));
     halo(x,91,71,i===3?'#ad75301f':'#99603519');
     photo(window.beans,i,x,91,i===3?96:119);
     txt(x,149,['라이트','미디엄','다크','전체 보기'][i],25,i===3?gold:ivory,650);
   }
 }
 if(n===2){
   for(let x of [70,324]){
     rect(x+.5,47.5,245,126,14,'#191c21','#404045');
     rect(x+17,98,212,1,0,'#393b40');
     icon(x+25,119,1,bean,gold,1.95);
     icon(x+119,119,.98,drop,cool,2);
   }
 }
 // Small reusable elements for transient states, drawn by blitting subrectangles.
 if(n===3){
   rect(5,8,174,164,19,grad(5,8,180,174,'#28292b','#17191d'),'#444449');
   txt(92,89,'전송 중',26,ivory,650);txt(92,128,'머신 응답 대기',17,mist,500);
   for(let i=0;i<3;i++)rect(74+i*15,42,7,7,4,['#ce9d65','#e2b880','#ffe0ac'][i]);
   // Alternate finish drink.
   halo(272,96,83,'#47362566');photo(window.cups,1,272,102,151);
   // Physical navigation and neutral side actions.
   for(const [i,sgn] of [[0,-1],[1,1]]){
     rect(365+i*56,0,54,106,0,bg);
     rect(368+i*56,22,48,62,18,'#1b1e21','#363a3b');
     arrow(392+i*56,53,sgn*1.25,gold);
   }
   icon(386,139,1.08,phone,cool);
   icon(432,139,1.05,wifi,gold);
   icon(476,139,1.05,machine,gold);
   icon(520,139,1.02,home,gold);
   icon(565,139,1.2,close,ivory);
   icon(606,139,1.1,'M-12 0L-4 8L13 -9',ivory,3);
   icon(497,22,1,'M4 -8L-4 0 4 8',gold,2.7);
   icon(531,22,1,clock,gold,1.8);
   rect(554,0,82,44,0,bg);txt(595,22,'최근',17,gold);
   icon(540,80,.92,bean,gold,1.95);icon(576,80,.9,drop,cool,2);
 }
 if(n===4){
   icon(39,76,1.08,close,mist,2.6);txt(39,113,'취소',19,mist,550);
   rect(82,19,1,142,0,'#393937');
   rect(103,53,326,1,0,'#323435');
   rect(103,125,326,1,0,'#323435');
   rect(458,8,174,164,19,grad(458,8,584,188,'#ffe3b3','#f4c186','#e7ae70'),'#ffe2ad');
   icon(545,46,1.18,go,'#302215',3,'#302215');
   txt(545,87,'추출 시작',27,'#211910',730);
 }
 if(n===5){
   back();txt(60,23,'닫기',19,gold,550);txt(320,23,'관리 설정',21,ivory,600);
   for(let i=0;i<3;i++){
     let x=110+i*210,col=[cool,gold,'#bfe4ce'][i];
     rect(x-100,48,200,124,16,grad(x-81,45,x+45,190,['#1b2c38','#2f261f','#1d2b29'][i],'#17191b'),['#345266','#5d4836','#36514a'][i]);
     icon(x,78,.92,[phone,wifi,machine][i],col,2.4);
     txt(x,117,['휴대폰','직접 연결','머신'][i],23,ivory,650);
     if(i!==2)txt(x,149,i?'패널 Wi-Fi':'블루투스 관리',17,col,500);
   }
 }
 if(n===6){
   rect(511,9,120,162,19,grad(511,8,640,171,'#492422','#2c191a'),'#884340');
   rect(557,54,28,28,6,'#ffa297');txt(571,119,'중지',25,'#ffb5ab',670);
   icon(207,89,1.2,clock,gold,1.8);
   rect(194,117,294,1,0,'#303234');
 }
 if(n===7){
   halo(91,95,84,'#64432855');photo(window.cups,0,91,101,153);
   icon(195,32,1,'M-11 0A11 11 0 1 0 11 0A11 11 0 1 0 -11 0 M-5 0L-1 4L6 -4','#9bdfbf',2);
   txt(217,32,'추출 완료',26,ivory,690,'left');
   txt(181,73,'다음 분을 위해 뒷정리 부탁드려요',20,gold,590,'left',-.36);
   rect(181,94,295,1,0,'#343539');
   txt(181,116,'사용한 필터 버리기  ·  드리퍼 씻기',19,ivory,500,'left',-.3);
   txt(181,147,'받침대에 남은 가루 털기',19,ivory,500,'left');
   rect(499,10,131,160,18,grad(499,10,620,170,'#31302e','#1c1e20'),'#55504b');
   icon(564,68,1.08,home,gold,2.3);txt(564,117,'처음으로',21,ivory,600);
 }
 if(n===8){
   back();txt(60,23,'배전',19,gold,550);
   for(let i=0;i<2;i++){
    let x=9+316*i,col=i?cool:gold;
    rect(x,48,306,124,17,grad(x,48,x+275,170,i?'#192c39':'#352419',i?'#111d27':'#1f1713','#131517'),i?'#36586b':'#70503a');
    photo(window.cups,i,x+76,110,i?126:132);
    txt(x+160,92,i?'ICE':'HOT',33,col,700,'left',1);

    arrow(x+282,110,.86,col);
   }
 }
 return canvas.toDataURL().split(',')[1]
}
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try {
  const page=await browser.newPage();
  const png=name=>fs.readFileSync(__dirname+'/'+name+'.png').toString('base64');
  await page.evaluate(async([font,beans,cups])=>{
   const f=new FontFace('KR','url(data:font/ttf;base64,'+font+')',{weight:'100 900'});await f.load();document.fonts.add(f);
   for(let [k,v] of Object.entries({beans,cups})){const im=new Image();im.src='data:image/png;base64,'+v;await im.decode();window[k]=im}
  },[fs.readFileSync(process.env.KR_FONT||'C:/Windows/Fonts/NotoSansKR-VF.ttf').toString('base64'),png('roasts'),png('drinks')]);
  const chunks=['extern const unsigned char artwork[]='];
  for(const n of [0,1,3,5,6,7,8]){
   const data=Buffer.alloc(230400);
   if(n){
    const im=PNG.sync.read(Buffer.from(await page.evaluate(art,n),'base64'));
    for(let y=0;y<180;y++)for(let x=0;x<640;x++){
      let r=0,g=0,b=0;
      for(let j=0;j<3;j++)for(let i=0;i<3;i++){
        let k=4*((3*y+j)*1920+3*x+i);r+=im.data[k];g+=im.data[k+1];b+=im.data[k+2];
      }
      const d=(n===1||n===8||n===7||n===4&&x>452||n===5||n===6&&x>506)?(.5+(((Math.imul(x,37159)^Math.imul(y,58679)^Math.imul(x*y,7919))&255)/255-.5)*.65):.5;
      data.writeUInt16BE((Math.floor(r*31/2295+d)<<11)+(Math.floor(g*63/2295+d)<<5)+Math.floor(b*31/2295+d),2*((639-x)*180+y));
    }
   }
   for(let j=0;j<data.length;j+=128)chunks.push('"'+Array.from(data.subarray(j,j+128),v=>'\\'+v.toString(8).padStart(3,'0')).join('')+'"');
  }
  fs.writeFileSync('BloomPanel/artwork.cpp',chunks.join('\n')+';\n');
  require('./december.cjs');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
