// Render particles at a limited resolution. The New Year sunrise stays at display resolution.
// Sun centre as a fraction of sunrise.webp. Keep in step with ../tools/newyear.py.
const SUN=[1400/2000,372/1600]
function animateWinter(hero){
 hero.style.setProperty('--mark','url("'+brandImg+'")')
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)return
 const canvas=hero.querySelector('.snow'),g=canvas.getContext('2d')
 const steam=hero.querySelector('.vapour'),v=steam.getContext('2d')
 const fog=v.createImageData(104,72)
 for(let k=0;k<fog.data.length;k+=4){
  fog.data[k]=255;fog.data[k+1]=241;fog.data[k+2]=221
 }
 let seed=631,w,h,aspect,sun
 const rand=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296)
 const snow=Array.from({length:270},(_,i)=>({x:rand(),y:rand(),p:rand()*6.28,s:i<190?.46:i<254?.78:1.32,a:.27+rand()*.7}))
 const noise=Float32Array.from({length:4096},rand)
 function field(x,y){
  const i=Math.floor(x),j=Math.floor(y),u=x-i,a=y-j,b=(i+64*j)&4095
  return (noise[b]*(1-u)+noise[(b+1)&4095]*u)*(1-a)+(noise[(b+64)&4095]*(1-u)+noise[(b+65)&4095]*u)*a
 }
 function mist(t){
  for(let j=0;j<72;j++){
   const z=(72-j)/72,offset=52+10*z*Math.sin(5*z-t*1.3),y=z*4-t*1.08,alpha=85*Math.sin(z*Math.PI)
   for(let i=0;i<104;i++){
    const x=(i-offset)/24
    const f=field(x+field(x,y)*1.7,y+field(y,x)*.8)*.68+.32*field(2*x,2*y)
    fog.data[(j*104+i)*4+3]=alpha*Math.exp(-x*x)*Math.max(0,f-.25)
   }
  }
  v.putImageData(fog,0,0)
 }
 function sprite(color){
  const el=document.createElement('canvas');el.width=el.height=32
  const c=el.getContext('2d'),rad=c.createRadialGradient(16,16,0,16,16,16)
  rad.addColorStop(0,color);rad.addColorStop(.34,color+'99');rad.addColorStop(1,color+'00')
  c.fillStyle=rad;c.fillRect(0,0,32,32);return el
 }
 const flake=sprite('#f2f8ff'),glow=sprite('#ffd28e')
 const clamp=n=>Math.max(0,Math.min(1,n))
 let last=-100,steamAt=-100
 function draw(now){
  if(!hero.isConnected)return
  requestAnimationFrame(draw)
  if(document.hidden||pressedButton||now-last<48)return
  last=now
  const ratio=hero.clientWidth/hero.clientHeight
  if(!w||aspect!==ratio||!sun){
   aspect=ratio
   w=canvas.width=Math.round(500*Math.max(1,ratio));h=canvas.height=Math.round(w/ratio)
   // Follow object-fit: cover so the glow stays on the photographed sun.
   const photo=hero.querySelector('.sky img'),[px,py]=getComputedStyle(photo).objectPosition.split(' ').map(n=>parseFloat(n)/100)
   const scale=Math.max(w/2000,h/1600)
   sun={x:(w-2000*scale)*px+2000*scale*SUN[0],y:(h-1600*scale)*py+1600*scale*SUN[1],r:310*scale}
  }
  const t=now*.001,portrait=aspect<=1.2
  if(now-steamAt>92){mist(t);steamAt=now}
  g.clearRect(0,0,w,h)
  // Slow first-light pulse
  const r=sun.r*(1+.06*Math.sin(t*.7))
  g.globalAlpha=.26+.12*Math.sin(t*.7)
  g.drawImage(glow,sun.x-r,sun.y-r,r*2,r*2)
  for(const f of snow){
   const y=(f.y+t*(.035+.045*f.s))%1,x=(f.x+1-y*.07+.012*Math.sin(5*y+f.p+t))%1
   const depth=portrait?clamp((.86-y)*4):clamp((.86-y)*5)
   const alpha=depth*clamp((Math.hypot((x-.5)*1.55,y-.46)-.09)*5)*f.a
   if(alpha<.01)continue
   g.globalAlpha=alpha
   const size=f.s*4;g.drawImage(flake,x*w-size,y*h-size,2*size,2*size)
  }
 }
 requestAnimationFrame(draw)
}
