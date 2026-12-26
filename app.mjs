import {openMedia,readBlock} from './sources.mjs';
import {BlobSource,restoreWav,crc32} from './decoder.mjs';
import {Transport} from './transport.mjs';
import {renderVariants} from './spatial.mjs';
import * as library from './library.mjs';
import {createLyrics,dropLyrics} from './lyrics.mjs';
const $=id=>document.getElementById(id), all=q=>Array.from(document.querySelectorAll(q));
// Optional UI controls can be missing while an installed PWA updates its shell.
function hide(id,value){const el=$(id);if(el)el.hidden=!!value;}
function disable(id,value){const el=$(id);if(el)el.disabled=!!value;}
const strings={
 ru:{yourMusic:'ВАША МУЗЫКА',library:'Библиотека',player:'Плеер',emptyTitle:'Место для вашей музыки',emptyText:'Добавьте QBT, QBS или упакуйте WAV. Файлы останутся на этом устройстве.',demo:'Попробовать демо',addFile:'Добавить файл',openEncoded:'Открыть QBT / QBS',openDescription:'Добавить музыку с устройства',packWav:'Упаковать WAV',packDescription:'Конвертировать без потерь в QBT4',noTrack:'Выберите запись',waveform:'Звуковая волна',master:'Мастер',original:'Оригинал',studio:'Студия',concert:'Концерт',karaoke:'Караоке',fileDetails:'Файл / Детали',decodeQuality:'Качество декодирования',downloadFile:'Скачать файл',downloadWav:'Скачать точный WAV',blind:'Слепой тест A/B/C',stop:'Стоп',choose:'Выбрать',install:'Установить QABAT',cancel:'Отмена',loading:'Открываю…',fileCount:'файлов',stems:'стемов',saveFail:'Файл открыт, но не сохранён в библиотеке: недостаточно доступа или места.',remove:'Удалить из библиотеки?',packing:'Упаковка…',packFail:'Не удалось упаковать WAV',verified:'SHA-256 совпал',notVerified:'SHA-256 исходника записан в QBT4; полный WAV ещё не проверен',mono:'моно',stereo:'стерео',play:'Играть',pause:'Пауза',noFile:'Нет записи',exporting:'Восстанавливаю точный WAV…',exportDone:'Готово. SHA-256 совпал.',blindLoading:'Готовлю варианты…',blindPlaying:'Сейчас играет',blindPick:'Ваш выбор',storage:'Локально',details:'Детали',fileError:'Не удалось открыть файл',size:'Размер',savings:'экономия',increase:'увеличение',originalFile:'Исходный WAV',packEngine:'Кодек',readBytes:'Прочитано',underruns:'Паузы',start:'Подготовка',bit:'бит',installHelp:'На iPhone: Safari → Поделиться → На экран «Домой».',demoTitle:'QABAT Demo',track:'трек',close:'Закрыть',add:'Добавить',back:'Назад 10 секунд',forward:'Вперёд 10 секунд'},
 en:{yourMusic:'YOUR MUSIC',library:'Library',player:'Player',emptyTitle:'A place for your music',emptyText:'Add QBT or QBS, or convert a WAV. Your files stay on this device.',demo:'Try a demo',addFile:'Add a file',openEncoded:'Open QBT / QBS',openDescription:'Add music from this device',packWav:'Encode WAV',packDescription:'Convert losslessly to QBT4',noTrack:'Choose a track',waveform:'Audio waveform',master:'Master',original:'Original',studio:'Studio',concert:'Concert',karaoke:'Karaoke',fileDetails:'File / Details',decodeQuality:'Decode quality',downloadFile:'Download file',downloadWav:'Download exact WAV',blind:'Blind test A/B/C',stop:'Stop',choose:'Choose',install:'Install QABAT',cancel:'Cancel',loading:'Opening…',fileCount:'files',stems:'stems',saveFail:'Opened, but could not save to the library: storage or access unavailable.',remove:'Remove from your library?',packing:'Encoding…',packFail:'Could not encode WAV',verified:'SHA-256 verified',notVerified:'Original SHA-256 is stored; full WAV not yet verified',mono:'mono',stereo:'stereo',play:'Play',pause:'Pause',noFile:'No track',exporting:'Restoring exact WAV…',exportDone:'Done. SHA-256 verified.',blindLoading:'Preparing versions…',blindPlaying:'Now playing',blindPick:'Your choice',storage:'Local',details:'Details',fileError:'Could not open file',size:'Size',savings:'saved',increase:'increase',originalFile:'Source WAV',packEngine:'Encoder',readBytes:'Read',underruns:'Underruns',start:'Preparation',bit:'bit',installHelp:'On iPhone: Safari → Share → Add to Home Screen.',demoTitle:'QABAT Demo',track:'track',close:'Close',add:'Add',back:'Back 10 seconds',forward:'Forward 10 seconds'}
};
Object.assign(strings.ru,{master:'Оригинал',downloadWav:'Экспорт WAV',blind:'Сравнить звучание A/B/C',blindHint:'Послушайте 3 варианта и выберите, какой звучит лучше',openLibrary:'Открыть библиотеку',packWav:'Импорт WAV',back:'Предыдущий трек',forward:'Следующий трек',theme:'Цвет плеера',anthracite:'Антрацит',house:'Хаус',magenta:'Маджента',blue:'Глубокий синий',uploadWav:'Импорт WAV',fileInfo:'Сведения о файле',uploadStems:'+ Дозагрузить stems (для караоке)',addStems:'+ Stems',stemsHelp:'Выберите WAV/QBT дорожки с той же частотой, длительностью и стерео. Отметьте вокал для караоке.',chooseStems:'Выбрать дорожки',saveStems:'Создать QBS',vocal:'Вокал',rhythm:'Ритм / бас',music:'Инструменты',q16:'16 бит',q24:'24 бит',auto:'Авто 16→24',artistUnknown:'',alignError:'Дорожки должны совпадать по частоте, числу отсчётов и быть стерео.',stemsSaving:'Собираю QBS…',stemsReady:'QBS добавлен в библиотеку.',engineUnknown:'Файл импортирован; движок упаковки неизвестен',vocalNeeded:'Отметьте хотя бы одну вокальную дорожку.',chooseTrack:'Сначала откройте трек',format:'Формат',integrity:'Целостность'});
Object.assign(strings.en,{master:'Original',downloadWav:'Export WAV',blind:'Compare sound A/B/C',blindHint:'Listen to 3 versions and choose which sounds best',openLibrary:'Open library',packWav:'Import WAV',back:'Previous track',forward:'Next track',theme:'Player color',anthracite:'Anthracite',house:'House',magenta:'Magenta',blue:'Deep Blue',uploadWav:'Import WAV',fileInfo:'File information',uploadStems:'+ Add stems (for karaoke)',addStems:'+ Stems',stemsHelp:'Select WAV/QBT tracks with matching sample rate, duration and stereo channels. Mark the vocals for karaoke.',chooseStems:'Choose tracks',saveStems:'Create QBS',vocal:'Vocals',rhythm:'Rhythm / bass',music:'Instruments',q16:'16 bit',q24:'24 bit',auto:'Auto 16→24',artistUnknown:'',alignError:'Tracks must match the sample rate, frame count and be stereo.',stemsSaving:'Building QBS…',stemsReady:'QBS added to your library.',engineUnknown:'Imported file; encoding engine unknown',vocalNeeded:'Mark at least one vocal track.',chooseTrack:'Open a track first',format:'Format',integrity:'Integrity'});
Object.assign(strings.ru,{packingWait:'Упаковка WAV в QBT4… может занять несколько секунд',stemsWait:'Упаковка стемов… может занять несколько секунд',preparing:'Подготовка файла',savingLibrary:'Сохраняю в библиотеку…',checkingStem:'Проверяю параметры дорожки…',stemComplete:'Дорожка готова',assembling:'Собираю QBS…'});
Object.assign(strings.en,{packingWait:'Encoding WAV to QBT4… this may take a few seconds',stemsWait:'Encoding stems… this may take a few seconds',preparing:'Preparing file',savingLibrary:'Saving to your library…',checkingStem:'Checking track parameters…',stemComplete:'Track ready',assembling:'Building QBS…'});
Object.assign(strings.ru,{emptyText:'Добавьте MP3, M4A, QBT, QBS или упакуйте WAV. Файлы останутся на этом устройстве.',openEncoded:'Открыть MP3 / M4A / QBT / QBS',openDescription:'Слушать исходные файлы без перекодирования',directInfo:'MP3/M4A оставлен без перекодирования, чтобы не увеличивать размер. Для lossless и 16/24 бит используйте WAV / QBT / QBS.',downloadOriginal:'Скачать оригинал',directDecodeError:'Этот файл не удалось декодировать в браузере. Проверьте формат MP3/M4A.',directTooLarge:'Файл слишком велик для декодирования в памяти (до 128 МиБ).',demoBad:'Демо временно недоступно: сервер не вернул аудиофайл. Попробуйте ещё раз.'});
Object.assign(strings.en,{emptyText:'Add MP3, M4A, QBT or QBS, or encode WAV. Your files stay on this device.',openEncoded:'Open MP3 / M4A / QBT / QBS',openDescription:'Play original files without transcoding',directInfo:'MP3/M4A kept as-is to avoid bloating file size. Use WAV / QBT / QBS for lossless 16/24-bit audio.',downloadOriginal:'Download original',directDecodeError:'This file could not be decoded in your browser. Check the MP3/M4A format.',directTooLarge:'File too large to decode in memory (up to 128 MiB).',demoBad:'Demo temporarily unavailable: the server did not return audio. Please try again.'});
Object.assign(strings.ru,{"lyricsAdd": "Добавить текст", "lyricsEdit": "Редактировать текст", "lyricsEmpty": "Добавьте синхронизированные слова", "lyricsUntimed": "Назначьте время строкам в редакторе", "lyricsTitle": "Слова караоке", "lyricsHelp": "Загрузите готовый LRC или вставьте текст по строкам. Для точной синхронизации слушайте оригинал и нажимайте «Метка» в момент начала каждой строки. Автоматическое распознавание пока недоступно.", "lyricsInput": "Вставьте текст (или LRC с таймкодами)", "lyricsPrepare": "Подготовить строки", "lyricsImport": "Импорт LRC", "lyricsListen": "Слушать оригинал", "lyricsLine": "Строка", "lyricsTime": "Время строки", "lyricsMark": "Метка", "lyricsEarlier": "Сдвинуть раньше на 0,1 с", "lyricsLater": "Сдвинуть позже на 0,1 с", "lyricsSeekLine": "Перейти к строке", "lyricsSave": "Сохранить текст", "lyricsExport": "Экспорт LRC", "lyricsSaved": "Текст сохранён на устройстве", "lyricsDemoSaved": "Текст демо сохранён на время сеанса", "lyricsRange": "Время строки должно быть в пределах трека", "lyricsPrepared": "Строк подготовлено:", "lyricsNoLines": "Нет строк", "lyricsReplace": "Заменить текущий текст?", "lyricsDiscard": "Закрыть без сохранения?", "lyricsTimeline": "Позиция воспроизведения"});
Object.assign(strings.en,{"lyricsAdd": "Add lyrics", "lyricsEdit": "Edit lyrics", "lyricsEmpty": "Add synced lyrics", "lyricsUntimed": "Assign line timings in the editor", "lyricsTitle": "Karaoke lyrics", "lyricsHelp": "Import a timed LRC or paste one lyric line per row. To sync precisely, listen to the original and tap Mark at the beginning of each line. Automatic recognition is not available yet.", "lyricsInput": "Paste lyrics (or timed LRC)", "lyricsPrepare": "Prepare lines", "lyricsImport": "Import LRC", "lyricsListen": "Listen to original", "lyricsLine": "Line", "lyricsTime": "Line time", "lyricsMark": "Mark", "lyricsEarlier": "Shift earlier by 0.1 s", "lyricsLater": "Shift later by 0.1 s", "lyricsSeekLine": "Seek to line", "lyricsSave": "Save lyrics", "lyricsExport": "Export LRC", "lyricsSaved": "Lyrics saved on this device", "lyricsDemoSaved": "Demo lyrics kept for this session", "lyricsRange": "Line time must be within the track", "lyricsPrepared": "Lines prepared:", "lyricsNoLines": "No lines", "lyricsReplace": "Replace current lyrics?", "lyricsDiscard": "Close without saving?", "lyricsTimeline": "Playback position"});
const iosWeb=()=> (/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1))&&!navigator.standalone&&!matchMedia('(display-mode: standalone)').matches;
let lang=localStorage.getItem('qabat-language')==='en'?'en':'ru',items=[],selected=null,media=null,view='library',openEpoch=0,openPending=0,userNav=false,waveEpoch=0,peaks=new Float32Array(116),worker=null,verified=false,blind=null,blindNode=null,blindEpoch=0,installRequest=null;
const t=k=>strings[lang][k]||k,time=s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0'),size=n=>n>=1e6?(n/1e6).toFixed(2)+' MB':n>=1e3?(n/1e3).toFixed(1)+' KB':n+' B';
const bytesToHex=b=>Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');
let currentTheme=localStorage.getItem('qabat-theme')||'anthracite';const allowedThemes=['anthracite','house','magenta','blue'];
function applyTheme(value){currentTheme=allowedThemes.includes(value)?value:'anthracite';document.documentElement.dataset.theme=currentTheme;localStorage.setItem('qabat-theme',currentTheme);all('[data-theme]').filter(e=>e.tagName==='BUTTON').forEach(b=>{b.classList.toggle('active',b.dataset.theme===currentTheme);b.setAttribute('aria-pressed',String(b.dataset.theme===currentTheme))});document.querySelector('meta[name=theme-color]').content=getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();drawWave()}
let newLibrary=false;
function flagLibrary(value){newLibrary=value;$('libraryDot').hidden=!value}
const transport=new Transport(error=>{if(error)notice(error,true,'player');updateTransport()});
const lyrics=createLyrics({$,t,transport});
function notice(msg,error=false,where='library'){const el=where==='player'?$('playNotice'):$('libraryNotice');el.textContent=msg;el.hidden=!msg;el.classList.toggle('error',error)}
function setView(v){view=v;$('app').classList.toggle('player-mode',v==='player');if(v==='library')flagLibrary(false);$('libraryView').hidden=v!=='library';$('playerView').hidden=v!=='player';for(const [id,k] of [['libraryTab','library'],['playerTab','player']]){$(id).classList.toggle('active',v===k);if(v===k)$(id).setAttribute('aria-current','page');else $(id).removeAttribute('aria-current')}if(v==='player')requestAnimationFrame(drawWave)}
$('libraryTab').onclick=()=>{userNav=true;setView('library')};$('playerTab').onclick=()=>{userNav=true;setView('player');restoreLastTrack()};$('openLibrary')?.addEventListener('click',()=>{userNav=true;setView('library')});
function translate(){
 document.documentElement.lang=lang;if($('privacyLink'))$('privacyLink').textContent=lang==='ru'?'Политика конфиденциальности':'Privacy policy';all('[data-i18n]').forEach(el=>el.textContent=t(el.dataset.i18n));
 $('language').textContent=lang==='ru'?'EN':'RU';$('language').setAttribute('aria-label','Language / Язык');
 $('wave').setAttribute('aria-label',t('waveform'));$('seek').setAttribute('aria-label',t('waveform'));$('add').setAttribute('aria-label',t('add'));$('detailsOpen').setAttribute('aria-label',t('fileDetails'));$('back10').setAttribute('aria-label',t('back'));$('forward10').setAttribute('aria-label',t('forward'));
 all('[data-close]').forEach(el=>el.setAttribute('aria-label',t('close')));
 $('installHint').textContent=t('installHelp');renderLibrary();renderTrack();updateTransport();renderDetails();lyrics.translate();$('lyricsClose')?.setAttribute('aria-label',t('close'));$('lyricsSeek')?.setAttribute('aria-label',t('lyricsTimeline'));
}
$('language').onclick=()=>{lang=lang==='ru'?'en':'ru';localStorage.setItem('qabat-language',lang);translate()};
const fileIcon='<svg viewBox="0 0 30 30" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M3 15v0m4-5v10m4-14v18m4-9v0m4-11v22m4-15v8m4-5v2"/></svg>';
function renderLibrary(){
 const count=items.length;$('libraryCount').textContent=lang==='ru'?(count+' '+(count===1?'файл':count>=2&&count<=4?'файла':'файлов')):count+' '+(count===1?'file':'files');
 $('emptyLibrary').hidden=count!==0;const list=$('libraryList');list.replaceChildren();
 for(const item of items){const row=document.createElement('div');row.className='library-row'+(item.id===selected?.id?' file-current':'');const art=document.createElement('button');art.className='file-art';art.innerHTML=fileIcon;const body=document.createElement('button');body.className='file-body';const name=document.createElement('div');name.className='file-name';name.textContent=item.title;const meta=document.createElement('div');meta.className='file-meta';meta.textContent=time(item.duration)+' · '+item.ext.toUpperCase()+' · '+size(item.size);body.append(name,meta);art.onclick=body.onclick=()=>loadItem(item);
 const more=document.createElement('button');more.className='file-more';more.textContent='⋯';more.setAttribute('aria-label',lang==='ru'?'Удалить '+item.title:'Remove '+item.title);more.onclick=async()=>{if(!confirm(t('remove')))return;try{await library.remove(item.id);await dropLyrics(item.id).catch(()=>{})}catch{}items=items.filter(x=>x.id!==item.id);if(localStorage.getItem('qabat-last-track')===item.id)localStorage.removeItem('qabat-last-track');renderLibrary();if(selected?.id===item.id){stopBlind();transport.setMedia(null);selected=media=null;lyrics.setTrack(null,null);peaks.fill(0);renderTrack();setView('library')}};row.append(art,body,more);list.append(row)}
}
async function loadLibrary(){try{items=(await library.list()).sort((a,b)=>b.created-a.created);renderLibrary()}catch{notice(t('saveFail'),true)}}
function closeSheet(id){const d=$(id);if(d.open)d.close()}
all('[data-close]').forEach(b=>b.onclick=()=>closeSheet(b.dataset.close));all('dialog').forEach(d=>d.addEventListener('click',e=>{if(e.target===d)d.close()}));
$('add').onclick=()=>$('addSheet').showModal();$('openEncoded').onclick=()=>{closeSheet('addSheet');$('file').click()};$('openWav').onclick=()=>{closeSheet('addSheet');$('wavFile').click()};
$('detailsOpen').onclick=()=>{renderDetails();$('detailsSheet').showModal()};
$('blindSheet').addEventListener('close',()=>stopBlind());all('#themeGrid button').forEach(b=>b.onclick=()=>applyTheme(b.dataset.theme));$('detailsWav').onclick=()=>{closeSheet('detailsSheet');$('wavFile').click()};
$('file').onchange=async e=>{let f=e.target.files[0];e.target.value='';if(f)await importFile(f)};
$('wavFile').onchange=e=>{let f=e.target.files[0];e.target.value='';if(f)pack(f)};
// MP3 and M4A remain the exact original Blob; decode only for playback.
async function openTrack(blob,name){
 const ext=/\.(mp3|m4a)$/i.exec(name)?.[1]?.toLowerCase();
 if(!ext)return openMedia(blob,name);
 if(blob.size>128*1024*1024)throw Error(t('directTooLarge'));
 try{transport.ctx??=new(window.AudioContext||window.webkitAudioContext)();const buffer=await transport.ctx.decodeAudioData(await blob.arrayBuffer());if(!buffer.length||buffer.numberOfChannels<1||buffer.numberOfChannels>2)throw Error('Unsupported channels');return {name,kind:'DIRECT',format:ext,blob,buffer,tracks:[],rate:buffer.sampleRate,frames:buffer.length,channels:buffer.numberOfChannels,width:null,seconds:buffer.duration}}
 catch(e){throw Error(t('directDecodeError')+' ('+e.message+')')}
}
async function importFile(blob,packInfo=null,customName=null){
 const name=customName||blob.name||'Audio.qbt',id=++openEpoch;openPending=id;notice(t('loading'));let m;
 try{m=await openTrack(blob,name);if(id!==openEpoch)return;
 const ext=m.kind==='DIRECT'?m.format:m.kind==='QBS1'?'qbs':'qbt',baseName=name.replace(/\.(qbt|qbs|wav|mp3|m4a)$/i,''),split=baseName.split(' - '),title=m.meta?.title?.replace(/ · \d+ стемов$/,'')||(split.length>1?split.slice(1).join(' - '):baseName),artist=m.meta?.artist||(split.length>1?split[0]:'');
 const item={id:crypto.randomUUID(),name,title,artist,ext,blob,size:blob.size,duration:m.seconds,created:Date.now(),width:m.width,channels:m.channels,tracks:m.tracks.length,pack:packInfo};
 try{await library.save(item);items.unshift(item);notice(packInfo?size(packInfo.originalBytes)+' → '+size(item.size)+' · '+(item.size<=packInfo.originalBytes?t('savings'):t('increase'))+' '+Math.abs(100*(1-item.size/packInfo.originalBytes)).toFixed(2)+'%':'')}catch{items.unshift({...item,temporary:true});notice(t('saveFail'),true)}
 if(id!==openEpoch)return;
 setCurrent(item,m);setView('player');flagLibrary(true);
 }catch(e){if(id===openEpoch)notice(t('fileError')+': '+e.message,true)}finally{if(openPending===id)openPending=0}
}
async function loadItem(item){
 const id=++openEpoch;openPending=id;notice(t('loading'));try{const m=await openTrack(item.blob,item.name);if(id!==openEpoch||!items.some(x=>x.id===item.id))return;setCurrent(item,m);notice('');setView('player')}catch(e){if(id===openEpoch)notice(t('fileError')+': '+e.message,true)}finally{if(openPending===id)openPending=0}
}
async function restoreLastTrack(){
 await libraryReady;if(view!=='player'||media||openPending||!items.length)return;
 const preferred=localStorage.getItem('qabat-last-track'),ordered=[...items].sort((a,b)=>Number(b.id===preferred)-Number(a.id===preferred));
 const id=++openEpoch;openPending=id;notice(t('loading'),false,'player');let error='';
 try{for(const item of ordered){if(id!==openEpoch||media)return;if(!items.some(x=>x.id===item.id))continue;
  try{const m=await openTrack(item.blob,item.name);if(id!==openEpoch||media)return;if(!items.some(x=>x.id===item.id))continue;setCurrent(item,m);notice('');return}catch(e){error=e.message}
 }
 if(id===openEpoch)notice(error?t('fileError')+': '+error:'',!!error,'player')
 }finally{if(openPending===id)openPending=0}
}
function setCurrent(item,m){stopBlind();$('exportStatus').textContent='';$('detailBody').open=false;media=m;selected=item;if(item.id&&!item.demo)localStorage.setItem('qabat-last-track',item.id);verified=!!item.pack?.sha;peaks.fill(0);notice('',false,'player');transport.setMedia(m);lyrics.setTrack(item,m);renderTrack();renderLibrary();renderDetails();waveform(m)}
async function loadDemo(){const id=++openEpoch;openPending=id;closeSheet('detailsSheet');notice(t('loading'),false,view);disable('demo',true);disable('demoMenu',true);try{
 const r=await fetch(new URL('./demo-signal.qbs?v=11.2',import.meta.url),{credentials:'include',cache:'reload'});
 if(!r.ok)throw Error(t('demoBad')+' (HTTP '+r.status+')');
 const blob=await r.blob(),magic=new TextDecoder().decode(await blob.slice(0,4).arrayBuffer());
 if(magic!=='QBS1'&&magic!=='QBT4')throw Error(t('demoBad'));
 const m=await openMedia(blob,'QABAT Demo.qbs');if(id!==openEpoch)return;
 setCurrent({id:null,name:'QABAT Demo.qbs',title:'QABAT Demo',artist:'QABAT',ext:m.kind==='QBS1'?'qbs':'qbt',size:blob.size,blob,duration:m.seconds,demo:true},m);notice('');notice('',false,'player');setView('player')
 }catch(e){if(id===openEpoch)notice(e.message,true,view)}finally{if(openPending===id)openPending=0;disable('demo',false);disable('demoMenu',false)}}
$('demo').onclick=loadDemo;$('demoMenu')?.addEventListener('click',loadDemo);
function localizedProgress(message){return lang==='en'?message.replace('Упаковка','Encoding').replace('Проверка','Verifying').replace('Резервный','Fallback'):message}
function progressBar(track,bar,message){const p=message.match(/(\d+)%/);$(track).classList.toggle('indeterminate',!p);$(bar).style.width=p?Math.min(100,Number(p[1]))+'%':'38%'}
function pack(file){
 setView('library');if(worker)worker.terminate();if(file.size>128*1024*1024){notice(lang==='ru'?'WAV не должен превышать 128 МиБ.':'WAV files must be 128 MiB or less.',true);return}
 $('importProgress').hidden=false;$('cancelImport').disabled=false;$('importName').textContent=file.name;$('importStatus').textContent=t('preparing');progressBar('importTrack','importBar','');notice('');
 try{const w=new Worker('./encode-worker.mjs',{type:'module'});worker=w;
 function finish(){w.terminate();if(worker===w)worker=null;$('importProgress').hidden=true}
 w.onmessage=async({data})=>{if(worker!==w)return;
 if(data.progress){progressBar('importTrack','importBar',data.progress);$('importStatus').textContent=localizedProgress(data.progress);return}
 if(data.error){finish();notice(t('packFail')+': '+data.error,true);return}
 const name=file.name.replace(/\.wav$/i,'')+'.qbt',info={engine:data.engine,sha:data.sha,originalBytes:file.size};$('cancelImport').disabled=true;$('importStatus').textContent=t('savingLibrary');progressBar('importTrack','importBar','100%');try{await importFile(data.qbt,info,name)}finally{finish()}
 };w.onerror=()=>{finish();notice(t('packFail'),true)};w.postMessage(file);
 }catch(e){$('importProgress').hidden=true;notice(t('packFail')+': '+e.message,true)}
}
$('cancelImport').onclick=()=>{worker?.terminate();worker=null;$('importProgress').hidden=true};
if('launchQueue' in window)launchQueue.setConsumer(async launch=>{for(const handle of launch.files||[]){try{await importFile(await handle.getFile())}catch(e){notice(e.message,true)}}});
function renderTrack(){
 $('trackTitle').textContent=selected?(selected.demo?t('demoTitle'):selected.title):t('noTrack');$('trackMeta').textContent=selected?.artist||media?.meta?.artist||'';
 $('sourceFormat').textContent=media?.kind==='DIRECT'?media.format.toUpperCase():media?.tracks.length?'Stems':'QABAT';$('soundStrip').classList.toggle('direct-audio',media?.kind==='DIRECT');hide('waveEmpty',!!media);$('stemBtn').textContent='Stems';hide('sourceSwitch',!media?.tracks.length);hide('karaoke',!media?.tracks.some(x=>x.role==='vocal'));hide('addStems',media?.kind==='DIRECT'||!!media?.tracks.some(x=>x.role==='vocal'));$('seek').max=media?.seconds||1;drawWave()
}
function updateTransport(){
 const s=transport.settings,m=media,pos=m?transport.position():0;
 $('now').textContent=time(pos);$('end').textContent=time(m?.seconds||0);if(!seeking)$('seek').value=pos;
 $('play').disabled=!m;$('seek').disabled=!m;$('back10').disabled=!m;$('forward10').disabled=!m;$('detailsOpen').disabled=false;$('blindBtn').disabled=!m||!!blind;$('addStems').disabled=!m||m.kind==='DIRECT';$('waveMode').textContent=t(s.karaoke?'karaoke':s.mode);
 if($('play').dataset.playing!==String(transport.playing)){$('play').dataset.playing=String(transport.playing);$('play').innerHTML=transport.playing?'<svg viewBox="0 0 24 24"><path fill="currentColor" d="M7 5h4v14H7zm6 0h4v14h-4z"/></svg>':'<svg viewBox="0 0 24 24"><path d="M8 5v14l12-7z" fill="currentColor"/></svg>';}
 $('play').setAttribute('aria-label',t(transport.playing?'pause':'play'));
 for(const b of all('[data-source]')){b.disabled=!m||b.dataset.source==='stems'&&!m.tracks.length||s.karaoke;b.classList.toggle('active',b.dataset.source===(s.karaoke?'stems':s.source))}
 for(const b of all('[data-sound]')){b.disabled=!m;b.classList.toggle('active',s.mode===b.dataset.sound)}
 $('karaoke').disabled=!m?.tracks.some(t=>t.role==='vocal');$('karaoke').classList.toggle('active',s.karaoke);
 lyrics.tick(pos);if(view==='player')drawWave();if($('detailsSheet').open)renderDetails()
}
$('play').onclick=async()=>{if(transport.playing){transport.stop();return}stopBlind();notice('',false,'player');try{await transport.play()}catch(e){notice(e.message,true,'player')}};
let prevClicked=0;
async function stepTrack(delta){if(!media)return;const playing=transport.playing,idx=items.findIndex(x=>x.id===selected?.id);if(delta<0&&transport.position()>3&&performance.now()-prevClicked>700){prevClicked=performance.now();await transport.seek(0);return}prevClicked=0;if(!items.length){await transport.seek(0);return}const target=items[(idx<0?(delta>0?0:items.length-1):(idx+delta+items.length)%items.length)];await loadItem(target);if(playing&&selected?.id===target.id)await transport.play()}
$('back10').onclick=()=>stepTrack(-1);$('forward10').onclick=()=>stepTrack(1);
all('[data-source]').forEach(b=>b.onclick=()=>transport.set('source',b.dataset.source));all('[data-sound]').forEach(b=>b.onclick=()=>transport.set('mode',b.dataset.sound));$('karaoke').onclick=()=>transport.set('karaoke',!transport.settings.karaoke);
let seeking=false;
$('seek').oninput=()=>{seeking=true;$('now').textContent=time(Number($('seek').value));drawWave(Number($('seek').value))};$('seek').onchange=()=>{seeking=false;transport.seek(Number($('seek').value))};
function seekWave(e){if(!media)return;const rect=$('wave').getBoundingClientRect(),x=Math.max(0,Math.min(1,(e.clientX-rect.left)/rect.width));transport.seek(x*media.seconds)}
$('wave').addEventListener('pointerdown',e=>{$('wave').setPointerCapture(e.pointerId);seekWave(e)});$('wave').addEventListener('pointerup',e=>{if($('wave').hasPointerCapture(e.pointerId)){$('wave').releasePointerCapture(e.pointerId);seekWave(e)}});
async function waveform(m){
 const id=++waveEpoch,n=peaks.length;
 if(m.kind==='DIRECT'){const a=Array.from({length:m.channels},(_,i)=>m.buffer.getChannelData(i));for(let z=0;z<n;z++){const lo=Math.floor(z*m.frames/n),hi=Math.floor((z+1)*m.frames/n),step=Math.max(1,Math.floor((hi-lo)/256));let v=0;for(let j=lo;j<hi;j+=step)for(const ch of a)v=Math.max(v,Math.abs(ch[j]));peaks[z]=v}if(view==='player')drawWave();return}
 const count=m.master.h.count,reads=Math.min(count,32);
 if(!count)return;
 for(let q=0;q<reads;q++){
  if(id!==waveEpoch)return;
  const i=Math.min(count-1,Math.floor(q*count/reads));
  try{const b=await readBlock(m.master,i,16);if(id!==waveEpoch)return;
   const lo=Math.floor(q*n/reads),hi=Math.floor((q+1)*n/reads);
   for(let z=lo;z<hi;z++){let a=Math.floor((z-lo)*b.frames/(hi-lo)),e=Math.floor((z-lo+1)*b.frames/(hi-lo)),v=0;for(let f=a;f<e;f+=2)for(let c=0;c<b.channels.length;c++)v=Math.max(v,Math.abs(b.channels[c][f]));peaks[z]=v}
   if(view==='player')drawWave();
  }catch{}await new Promise(r=>setTimeout(r,transport.playing?60:10))
 }
}
function drawWave(pos=null){
 const canvas=$('wave'),r=canvas.getBoundingClientRect();if(r.width<1||r.height<1)return;
 const ratio=Math.min(devicePixelRatio||1,2),w=Math.round(r.width*ratio),h=Math.round(r.height*ratio);if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
 const c=canvas.getContext('2d'),mid=h/2; c.clearRect(0,0,w,h);c.strokeStyle='#2a333d';c.beginPath();c.moveTo(0,mid);c.lineTo(w,mid);c.stroke();
 if(!media)return;
 const progress=(pos??transport.position())/Math.max(media.seconds,.001),colors=[getComputedStyle(document.documentElement).getPropertyValue('--wave-active').trim(),'#50545b'],bars=peaks.length,gap=w/bars,bar=Math.max(1,gap*.52);
 for(let i=0;i<bars;i++){const v=Math.min(1,peaks[i]),amp=Math.max(1,v*h*.39);c.fillStyle=colors[i/bars<=progress?0:1];let x=i*gap+gap*.2;c.beginPath();if(c.roundRect)c.roundRect(x,mid-amp,bar,2*amp,bar/2);else c.rect(x,mid-amp,bar,2*amp);c.fill()}
 const x=w*progress;c.fillStyle=colors[0];c.fillRect(x-1,mid-h*.44,2,h*.88);
}
window.addEventListener('resize',()=>drawWave());new ResizeObserver(()=>drawWave()).observe($('wave'));
function renderDetails(){
 const direct=media?.kind==='DIRECT';hide('installHint',!iosWeb()||!!installRequest);hide('detailBody',!media);$('downloadWav').disabled=!media;disable('detailsStems',!media||direct);hide('detailsStems',direct);hide('qualitySection',direct);if(!$('qualitySection'))all('[data-quality]').forEach(b=>b.hidden=!!direct);hide('downloadFile',direct);$('downloadWav').textContent=t(direct?'downloadOriginal':'downloadWav');if(!media)return;
 if(direct){$('detailName').textContent=selected?.name||'';$('detailMeta').textContent=media.format.toUpperCase()+' · '+size(selected.size)+' · '+time(media.seconds);$('packInfo').textContent=t('directInfo');$('shaInfo').textContent='';$('technicalInfo').textContent='';return}
 $('detailName').textContent=selected?.name||'';$('detailMeta').textContent=media.kind+' · '+size(selected?.size||media.blob.size)+' · '+media.rate.toLocaleString(lang)+' Hz';
 all('[data-quality]').forEach(b=>{b.disabled=media.width===2&&b.dataset.quality!=='16';b.classList.toggle('active',transport.settings.quality===b.dataset.quality)});
 const p=selected?.pack,originalSize=src=>src.h.prefix.length+src.h.frames*src.h.ch*src.h.width+src.h.s,orig=p?.originalBytes||(originalSize(media.master)+media.tracks.reduce((n,x)=>n+originalSize(x.src),0)),percent=100*(1-selected.size/orig);
 $('packInfo').textContent=(p?t('packEngine')+': '+p.engine:t('engineUnknown'))+' · '+size(orig)+' → '+size(selected.size)+' · '+(percent>=0?t('savings'):t('increase'))+' '+Math.abs(percent).toFixed(2)+'%';
 $('shaInfo').textContent=t(verified?'verified':'notVerified')+' · '+bytesToHex(media.master.h.digest);
 $('technicalInfo').textContent=t('readBytes')+': '+size(media.master.bytes+media.tracks.reduce((n,x)=>n+x.src.bytes,0))+' · '+t('start')+': '+(transport.firstMs?transport.firstMs+' ms':'—')+' · '+t('underruns')+': '+transport.underruns;
}
all('[data-quality]').forEach(b=>b.onclick=()=>transport.set('quality',b.dataset.quality));
function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)}
$('downloadFile').onclick=()=>{if(selected)download(selected.blob,selected.name)};
$('downloadWav').onclick=async()=>{if(!media)return;const m=media,item=selected;if(m.kind==='DIRECT'){download(item.blob,item.name);return}$('downloadWav').disabled=true;$('exportStatus').textContent=t('exporting');
 try{const s=await new BlobSource(m.master.blob,m.master.name).open(),wav=await restoreWav(s);if(media!==m)return;verified=true;download(new Blob([wav],{type:'audio/wav'}),item.title+'.wav');$('exportStatus').textContent=t('exportDone');renderDetails()}catch(e){$('exportStatus').textContent=e.message}finally{$('downloadWav').disabled=false}};
function stopBlind(){blindEpoch++;if(blindNode){try{blindNode.stop()}catch{}blindNode.disconnect();blindNode=null}blind=null;$('blindControls').hidden=true;$('blindResult').textContent='';$('blindBtn').disabled=false}
$('blindBtn').onclick=async()=>{if(!media)return;stopBlind();$('blindSheet').showModal();transport.stop();const id=++blindEpoch,m=media;$('blindControls').hidden=false;$('blindBtn').disabled=true;$('blindResult').textContent=t('blindLoading');all('[data-blind]').forEach(b=>b.disabled=true);$('blindChoose').disabled=true;
 try{transport.ctx??=new(window.AudioContext||window.webkitAudioContext)();await transport.ctx.resume();const rate=m.rate,frames=Math.min(m.frames,rate*8),start=Math.max(0,Math.min(Math.floor(transport.pos*rate),m.frames-frames)),channels=Array.from({length:m.channels},()=>new Float32Array(frames));let filled=0;
 if(m.kind==='DIRECT'){for(let c=0;c<channels.length;c++)channels[c].set(m.buffer.getChannelData(c).subarray(start,start+frames))}else for(let i=Math.floor(start/rate);filled<frames;i++){const b=await readBlock(m.master,i,m.width===3?24:16);if(id!==blindEpoch)return;let off=Math.max(0,start-i*rate),n=Math.min(frames-filled,b.frames-off);for(let c=0;c<channels.length;c++)channels[c].set(b.channels[c].subarray(off,off+n),filled);filled+=n}
 const variants=await renderVariants(channels,rate);if(id!==blindEpoch)return;const order=['core','studio','hall'];for(let i=order.length-1;i>0;i--){let j=crypto.getRandomValues(new Uint32Array(1))[0]%(i+1);[order[i],order[j]]=[order[j],order[i]]}blind={order,variants,rate,selected:0};all('[data-blind]').forEach(b=>b.disabled=false);$('blindChoose').disabled=false;await listenBlind(0)
 }catch(e){if(id===blindEpoch){$('blindResult').textContent=e.message;$('blindBtn').disabled=false}}
};
async function listenBlind(i){if(!blind)return;const b=blind;if(blindNode){try{blindNode.stop()}catch{}blindNode.disconnect()}await transport.ctx.resume();if(blind!==b)return;const ch=b.variants[b.order[i]],buf=transport.ctx.createBuffer(2,ch[0].length,b.rate);ch.forEach((a,j)=>buf.copyToChannel(a,j));const src=transport.ctx.createBufferSource();src.buffer=buf;src.connect(transport.ctx.destination);src.start();blindNode=src;b.selected=i;all('[data-blind]').forEach((x,j)=>x.classList.toggle('active',i===j));$('blindResult').textContent=t('blindPlaying')+' '+['A','B','C'][i]}
all('[data-blind]').forEach((b,i)=>b.onclick=()=>listenBlind(i));$('blindStop').onclick=()=>{if(blindNode){try{blindNode.stop()}catch{}blindNode.disconnect();blindNode=null}};$('blindChoose').onclick=()=>{if(!blind)return;const key=blind.order[blind.selected];$('blindStop').click();$('blindResult').textContent=t('blindPick')+' '+['A','B','C'][blind.selected]+': '+t({core:'original',studio:'studio',hall:'concert'}[key]);$('blindChoose').disabled=true;$('blindBtn').disabled=false};
let stemFiles=[],stemBusy=false;
function openStems(){if(!media||media.kind==='DIRECT')return;closeSheet('detailsSheet');if(stemBusy){if(!$('stemsSheet').open)$('stemsSheet').showModal();return}stemFiles=[];$('stemList').replaceChildren();$('stemsStatus').textContent='';$('saveStems').disabled=true;$('stemsSheet').showModal()}
$('addStems').onclick=$('detailsStems').onclick=openStems;$('pickStems').onclick=()=>$('stemFiles').click();
$('stemFiles').onchange=e=>{stemFiles=Array.from(e.target.files||[]);e.target.value='';$('stemList').replaceChildren();for(const f of stemFiles){const row=document.createElement('div');row.className='stem-row';const label=document.createElement('span');label.textContent=f.name;const sel=document.createElement('select');for(const k of ['vocal','rhythm','music']){const option=document.createElement('option');option.value=k;option.textContent=t(k);option.dataset.i18n=k;sel.append(option)}sel.value=/vocal|voice|вокал|sing/i.test(f.name)?'vocal':/drum|bass|perc|ритм|бас|удар/i.test(f.name)?'rhythm':'music';row.append(label,sel);$('stemList').append(row)}$('saveStems').disabled=!stemFiles.length};
function packStem(file,onProgress){return new Promise((resolve,reject)=>{const w=new Worker('./encode-worker.mjs',{type:'module'});w.onmessage=({data})=>{if(data.progress){onProgress(data.progress);return;}w.terminate();if(data.error)reject(Error(data.error));else resolve(new Blob([data.qbt],{type:'application/octet-stream'}))};w.onerror=()=>{w.terminate();reject(Error(t('packFail')))};w.postMessage(file)})}
$('saveStems').onclick=async()=>{if(stemBusy||!media||media.kind==='DIRECT'||!stemFiles.length)return;const m=media,old=selected,roles=all('#stemList select').map(e=>e.value);if(!roles.includes('vocal')&&!m.tracks.some(x=>x.role==='vocal')){$('stemsStatus').textContent=t('vocalNeeded');return}if(m.channels!==2||m.tracks.length+stemFiles.length>31){$('stemsStatus').textContent=t('alignError');return}
 stemBusy=true;$('stemsStatus').textContent='';const status=$('stemsProgressStatus')||$('stemsStatus');$('stemsProgress').hidden=false;progressBar('stemsTrack','stemsBar','');$('saveStems').disabled=$('pickStems').disabled=true;all('#stemList select').forEach(el=>el.disabled=true);try{let blobs=[],tracks=[],offset=0;
 const append=(src,name,role,pan=0)=>{const h=src.h;if(h.rate!==m.rate||h.frames!==m.frames||h.ch!==2)throw Error(t('alignError'));tracks.push({id:tracks.length,name,source:name,offset,length:src.blob.size,role,pan,sha256:bytesToHex(h.digest)});blobs.push(src.blob);offset+=src.blob.size};
 for(const tr of m.tracks)append(tr.src,tr.name,tr.role,tr.pan);
 for(let i=0;i<stemFiles.length;i++){const f=stemFiles[i];$('stemsFile').textContent=(i+1)+'/'+stemFiles.length+' · '+f.name;status.textContent=t('preparing');progressBar('stemsTrack','stemsBar','');if(f.size>128*1024*1024)throw Error('128 MiB / WAV');const b=/\.wav$/i.test(f.name)?await packStem(f,message=>{status.textContent=localizedProgress(message);progressBar('stemsTrack','stemsBar',message)}):f;status.textContent=t('checkingStem');const src=await new BlobSource(b,f.name).open();append(src,f.name.replace(/\.(wav|qbt)$/i,''),roles[i]);status.textContent=t('stemComplete');progressBar('stemsTrack','stemsBar','100%')}
 $('stemsFile').textContent=stemFiles.length+'/'+stemFiles.length;status.textContent=t('assembling');progressBar('stemsTrack','stemsBar','');
 append(m.master,'Original','original');const manifest={format:'QBS1',title:old.title,artist:old.artist||'',rate:m.rate,frames:m.frames,duration:m.seconds,gain:m.meta?.gain||1/Math.sqrt(tracks.length-1),tracks};const json=new TextEncoder().encode(JSON.stringify(manifest)),header=new Uint8Array(12);header.set([81,66,83,49]);const dv=new DataView(header.buffer);dv.setUint32(4,json.length,true);dv.setUint32(8,crc32(json),true);const blob=new Blob([header,json,...blobs],{type:'application/octet-stream'});await openMedia(blob,old.title+'.qbs');closeSheet('stemsSheet');await importFile(blob,null,old.title+'.qbs');notice(t('stemsReady'));
 }catch(e){$('stemsStatus').textContent=e.message}finally{stemBusy=false;$('stemsProgress').hidden=true;$('saveStems').disabled=false;$('pickStems').disabled=false;all('#stemList select').forEach(el=>el.disabled=false)}};
if('serviceWorker' in navigator)navigator.serviceWorker.register('./service-worker.js',{scope:'./',updateViaCache:'none'}).catch(()=>{});
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installRequest=e;$('installApp').hidden=false});$('installApp').onclick=async()=>{if(!installRequest)return;await installRequest.prompt();installRequest=null;$('installApp').hidden=true};window.addEventListener('appinstalled',()=>$('installApp').hidden=true);
translate();applyTheme(currentTheme);setView('library');const libraryReady=loadLibrary();libraryReady.then(()=>{if(!userNav&&!openEpoch&&items.length){setView('player');restoreLastTrack()}});
