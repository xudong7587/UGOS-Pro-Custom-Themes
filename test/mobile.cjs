// The two close actions must not overlap, and the scroll viewport must
// continue behind the glass. Use stand-in controls with desktop minimums.
'use strict';
const assert=require('node:assert/strict');
const {run,profile,samples}=require('./fixture.cjs');

run(async browser=>{
  const ids=[...samples,...Array.from({length:60},(_,i)=>'example.app.'+i)];
  const pg=await profile(browser,{mobile:true,ids,saved:new Map(),seed:{dock:{enabled:true,pins:samples}}});
  await pg.locator('#si-dock').waitFor();
  await pg.addStyleTag({content:`
    *{box-sizing:border-box}body{margin:0}.task-bar{height:50px;display:flex;justify-content:space-between}
    .nav-operate{display:flex;flex-direction:row-reverse}.nav-center{width:80px}
    .cloud-window-main{position:absolute;z-index:10}.header{height:40px;text-align:right}
    .container{height:calc(100% - 40px)}iframe{width:100%;height:100%;border:0}
    .apply-list{display:grid;height:100%}.click-region{display:block}
  `});
  await pg.evaluate(()=>{
    document.querySelector('.system-desktop').insertAdjacentHTML('afterbegin',
      '<header class="task-bar"><div class="nav-center"></div><div class="nav-operate"><div class="tray-item-wrap">••</div></div></header>');
    document.body.insertAdjacentHTML('beforeend',
      '<section class="cloud-window-main" data-name="personalization"><div class="header"><button>×</button></div><div class="container"><iframe style="min-width:800px;min-height:500px" src="/personalization/"></iframe></div></section>');
  });
  const toggle=pg.locator('.si-tools-toggle');
  await toggle.waitFor();
  for(const [width,height] of [[320,568],[390,844],[568,320]]){
    await pg.setViewportSize({width,height});
    // The visual viewport resize event can arrive after setViewportSize resolves.
    await pg.waitForFunction(h=>document.documentElement.style.getPropertyValue('--si-view-h')===h+'px',height);
    for(let i=0;i<2;i++){
      const [left,right,t,close,frame]=await Promise.all(['.nav-center','.nav-operate','.si-tools-toggle','.header button','iframe'].map(s=>pg.locator(s).boundingBox()));
      for(const b of [right,t]){
        assert.equal(b.y,left.y);
        assert.equal(b.height,left.height);
      }
      assert(close.y>=t.y+t.height+4);
      assert(frame.x>=0 && frame.x+frame.width<=width+1 && frame.y+frame.height<=height+1);
      await toggle.click();
      assert.equal(await toggle.getAttribute('aria-expanded'),String(!i));
    }
    const grid=pg.locator('.apply-list'),dock=pg.locator('#si-dock');
    const area=await grid.boundingBox(),bar=await dock.boundingBox();
    assert(area.y+area.height>=bar.y+bar.height-1);
    await grid.evaluate(el=>{el.scrollTop=el.scrollHeight});
    const last=await grid.locator('.list-item').last().boundingBox();
    assert(last.y+last.height<=bar.y+1);
    assert.deepEqual(await dock.boundingBox(),bar);
  }
});
