import {builtins,digest as sha256} from './bridge.js';
// Public data only. Neither the catalog nor a pack can supply a URL or script.
const base='https://raw.githubusercontent.com/xudong7587/UGOS-Pro-Custom-Themes/main/feed/';
const MiB=1024*1024;
function ensure(ok) { if (!ok) throw Error('invalid theme data'); }

async function fetchBytes(path,limit,local=false) {
  const controller=new AbortController();
  const clock=setTimeout(()=>controller.abort(),45000);
  try {
    const r=await fetch(local?path:base+path,{credentials:local?'same-origin':'omit',referrerPolicy:'no-referrer',
      cache:local?'force-cache':'no-store',redirect:'error',signal:controller.signal});
    ensure(r.ok && r.body);
    const reader=r.body.getReader(), data=new Uint8Array(limit);
    let offset=0;
    for (;;) {
      const {done,value}=await reader.read();
      if(done)break;
      ensure(offset+value.length<=limit);
      data.set(value,offset);
      offset+=value.length;
    }
    return data.subarray(0,offset);
  } finally {
    clearTimeout(clock);
    controller.abort();
  }
}
const parse=bytes=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
async function index(){
  const data=parse(await fetchBytes('themes.json?check='+Date.now(),128*1024));
  ensure(data.version===1 && Array.isArray(data.themes) && data.themes.length && data.themes.length<=64);
  const ids=new Set();
  let total=0;
  return data.themes.map(({id,name,sha256,bytes,count})=>{
    ensure(typeof id==='string' && /^nas-[a-z0-9-]{1,60}$/.test(id) && !ids.has(id));
    ids.add(id);
    ensure(typeof name==='string' && name.trim() && name.length<=80 && !/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(name));
    ensure(typeof sha256==='string' && /^[0-9a-f]{64}$/.test(sha256));
    ensure(Number.isInteger(bytes) && bytes>0 && bytes<=16*MiB && (total+=bytes)<=192*MiB);
    ensure(Number.isInteger(count) && count>0 && count<=512);
    return {id,name,sha256,bytes,count};
  });
}
async function unpack(meta,local=false){
  const prefix=local?'/desktop/static/ugos-theme-':'packs/';
  const raw=await fetchBytes(prefix+meta.sha256+'.json',meta.bytes,local);
  ensure(raw.length===meta.bytes);
  const digest=new Uint8Array(await sha256(raw));
  ensure([...digest].map(b=>b.toString(16).padStart(2,'0')).join('')===meta.sha256);
  const {icons}=parse(raw);
  ensure(icons && typeof icons==='object' && !Array.isArray(icons) && Object.keys(icons).length===meta.count);
  const images=new Map();
  for (const [key,encoded] of Object.entries(icons)) {
    const id=key.toLowerCase();
    ensure(/^[a-z0-9_.-]{1,180}$/i.test(key) && !images.has(id));
    ensure(typeof encoded==='string' && encoded.length<=699052);
    const binary=atob(encoded);
    ensure(binary.length<=512*1024 && binary.startsWith('\x89PNG\r\n\x1a\n\0\0\0\rIHDR'));
    const bytes=new Uint8Array(binary.length);
    for(let i=0;i<bytes.length;i++)bytes[i]=binary.charCodeAt(i);
    const view=new DataView(bytes.buffer);
    ensure(view.getUint32(16)===256 && view.getUint32(20)===256);
    const blob=new Blob([bytes],{type:'image/png'});
    const decoded=await createImageBitmap(blob);
    decoded.close();
    // WebKit private browsing cannot persist Blob objects in IndexedDB.
    images.set(id,bytes);
  }
  return {...meta,images};
}

// Replace changed packs in a single transaction, after all downloads have
// passed validation. An abort or a full disk leaves the previous set intact.
async function storage(changes) {
  const db=await new Promise((resolve,reject)=>{
    const req=indexedDB.open('sunny-ugos-public-themes',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('packs',{keyPath:'id'});
    req.onerror=()=>reject(req.error);
    req.onsuccess=()=>resolve(req.result);
  });
  try {
    return await new Promise((resolve,reject)=>{
      const tx=db.transaction('packs',changes?'readwrite':'readonly');
      const store=tx.objectStore('packs');
      const request=changes?null:store.getAll();
      tx.oncomplete=()=>resolve(request?.result);
      tx.onabort=()=>reject(tx.error);
      if(changes) {
        try {for(const pack of changes)store.put(pack);}
        catch(error){tx.abort();reject(error);}
      }
    });
  } finally {db.close();}
}

function localTheme({id,name,sha256,images}){
  const art=new Map();
  for(const [key,png] of images)art.set(key,URL.createObjectURL(new Blob([png],{type:'image/png'})));
  return {id,name,sha256,art};
}
export function githubThemes(changed) {
  const saved=new Map();
  let ready,busy=false,message='',error=false;
  function progress(text,failed=false){
    message=text;error=failed;
    changed();
  }
  function install(packs){
    for(const pack of packs){
      const old=saved.get(pack.id);
      saved.set(pack.id,localTheme(pack));
      if(old)for(const url of old.art.values())URL.revokeObjectURL(url);
    }
  }
  function restore(){
    return ready??=storage().then(packs=>{
      // A 1.2.1 installation already includes the corrected original artwork.
      // Ignore only its obsolete public cache, keeping newer and custom packs.
      const corrected=builtins.some(row=>row.id==='nas-original' &&
        row.sha256==='59be869ccb87768013aa8d9052e0869f11389e2125e9e9d68f648f042cbe2a6b');
      const keep=packs.filter(row=>!(corrected && row.id==='nas-original' &&
        row.sha256==='f50732da2cb27cf6d6ba5e0da47d1fde8abb8e335280459cbccd42868453bfac'));
      install(keep);
      if(keep.length)changed(true);
    }).catch(()=>{ready=null;});
  }
  async function update(only){
    if(busy)return;
    busy=true;
    progress('正在检查 GitHub 主题…');
    try {
      await restore();
      if(only && saved.has(only)){progress('');return;}
      const all=await index();
      const feed=only?all.filter(row=>row.id===only):all;
      ensure(feed.length);
      const pending=feed.filter(t=>{
        const current=saved.get(t.id)||builtins.find(b=>b.id===t.id);
        return current?.sha256!==t.sha256 || current?.name!==t.name;
      });
      const packs=[];
      let added=0;
      for(const row of pending){
        progress('正在下载 '+row.name+'（'+(packs.length+1)+'/'+pending.length+'）');
        packs.push(await unpack(row));
        if(!saved.has(row.id))added++;
      }
      if(packs.length) {
        await storage(packs);
        install(packs);
        changed(true);
      }
      progress(only?'已下载账号所选主题。':packs.length?'已安装，新增 '+added+' 套，更新 '+(packs.length-added)+' 套。':'已是最新，共 '+feed.length+' 套 GitHub 主题。');
    } catch(e) {
      progress(e?.name==='QuotaExceededError'?'浏览器空间不足，已保留原有主题。':'GitHub 更新失败，已保留原有主题。请稍后重试。',true);
    } finally {
      busy=false;
      changed();
    }
  }
  const loading=new Map();
  async function bundled(only){
    await restore();
    for(const row of builtins){
      if((only && row.id!==only)||saved.has(row.id))continue;
      if(!loading.has(row.id))loading.set(row.id,unpack(row,true).then(pack=>{
        if(!saved.has(row.id)){install([pack]);changed(true);}
      }).finally(()=>loading.delete(row.id)));
      await loading.get(row.id);
    }
  }
  async function selected(id){
    await restore();
    if(builtins.some(t=>t.id===id)){
      try {await bundled(id);} catch {progress('NAS 主题包读取失败，请检查安装状态。',true);}
    } else if(!saved.has(id))await update(id);
  }
  return {restore,bundled,update:()=>update(),selected,saved,info:()=>({busy,message,error}),clear(){if(!busy)message='';}};
}
