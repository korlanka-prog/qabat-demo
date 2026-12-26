import {BlobSource,decodeBase,decodeDetail,crc32,sample} from './decoder.mjs';
const fail=m=>{throw Error(m)},magic=b=>String.fromCharCode(...b.subarray(0,4));
export async function openMedia(blob,name){
 const head=new Uint8Array(await blob.slice(0,12).arrayBuffer()),kind=magic(head);
 if(kind==='QBT4'){
  const master=await new BlobSource(blob,name).open();return {name,kind,blob,master,tracks:[],rate:master.h.rate,frames:master.h.frames,channels:master.h.ch,width:master.h.width,seconds:master.h.frames/master.h.rate};
 }
 if(kind!=='QBS1'||head.length!==12)fail('Нужен файл QBT4 или QBS1 / Expected QBT4 or QBS1');
 const dv=new DataView(head.buffer),len=dv.getUint32(4,true),checksum=dv.getUint32(8,true);
 if(len<2||len>1024*1024||12+len>blob.size)fail('Некорректный индекс QBS1 / Invalid QBS1 index');
 const bytes=new Uint8Array(await blob.slice(12,12+len).arrayBuffer());if(crc32(bytes)!==checksum)fail('CRC32 QBS1 mismatch');
 const meta=JSON.parse(new TextDecoder().decode(bytes));if(meta.format!=='QBS1'||!Array.isArray(meta.tracks)||meta.tracks.length<2||meta.tracks.length>32||!Number.isInteger(meta.frames)||meta.frames<1||!Number.isInteger(meta.rate)||meta.rate<1||meta.rate>384000)fail('Некорректная QBS1 scene');
 let off=0,master=null,tracks=[];
 for(const t of meta.tracks){
  if(!Number.isSafeInteger(t.length)||t.length<=0||t.offset!==off||12+len+off+t.length>blob.size||!['vocal','rhythm','music','original'].includes(t.role)||!Number.isFinite(t.pan)||Math.abs(t.pan)>1)fail('Некорректная дорожка QBS1');
  const src=await new BlobSource(blob.slice(12+len+off,12+len+off+t.length),String(t.name||'Track')).open();const h=src.h;
  if(h.rate!==meta.rate||h.frames!==meta.frames||h.ch!==2)fail('Дорожки QBS1 не синхронны / Tracks are not aligned');
  if(t.sha256&&Array.from(h.digest,v=>v.toString(16).padStart(2,'0')).join('')!==t.sha256)fail('SHA-256 индекса QBS1 не совпал');
  const track={...t,src};if(t.role==='original'){if(master)fail('Multiple masters');master=src}else tracks.push(track);
  off+=t.length;
 }
 if(!master||!tracks.length||12+len+off!==blob.size)fail('Нет цельного мастера или дорожек / Missing QBS master or stems');
 return {name,kind,blob,master,tracks,rate:meta.rate,frames:meta.frames,channels:2,width:master.h.width,seconds:meta.frames/meta.rate,meta};
}
export async function readBlock(src,index,depth=16){
 const h=src.h,data=decodeBase(await src.read(index),h,index),detail=depth===24&&h.width===3?await decodeDetail(await src.read(index,true),h,index):null,n=data.length/h.ch;
 const channels=Array.from({length:h.ch},()=>new Float32Array(n));
 for(let c=0;c<h.ch;c++)for(let i=0;i<n;i++)channels[c][i]=sample(data,detail,i*h.ch+c);
 return {channels,frames:n,depth:detail?24:16};
}
