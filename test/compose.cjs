// Anonymous, local stand-ins exercise only the host layout and input lifetime.
// A textarea stands in for the code editor. No container service is contacted.
'use strict';
const assert=require('node:assert/strict');
const {run,profile}=require('./fixture.cjs');

const editor='<div class="editor-wrap"><textarea id="editor" aria-label="Compose" style="height:520px"></textarea></div>';
const project=`<article class="router-view project-detail">
  <div class="header"><div class="left">
    <button class="d-back-link">Back</button>
    <div class="text-wrap"><div class="name-wrap1">Example</div>
      <div class="info-wrap"><div class="path-wrap"><span class="info-text">projects/${'example'.repeat(8)}</span></div></div>
    </div>
  </div><div class="right"><button class="btn">More</button></div></div>
  <div class="content-wrap">
    <div class="p-detail-tabs-shell"><div class="arco-tabs-nav-tab-list">
      <button class="arco-tabs-tab">资源监控</button><button class="arco-tabs-tab">Compose配置</button>
    </div></div>
    <div class="detail-tab-root--layer-off"></div>
    <div class="editor-detail-wrap"><div class="editor-detail-content">
      <div class="editor-detail"><div class="form-box">${editor}</div></div>
      <div class="editor-detail-footer"><button class="arco-btn">Cancel</button><button class="arco-btn">Save</button></div>
    </div></div>
  </div>
</article>`;
const create=`<article class="router-view create-project">
  <div class="create-project-title"><button class="p-ib">Back</button></div>
  <div class="create-project-content"><div class="form-box">
    <input class="project-name" aria-label="Project">
    <input class="nas-directory-box" aria-label="Directory">
    <div class="naproject-contentme-content">
      <div class="editor-top-tool"><button class="yaml-example">Example</button><button class="import-trigger-btn">Import</button></div>
      ${editor}
    </div>
  </div></div>
  <div class="create-project-footer"><button class="btn-dep-mr">Create</button></div>
</article>`;

const shell=`<!doctype html><meta charset="utf-8">
<style>
  *{box-sizing:border-box}body{margin:0;font:14px system-ui}
  .docker_app>.header{height:40px}.page-content{display:flex}
  .project-detail{display:flex;flex-direction:column;height:calc(100vh - 44px)}
  .project-detail>.header{display:flex}.path-wrap{width:620px;white-space:nowrap}
  .content-wrap{flex:1;overflow:hidden}.detail-tab-root--layer-off{width:900px;height:500px}
  .editor-detail-content,.form-box{height:100%}.editor-detail{width:620px}
  textarea{width:100%;resize:none}.editor-detail-footer,.create-project-footer,.editor-top-tool{display:flex}
  .create-project .form-box{height:auto}.create-project .form-box>*{min-width:620px;width:100%}
</style>
<body id="docker"><div id="app"><div class="docker_app">
  <div class="header">Docker</div><div class="arco-spin"><div class="page-content">
    <aside class="menu-box"><button class="arco-menu-item">Projects</button></aside>
    <main class="right-content-box">${project}</main>
  </div></div>
</div></div>
<script>document.onclick=e=>{if(e.target.closest('button'))document.body.dataset.last=e.target.closest('button').textContent}</script>`;

run(async browser=>{
  const page=await profile(browser,{mobile:true,saved:new Map()});
  await page.route('**/mock-project/',r=>r.fulfill({contentType:'text/html',body:shell}));
  await page.evaluate(()=>document.body.insertAdjacentHTML('beforeend',
    '<section class="cloud-window-main" data-name="docker" style="z-index:30">'+
    '<div class="header"></div><div class="container"><iframe src="/mock-project/"></iframe></div></section>'));
  const app=page.frameLocator('iframe'),input=app.locator('#editor');
  const draft='services:\n  demo:\n    ports: ["8080:80"]';
  async function resize(width,height){
    await page.setViewportSize({width,height});
    await page.waitForFunction(h=>document.documentElement.style.getPropertyValue('--si-view-h')===h+'px',height);
    assert(await app.locator('html, .router-view, .content-wrap, .create-project-content')
      .evaluateAll(nodes=>nodes.every(n=>n.scrollWidth<=n.clientWidth+1)),'horizontal overflow');
  }
  async function action(name){
    const button=app.getByRole('button',{name,exact:true});
    await button.scrollIntoViewIfNeeded();
    const rect=await button.boundingBox();
    const {width,height}=page.viewportSize();
    assert(rect.height>=40 && rect.x>=44 && rect.x+rect.width<=width+1 && rect.y>=0 && rect.y+rect.height<=height+1,name);
    await button.click();
    assert.equal(await app.locator('body').getAttribute('data-last'),name);
  }
  await app.locator('nav.si-rail').waitFor();
  await resize(320,568);
  assert.equal(await app.locator('[data-si-tab] svg path').count(),2);
  await app.getByRole('button',{name:'Compose配置'}).click();
  assert.equal(await app.locator('.detail-tab-root--layer-off').isVisible(),false);
  assert((await input.boundingBox()).height>=120);
  await input.fill(draft);
  await resize(320,360);
  assert.equal(await app.locator('.info-wrap').isVisible(),false);
  assert((await input.boundingBox()).height>=72);
  await input.press('End');
  await page.keyboard.insertText(' # edit');
  await action('Save');
  await resize(568,320);
  await action('Cancel');
  const toggle=page.locator('.si-window-view');
  await toggle.click();
  await app.locator('html[data-si-docker]').waitFor({state:'detached'});
  assert.equal(await app.locator('[data-si-tab]').count(),0);
  await toggle.click();
  await app.locator('nav.si-rail').waitFor();
  await resize(390,844);
  assert.equal(await input.inputValue(),draft+' # edit');
  assert(await app.locator('.info-wrap').isVisible());
  await app.locator('main').evaluate((el,html)=>{el.innerHTML=html;},create);
  await resize(320,360);
  await app.getByLabel('Project',{exact:true}).fill('demo');
  await app.getByLabel('Directory').fill('sample');
  await input.fill(draft);
  assert(await app.locator('.create-project-content').evaluate(el=>el.scrollHeight>el.clientHeight));
  await action('Create');
  await resize(390,844);
  assert.equal(await input.inputValue(),draft);
  assert.equal(await app.getByLabel('Project',{exact:true}).inputValue(),'demo');
});
