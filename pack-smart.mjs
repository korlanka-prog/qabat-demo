import {packWav} from './encoder.mjs';
import {BlobSource,restoreWav} from './decoder.mjs';
import {loadQabat} from './wasm-qabat.mjs';
const MAX_WASM_BYTES=64*1024*1024; // keep native in-memory copies bounded on mobile
export async function packSmart(raw,progress=()=>{},load=loadQabat){
 let qbt,src,engine='JS',reason='';
 if(raw.length<=MAX_WASM_BYTES&&typeof WebAssembly!=='undefined'){
  try{
   progress('Упаковка WASM…');const codec=await load();
   const packed=codec.encode(raw);progress('Проверка WASM…');codec.verify(packed,raw);
   qbt=new Blob([packed],{type:'application/octet-stream'});src=await new BlobSource(qbt,'WASM').open();
   // Independent browser SHA-256 check against original; WASM already checked full reconstructed bytes.
   const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',raw));
   if(!digest.every((v,i)=>v===src.h.digest[i]))throw Error('SHA-256 оригинала не совпал');
   engine='WASM';
  }catch(e){qbt=null;src=null;reason=e.message||'WASM недоступен'}
 }else reason='Размер файла или поддержка WebAssembly';
 if(!qbt){
  progress('Резервный JS…');
  qbt=await packWav(raw,(i,n)=>progress('Упаковка JS '+Math.round(i/n*100)+'%'));
  src=await new BlobSource(qbt,'JS').open();
  const wav=await restoreWav(src,(i,n)=>{if(i%8===0||i===n)progress('Проверка JS '+Math.round(i/n*100)+'%')});
  if(wav.length!==raw.length||!wav.every((x,i)=>x===raw[i]))throw Error('Восстановленный файл отличается.');
 }
 return {qbt,engine,reason,sha:Array.from(src.h.digest,b=>b.toString(16).padStart(2,'0')).join('')};
}
