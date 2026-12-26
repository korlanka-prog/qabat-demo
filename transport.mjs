import {readBlock} from './sources.mjs';
import {graph} from './spatial.mjs';
function ramp(param,value,ctx){const t=ctx.currentTime;if(param.cancelAndHoldAtTime)param.cancelAndHoldAtTime(t);else{const v=param.value;param.cancelScheduledValues(t);param.setValueAtTime(v,t)}param.linearRampToValueAtTime(value,t+.055)}
function gain(c,value=1){let n=c.createGain();n.gain.value=value;return n}
function impulse(c){
 let b=c.createBuffer(2,Math.round(c.sampleRate*.68),c.sampleRate),seed=321;
 for(let ch=0;ch<2;ch++){let a=b.getChannelData(ch);[.014,.027,.046,.081,.122].forEach((t,j)=>a[Math.round((t+ch*.004)*c.sampleRate)]=[.32,.24,-.17,.12,.08][j]);for(let i=Math.round(.045*c.sampleRate);i<a.length;i++){seed=(Math.imul(1664525,seed)+1013904223)>>>0;a[i]+=(seed/2147483648-1)*.007*Math.exp(-(i/c.sampleRate-.045)/.13)}}return b;
}
function sendAmount(t,mode,master){
 if(mode==='original')return 0;if(master)return mode==='studio'?.10:.24;
 if(t.id===3||/bass/i.test(t.name||''))return 0;if(t.role==='vocal')return mode==='studio'?.05:.12;if(t.role==='rhythm')return mode==='studio'?.08:.20;return mode==='studio'?.18:.35;
}
function sceneGraph(c,media,settings){
 const output=gain(c,.8);output.connect(c.destination);const room=c.createConvolver();room.normalize=false;room.buffer=impulse(c);room.connect(output);
 const all=[{role:'original',src:media.master,pan:0},...media.tracks],nodes=all.map(t=>{
  const input=gain(c),level=gain(c,0),pan=c.createStereoPanner(),send=gain(c,0);input.connect(level).connect(pan);pan.connect(output);pan.connect(send).connect(room);return {t,input,level,pan,send};
 });
 const stemGain=Math.min(1,Math.max(.05,Number(media.meta?.gain)||1/Math.sqrt(media.tracks.length)));
 function set(s,initial=false){const isMaster=s.source==='master'&&!s.karaoke;for(const n of nodes){
  const master=n.t.role==='original',enabled=isMaster?master:!master&&!(s.karaoke&&n.t.role==='vocal'),v=enabled?(master?1:stemGain):0,pan=s.mode==='original'||master?0:n.t.pan,send=sendAmount(n.t,s.mode,master);
  if(initial){n.level.gain.value=v;n.pan.pan.value=pan;n.send.gain.value=send}else{ramp(n.level.gain,v,c);ramp(n.pan.pan,pan,c);ramp(n.send.gain,send,c)}
 }}
 set(settings,true);return {inputs:nodes.map(n=>n.input),set,stop(){for(const n of nodes){n.input.disconnect();n.level.disconnect();n.pan.disconnect();n.send.disconnect()}room.disconnect();output.disconnect()}};
}
export class Transport{
 constructor(notify){this.notify=notify;this.media=null;this.ctx=null;this.settings={source:'master',mode:'original',karaoke:false,quality:'auto'};this.pos=0;this.playing=false;this.epoch=0;this.nodes=[];this.live=null;this.timer=null;this.firstMs=0;this.underruns=0;this.actualDepth=16;this.tick=setInterval(()=>this.update(),100)}
 setMedia(media){this.stop(false);this.media=media;this.pos=0;this.settings={source:'master',mode:'original',karaoke:false,quality:media?.width===3?'auto':'16'};this.firstMs=0;this.underruns=0;this.notify()}
 position(){if(!this.playing||!this.ctx)return this.pos;return Math.min(this.media.seconds,Math.max(this.startPos,this.startPos+this.ctx.currentTime-this.origin))}
 update(){if(this.playing&&this.media&&this.nextIndex>=Math.ceil(this.media.seconds)&&this.ctx.currentTime>=this.nextAt){this.stop(false);this.pos=this.media.seconds}this.notify()}
 stop(keep=true){if(keep)this.pos=this.position();this.epoch++;this.playing=false;clearTimeout(this.timer);this.timer=null;for(const n of this.nodes){try{n.stop()}catch{}n.disconnect()}this.nodes=[];if(this.live){this.live.stop();this.live=null}this.notify()}
 async seek(t){if(!this.media)return;const playing=this.playing;this.stop(false);this.pos=Math.max(0,Math.min(t,this.media.seconds));this.notify();if(playing&&this.pos<this.media.seconds)await this.play()}
 set(key,value){this.settings[key]=value;if(this.live)this.live.set(this.settings);this.notify()}
 async play(){
  if(!this.media||this.playing)return;if(this.pos>=this.media.seconds)this.pos=0;const id=++this.epoch,start=performance.now();this.ctx??=new(window.AudioContext||window.webkitAudioContext)();await this.ctx.resume();if(id!==this.epoch)return;
  const m=this.media;if(m.kind==='QBS1')this.live=sceneGraph(this.ctx,m,this.settings);
  else{const g=graph(this.ctx,m.channels,this.settings.mode==='original'?'core':this.settings.mode==='studio'?'studio':'hall');this.live={inputs:[g.input],set:s=>g.setMode(s.mode==='original'?'core':s.mode==='studio'?'studio':'hall'),stop:()=>g.disconnect()}}
  this.playing=true;this.startPos=this.pos;this.origin=this.ctx.currentTime+.08;this.nextAt=this.origin;this.nextIndex=Math.floor(this.pos);this.first=true;this.nodes=[];this.underruns=0;
  if(m.kind==='DIRECT'){const node=this.ctx.createBufferSource();node.buffer=m.buffer;node.connect(this.live.inputs[0]);this.nextIndex=Math.ceil(m.seconds);this.nextAt=this.origin+m.seconds-this.startPos;this.nodes=[node];node.start(this.origin,this.startPos);this.firstMs=Math.round(performance.now()-start+80);this.notify();return}
  this.notify();await this.pump(id,start);
 }
 async pump(id,clicked){
  if(id!==this.epoch||!this.playing)return;
  try{
   const m=this.media,c=this.ctx,all=[m.master,...m.tracks.map(t=>t.src)],count=m.master.h.count;
   while(id===this.epoch&&this.nextIndex<count&&(this.first||this.nextAt-c.currentTime<1.5)){
    const i=this.nextIndex,depth=this.settings.quality==='16'||(this.settings.quality==='auto'&&this.first)?16:24;
    const blocks=await Promise.all(all.map(s=>readBlock(s,i,depth)));if(id!==this.epoch)return;
    const skip=this.first?Math.floor((this.startPos-i)*m.rate):0,n=blocks[0].frames-skip;if(n<=0)break;
    const bufs=blocks.map(b=>{let a=c.createBuffer(b.channels.length,n,m.rate);b.channels.forEach((ch,j)=>a.copyToChannel(ch.subarray(skip),j));return a});
    if(this.first){this.nextAt=c.currentTime+.08;this.origin=this.nextAt;this.firstMs=Math.round(performance.now()-clicked+80);this.first=false}
    else if(this.nextAt<c.currentTime+.015){this.underruns++;this.nextAt=c.currentTime+.06;this.origin=this.nextAt-(i-this.startPos)}
    // All QBS channels start at exactly the same AudioContext timestamp.
    const at=this.nextAt;
    bufs.forEach((b,index)=>{const node=c.createBufferSource();node.buffer=b;node.connect(this.live.inputs[index]);node.start(at);this.nodes.push(node);node.onended=()=>{this.nodes=this.nodes.filter(x=>x!==node);node.disconnect()}});
    this.actualDepth=blocks[0].depth;this.nextIndex++;this.nextAt+=n/m.rate;this.notify();
   }
   if(id===this.epoch&&this.playing)this.timer=setTimeout(()=>this.pump(id,clicked),85);
  }catch(e){if(id===this.epoch){this.stop();this.notify(e.message)}}
 }
}
