// Same account and browser, two viewport classes. Only the fixture supplies pins.
'use strict';
const assert = require('node:assert/strict');
const {run,profile,open,accountPath,samples} = require('./fixture.cjs');

const fields=['opacity','frost','highlight','shadow','refraction','radius'];
const clear=[0,0,17,59,66,100];
const custom=[31,52,41,26,72,44];
const slider=(f,name)=>f.locator('#si-glass-'+name);
const values=f=>Promise.all(fields.map(async name=>Number(await slider(f,name).inputValue())));
const preset=(f,name)=>f.locator('button[data-glass-preset="'+name+'"]').click();

async function dockPage(pg){
  await pg.locator('#si-dock [data-spt-surface]').waitFor();
  const f=await open(pg);
  await f.locator('.si-open-dock').click();
  await f.locator('.si-dock-sample [data-spt-surface]').waitFor();
  return f;
}

async function glassPage(pg){
  const f=await dockPage(pg);
  await f.locator('.si-open-glass').click();
  await f.locator('.si-glass').waitFor();
  return f;
}

const layoutFields=['size','spacing','padding'];
const dockInput=(f,key)=>f.locator('#si-dock-'+key);
const layoutValues=f=>Promise.all(layoutFields.map(async k=>Number(await dockInput(f,k).inputValue())));
async function adjust(f,values){
  for(const [i,k] of layoutFields.entries())await dockInput(f,k).fill(String(values[i]));
  assert.deepEqual(await layoutValues(f),values);
}

// Compare actual image edges with the painted layer (not just the slider
// outputs). Zero spacing must not make the artwork smaller than its slot.
async function geometry(pg,[size,gap,pad],percent=100) {
  const box=await pg.locator('#si-dock').evaluate(host=>{
    const root=host.shadowRoot;
    const glass=root.querySelector('[data-spt-surface]');
    const frame=glass.getBoundingClientRect();
    const icons=[...root.querySelectorAll('#icons button img')].map(el=>el.getBoundingClientRect());
    const [first,next]=icons;
    return {count:icons.length,size:first.width,height:first.height,gap:next.left-first.right,
      padding:[first.left-frame.left,frame.right-icons.at(-1).right,first.top-frame.top,frame.bottom-first.bottom],
      radius:parseFloat(getComputedStyle(glass).borderTopLeftRadius)};
  });
  assert.equal(box.count,samples.length);
  assert.deepEqual([box.size,box.height,box.gap],[size,size,gap]);
  for(const inset of box.padding)assert.ok(Math.abs(inset-pad)<0.1,JSON.stringify(box));
  const expected=8+(size*.27+pad-8)*percent/100;
  assert.ok(Math.abs(box.radius-expected)<0.1,JSON.stringify({expected,box}));
}

async function dismiss(pg,f,save){
  await f.locator(save?'footer .arco-btn-primary':'footer .arco-btn:first-child').click();
  await pg.locator('.cloud-window-main').evaluate(el=>el.remove());
}

// Resize and drawing can finish on separate frames. Check the painted layer,
// not just the output text, without depending on the preference storage keys.
async function painted(pg,highlight,preview=false){
  await pg.waitForFunction(({highlight,preview})=>{
    const matches=el=>el?.hasAttribute('data-dock-glass') &&
      Number(el.style.getPropertyValue('--shine'))===highlight/100;
    const dock=document.querySelector('#si-dock')?.shadowRoot;
    if(!matches(dock?.querySelector('[data-spt-surface]')))return false;
    if(!preview)return true;
    const panel=document.querySelector('iframe')?.contentDocument;
    return matches(panel?.querySelector('.si-glass-preview [data-spt-surface]'));
  },{highlight,preview});
}

run(async browser=>{
  const record=JSON.stringify({format:'sunny-dock/1',enabled:true,pins:samples,theme:'',github:false});
  const saved=new Map([[accountPath(101),record]]),writes=[];
  const pg=await profile(browser,{mobile:true,saved,writes});
  const phone=[62,8,19], desktop=[160,32,32];
  let f=await dockPage(pg);
  assert.deepEqual(await layoutValues(f),[56,6,13]);
  await painted(pg,clear[2],true);
  await geometry(pg,[56,6,13]);
  await adjust(f,[44,0,0]);
  await geometry(pg,[44,0,0]);
  await dockInput(f,'padding').focus();
  await pg.keyboard.down('ArrowRight');
  assert.equal(await f.locator('[data-si-preview="control"]').count(),1);
  await geometry(pg,[44,0,1]);
  await pg.keyboard.up('ArrowRight');
  await dismiss(pg,f,false);
  await geometry(pg,[56,6,13]);

  f=await dockPage(pg);
  await adjust(f,phone);
  await geometry(pg,phone);
  await dismiss(pg,f,true);
  await pg.reload();
  f=await glassPage(pg);
  await geometry(pg,phone);
  assert.deepEqual(await values(f),clear);
  await painted(pg,clear[2],true);
  for(const name of fields){
    const range=slider(f,name);
    assert.equal(await range.getAttribute('min'),'0');
    assert.equal(await range.getAttribute('max'),'100');
  }
  await slider(f,'highlight').focus();
  await pg.keyboard.down('ArrowRight');
  assert.equal(await f.locator('[data-si-preview="control"]').count(),1);
  assert.equal(await f.locator('footer').isVisible(),false);
  await painted(pg,clear[2]+1);
  await pg.keyboard.up('ArrowRight');
  assert.equal(await f.locator('[data-si-preview]').count(),0);
  assert.equal(await f.locator('footer').isVisible(),true);
  await preset(f,'soft');
  const soft=await values(f);
  await preset(f,'frosted');
  assert.notDeepEqual(await values(f),soft);
  await preset(f,'clear');
  assert.deepEqual(await values(f),clear);
  await slider(f,'highlight').fill('76');
  await painted(pg,76,true);
  await dismiss(pg,f,false);
  await painted(pg,clear[2]);

  f=await glassPage(pg);
  assert.deepEqual(await values(f),clear);
  for(const [i,name] of fields.entries())await slider(f,name).fill(String(custom[i]));
  await painted(pg,custom[2],true);
  await f.locator('.si-glass-back').click();
  await f.locator('.si-open-glass').click();
  assert.deepEqual(await values(f),custom);
  await dismiss(pg,f,true);
  await pg.reload();
  await painted(pg,custom[2]);
  await geometry(pg,phone,custom[5]);
  await pg.setViewportSize({width:1320,height:840});
  await painted(pg,clear[2]);
  f=await dockPage(pg);
  assert.deepEqual(await layoutValues(f),[80,6,13]);
  await geometry(pg,[80,6,13]);
  await adjust(f,desktop);
  await geometry(pg,desktop);
  await f.locator('.si-open-glass').click();
  assert.deepEqual(await values(f),clear);
  await slider(f,'highlight').fill('63');
  await dismiss(pg,f,true);
  await painted(pg,63);
  await pg.setViewportSize({width:390,height:840});
  await painted(pg,custom[2]);
  f=await glassPage(pg);
  assert.deepEqual(await layoutValues(f),phone);
  await geometry(pg,phone,custom[5]);
  assert.deepEqual(await values(f),custom);
  await dismiss(pg,f,false);
  await pg.setViewportSize({width:1320,height:840});
  await pg.reload();
  await painted(pg,63);
  await geometry(pg,desktop);
  assert.deepEqual(writes,[]);
  assert.equal(saved.get(accountPath(101)),record);
});
