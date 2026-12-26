// Browser-side port of QBT4 packing (same wire format; quantized LPC and Rice).
import {crc32} from './decoder.mjs';
const fail=m=>{throw Error(m)}, ascii=(a,i,n)=>String.fromCharCode(...a.subarray(i,i+n));
function wavInfo(a){
 if(a.length<44||ascii(a,0,4)!=='RIFF'||ascii(a,8,4)!=='WAVE')fail('Нужен обычный WAV (RIFF/WAVE). RF64 и другие контейнеры не поддерживаются.');
 const v=new DataView(a.buffer,a.byteOffset,a.byteLength);let fmt=null;
 for(let pos=12;pos+8<=a.length;){
  const kind=ascii(a,pos,4),n=v.getUint32(pos+4,true);pos+=8;if(pos+n>a.length)fail('WAV повреждён или обрезан.');
  if(kind==='fmt '){
   if(n<16)fail('Повреждён формат WAV.');
   const tag=v.getUint16(pos,true),ch=v.getUint16(pos+2,true),rate=v.getUint32(pos+4,true),align=v.getUint16(pos+12,true),bits=v.getUint16(pos+14,true);
   let pcm=tag===1;
   if(tag===65534&&n>=40){let g=a.subarray(pos+24,pos+40);pcm=[1,0,0,0,0,0,16,0,128,0,0,170,0,56,155,113].every((x,i)=>x===g[i])&&v.getUint16(pos+18,true)===bits}
   if(!pcm)fail('Поддерживается только целочисленный PCM. Float и сжатые WAV не подходят.');
   if(![16,24].includes(bits))fail('Нужен WAV 16 или 24 бит integer PCM (не 32 бит).');
   if(![1,2].includes(ch)||rate<1||rate>384000||align!==ch*bits/8)fail('Нужен моно или стерео WAV с корректной частотой и размером кадра.');
   fmt={ch,rate,w:bits/8};
  }
  if(kind==='data'){
   if(!fmt)fail('Перед аудиоданными отсутствует заголовок fmt.');
   if(n%(fmt.w*fmt.ch)!==0)fail('Неполный кадр PCM.');
   if(!n)fail('В WAV нет аудиоданных.');
   return {...fmt,prefix:a.subarray(0,pos),pcm:a.subarray(pos,pos+n),suffix:a.subarray(pos+n)};
  }
  pos+=n+(n&1);
 }
 fail('Отсутствует блок аудиоданных WAV.');
}
function lpc(x){
 const n=x.length,p=Math.min(12,n-1),ac=new Float64Array(p+1);if(!p)return [[],Array.from(x)];
 for(let j=0;j<=p;j++)for(let i=j;i<n;i++)ac[j]+=x[i]*x[i-j];
 let c=new Float64Array(p),err=ac[0]*1.00000001;
 if(err>0)for(let m=0;m<p;m++){
  let k=ac[m+1];for(let j=0;j<m;j++)k-=c[j]*ac[m-j];k/=err;
  if(!Number.isFinite(k)||Math.abs(k)>=1)return [[],Array.from(x)];
  let next=c.slice();for(let j=0;j<m;j++)next[j]=c[j]-k*c[m-j-1];next[m]=k;c=next;err*=1-k*k;
  if(!(err>0))return [[],Array.from(x)];
 }
 let q=Array.from(c,v=>Math.round(v*4096));if(q.some(v=>Math.abs(v)>1048576))return [[],Array.from(x)];
 const r=[];for(let i=p;i<n;i++){let s=0;for(let j=0;j<p;j++)s+=q[j]*x[i-j-1];const z=x[i]-Math.floor(s/4096);if(z< -2147483648||z>2147483647)return [[],Array.from(x)];r.push(z)}
 return [q,r];
}
function join(chunks){const out=new Uint8Array(chunks.reduce((n,b)=>n+b.length,0));let i=0;for(const b of chunks){out.set(b,i);i+=b.length}return out}
function compact(x){const wide=x.some(v=>v< -32768||v>32767),sz=wide?4:2,b=new Uint8Array(x.length*sz),v=new DataView(b.buffer);x.forEach((z,i)=>wide?v.setInt32(i*sz,z,true):v.setInt16(i*sz,z,true));return [wide,b]}
function plan(u,a,b){const n=b-a;let k=0,cost=n;for(let i=a;i<b;i++)cost+=u[i];while(k<31){let next=n*(k+2),d=2**(k+1);for(let i=a;i<b;i++)next+=Math.floor(u[i]/d);if(next>=cost)break;cost=next;k++}return {a,b,k,sz:Math.ceil(cost/8)}}
function rice(u,{a,b,k,sz}){const out=new Uint8Array(sz+3),v=new DataView(out.buffer);out[0]=k;v.setUint16(1,sz,true);let bit=24,d=2**k;for(let i=a;i<b;i++){
 const q=Math.floor(u[i]/d),r=u[i]-q*d;bit+=q;out[bit>>>3]|=1<<(7-(bit&7));bit++;
 for(let j=k-1;j>=0;j--){if(Math.floor(r/2**j)%2)out[bit>>>3]|=1<<(7-(bit&7));bit++}
 }return out}
function channel(x){
 const [c,r]=lpc(x),p=c.length,u=r.map(v=>v>=0?2*v:-2*v-1),[cw,cb]=compact(c),[ww,wb]=compact(Array.from(x.subarray(0,p)));let best=null;
 for(const [code,parts] of [1,4,8].entries()){
  if(r.length<parts)continue;let plans=[],cost=0;
  for(let i=0;i<parts;i++){const q=plan(u,Math.floor(r.length*i/parts),Math.floor(r.length*(i+1)/parts));if(q.sz>65535){cost=Infinity;break}cost+=q.sz+3;plans.push(q)}
  if(Number.isFinite(cost)&&(!best||cost<best.cost))best={code,plans,cost};
 }
 if(!best||best.cost+2+cb.length+wb.length>=x.length*4)return null;
 return join([Uint8Array.from([p,Number(cw)|(Number(ww)<<1)|(best.code<<2)]),cb,wb,...best.plans.map(q=>rice(u,q))]);
}
function baseEncode(base,ch){
 const out=[],v=new DataView(base.buffer,base.byteOffset,base.byteLength),frames=base.length/(ch*2);
 for(let i=0;i<frames;i+=4096){
  const n=Math.min(4096,frames-i),raw=base.subarray(i*ch*2,(i+n)*ch*2),m=new Int32Array(n),s=ch===2?new Int32Array(n):null;
  for(let j=0;j<n;j++){const l=v.getInt16((i+j)*ch*2,true);if(s){let r=v.getInt16((i+j)*4+2,true);m[j]=Math.floor((l+r)/2);s[j]=l-r}else m[j]=l}
  const encoded=[channel(m)];if(s)encoded.push(channel(s));
  if(encoded.some(x=>!x)||encoded.reduce((n,b)=>n+b.length,0)>=raw.length)out.push(Uint8Array.of(0),raw);else out.push(Uint8Array.of(1),...encoded);
 }
 return join(out);
}
export async function packWav(raw,progress=()=>{}){
 const a=raw instanceof Uint8Array?raw:new Uint8Array(raw),{prefix,pcm,suffix,ch,w,rate}=wavInfo(a);
 const count=Math.ceil(pcm.length/(rate*ch*w)),meta=new Uint8Array(68+17*count+prefix.length+4),v=new DataView(meta.buffer);
 meta.set([81,66,84,52]);v.setUint32(4,ch,true);v.setUint32(8,rate,true);v.setUint32(12,w,true);v.setUint32(16,count,true);v.setBigUint64(20,BigInt(prefix.length),true);v.setBigUint64(28,BigInt(suffix.length),true);
 meta.set(new Uint8Array(await crypto.subtle.digest('SHA-256',a)),36);meta.set(prefix,68+17*count);
 let blocks=[];
 for(let i=0;i<count;i++){
  let raw=pcm.subarray(i*rate*ch*w,(i+1)*rate*ch*w),base=raw,detail=new Uint8Array(0),flag=0;
  if(w===3){
   const n=raw.length/3;let low=new Uint8Array(n);base=new Uint8Array(n*2);
   for(let j=0;j<n;j++){low[j]=raw[3*j];base[2*j]=raw[3*j+1];base[2*j+1]=raw[3*j+2]}
   detail=low;flag=1;
   if(typeof CompressionStream!=='undefined'){const d=new Uint8Array(await new Response(new Blob([low]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());if(d.length<low.length){detail=d;flag=0}}
  }
  base=baseEncode(base,ch);let j=68+i*17;v.setUint32(j,base.length,true);v.setUint32(j+4,detail.length,true);v.setUint32(j+8,crc32(base),true);v.setUint32(j+12,crc32(detail),true);meta[j+16]=flag;
  blocks.push(base,detail);progress(i+1,count);
 }
 v.setUint32(meta.length-4,crc32(meta.subarray(0,-4)),true);return new Blob([meta,...blocks,suffix],{type:'application/octet-stream'});
}
