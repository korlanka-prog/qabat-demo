// Output-only stereo spatial renderer. No changes to QBT4 data. No HRTF/Atmos claims.
export const names={core:'Core · Оригинал',studio:'Spatial Studio',hall:'Spatial Hall'};
const modes=Object.keys(names);
function gain(ctx,value=1){const n=ctx.createGain();n.gain.value=value;return n}
function route(ctx,from,to,value,output=0,input=0){const g=gain(ctx,value);from.connect(g,output,0);g.connect(to,0,input);return g}
function width(ctx,input,w){
 const s=ctx.createChannelSplitter(2),m=ctx.createChannelMerger(2);input.connect(s);
 const a=(1+w)/2,b=(1-w)/2;route(ctx,s,m,a,0,0);route(ctx,s,m,b,1,0);route(ctx,s,m,b,0,1);route(ctx,s,m,a,1,1);return m;
}
function impulse(ctx,hall){
 const duration=hall?0.85:0.29,buf=ctx.createBuffer(2,Math.ceil(ctx.sampleRate*duration),ctx.sampleRate);let state=0x6412;
 const rng=()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return (state/4294967296)*2-1};
 for(let c=0;c<2;c++){
  const a=buf.getChannelData(c),taps=hall?(c?[.021,.046,.081,.119,.174]:[.014,.038,.064,.106,.148]):(c?[.015,.030,.052,.074]:[.009,.024,.041,.064]);
  const vols=hall?[.37,.29,.21,.15,.10]:[.42,.26,.17,.10];taps.forEach((t,i)=>a[Math.round(t*ctx.sampleRate)]=vols[i]*(i%2?-1:1));
  const onset=hall?.06:.035,tail=hall?0.21:0.075;
  for(let j=Math.round(onset*ctx.sampleRate);j<a.length;j++)a[j]+=rng()*(hall?.013:.009)*Math.exp(-(j/ctx.sampleRate-onset)/tail);
  let sum=0;for(const x of a)sum+=x*x;let f=0.72/Math.sqrt(sum);for(let j=0;j<a.length;j++)a[j]*=f;
 }return buf;
}
function branch(ctx,input,hall){
 const out=gain(ctx,hall?.86:.94),dry=width(ctx,input,hall?1.11:1.16);dry.connect(out);
 // Crossfeed only in reflected path; filter bass and bright transients out of the room.
 const reflect=width(ctx,input,hall?.45:.65),hp=ctx.createBiquadFilter(),lp=ctx.createBiquadFilter(),conv=ctx.createConvolver(),wet=gain(ctx,hall?.34:.20);
 hp.type='highpass';hp.frequency.value=hall?160:190;lp.type='lowpass';lp.frequency.value=hall?5400:7400;
 conv.normalize=false;conv.buffer=impulse(ctx,hall);reflect.connect(hp).connect(lp).connect(conv).connect(wet).connect(out);
 return out;
}
export function graph(ctx,channels,mode='core',dest=ctx.destination){
 const input=gain(ctx);input.channelCount=channels;input.channelCountMode='explicit';input.channelInterpretation='speakers';
 const stereoin=gain(ctx);stereoin.channelCount=2;stereoin.channelCountMode='explicit';stereoin.channelInterpretation='speakers';input.connect(stereoin);
 const outputs={core:input,studio:branch(ctx,stereoin,false),hall:branch(ctx,stereoin,true)},switches={};
 for(const key of modes){switches[key]=gain(ctx,key===mode?1:0);outputs[key].connect(switches[key]).connect(dest)}
 return {input,setMode(m){if(!modes.includes(m))return;const t=ctx.currentTime;for(const key of modes){let p=switches[key].gain;if(p.cancelAndHoldAtTime)p.cancelAndHoldAtTime(t);else{p.cancelScheduledValues(t);p.setValueAtTime(p.value,t)}p.linearRampToValueAtTime(key===m?1:0,t+.08)}},disconnect(){for(const n of Object.values(switches))n.disconnect();input.disconnect();stereoin.disconnect()}};
}
export function renderStats(channels){
 let energy=0,n=0,peak=0;for(const a of channels)for(const x of a){energy+=x*x;peak=Math.max(peak,Math.abs(x));n++}
 return {rms:Math.sqrt(energy/Math.max(1,n)),peak};
}
export function matchRms(variants){
 const stats=variants.map(renderStats),min=Math.min(...stats.map(x=>x.rms)),safe=Math.min(...stats.map(x=>x.peak>0?x.rms*.89/x.peak:Infinity)),target=Math.min(min,safe);
 if(!Number.isFinite(target)||target<1e-8)throw Error('В этом отрывке почти тишина. Выберите другую запись.');
 return variants.map((chs,i)=>chs.map(a=>Float32Array.from(a,x=>x*target/stats[i].rms)));
}
export async function renderVariants(channels,rate){
 const length=channels[0].length, rendered=[];
 for(const mode of modes){
  const ctx=new OfflineAudioContext(2,length,rate),input=ctx.createBuffer(channels.length,length,rate);
  channels.forEach((a,i)=>input.copyToChannel(a,i));let src=ctx.createBufferSource();src.buffer=input;const g=graph(ctx,channels.length,mode);src.connect(g.input);src.start();
  let b=await ctx.startRendering(),arr=[b.getChannelData(0).slice(),b.getChannelData(1).slice()];
  // Identical short fade for test playback only, avoids discontinuity at excerpt edges.
  const fade=Math.min(Math.round(rate*.012),Math.floor(length/2));for(const a of arr)for(let j=0;j<fade;j++){let f=j/fade;a[j]*=f;a[length-j-1]*=f}
  rendered.push(arr)
 }
 const matched=matchRms(rendered);return Object.fromEntries(modes.map((m,i)=>[m,matched[i]]));
}
