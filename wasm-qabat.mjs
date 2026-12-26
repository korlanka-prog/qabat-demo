// The existing QABAT WASI reactor only imports these three fd operations.
// The browser adapter exposes no filesystem, network, or persistent audio.
export async function instantiateQabat(bytes){
 let x;
 const wasi={fd_close:()=>8,fd_seek:()=>8,fd_write:(fd,iov,n,out)=>{
  if((fd!==1&&fd!==2)||!x)return 8;
  try{const view=new DataView(x.memory.buffer);let count=0;
   for(let i=0;i<n;i++){let p=view.getUint32(iov+i*8,true),len=view.getUint32(iov+i*8+4,true);if(p+len>view.byteLength)return 21;count+=len;if(count>0xffffffff)return 28}
   view.setUint32(out,count,true);return 0;
  }catch{return 21}
 }};
 const {instance}=await WebAssembly.instantiate(bytes,{wasi_snapshot_preview1:wasi});x=instance.exports;x._initialize();
 function run(fn,raw,read){
  let p=0,slot=0,result=0;
  try{
   p=x.qabat_alloc(raw.byteLength);slot=x.qabat_alloc(8);if(!p||!slot)throw Error('WASM: мало памяти');
   new Uint8Array(x.memory.buffer,p,raw.byteLength).set(raw);
   const rc=x[fn](p,raw.byteLength,slot);if(rc)throw Error('WASM: ошибка кодека '+rc);
   // The heap can grow during a codec call. Never reuse a stale DataView.
   const view=new DataView(x.memory.buffer);result=view.getUint32(slot,true);const length=view.getUint32(slot+4,true);
   if(!result||!length||result+length>view.byteLength)throw Error('WASM: некорректный ответ');
   return read(new Uint8Array(x.memory.buffer,result,length));
  }finally{if(result)x.qabat_free(result);if(slot)x.qabat_free(slot);if(p)x.qabat_free(p)}
 }
 return {
  encode(raw){return run('qabat_encode',raw,b=>b.slice())},
  verify(qbt,raw){return run('qabat_decode',qbt,b=>{if(b.length!==raw.length||!b.every((v,i)=>v===raw[i]))throw Error('WASM: WAV отличается');return true})}
 };
}
export async function loadQabat(){
 const r=await fetch(new URL('./libqabat.wasm',import.meta.url),{credentials:'include'});
 if(!r.ok)throw Error('WASM HTTP '+r.status);
 return instantiateQabat(await r.arrayBuffer());
}
