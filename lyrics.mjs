// Local sidecar only: no audio, transcript or text is sent outside the device.
const MAX_LINES=500,MAX_TEXT=100000;
export function parseLrc(input){
 if(input.length>MAX_TEXT)throw Error('Lyrics exceed 100 KB');
 const rows=[];let offset=0;
 for(const raw of input.replace(/^\uFEFF/,'').split(/\r?\n/)){
  let line=raw.trim();if(!line)continue;
  const meta=line.match(/^\[([a-z]+):([^\]]*)\]$/i);
  if(meta){if(meta[1].toLowerCase()==='offset'&&/^[+-]?\d+$/.test(meta[2].trim()))offset=Number(meta[2])/1000;continue}
  let stamps=[];while(true){const m=line.match(/^\[(\d+):(\d{1,2})(?:[.:](\d{1,3}))?\]/);if(!m)break;const sec=Number(m[2]);if(sec>=60)throw Error('Invalid timestamp: '+m[0]);stamps.push(Number(m[1])*60+sec+Number('0.'+(m[3]||'0')));line=line.slice(m[0].length).trim()}
  if(!line&&!stamps.length)continue;
  if(stamps.length){for(const time of stamps)rows.push({text:line,time})}else rows.push({text:line,time:null});
  if(rows.length>MAX_LINES)throw Error('Maximum 500 lines');
 }
 const result=rows.map(r=>({...r,time:r.time===null?null:Math.max(0,Math.round((r.time+offset)*1000)/1000)}));return result.every(r=>r.time!==null)?timeline(result):result;
}
export function formatTime(sec){if(sec===null||!Number.isFinite(sec))return '';const ms=Math.max(0,Math.round(sec*1000));return String(Math.floor(ms/60000)).padStart(2,'0')+':'+String(Math.floor(ms/1000)%60).padStart(2,'0')+'.'+String(ms%1000).padStart(3,'0')}
export function parseTime(s){s=s.trim();if(!s)return null;if(/^\d+(?:\.\d{1,3})?$/.test(s))return Number(s);const m=s.match(/^(\d+):(\d{1,2})(?:\.(\d{1,3}))?$/);if(!m||Number(m[2])>=60)throw Error('Use mm:ss.mmm');return Math.round((Number(m[1])*60+Number(m[2])+Number('0.'+(m[3]||'0')))*1000)/1000}
export function timeline(rows){return rows.filter(r=>r.time!==null&&Number.isFinite(r.time)).slice().sort((a,b)=>a.time-b.time)}
export function activeLine(rows,pos){let lo=0,hi=rows.length;while(lo<hi){const mid=(lo+hi)>>1;if(rows[mid].time<=pos)lo=mid+1;else hi=mid}return lo-1}
export function exportLrc(rows){return timeline(rows).map(r=>'['+formatTime(r.time)+']'+r.text).join('\n')+'\n'}
let opened;
function db(){return opened??=new Promise((resolve,reject)=>{const req=indexedDB.open('qabat-lyrics',1);req.onupgradeneeded=()=>req.result.createObjectStore('lyrics',{keyPath:'id'});req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)})}
async function op(mode,fn){const d=await db();return new Promise((resolve,reject)=>{let value;const tx=d.transaction('lyrics',mode),req=fn(tx.objectStore('lyrics'));req.onsuccess=()=>value=req.result;tx.oncomplete=()=>resolve(value);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error)})}
export const dropLyrics=id=>op('readwrite',s=>s.delete(id));
export function createLyrics({$,t,transport}){
 let item=null,media=null,rows=[],timed=[],draft=[],epoch=0,editorEpoch=0,monitor=null,dirty=false,lastKey='';
 const panel=$('lyricsPanel'),sheet=$('lyricsSheet');if(!panel||!sheet)return {setTrack(){},tick(){},translate(){}};
 const notice=(msg,error=false)=>{const e=$('lyricsStatus');e.textContent=msg;e.classList.toggle('error',error)};
 const copy=rs=>rs.map(r=>({...r}));
 function setRows(rs){rows=copy(rs);timed=timeline(rows);lastKey='';tick(transport.position())}
 async function setTrack(it,m){
  if(sheet.open){monitor=null;sheet.close()}epoch++;item=it;media=m;setRows([]);const id=epoch;
  if(!it?.id)return;
  try{const record=await op('readonly',s=>s.get(it.id));if(epoch===id&&record?.rows)setRows(record.rows)}catch{}
 }
 function tick(pos){
  const current=!!media?.tracks.some(x=>x.role==='vocal')&&transport.settings.karaoke;
  panel.hidden=!current;$('waveWrap').classList.toggle('lyrics-active',current);
  if(current){const i=activeLine(timed,pos),key=epoch+':'+i+':'+timed.length+':'+rows.length;
   if(key!==lastKey){lastKey=key;$('lyricsPrevious').textContent=i>0?timed[i-1].text:'';$('lyricsCurrent').textContent=i>=0?timed[i].text:timed.length?'':rows.length?t('lyricsUntimed'):t('lyricsEmpty');$('lyricsNext').textContent=timed[i+1]?.text||'';$('lyricsOpen').textContent=t(rows.length?'lyricsEdit':'lyricsAdd')}
  }
  if(sheet.open){$('lyricsClock').textContent=formatTime(pos);if(document.activeElement!==$('lyricsSeek'))$('lyricsSeek').value=pos;$('lyricsMonitor').textContent=t(transport.playing?'pause':'lyricsListen');}
 }
 function translate(){lastKey='';tick(transport.position());if(sheet.open)renderRows()}
 function renderRows(){
  const list=$('lyricsRows');list.replaceChildren();
  draft.forEach((r,i)=>{
   const box=document.createElement('div');box.className='lyric-edit-row';
   const text=document.createElement('input');text.type='text';text.value=r.text;text.maxLength=500;text.setAttribute('aria-label',t('lyricsLine')+' '+(i+1));text.oninput=()=>{r.text=text.value;dirty=true};
   const bar=document.createElement('div');bar.className='lyric-edit-controls';
   const stamp=document.createElement('input');stamp.type='text';stamp.inputMode='decimal';stamp.value=formatTime(r.time);stamp.placeholder='mm:ss.mmm';stamp.setAttribute('aria-label',t('lyricsTime')+' '+(i+1));
   function commit(sec){if(sec!==null&&(!Number.isFinite(sec)||sec<0||sec>media.seconds))throw Error(t('lyricsRange'));r.time=sec===null?null:Math.round(sec*1000)/1000;stamp.value=formatTime(r.time);dirty=true;notice('');updateExport()}
   stamp.onchange=()=>{try{commit(parseTime(stamp.value))}catch(e){stamp.value=formatTime(r.time);notice(e.message,true)}};
   function button(label,action,title=label){const b=document.createElement('button');b.type='button';b.textContent=label;b.title=title;b.setAttribute('aria-label',title);b.onclick=()=>{try{action()}catch(e){notice(e.message,true)}};return b}
   bar.append(stamp,button('−0.1',()=>commit(Math.max(0,(r.time??transport.position())-.1)),t('lyricsEarlier')),button(t('lyricsMark'),()=>commit(transport.position())),button('+0.1',()=>commit(Math.min(media.seconds,(r.time??transport.position())+.1)),t('lyricsLater')),button('▶',()=>{if(r.time!==null)transport.seek(r.time)},t('lyricsSeekLine')));
   box.append(text,bar);list.append(box);
  });updateExport();
 }
 function updateExport(){$('lyricsExport').disabled=!draft.length||draft.some(r=>r.time===null)}
 function prepare(value){
  draft=parseLrc(value);dirty=true;renderRows();notice(draft.length?t('lyricsPrepared')+' '+draft.length:t('lyricsNoLines'));
 }
 async function open(){
  if(!item||!media)return;editorEpoch=epoch;monitor={...transport.settings};transport.stop();draft=copy(rows);dirty=false;
  $('lyricsText').value='';$('lyricsSeek').max=media.seconds;$('lyricsSeek').value=transport.position();renderRows();notice('');sheet.showModal();tick(transport.position());
 }
 $('lyricsOpen').onclick=open;
 $('lyricsPrepare').onclick=()=>{try{if(draft.length&&!confirm(t('lyricsReplace')))return;prepare($('lyricsText').value)}catch(e){notice(e.message,true)}};
 $('lyricsImport').onclick=()=>$('lyricsFile').click();
 $('lyricsFile').onchange=async e=>{const f=e.target.files?.[0];e.target.value='';if(!f)return;try{if(f.size>MAX_TEXT*4)throw Error('LRC exceeds 400 KB');if(draft.length&&!confirm(t('lyricsReplace')))return;prepare(await f.text())}catch(e){notice(e.message,true)}};
 $('lyricsMonitor').onclick=async()=>{if(transport.playing){transport.stop();return}try{transport.set('karaoke',false);transport.set('source','master');transport.set('mode','original');await transport.play()}catch(e){notice(e.message,true)}};
 $('lyricsSeek').oninput=e=>{$('lyricsClock').textContent=formatTime(Number(e.target.value))};
 $('lyricsSeek').onchange=e=>transport.seek(Number(e.target.value));
 $('lyricsSave').onclick=async()=>{
  if(editorEpoch!==epoch||!item)return;
  try{if(draft.some(r=>r.time!==null&&(r.time<0||r.time>media.seconds||!Number.isFinite(r.time))))throw Error(t('lyricsRange'));
   if(!draft.length&&rows.length&&!confirm(t('lyricsReplace')))return;
   const id=item.id,g=epoch,data=copy(draft);if(id)await op('readwrite',s=>s.put({id,rows:data}));if(g!==epoch)return;setRows(data);dirty=false;notice(t(id?'lyricsSaved':'lyricsDemoSaved'))
  }catch(e){notice(e.message,true)}
 };
 $('lyricsExport').onclick=()=>{if($('lyricsExport').disabled)return;const url=URL.createObjectURL(new Blob([exportLrc(draft)],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=(item?.title||'Lyrics').replace(/[\\/:*?"<>|]/g,'_')+'.lrc';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
 sheet.addEventListener('click',e=>{if(e.target===sheet){e.stopImmediatePropagation();if(!dirty||confirm(t('lyricsDiscard')))sheet.close()}});
 sheet.addEventListener('cancel',e=>{if(dirty&&!confirm(t('lyricsDiscard')))e.preventDefault()});
 $('lyricsClose').onclick=()=>{if(!dirty||confirm(t('lyricsDiscard')))sheet.close()};
 sheet.addEventListener('close',()=>{if(monitor&&editorEpoch===epoch){transport.stop();for(const k of ['source','mode','karaoke'])transport.set(k,monitor[k])}monitor=null;dirty=false;lastKey='';tick(transport.position())});
 return {setTrack,tick,translate};
}
