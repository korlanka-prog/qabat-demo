import {packSmart} from './pack-smart.mjs';
self.onmessage=async({data:file})=>{
 try{
  const raw=new Uint8Array(await file.arrayBuffer());
  const result=await packSmart(raw,progress=>self.postMessage({progress}));
  self.postMessage(result);
 }catch(e){self.postMessage({error:e.message||String(e)})}
};
