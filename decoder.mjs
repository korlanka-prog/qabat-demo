const table=new Uint32Array(256);
for(let i=0;i<256;i++){let c=i;for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1;table[i]=c>>>0}
export function crc32(b){let c=0xffffffff;for(const x of b)c=table[(c^x)&255]^(c>>>8);return(c^0xffffffff)>>>0}
const fail=m=>{throw Error(m)}, dv=b=>new DataView(b.buffer,b.byteOffset,b.byteLength);
function u64(v,p){let n=v.getBigUint64(p,true);if(n>BigInt(Number.MAX_SAFE_INTEGER))fail('Размер файла слишком большой');return Number(n)}
const ascii=(b,i,n)=>String.fromCharCode(...b.subarray(i,i+n));
export function parseHeader(b,size){
 if(b.length<68||ascii(b,0,4)!=='QBT4')fail('Нужен файл QBT4');
 const v=dv(b),ch=v.getUint32(4,true),rate=v.getUint32(8,true),width=v.getUint32(12,true),count=v.getUint32(16,true),p=u64(v,20),s=u64(v,28),end=68+17*count+p+4;
 if(![1,2].includes(ch)||![2,3].includes(width)||rate<1||rate>384000||p<44||end>size||end>32*1024*1024)fail('Некорректный заголовок');
 return {ch,rate,width,count,p,s,end};
}
export function parseMeta(b,size){
 const h=parseHeader(b,size),{ch,rate,width,count,p,s,end}=h,v=dv(b);if(b.length!==end||crc32(b.subarray(0,end-4))!==v.getUint32(end-4,true))fail('CRC32 метаданных не совпадает');
 const pref=68+17*count;if(ascii(b,pref,4)!=='RIFF'||ascii(b,pref+8,4)!=='WAVE'||ascii(b,end-12,4)!=='data')fail('Некорректный WAV-блок');
 const pcm=v.getUint32(end-8,true),frames=pcm/(ch*width);if(!Number.isInteger(frames)||Math.ceil(frames/rate)!==count)fail('Неверное число кадров');
 const entries=[];let off=end;
 for(let i=0;i<count;i++){const j=68+i*17,bl=v.getUint32(j,true),dl=v.getUint32(j+4,true),bc=v.getUint32(j+8,true),dc=v.getUint32(j+12,true),flag=b[j+16];if(flag>1||(width===2&&(dl||dc||flag))||off+bl+dl>size)fail('Повреждён индекс');entries.push({bl,dl,bc,dc,flag,off});off+=bl+dl}
 if(off+s!==size)fail('Размер не совпадает с индексом');
 return {...h,frames,entries,prefix:b.slice(pref,end-4),digest:b.slice(36,68),size};
}
class Reader{
 constructor(b){this.b=b;this.v=dv(b);this.i=0}
 take(n){if(!Number.isInteger(n)||n<0||this.i+n>this.b.length)fail('Усечён блок');let a=this.b.subarray(this.i,this.i+n);this.i+=n;return a}
 u8(){return this.take(1)[0]}
 u16(){let i=this.i;this.take(2);return this.v.getUint16(i,true)}
 i16(){let i=this.i;this.take(2);return this.v.getInt16(i,true)}
 i32(){let i=this.i;this.take(4);return this.v.getInt32(i,true)}
}
function rice(b,k,n,out,off){
 if(k>31||b.length===0)fail('Некорректный Rice');
 let bit=0,limit=b.length*8,div=2**k;const next=()=>{if(bit>=limit)fail('Усечён Rice');let x=(b[bit>>>3]>>>(7-(bit&7)))&1;bit++;return x};
 for(let i=0;i<n;i++){let q=0;while(next()===0){q++;if(q>Math.floor(4294967295/div))fail('Переполнение Rice')}let rem=0;for(let j=0;j<k;j++)rem=rem*2+next();let u=q*div+rem;if(u>4294967295)fail('Переполнение Rice');out[off+i]=u%2?-Math.floor(u/2)-1:Math.floor(u/2)}
 if(Math.ceil(bit/8)!==b.length)fail('Лишние данные Rice');while(bit<limit)if(next())fail('Некорректное заполнение Rice');
}
function channel(r,n){
 const p=r.u8(),flags=r.u8(),parts=[1,4,8][flags>>>2];if(p>12||p>=n||!parts||n-p<parts)fail('Некорректный LPC');const c=new Int32Array(p),x=new Int32Array(n),rr=new Int32Array(n-p);
 for(let j=0;j<p;j++){c[j]=flags&1?r.i32():r.i16();if(Math.abs(c[j])>1048576)fail('Коэффициент LPC вне диапазона')}
 for(let j=0;j<p;j++){x[j]=flags&2?r.i32():r.i16();if(Math.abs(x[j])>65535)fail('Отсчёт вне диапазона')}
 for(let j=0;j<parts;j++){let a=Math.floor(rr.length*j/parts),b=Math.floor(rr.length*(j+1)/parts),k=r.u8(),sz=r.u16();rice(r.take(sz),k,b-a,rr,a)}
 for(let j=p;j<n;j++){let s=0;for(let k=0;k<p;k++)s+=c[k]*x[j-k-1];let z=rr[j-p]+Math.floor(s/4096);if(Math.abs(z)>65535)fail('LPC вне диапазона');x[j]=z}
 return x;
}
export function decodeBase(b,h,i){
 const e=h.entries[i];if(b.length!==e.bl||crc32(b)!==e.bc)fail('CRC32 base #'+i);const n=Math.min(h.rate,h.frames-i*h.rate),r=new Reader(b),out=new Int16Array(n*h.ch);
 for(let j=0;j<n;j+=4096){let k=Math.min(4096,n-j),m=r.u8();
 if(m===0){for(let z=0;z<k*h.ch;z++)out[j*h.ch+z]=r.i16()}
 else if(m===1){let a=channel(r,k),s=h.ch===2?channel(r,k):null;
 for(let z=0;z<k;z++){if(s){let rr=a[z]-Math.floor(s[z]/2),l=rr+s[z];if(rr< -32768||rr>32767||l< -32768||l>32767)fail('Mid/Side вне диапазона');out[(j+z)*2]=l;out[(j+z)*2+1]=rr}else{if(a[z]< -32768||a[z]>32767)fail('PCM вне диапазона');out[j+z]=a[z]}}}
 else fail('Неизвестный режим base')}
 if(r.i!==b.length)fail('Лишние данные base');return out;
}
export async function decodeDetail(b,h,i){
 const e=h.entries[i],n=Math.min(h.rate,h.frames-i*h.rate)*h.ch;if(b.length!==e.dl||crc32(b)!==e.dc)fail('CRC32 detail #'+i);
 if(e.flag===1){if(b.length!==n)fail('Неверная длина detail');return b}
 if(typeof DecompressionStream==='undefined')fail('Для сжатого detail нужен современный браузер');
 let stream=new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate')),reader=stream.getReader(),out=new Uint8Array(n),off=0;
 try{for(;;){let {done,value}=await reader.read();if(done)break;if(off+value.length>n)fail('Detail превышает размер');out.set(value,off);off+=value.length}}finally{reader.releaseLock()}
 if(off!==n)fail('Неверная длина detail');return out;
}
export class BlobSource{
 constructor(blob,name){this.blob=blob;this.name=name;this.bytes=0}
 async open(){const hb=new Uint8Array(await this.blob.slice(0,68).arrayBuffer()),h=parseHeader(hb,this.blob.size);let tail=new Uint8Array(await this.blob.slice(68,h.end).arrayBuffer()),meta=new Uint8Array(h.end);meta.set(hb);meta.set(tail,68);this.bytes+=meta.length;this.h=parseMeta(meta,this.blob.size);return this}
 async read(i,detail=false){let e=this.h.entries[i],off=e.off+(detail?e.bl:0),n=detail?e.dl:e.bl,b=new Uint8Array(await this.blob.slice(off,off+n).arrayBuffer());this.bytes+=b.length;return b}
}
export class DemoSource{
 constructor(dir,name){this.dir=dir;this.name=name;this.bytes=0}
 async get(name){let r=await fetch(this.dir+'/'+name,{cache:'no-store'});if(!r.ok)fail('Не удалось прочитать '+name);return new Uint8Array(await r.arrayBuffer())}
 async open(){let manifest=JSON.parse(new TextDecoder().decode(await this.get('manifest.json'))),meta=await this.get('meta.bin');this.bytes+=meta.length;this.h=parseMeta(meta,manifest.size);return this}
 async read(i,detail=false){let b=await this.get(i+(detail?'.detail':'.base'));this.bytes+=b.length;return b}
}
export function sample(base,detail,i){return detail?(base[i]*256+detail[i])/8388608:base[i]/32768}

export async function restoreWav(src,progress=()=>{}){
 const h=src.h,pcmBytes=h.frames*h.ch*h.width,wav=new Uint8Array(h.prefix.length+pcmBytes+h.s);
 wav.set(h.prefix);let off=h.prefix.length,view=new DataView(wav.buffer);
 for(let i=0;i<h.count;i++){
  const base=decodeBase(await src.read(i),h,i),detail=h.width===3?await decodeDetail(await src.read(i,true),h,i):null;
  for(let j=0;j<base.length;j++){
   if(detail){wav[off++]=detail[j];view.setInt16(off,base[j],true);off+=2}
   else{view.setInt16(off,base[j],true);off+=2}
  }
  progress(i+1,h.count);
 }
 if(off!==h.prefix.length+pcmBytes)fail('Неверная длина восстановленного PCM');
 const suffix=new Uint8Array(await src.blob.slice(h.size-h.s).arrayBuffer());if(suffix.length!==h.s)fail('Усечён WAV');wav.set(suffix,off);
 const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',wav));
 if(!digest.every((v,i)=>v===h.digest[i]))fail('SHA-256 WAV не совпадает');
 return wav;
}
