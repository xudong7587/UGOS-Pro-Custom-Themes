// Plain, same-origin stand-ins for permitted file locations and secondary tabs.
// Only the packaged desktop script supplies the phone controls.
'use strict';
const assert=require('node:assert/strict');
const {run,profile}=require('./fixture.cjs');

const files=`<!doctype html><meta charset="utf-8">
<style>body{margin:0}.file-manage-page{display:flex;position:relative;min-height:240px}
.arco-tabs-nav-tab-list{display:flex}</style>
<div id="app" class="file-manage-app">
  <div class="container file-manage-page">
    <aside class="left"><div class="left-menu-area"><div class="collapsed-tree-rail">
      <button class="collapsed-tree-icon active" value="personal"><i class="icon-pfm-user"></i></button>
      <button class="collapsed-tree-icon" value="shared"><i class="icon-pfm-group"></i></button>
      <button class="collapsed-tree-icon" value="stars"><i class="icon-pfm-collect"></i></button>
    </div></div></aside>
    <main class="right">
      <div class="arco-tabs-nav-tab-list">
        <button class="arco-tabs-tab"><span class="arco-tabs-tab-title">全部</span></button>
        <button class="arco-tabs-tab" title="Original"><span class="arco-tabs-tab-title">最近</span></button>
      </div>
      <output>personal</output><input aria-label="Draft">
    </main>
  </div>
</div>
<script>
  for (const root of document.querySelectorAll('.collapsed-tree-icon')) {
    root.onclick=()=>{
      document.querySelector('.collapsed-tree-icon.active').classList.remove('active');
      root.classList.add('active');
      document.querySelector('output').value=root.value;
    };
  }
  document.querySelector('[title="Original"]').onclick=()=>document.querySelector('output').value='recent';
</script>`;

run(async browser=>{
  const page=await profile(browser,{mobile:true,saved:new Map()});
  await page.setViewportSize({width:320,height:568});
  await page.route('**/mock-files/',r=>r.fulfill({contentType:'text/html',body:files}));
  await page.evaluate(()=>document.body.insertAdjacentHTML('beforeend',
    '<section class="cloud-window-main" data-name="filemgr" style="z-index:30">'+
    '<div class="header"></div><div class="container"><iframe src="/mock-files/"></iframe></div></section>'));
  const app=page.frameLocator('iframe'),rail=app.locator('nav.si-rail');
  const selected=label=>rail.locator('button[aria-current="page"][aria-label="'+label+'"]').waitFor();
  await selected('个人文件夹');
  assert.equal(await rail.locator('button svg').count(),3);
  const shared=rail.getByRole('button',{name:'共享文件夹'});
  await shared.dispatchEvent('pointerdown',{pointerType:'touch',isPrimary:true});
  await app.getByText('共享文件夹',{exact:true}).waitFor();
  await shared.dispatchEvent('pointerup',{pointerType:'touch',isPrimary:true});
  await shared.dispatchEvent('click');
  assert.equal(await app.locator('output').textContent(),'personal');
  for (const [label,value] of [['共享文件夹','shared'],['收藏','stars'],['个人文件夹','personal']]){
    await rail.getByRole('button',{name:label,exact:true}).click();
    await selected(label);
    assert.equal(await app.locator('output').textContent(),value);
    assert.equal(await app.locator('.left-menu-area').isVisible(),false);
  }
  const recent=app.getByRole('button',{name:'最近'});
  await recent.locator('svg').waitFor();
  await recent.click();
  assert.equal(await app.locator('output').textContent(),'recent');
  const bar=await rail.boundingBox(),content=await app.locator('main').boundingBox();
  assert.equal(bar.width,44);
  assert(content.x>=bar.x+bar.width && content.x+content.width<=321);
  assert(await app.locator('html').evaluate(el=>el.scrollWidth<=el.clientWidth));
  await app.locator('input').fill('Draft');
  const toggle=page.locator('.si-window-view');
  await toggle.click();
  await rail.waitFor({state:'detached'});
  assert.equal(await app.locator('[data-si-tab],.si-glyph,[data-si-rail-host]').count(),0);
  assert.equal(await app.locator('.arco-tabs-tab').last().getAttribute('title'),'Original');
  await toggle.click();
  await selected('个人文件夹');
  assert.equal(await rail.count(),1);
  assert.equal(await app.locator('input').inputValue(),'Draft');
});
