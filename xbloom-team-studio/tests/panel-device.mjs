// Test-only GATT peripheral. Does not use the brewer or any real user credentials.
export function fakePanel(menu) {
 const utf=new TextEncoder(), pin=utf.encode('0342'), nonce=new Uint8Array(16).fill(95);
 const key=crypto.subtle.digest('SHA-256',pin).then(k=>crypto.subtle.importKey('raw',k,'AES-GCM',false,['encrypt','decrypt']));
 let auth=false,reply=new Uint8Array(),rev=new Uint8Array(16).fill(5),packed,body,offset,polling=false;
 const device=new EventTarget();
 const state={menu,commits:0,epoch:0,legacy:false,badTag:false,reject:false,cut:false,mismatch:false,close:()=>device.dispatchEvent(new Event('gattserverdisconnected'))};
 async function pack(){
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:utf.encode('R')},await key,new Uint8Array([...rev,...utf.encode(JSON.stringify(state.menu))]));
  packed=new Uint8Array([...iv,...new Uint8Array(cipher)]);
  if(state.badTag)packed[12]^=1;
 }
 const channel={
  async writeValueWithResponse(v){
   if(v.length>20)throw Error('ATT limit');
   const op=String.fromCharCode(v[0]),n=v[1]+256*v[2];
   polling=false;
   if(op==='H'){reply=nonce;auth=false;return}
   if(op==='A'){
    const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',new Uint8Array([...nonce,...pin])));
    auth=v.length===17&&v.slice(1).every((b,i)=>b===hash[i]);reply=utf.encode(auth?'Y':'E');if(auth)await pack();return;
   }
   if(!auth)throw Error('auth');
   if(op==='V'){reply=utf.encode(state.legacy?'E':'4');return}
   if(op==='K'){reply=utf.encode(state.curated?'K':'E');return}
   if(op==='T'&&v.length===5){state.epoch=new DataView(v.buffer).getUint32(1,true);reply=utf.encode(state.legacy?'E':'T');return}
   if(op==='R'){reply=new Uint8Array([68,packed.length&255,packed.length>>8,...packed.slice(n,n+Math.min(19,v[3]))]);return}
   if(op==='B'){body=new Uint8Array(n);offset=0;return}
   if(op==='P'&&n===offset){body.set(v.slice(3),offset);offset+=v.length-3;return}
   if(op!=='C'||offset!==body.length)throw Error('protocol');
   state.commits++;
   const opened=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:body.slice(0,12),additionalData:utf.encode('W')},await key,body.slice(12)));
   if(state.reject||rev.some((x,i)=>x!==opened[i])){reply=utf.encode('E');return}
   state.menu=JSON.parse(new TextDecoder().decode(opened.slice(16)));rev=crypto.getRandomValues(new Uint8Array(16));
   if(state.mismatch)state.menu[0].n='mismatch';
   await pack();polling=true;reply=utf.encode('K');
   if(state.cut){state.close();throw Error('cut')}
  },
  async readValue(){if(polling){polling=false;return new DataView(utf.encode('W').buffer)}return new DataView(reply.buffer)}
 };
 const name='NCAX-TEST';
 const gatt={disconnect(){},async connect(){return {async getPrimaryService(service){
  if(service!=='f5238ada-3496-4678-914a-cd9403fea503')throw Error('service');
  return {async getCharacteristic(id){if(id!=='f5238adb-3496-4678-914a-cd9403fea503')throw Error('channel');return channel}}
 }}}};
 const api={async requestDevice(options){if(options.filters[0].services[0]!=='f5238ada-3496-4678-914a-cd9403fea503')throw Error('filter');return Object.assign(device,{gatt,name})}};
 return Object.assign(state,{api});
}
