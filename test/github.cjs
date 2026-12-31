// The remote catalog and downloads are fulfilled by the local route fixture.
'use strict';
const assert = require('node:assert/strict');
const {run,profile,open,chooser,card,confirm,accountPath,png,file,photo,mockFeed} = require('./fixture.cjs');
const github=mockFeed(), {current:initial,pack,failed}=github;
const {id}=initial;
const saved=new Map([[accountPath(101),JSON.stringify({format:'sunny-dock/1',enabled:true,pins:[photo]})]]);
const hits=[];

run(async browser=>{
  const pg=await profile(browser,{ids:[file,photo,'other'],saved,github,hits});
  const choice=f=>card(f,id);
  async function check(f,expected) {
    const update=f.locator('.si-github');
    assert.match(await update.innerText(),/从\s*GitHub\s*更新/i);
    await update.click();
    await f.locator('.si-themes .si-feedback').filter({hasText:expected}).waitFor();
    await f.locator('.si-github:enabled').waitFor();
    assert.equal(await choice(f).count(),1);
  }
  async function artwork(){
    await pg.waitForFunction(({file,photo})=>{
      const grid=document.querySelector('[moduleid="'+file+'"] img.si-art[data-ready]');
      const dock=document.querySelector('#si-dock')?.shadowRoot.querySelector('[data-id="'+photo+'"] img');
      return [grid,dock].every(img=>img?.src.startsWith('blob:') && img.complete && img.naturalWidth===256);
    },{file,photo});
    assert.equal(await pg.locator('[moduleid="other"] .si-art').count(),0);
  }
  async function cached() {
    const row=await pg.evaluate(({id,file})=>new Promise((resolve,reject)=>{
      const open=indexedDB.open('sunny-ugos-public-themes');
      open.onupgradeneeded=()=>open.transaction.abort();
      open.onerror=()=>reject(open.error);
      open.onsuccess=()=>{
        const db=open.result;
        const get=db.transaction('packs','readonly').objectStore('packs').get(id);
        get.onerror=()=>reject(get.error);
        get.onsuccess=()=>{
          const png=get.result?.images?.get(file);
          resolve([get.result?.sha256,png?.[0],png?.byteLength]);
        };
        db.close();
      };
    }),{id,file});
    assert.deepEqual(row,[initial.sha256,0x89,png.length]);
  }
  await pg.locator('#si-dock [data-id="'+photo+'"]').waitFor();
  let f=await chooser(await open(pg));
  assert.equal(await choice(f).count(),0);
  assert.deepEqual(hits,[]);
  await check(f,/新增\s*1\s*套/);
  assert.deepEqual(hits,['themes.json',pack]);
  await cached();
  await choice(f).click();
  await artwork();
  await confirm(pg,f);
  await pg.reload();
  await artwork();
  f=await chooser(await open(pg));
  await f.locator('[data-theme="'+id+'"][aria-pressed="true"]').waitFor();
  assert.deepEqual(hits,['themes.json',pack],'refresh must use the local theme cache');
  await check(f,/已是最新/);
  assert.deepEqual(hits,['themes.json',pack,'themes.json'],'unchanged packs must not be fetched again');
  github.catalog=[github.next];
  await check(f,/更新失败.*保留/);
  assert.deepEqual(hits,['themes.json',pack,'themes.json','themes.json',failed]);
  await cached();
  await artwork();
  await pg.reload();
  await artwork();
  assert.equal(hits.length,5,'a failed update must not evict or retry the saved theme');
});
