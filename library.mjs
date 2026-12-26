let opened;
export function db(){
 return opened??=new Promise((resolve,reject)=>{if(!globalThis.indexedDB){reject(Error('IndexedDB unavailable'));return}
 const req=indexedDB.open('qabat-library',1);req.onupgradeneeded=()=>req.result.createObjectStore('tracks',{keyPath:'id'});req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)});
}
async function op(mode,fn){
 const d=await db();return new Promise((resolve,reject)=>{const tx=d.transaction('tracks',mode);let result;const req=fn(tx.objectStore('tracks'));req.onsuccess=()=>result=req.result;req.onerror=()=>reject(req.error);tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('IndexedDB transaction aborted'))});
}
export const list=()=>op('readonly',s=>s.getAll());
export const save=track=>op('readwrite',s=>s.put(track));
export const remove=id=>op('readwrite',s=>s.delete(id));
