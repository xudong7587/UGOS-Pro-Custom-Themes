// Separate devices, media-query changes, concurrent edits and account isolation.
'use strict';
const assert = require('node:assert/strict');
const {run,profile,open,accountPath} = require('./fixture.cjs');
const saved=new Map(),writes=[];
const ids=['A','B','C','D','E'];
const wake=pg=>pg.evaluate(()=>window.dispatchEvent(new Event('focus')));
const order=pg=>pg.locator('#si-dock button[data-id]').evaluateAll(items=>items.map(b=>b.dataset.id));
async function wait(pg,ids) {
  await pg.waitForFunction(ids=>{
    const root=document.querySelector('#si-dock')?.shadowRoot;
    const apps=[...(root?.querySelectorAll('button[data-id]')||[])];
    return JSON.stringify(apps.map(b=>b.dataset.id))===JSON.stringify(ids);
  },ids);
  assert.deepEqual(await order(pg),ids);
}
async function close(pg,f) {
  await f.locator('footer .arco-btn-primary').click();
  await pg.locator('.cloud-window-main').evaluate(e=>e.remove());
}

run(async browser=>{
  const device=(mobile,uid,seed)=>profile(browser,{mobile,uid,seed,ids,saved,writes});
  const pc=await device(false,101,{size:84,gap:66,dock:{enabled:true,pins:['B','A']}});
  await wait(pc,['B','A']);
  await pc.waitForFunction(()=>window.pre!=null);
  await pc.waitForFunction(()=>!localStorage.getItem('sunny-ugos-icons-v1:user-101:dock-pending'));
  const mobile=await device(true,101);
  await wait(mobile,['B','A']);
  assert.equal(writes.length,1);
  let f=await open(mobile);
  assert.equal(await f.locator('#si-size').inputValue(),'56');
  await f.locator('#si-size').focus();
  await mobile.keyboard.down('ArrowRight');
  assert.equal(await f.locator('[data-si-preview="control"]').count(),1);
  assert.equal(await f.locator('footer').isVisible(),false);
  await mobile.keyboard.up('ArrowRight');
  assert.equal(await f.locator('[data-si-preview]').count(),0);
  assert.equal(await f.locator('footer').isVisible(),true);
  await f.locator('#si-size').fill('68');await f.locator('#si-gap').fill('30');
  await f.locator('.si-open-dock').click();await f.locator('#si-dock-size').fill('66');
  await close(mobile,f);
  await mobile.reload();await wait(mobile,['B','A']);
  const sizes=pg=>pg.evaluate(()=>['--si-icon','--si-gap'].map(n=>document.documentElement.style.getPropertyValue(n)));
  assert.deepEqual(await sizes(mobile),['68px','30px']);
  await mobile.setViewportSize({width:1220,height:900});
  await mobile.waitForFunction(()=>document.documentElement.style.getPropertyValue('--si-icon')==='60px');
  assert.deepEqual(await sizes(mobile),['60px','44px']);
  await mobile.setViewportSize({width:390,height:840});
  await mobile.waitForFunction(()=>document.documentElement.style.getPropertyValue('--si-icon')==='68px');
  assert.equal(writes.length,1);
  f=await open(mobile);await f.locator('.si-open-dock').click();
  assert.equal(await f.locator('#si-dock-size').inputValue(),'66');
  await f.locator('[data-id=C] [data-action=plus]').click();
  await close(mobile,f);
  await mobile.waitForFunction(()=>!!window.pre&&!localStorage.getItem('sunny-ugos-icons-v1:user-101:dock-pending'));
  await pc.bringToFront();await wake(pc);await wait(pc,['B','A','C']);
  assert.deepEqual(await sizes(pc),['84px','66px']);
  await pc.evaluate(()=>{window.uid=202});await wake(pc);
  await pc.locator('#si-dock').waitFor({state:'detached'});
  assert.equal(writes.length,2);
  await pc.evaluate(()=>{window.uid=101});await wake(pc);await wait(pc,['B','A','C']);
  // Change server order while the user has a different draft open.
  const path101=accountPath(101);
  const concurrent=async(next)=>{
    const dialog=await open(pc);await dialog.locator('.si-open-dock').click();
    await dialog.locator('[data-id=D] [data-action=plus]').click();
    saved.set(path101,JSON.stringify({...JSON.parse(saved.get(path101)),...next}));
    await close(pc,dialog);
    await pc.waitForFunction(()=>!localStorage.getItem('sunny-ugos-icons-v1:user-101:dock-pending'));
  };
  await concurrent({pins:['A','C']});
  await wait(pc,['A','C']);
  assert.equal(writes.length,2);
  assert.deepEqual(await pc.evaluate(()=>JSON.parse(localStorage.getItem('sunny-ugos-icons-v1:user-101:dock-pending:conflict')).pins),['B','A','C','D']);
  await concurrent({theme:'nas-macos'});
  await wait(pc,['A','C','D']);
  assert.equal(writes.length,3);
  assert.equal(JSON.parse(saved.get(path101)).theme,'nas-macos');
  saved.set(accountPath(303),'{"unrelated":true}');
  const bad=await device(false,303,{dock:{pins:['A']}});await wait(bad,['A']);
  const panel3=await open(bad);await panel3.locator('.si-open-dock').click();
  await panel3.getByText('仅本机',{exact:true}).waitFor();
  assert.equal(writes.length,3);
  // First run on a narrow computer. A fresh phone must not create an empty file.
  const fresh=await device(true,404);
  const panel4=await open(fresh);
  await panel4.locator('.si-open-dock').click();
  await panel4.getByText('请刷新原电脑桌面',{exact:true}).waitFor();
  assert.equal(writes.length,3);
  const narrow=await device(true,404,{dock:{enabled:true,pins:['D','A']}});
  await narrow.waitForFunction(()=>!!window.pre);
  await fresh.bringToFront();
  await panel4.locator('.si-retry').click();
  await wait(fresh,['D','A']);
  await panel4.getByText('已同步',{exact:true}).waitFor();
  assert.equal(writes.length,4);
  // Theme-only records must merge the original Dock even on a small screen.
  const file5=accountPath(505);
  saved.set(file5,JSON.stringify({format:'sunny-dock/1',enabled:true,pins:[],theme:'nas-macos',github:false}));
  const earlier=await device(true,505,{dock:{enabled:true,pins:['C','B']}});
  await earlier.waitForFunction(()=>!!window.pre);
  const after=await device(true,505);
  await wait(after,['C','B']);
  assert.equal(JSON.parse(saved.get(file5)).theme,'nas-macos');
  const p5=await open(after);await p5.locator('.si-open-dock').click();
  for(const id of ['C','B'])await p5.locator('[data-id='+id+'] [data-action=minus]').click();
  await close(after,p5);
  await after.waitForFunction(()=>!!window.pre&&!localStorage.getItem('sunny-ugos-icons-v1:user-505:dock-pending'));
  assert.equal(JSON.parse(saved.get(file5)).cleared,true);
  const stale=await device(false,505,{dock:{enabled:true,pins:['B']}});
  await stale.waitForFunction(()=>!!JSON.parse(localStorage.getItem('sunny-ugos-icons-v1:user-505'))?.dockCleared);
  assert.deepEqual(await order(stale),[]);
  assert.equal(writes.length,6);
  console.log('PASS narrow migration, blank phone, manual sync, theme-first merge, intentional clear');

});
