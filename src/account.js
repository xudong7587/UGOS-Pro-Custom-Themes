import {themeId} from './themes.js';
// Use the logged-in UGOS file manager. The desktop never reads credentials
// and never delegates NAS authentication to a separate server.
const filename='.sunny-dock-v1.json';
const format='sunny-dock/1';
const options={showError:false,timeout:10000};
const names={local:'仅本机',pending:'正在同步',ok:'已同步',empty:'等待电脑同步',unknown:'账号未就绪',conflict:'同一项有冲突，已保留本机副本'};
function valid(data){
  return data?.format===format && typeof data.enabled==='boolean' && Array.isArray(data.pins) &&
    data.pins.length<=512 && data.pins.every(id=>typeof id==='string' && id.length>0 && id.length<=512 && !/[\x00-\x1f]/.test(id))
    && new Set(data.pins).size===data.pins.length
    && (data.theme===undefined || themeId(data.theme)===data.theme)
    && (data.github===undefined || typeof data.github==='boolean')
    && (!data.github || data.theme?.startsWith('nas-'));
}
function encode({enabled,pins,theme='',github=false}){
  return JSON.stringify({format,enabled,pins,theme,github});
}
export function shared(value) {
  return encode({...value.dock,theme:value.theme,github:value.github});
}
// Preserve changes to independent fields made since this device's last edit.
// A newer server edit to the same field wins. Keep the local copy for recovery.
function merge(base,edit,remote) {
  const before=JSON.parse(base), local=JSON.parse(edit), server=JSON.parse(remote);
  let conflict=false;
  for(const keys of [['enabled','pins'],['theme','github']]) {
    const equal=(a,b)=>keys.every(key=>JSON.stringify(a[key])===JSON.stringify(b[key]));
    if(equal(local,before)||equal(local,server))continue;
    if(equal(before,server))for(const key of keys)server[key]=local[key];
    else conflict=true;
  }
  return {text:encode(server),conflict};
}
async function who(client){
  const {data}=await client.get('v1/user/current/user',{...options,params:{no_quota:true},headers:{'Api-Version':2}});
  if (!/^\d{1,16}$/.test(String(data?.uid))) throw Error('account');
  return (data.is_domain?'domain-':'user-')+data.uid;
}
async function home(client){
  const {data}=await client.get('v2/filemgr/userLoginBaseConfig',options);
  const dir=data?.home_share?.path;
  if (typeof dir!=='string'||!dir.trim()||dir==='/'||dir.split('/').includes('..')) throw Error('no home');
  return dir.replace(/\/+$/,'');
}
async function download(client,dir) {
  const path=dir+'/'+filename;
  const exists=(await client.post('v1/filemgr/pathExist',{path},options))?.data?.result;
  if (exists===false) return null;
  if (exists!==true) throw Error('file status');
  const result=await client.get('v1/filemgr/downloadFile',{...options,
    params:{paths:path,coding:true},responseType:'blob',headers:{'Cache-Control':'no-cache'}});
  const body=result?.data??result;
  if(body instanceof Blob && body.size>1100000)throw Error('oversize file');
  const content=body instanceof Blob?await body.text():body;
  const value=typeof content==='string'?JSON.parse(content):content;
  if(!valid(value)) throw Error('unknown file');
  return encode(value);
}
async function upload(client,dir,text,create){
  const body=new Blob([text],{type:'application/octet-stream'});
  const uuid=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
  const params={uuid,dir,action_type:create?0:1,size:body.size,begin_size:0,current_size:0,
    change_time:Math.floor(Date.now()/1000),filename,resume:true,first_request:true};
  const form=new FormData();
  for(const [key,value] of Object.entries(params)) form.append(key,String(value));
  form.append('file',new Blob([]),filename);
  const pre=await client.post('v1/filemgr/fileUpload',form,{...options,ignoreHandle:true,headers:{'Content-Type':'multipart/form-data'}});
  if(pre.code!==200 || pre.data?.result) throw Error('upload preparation');
  const {filename:file_name,...base}=params;
  const meta={...base,file_name,dir:encodeURIComponent(dir),is_live_photo:false,first_request:false,current_size:body.size};
  const response=await client.post('v1/filemgr/fileUploadV2',body,{...options,ignoreHandle:true,headers:{
    'Content-Type':'application/octet-stream','Content-Disposition':'attachment; filename="'+filename+'"','ug-param':JSON.stringify(meta)
  }});
  if (response.code!==200 || await download(client,dir)!==text) throw Error('readback');
}

export function accountPreferences({dock,phone,scope,receive,dirty,read,status}) {
  let grid,owner='',generation=0,active=false,again=false,client,delay,timer;
  // Keep a failed explicit edit per account, without repeatedly seeding the
  // server from an empty phone or interpreting an API failure as a new file.
  const pending=id=>'sunny-ugos-icons-v1:'+id+':dock-pending';
  function notice(key){status(names[key]);}
  function schedule(ms=0) {
    clearTimeout(delay);
    if(grid) delay=setTimeout(sync,ms);
  }
  async function sync() {
    if (!grid?.isConnected || document.hidden) return;
    if(active){again=true;return;}
    const ticket=generation;
    const current=()=>ticket===generation && grid?.isConnected;
    active=true;
    try {
      client??=(await import('/desktop/static/ugos-core-Cuu-qOJV.js')).o;
      const id=await who(client);
      if(!current())return;
      if(owner!==id){owner=id;scope(id);}
      if(dirty()) return;
      const dir=await home(client);
      if (!current()) return;
      const remote=await download(client,dir);
      if(!current()||dirty())return;
      const value=read(), local=shared(value);
      const raw=localStorage.getItem(pending(id));
      const change=raw && JSON.parse(raw);
      const edited=change?.edit===local;
      const seed=!remote && !phone.matches && (value.dock.pins.length || value.theme);
      const same=()=>current() && !dirty() && shared(read())===local;
      let text=remote,conflict=false;
      if(edited || seed){
        text=local;
        if(remote && edited)({text,conflict}=merge(change.base,local,remote));
      }
      if(text && (text!==local || text!==remote)){
        if(await who(client)!==id){schedule(100);return;}
        if(!same())return;
        if(text!==remote){
          if(!valid(JSON.parse(text)))throw Error('invalid selection');
          notice('pending');
          await upload(client,dir,text,!remote);
          if(!current())return;
          // A second local edit during upload must build on the version just written.
          if(shared(read())!==local){
            const latest=JSON.parse(localStorage.getItem(pending(id)));
            if(latest?.edit===shared(read()))localStorage.setItem(pending(id),JSON.stringify({...latest,base:text}));
            schedule(250);
            return;
          }
        }
        if(!same())return;
        if(conflict)localStorage.setItem(pending(id)+':conflict',local);
        if(text!==local)receive(JSON.parse(text));
      }
      if(edited && localStorage.getItem(pending(id))===raw)localStorage.removeItem(pending(id));
      notice(conflict?'conflict':text?'ok':'empty');
    } catch {
      if(current())notice(owner?'local':'unknown');
    } finally {
      active=false;
      if(again){again=false;schedule(200);}
    }
  }
  function mounted(){
    const next=dock.grid();
    if(next===grid)return;
    generation++;
    grid=next;
    clearInterval(timer);
    clearTimeout(delay);
    if(owner){owner='';scope('');}
    notice('pending');
    if(!grid)return;
    schedule();
    timer=setInterval(()=>{if(!document.hidden) schedule();},45000);
  }
  dock.subscribe(mounted);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule(250);});
  window.addEventListener('focus',()=>schedule(400));
  return {
    mounted,
    changed(value,before) {
      if(!owner) return;
      const key=pending(owner);
      const earlier=JSON.parse(localStorage.getItem(key));
      const base=earlier?.edit===before?earlier.base:before;
      localStorage.setItem(key,JSON.stringify({base,edit:shared(value)}));
      notice('pending');
      schedule(220);
    },
    refresh:schedule
  };
}
