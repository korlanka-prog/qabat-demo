const CACHE='qabat-shell-v11.2';
const SHELL=['./','./index.html','./manifest.json','./manifest.webmanifest','./icon-192.png','./icon-512.png','./icon-192-maskable.png','./icon-512-maskable.png','./privacy.html','./app.css','./app.mjs','./lyrics.mjs','./library.mjs','./sources.mjs','./transport.mjs','./decoder.mjs','./spatial.mjs','./encoder.mjs','./encode-worker.mjs','./pack-smart.mjs','./wasm-qabat.mjs','./libqabat.wasm','./demo-signal.qbs'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL.map(p=>new Request(new URL(p,self.registration.scope),{credentials:'include',redirect:'error',cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('qabat-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
 if(event.request.method!=='GET')return;
 const u=new URL(event.request.url),root=new URL('./',self.registration.scope);
 if(u.origin!==root.origin||!SHELL.some(p=>new URL(p,root).pathname===u.pathname))return;
 // Only the application shell, never uploaded audio or account data. No cached response to a server denial.
 event.respondWith(fetch(event.request).catch(async()=>{const c=await caches.open(CACHE);return await c.match(u.pathname===root.pathname?'./':event.request,{ignoreSearch:true})||Response.error()}));
});
