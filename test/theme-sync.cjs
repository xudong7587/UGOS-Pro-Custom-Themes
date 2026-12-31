// Only the selected public theme transfers to a second browser profile.
'use strict';
const assert = require('node:assert/strict');
const {run,profile,open,chooser,card,confirm,accountPath,file,photo,mockFeed,key:prefix} = require('./fixture.cjs');
const github=mockFeed(), {id}=github.current, {pack}=github;
const key=prefix+':user-101';
const pins={format:'sunny-dock/1',enabled:true,pins:[photo]};
const saved=new Map([[accountPath(101),JSON.stringify(pins)]]);
const writes=[],requests={pc:[],mobile:[]};

async function verify(pg,theme,size,gap){
  await pg.waitForFunction(({key,theme,file,photo})=>{
    const prefs=JSON.parse(localStorage.getItem(key));
    const grid=document.querySelector('[moduleid="'+file+'"] img.si-art');
    const dock=document.querySelector('#si-dock')?.shadowRoot.querySelector('[data-id="'+photo+'"]');
    if(!prefs || (prefs.theme||'')!==theme || !dock)return false;
    const image=dock.querySelector('img');
    return theme!=='system' ? [grid,image].every(i=>i?.src.startsWith('blob:') && i.complete && i.naturalWidth===256)
                 : !grid && !image?.src.startsWith('blob:');
  },{key,theme,file,photo});
  const layout=await pg.evaluate(()=>['--si-icon','--si-gap'].map(p=>document.documentElement.style.getPropertyValue(p)));
  assert.deepEqual(layout,[size+'px',gap+'px']);
}

run(async browser=>{
  async function connect(mobile){
    const hits=mobile?requests.mobile:requests.pc;
    const pg=await profile(browser,{mobile,saved,writes,github,hits});
    await pg.locator('#si-dock [data-id="'+photo+'"]').waitFor();
    return pg;
  }
  const pc=await connect(false);
  let f=await open(pc);
  await f.locator('#si-size').fill('84');
  await f.locator('#si-gap').fill('66');
  await chooser(f);
  assert.deepEqual(requests.pc,[]);
  await f.locator('.si-github').click();
  await f.locator('.si-themes .si-feedback').filter({hasText:/新增\s*1\s*套/}).waitFor();
  await f.locator('[data-theme="'+id+'"]').click();
  await confirm(pc,f);
  await verify(pc,id,84,66);
  assert.deepEqual(writes,[{device:'pc',record:{...pins,theme:id,github:true}}]);
  assert.deepEqual(requests.pc,['themes.json',pack]);

  // A second release now precedes the selected one. Never download it when
  // applying the account preference, even on a completely empty device.
  github.catalog.unshift({...github.next,id:'nas-not-selected',name:'未选择'});
  const mobile=await connect(true);
  await verify(mobile,id,56,24);
  assert.deepEqual(requests.mobile,['themes.json',pack]);
  await mobile.reload();
  await verify(mobile,id,56,24);
  assert.deepEqual(requests.mobile,['themes.json',pack],'reuse the saved pack after reload');
  assert.equal(writes.length,1,'restoring a theme must not upload device preferences');
  f=await open(mobile);
  await f.locator('#si-size').fill('68');
  await f.locator('#si-gap').fill('30');
  await chooser(f);
  await f.locator('[data-theme="'+id+'"][aria-pressed="true"]').waitFor();
  await card(f,'system').click();
  await confirm(mobile,f);
  await verify(mobile,'system',68,30);
  assert.deepEqual(writes[1],{device:'mobile',record:{...pins,theme:'system',github:false}});
  await pc.bringToFront();
  await pc.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await verify(pc,'system',84,66);
  assert.equal(writes.length,2);
  assert.deepEqual(requests,{pc:['themes.json',pack],mobile:['themes.json',pack]});
});
