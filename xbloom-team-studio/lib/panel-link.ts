import {encodeMenu,type Item} from './panel-menu.ts';

// The panel's phone.h is a read/write mailbox, independent of the brewer service.
export const PANEL_SERVICE='f5238ada-3496-4678-914a-cd9403fea503';
export const PANEL_CHANNEL='f5238adb-3496-4678-914a-cd9403fea503';
type Bytes=Uint8Array<ArrayBuffer>;
type Channel={readValue():Promise<DataView>;writeValueWithResponse(value:Bytes):Promise<void>};
type Device=EventTarget&{name?:string;gatt:{disconnect():void;connect():Promise<{
 getPrimaryService(id:string):Promise<{getCharacteristic(id:string):Promise<Channel>}>
}>}};
export type PanelBluetooth={requestDevice(opts:unknown):Promise<Device>};
const utf8=new TextEncoder();
const frame=(op:string,n=0)=>[op.charCodeAt(0),n&255,n>>8];
const pause=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
async function bounded<T>(task:Promise<T>){
 let timer:ReturnType<typeof setTimeout>|undefined;
 try{return await Promise.race([task,new Promise<never>((_,reject)=>{
  timer=setTimeout(()=>reject(Error('디스플레이 응답 시간이 초과됐습니다. 다시 연결해 주세요.')),12000);
 })])}finally{clearTimeout(timer)}
}
export class PanelLink {
 private device?:Device;
 private channel?:Channel;
 private key?:CryptoKey;
 private revision?:Bytes;
 private closed=false;
 private saving=false;
 name='';
 clockSynced=false;
 extended=false;
 curated=false;
 constructor(private lost:()=>void,private progress:(value:number)=>void=()=>{}){}
 private onLost=()=>{this.close();this.lost()};
 close(){
  this.closed=true;
  this.device?.removeEventListener('gattserverdisconnected',this.onLost);
  this.device?.gatt?.disconnect();
  this.channel=undefined;this.key=undefined;this.revision=undefined;
 }
 private async send(bytes:number[]){
  if(!this.channel)throw Error('디스플레이가 연결되지 않았습니다.');
  await bounded(this.channel.writeValueWithResponse(new Uint8Array(bytes)));
 }
 private async read(){
  if(!this.channel)throw Error('디스플레이 연결이 끊어졌습니다.');
  const v=await bounded(this.channel.readValue());
  return new Uint8Array(new Uint8Array(v.buffer,v.byteOffset,v.byteLength));
 }
 async open(api:PanelBluetooth,code:string){
  if(!/^[0-9]{4}$/.test(code))throw Error('화면의 숫자 4자리를 입력하세요.');
  if(this.closed||this.device)throw Error('새로 연결하세요.');
  try{
   const d=await api.requestDevice({filters:[{services:[PANEL_SERVICE]}]});
   if(this.closed)throw Error('연결이 취소되었습니다.');
   this.device=d;this.name=d.name||'NC AX Coffee';
   d.addEventListener('gattserverdisconnected',this.onLost);
   const server=await bounded(d.gatt.connect().then(s=>{if(this.closed)d.gatt.disconnect();return s}));
   const service=await bounded(server.getPrimaryService(PANEL_SERVICE));
   this.channel=await bounded(service.getCharacteristic(PANEL_CHANNEL));
   if(this.closed)throw Error('다시 연결하세요.');
   const pin=utf8.encode(code);
   await this.send([72]);const nonce=await this.read();
   if(nonce.length!==16)throw Error('인증 요청에 실패했습니다.');
   const proof=await crypto.subtle.digest('SHA-256',new Uint8Array([...nonce,...pin]));
   await this.send([65,...new Uint8Array(proof,0,16)]);
   const ack=await this.read();
   if(ack.length!==1||ack[0]!==89)throw Error('코드를 확인하세요. 5회 오류 시 관리 모드가 종료됩니다.');
   this.key=await crypto.subtle.importKey('raw',await crypto.subtle.digest('SHA-256',pin),'AES-GCM',false,['encrypt','decrypt']);
   const epoch=Math.floor(Date.now()/1000);
   if(epoch>=1704067200&&epoch<4102444800){
    await this.send([84,epoch&255,(epoch>>>8)&255,(epoch>>>16)&255,epoch>>>24]);
    const timeAck=await this.read(); // v3.8.1 replies E and still supports the menu.
    this.clockSynced=timeAck.length===1&&timeAck[0]===84;
   }
   await this.send([86]);
   const version=await this.read();this.extended=version.length===1&&version[0]===52;
   if(this.extended){
    await this.send([75]); // K is optional. Keep V unchanged for Galaxy v4.0.
    const capability=await this.read();this.curated=capability.length===1&&capability[0]===75;
   }
   return JSON.parse(await this.load()) as Item[];
  }catch(e){this.close();throw e}
 }
 private async load(){
  const buf=new Uint8Array(24620);let off=0,total=0;
  do{
   await this.send([...frame('R',off),180]);const a=await this.read();
   const n=a[1]+256*a[2];
   if(a[0]!==68||a.length<4||a.length>183||n<46||n>buf.length||(total&&total!==n)||off+a.length-3>n)
    throw Error('디스플레이 목록이 손상됐습니다. 다시 연결하세요.');
   total=n;buf.set(a.subarray(3),off);off+=a.length-3;
  }while(off<total);
  const raw=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:buf.slice(0,12),additionalData:utf8.encode('R')},this.key!,buf.slice(12,total)));
  const json=new TextDecoder('utf-8',{fatal:true}).decode(raw.slice(16));
  encodeMenu(JSON.parse(json));this.revision=raw.slice(0,16);
  return json;
 }
 async save(items:Item[]){
  if(!this.revision||this.closed||this.saving)throw Error('메뉴를 다시 불러오세요.');
  if(!this.extended&&items.some(x=>x.b||x.c||x.w||!x.g||x.p.some(p=>p[3]>4)))throw Error('패널을 v4.0 이상으로 업데이트해 주세요.');
  if(!this.curated&&items.some(x=>x.pick||x.taste))throw Error('추천과 맛 설명은 패널 v4.2 이상에서 지원합니다.');
  const json=encodeMenu(items);
  if(!items.length)throw Error('레시피를 한 개 이상 남겨 주세요.');
  this.saving=true;
  try{
   const plain=new Uint8Array([...this.revision,...utf8.encode(json)]);
   const iv=crypto.getRandomValues(new Uint8Array(12));
   const body=new Uint8Array([...iv,...new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:utf8.encode('W')},this.key!,plain))]);
   await this.send(frame('B',body.length));
   // Web Bluetooth does not expose MTU. 17 data bytes + 3 header bytes fit MTU 23.
   for(let pos=0;pos<body.length;pos+=17){
    await this.send([...frame('P',pos),...body.subarray(pos,pos+17)]);
    this.progress(Math.min(99,Math.floor((pos+17)*100/body.length)));
   }
   await this.send([67]);
   for(let i=0;i<50;i++){
    await pause(100);const ack=await this.read();
    if(ack.length===1&&ack[0]===75){
     if(await this.load()!==json)throw Error('저장 목록이 일치하지 않습니다.');
     this.progress(100);return;
    }
    if(ack.length!==1||ack[0]!==87)throw Error('목록이 변경됐거나 디스플레이가 저장을 거부했습니다.');
   }
   throw Error('저장 응답을 확인할 수 없습니다.');
  }catch(e){this.close();throw e}finally{this.saving=false}
 }
}
