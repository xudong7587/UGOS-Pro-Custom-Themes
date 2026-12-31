// Test installer substitutions, local theme assets, and persisted choices.
'use strict';
const assert = require('node:assert/strict');
const {run,profile,open,chooser,card,origin,engine,expected,themes,sha,samples} = require('./fixture.cjs');
const initial='nas-soft', manual='nas-macos';
const selected=(f,id)=>card(f,id,'[aria-pressed="true"]').waitFor();
async function gallery(pg,id) {
  const f=await chooser(await open(pg));
  await selected(f,id);
  return f;
}

async function artwork(pg,id){
  if(id==='system'){
    await pg.waitForFunction(()=>!document.querySelector('.si-art'));
    const native=await pg.locator('.app-img').evaluateAll(images=>images.map(img=>({
      src:img.getAttribute('src'),loaded:img.complete && img.naturalWidth>0,opacity:getComputedStyle(img).opacity
    })));
    assert.deepEqual(native,samples.map((_,i)=>({src:'/native/'+i+'.svg',loaded:true,opacity:'1'})));
    return;
  }
  await pg.waitForFunction(()=>document.querySelectorAll('.si-art[data-ready]').length===4);
  // HTTP IP pages have no SubtleCrypto. Compare the actual bytes in Node.
  const data=await pg.locator('.apply-list .si-art').evaluateAll(images=>Promise.all(images.map(async img=>{
    if(!img.complete || img.naturalWidth!==256)throw Error('undecoded portable icon');
    const blob=await (await fetch(img.src)).blob();
    return new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onerror=()=>reject(reader.error);
      reader.onload=()=>resolve(reader.result.split(',')[1]);
      reader.readAsDataURL(blob);
    });
  })));
  assert.deepEqual(data.map(v=>sha(Buffer.from(v,'base64'))),expected.get(id),'wrong icon bytes for '+id);
}
async function save(pg,f,id){
  await card(f,id).click();
  await selected(f,id);
  await artwork(pg,id);
  await f.locator('footer .arco-btn-primary').click();
  await pg.waitForFunction(id=>Object.entries(localStorage).some(([key,text])=>{
    if(!key.endsWith(':user-101'))return false;
    return JSON.parse(text).theme===id;
  }),id);
  await pg.reload();
  await pg.locator('#sunny-ugos-icons').waitFor({state:'attached'});
}

async function check(browser,url,site='') {
  const hits=new Set();
  const pg=await profile(browser,{url,site,initial,assets:hits});
  try {
    if(site && site!==url){
      assert.equal(await pg.locator('#sunny-ugos-icons').count(),0);
      assert.equal(hits.size,0);
      console.log('PASS',engine,url,'explicit origin guard skipped a different site');
      return;
    }
    await artwork(pg,initial);
    let f=await gallery(pg,initial);
    for(const {id,name,count} of themes){
      const tile=card(f,id);
      await tile.locator('.si-sample img').nth(Math.min(4,count)-1).waitFor();
      assert.equal((await tile.innerText()).trim(),name);
      const sizes=await tile.locator('.si-sample img').evaluateAll(images=>Promise.all(images.map(async img=>{
        await img.decode();
        return img.naturalWidth>0 && img.naturalHeight>0 && img.getBoundingClientRect().width>0;
      })));
      assert.deepEqual(sizes,Array(Math.min(4,count)).fill(true),id+' should preview up to four icons');
    }
    assert.equal(await f.locator('.si-gallery [data-theme]').count(),themes.length+1);
    await save(pg,f,manual);
    await artwork(pg,manual);
    f=await gallery(pg,manual);
    await save(pg,f,'system');
    await gallery(pg,'system');
    await artwork(pg,'system');
    assert.deepEqual(hits,new Set(expected.keys()));
    console.log('PASS',engine,url,'SSH kit, local themes and previews, default and manual selection, native override, no external requests');

  } finally {await pg.context().close();}
}

run(async browser=>{
  await check(browser,origin,origin);
  await check(browser,'https://desktop.invalid:9444',origin);
  for(const url of ['http://192.0.2.1:9999','https://192.0.2.1:9443',
    'https://proxy.invalid','http://proxy.invalid:18080'])await check(browser,url);
});
