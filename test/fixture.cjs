// Shared offline fixtures. No real NAS, login, or GitHub connection is used.
'use strict';
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const pw = require('playwright');

const [dir,engine] = process.argv.slice(2);
assert(dir && ['chromium','webkit'].includes(engine),
  'usage: node test/'+path.basename(process.argv[1])+' dist chromium|webkit');
const dist = path.resolve(dir);
const source = fs.readFileSync(path.join(dist,'desktop.js'),'utf8');
const feed = JSON.parse(fs.readFileSync(path.join(__dirname,'../feed/themes.json'),'utf8'));
const origin = 'https://desktop.invalid:9443';
const repo = 'https://raw.githubusercontent.com/xudong7587/UGOS-Pro-Custom-Themes/main/feed/';
const key = 'sunny-ugos-icons-v1';
const samples = ['com.ugreen.filemgr','com.ugreen.photo','com.ugreen.docker','com.ugreen.ctlmgr'];
const [file,photo] = samples;
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const packs = new Map(), expected = new Map();
const errors = [];
assert(source.includes('https://ugos-placeholder.invalid') && source.includes('__UGOS_DEFAULT_THEME__'));
assert.equal(feed.version,1);
assert(feed.themes.length>=7);
let png;
for (const row of feed.themes) {
  assert.match(row.sha256,/^[0-9a-f]{64}$/);
  const filename = path.join(dist,'packs',row.sha256+'.json');
  const data = fs.readFileSync(filename);
  assert.equal(data.length,row.bytes);
  assert.equal(sha(data),row.sha256);
  const {icons} = JSON.parse(data);
  assert.equal(Object.keys(icons).length,row.count);
  expected.set(row.id,samples.map(id=>icons[id] ? sha(Buffer.from(icons[id],'base64')) : null));
  packs.set('/desktop/static/ugos-theme-'+row.sha256+'.json',{filename,id:row.id});
  if (row.id==='nas-macos') png=Buffer.from(icons[file],'base64');
}
assert.equal(expected.size,feed.themes.length);
assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[256,256]);

function mockFeed() {
  const body=JSON.stringify({icons:{[file]:png.toString('base64'),[photo]:png.toString('base64')}});
  const release=(id,name,data)=>({id,name,count:2,bytes:Buffer.byteLength(data),sha256:sha(data)});
  const current=release('nas-test-new','测试',body);
  const next=release(current.id,current.name,body+'\n');
  return {body,current,next,catalog:[current],pack:'packs/'+current.sha256+'.json',failed:'packs/'+next.sha256+'.json'};
}

const accountPath=uid=>'/mock/'+uid+'/.sunny-dock-v1.json';
const account=`export const o={
  async get(url,opts){
    if(url==='v1/user/current/user')return {data:{uid:window.uid}};
    if(url==='v2/filemgr/userLoginBaseConfig')return {data:window.hasHome?{home_share:{path:'/mock/'+window.uid}}:{}};
    if(url==='v1/filemgr/downloadFile' && window.uid===404)throw Error('v2 only');
    if(url==='v2/filemgr/getDownloadToken' && window.uid===404){
      window.filePath=opts.params.paths;
      return {data:{dl_token:'test-only'}};
    }
    if(url==='v2/filemgr/downloadFile' && opts.params.token==='test-only' && opts.tokenAuth===false){
      return new Blob([await readFileMock(window.filePath)]);
    }
    if(url==='v1/filemgr/downloadFile')return {data:new Blob([await readFileMock(opts.params.paths)])};
    throw Error(url);
  },
  async post(url,body,opts){
    if(url==='v1/filemgr/pathExist')return {data:{result:(await readFileMock(body.path))!==null}};
    if(url==='v1/filemgr/fileUpload'){
      if(!(body instanceof FormData)||body.get('filename')!=='.sunny-dock-v1.json')throw Error('preflight');
      window.pre=Object.fromEntries(body);
      return {code:200,data:{result:false}};
    }
    if(url==='v1/filemgr/fileUploadV2'){
      const meta=JSON.parse(opts.headers['ug-param']);
      if(meta.uuid!==window.pre.uuid||body.size!==meta.current_size||window.pre.dir!=='/mock/'+window.uid)throw Error('upload mismatch');
      await writeFileMock(window.uid,meta,await body.text());
      return {code:200};
    }
    throw Error(url);
  }
}`;
const app=(id,index)=>`<div class="list-item" moduleid="${id}"><div class="app-item-wrapper desktop-mode">
  <div class="click-region"><img class="app-img" src="/native/${index}.svg" alt=""></div>
  <p class="app-name">${id}</p></div></div>`;
const desktop=ids=>`<!doctype html><meta charset=utf-8><meta name="viewport" content="width=device-width,initial-scale=1">
  <body data-versionnumber="81070"><div class="system-desktop">
  <div class="desktop-container" style="width:100%;height:90vh;position:relative">
  <div class="icon-keeper-app-list"><div class="apply-list">${ids.map(app).join('')}</div></div>
  </div></div><script src="/desktop/static/desktop.js"></script></body>`;
const panel=`<!doctype html><meta charset=utf-8><div class="ug-personalization">
  <div class="personalization-change-wallpaper"></div><footer><button class="arco-btn">取消</button>
  <button class="arco-btn arco-btn-primary">确定</button></footer></div>`;

// Each profile has fresh browser storage. Only the mock user's file is shared.
async function profile(browser,{
  url=origin, site=origin, initial='', ids=samples, mobile=false, uid=101, seed,
  saved, writes=[], github, hits=[], assets=new Set()
}={}) {
  const script=source.replaceAll('https://ugos-placeholder.invalid',site)
    .replaceAll('__UGOS_DEFAULT_THEME__',initial);
  const ctx=await browser.newContext({viewport:{width:mobile?390:1320,height:840},serviceWorkers:'block'});
  await ctx.routeWebSocket('**/*',socket=>{errors.push('unexpected WebSocket');socket.close();});
  await ctx.route('**/*',route=>{
    const req=route.request(),u=new URL(req.url()),name=u.pathname;
    if (u.origin===url && req.method()==='GET') {
      if(u.protocol==='blob:')return route.continue(); // WebKit reports in-memory images.
      if(name==='/desktop/')return route.fulfill({body:desktop(ids),contentType:'text/html'});
      if(name==='/personalization/')return route.fulfill({body:panel,contentType:'text/html'});
      if(name==='/desktop/static/desktop.js')return route.fulfill({body:script,contentType:'text/javascript'});
      if(name==='/desktop/static/ugos-core-Cuu-qOJV.js')return route.fulfill({body:account,contentType:'text/javascript'});
      if(name==='/favicon.ico')return route.fulfill({status:204});
      if(/^\/native\/\d+\.svg$/.test(name))return route.fulfill({contentType:'image/svg+xml',
        body:'<svg xmlns="http://www.w3.org/2000/svg" width="52" height="52"><circle cx="26" cy="26" r="20" fill="#3884cd"/></svg>'});
      const pack=packs.get(name);
      if(pack){
        assets.add(pack.id);
        return route.fulfill({path:pack.filename,contentType:'application/json'});
      }
    }
    const address=u.origin+name;
    if(github && address.startsWith(repo) && req.method()==='GET'){
      const remote=address.slice(repo.length);
      hits.push(remote);
      if(['cookie','authorization','referer'].some(h=>req.headers()[h]))errors.push('private headers sent to theme feed');
      const headers={'access-control-allow-origin':'*','cache-control':'no-store'};
      if(remote==='themes.json')return route.fulfill({headers,json:{version:1,themes:github.catalog}});
      if(remote===github.pack)return route.fulfill({headers,body:github.body,contentType:'application/json'});
      if(remote===github.failed)return route.fulfill({headers,status:503,body:'unavailable'});
    }
    errors.push('blocked '+req.method()+' '+address);
    return route.abort();
  });
  const pg=await ctx.newPage();
  pg.setDefaultTimeout(25000);
  pg.on('pageerror',error=>errors.push(error.message));
  if(saved){
    await pg.exposeFunction('readFileMock',p=>saved.get(p)??null);
    await pg.exposeFunction('writeFileMock',(owner,meta,text)=>{
      const p=decodeURIComponent(meta.dir)+'/'+meta.file_name;
      assert.equal(p,accountPath(owner));
      assert.equal(meta.action_type,saved.has(p)?1:0);
      const record=JSON.parse(text);
      assert.deepEqual(Object.keys(record).sort(),[...(JSON.parse(text).cleared?['cleared']:[]),'enabled','format','github','pins','theme']);
      saved.set(p,text);
      writes.push({device:mobile?'mobile':'pc',record});
    });
  }
  await pg.addInitScript(({uid,hasHome,seed,key})=>{
    window.uid=uid;
    window.hasHome=hasHome;
    if(seed&&!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(seed));
  },{uid,hasHome:!!saved,seed,key});
  await pg.goto(url+'/desktop/');
  return pg;
}

async function open(pg){
  await pg.evaluate(()=>{
    const box=document.createElement('section');
    box.className='cloud-window-main';
    box.dataset.name='personalization';
    box.style.cssText='position:fixed;inset:0;z-index:10';
    box.innerHTML='<iframe style="width:100%;height:100%;border:0" src="/personalization/"></iframe>';
    document.body.append(box);
  });
  const f=pg.frameLocator('iframe');
  await f.locator('#si-size').waitFor();
  return f;
}
const card=(f,id,filter='')=>f.locator('.si-gallery '+(id==='system'?':is([data-theme="system"],[data-theme=""])':'[data-theme="'+id+'"]')+filter);
async function chooser(f) {
  await f.locator('.si-open-theme').click();
  await Promise.all(feed.themes.map(row=>card(f,row.id).waitFor()));
  const area=f.locator('.si-themes');
  assert.equal(await area.locator('a[href]').count(),0);
  assert.doesNotMatch(await area.innerText(),/工作室/);
  return f;
}
async function confirm(pg,f) {
  await f.locator('footer .arco-btn-primary').click();
  await pg.locator('.cloud-window-main').evaluate(el=>el.remove());
  await pg.waitForFunction(key=>!!window.pre && !localStorage.getItem(key+':user-101:dock-pending'),key);
}
function run(test){
  (async()=>{
    const browser=await pw[engine].launch();
    try {
      await test(browser);
      assert.deepEqual(errors,[]);
      console.log('PASS',engine,path.basename(process.argv[1]));
    } finally {await browser.close();}
  })().catch(error=>{console.error(error,errors);process.exitCode=1;});
}
module.exports={run,profile,open,chooser,confirm,card,accountPath,key,samples,file,photo,png,sha,
  expected,themes:feed.themes,origin,engine,mockFeed};
