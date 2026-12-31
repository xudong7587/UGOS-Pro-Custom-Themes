import {ed25519} from '@noble/curves/ed25519';
import {sha256} from '@noble/hashes/sha256';
import {bytesToHex} from '@noble/hashes/utils';

const root='https://raw.githubusercontent.com/xudong7587/UGOS-Pro-Custom-Themes/main/updates/';
const verification='zov2gJVTXM2UBh0wi-2Km_xP9XP3ZDnYem_z44ie6oA';
const builtin=__UGOS_VERSION__;
const key='sunny-ugos-program-v1';
const enc=new TextEncoder();
const limit=1024*1024;
const versionPattern=/^(?:0|[1-9]\d{0,4})\.(?:0|[1-9]\d{0,4})\.(?:0|[1-9]\d{0,4})$/;
const bytes=s=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
function newer(a,b) {
  const right=b.split('.');
  for(const [i,n] of a.split('.').entries()) if(n!==right[i])return Number(n)>Number(right[i]);
  return false;
}
function verify(m){
  if(typeof m?.version!=='string' || !versionPattern.test(m.version) ||
     typeof m.sha256!=='string' || !/^[0-9a-f]{64}$/.test(m.sha256) ||
     typeof m.signature!=='string' || !/^[a-zA-Z0-9+/]{86}==$/.test(m.signature)) throw Error('signature');
  const message=enc.encode('ugos-web/1/81070/'+m.version+'/'+m.sha256);
  if(!ed25519.verify(bytes(m.signature),message,bytes(verification),{zip215:false}))throw Error('signature');
}
function checkSource(manifest,source) {
  if(typeof source!=='string' || source.length>limit || bytesToHex(sha256(enc.encode(source)))!==manifest.sha256)throw Error('digest');
}
async function download(name,max) {
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),22000);
  try {
    const r=await fetch(root+name,{redirect:'error',referrerPolicy:'no-referrer',
      cache:'no-store',credentials:'omit',signal:controller.signal});
    if(!r.ok || !r.body)throw Error('network');
    const reader=r.body.getReader();
    const data=new Uint8Array(max);
    let cursor=0;
    for(;;){
      const {done,value}=await reader.read();
      if(done)break;
      if(cursor+value.length>max)throw Error('digest');
      data.set(value,cursor);
      cursor+=value.length;
    }
    return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(data.subarray(0,cursor));
  } finally { clearTimeout(timer);controller.abort(); }
}
function cached(){
  const raw=localStorage.getItem(key);
  if(!raw)return;
  if(raw.length>limit*2)throw Error('digest');
  const {manifest,source}=JSON.parse(raw);
  verify(manifest);
  if(!newer(manifest.version,builtin))return;
  checkSource(manifest,source);
  return {manifest,source};
}

export async function launch(original,host) {
  let mount=original, current=builtin, message='', busy=false, pending='';
  const listeners=new Set();
  const refresh=()=>listeners.forEach(fn=>fn());
  // No network on startup. Recheck signatures on every use, including
  // after another tab or an extension has written browser storage.
  try {
    const saved=cached();
    if(saved && document.body?.dataset.versionnumber==='81070'){
      const url=URL.createObjectURL(new Blob([saved.source],{type:'text/javascript'}));
      try {
        const app=await import(url);
        if(typeof app.mount!=='function')throw Error('module');
        mount=app.mount;
        current=saved.manifest.version;
      } finally { URL.revokeObjectURL(url); }
    }
  } catch {
    try {localStorage.removeItem(key);}catch{}
    message='本地更新不可用，已使用内置版';
  }
  async function update() {
    if(busy)return;
    busy=true;
    message='正在检查…';refresh();
    let failure='连接失败，请重试';
    try {
      const raw=await download('stable.json?check='+Date.now(),4096);
      failure='签名未通过，保留当前版';
      const manifest=JSON.parse(raw);
      verify(manifest);
      const version=manifest.version;
      if(!newer(version,current)) {
        message=version===current?'已是最新版':'保留当前新版';
        return;
      }
      message='正在下载 v'+version;refresh();
      failure='下载失败，请重试';
      const source=await download('programs/'+manifest.sha256+'.mjs',limit);
      failure='校验失败，保留当前版';
      checkSource(manifest,source);
      failure='浏览器无法保存更新';
      const existing=cached();
      if(!existing || newer(version,existing.manifest.version)) {
        localStorage.setItem(key,JSON.stringify({manifest,source}));
      }
      pending=cached().manifest.version;
      message='已下载 v'+pending+'，刷新后生效';
    } catch {message=failure;}
    finally {busy=false;refresh();}
  }
  function attach(ui,dirty){
    const el=ui.querySelector('.si-program');
    const find=name=>el.querySelector('.si-program-'+name);
    const check=find('check'),reload=find('reload'),reset=find('reset');
    function paint() {
      find('version').textContent='主题工具包 v'+current;
      find('status').textContent=message;
      check.disabled=busy;
      check.hidden=!!pending;
      reload.hidden=!pending;
      reset.hidden=(pending||current)===builtin;
      reset.disabled=busy;
      reset.textContent=pending?'撤销更新':'恢复内置版';
    }
    check.onclick=update;
    reload.onclick=()=>{
      if(dirty()) {message='请先确定或取消更改';refresh();return;}
      location.reload();
    };
    reset.onclick=()=>{
      try {
        localStorage.removeItem(key);
        pending=current===builtin?'':builtin;
        message=pending?'刷新后恢复内置版':'已撤销更新';
      }catch{message='无法清除本地更新';}
      refresh();
    };
    listeners.add(paint);
    paint();
    return ()=>listeners.delete(paint);
  }
  try { mount(host,attach); }
  catch(error) {
    if(mount===original)throw error;
    try {localStorage.removeItem(key);}catch{}
    message='新版启动失败，已恢复内置版';
    current=builtin;
    original(host,attach);
  }
}
