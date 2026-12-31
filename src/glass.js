import {paintSurface,clearSurface} from 'free-layout/surfaces.js';
import {dockEdgeCSS} from 'free-layout/dock-tools.js';

const labels={opacity:'不透明度',frost:'磨砂度',highlight:'高光',shadow:'阴影',refraction:'边缘折射',radius:'底栏圆角'};
const fields=Object.keys(labels);
const presets={
  clear:{label:'清透',opacity:0,frost:0,highlight:17,shadow:59,refraction:66,radius:100},
  soft:{label:'轻盈',opacity:11,frost:15,highlight:34,shadow:31,refraction:66,radius:100},
  frosted:{label:'柔雾',opacity:26,frost:55,highlight:40,shadow:38,refraction:48,radius:88}
};
export function glassPreferences(input) {
  return Object.fromEntries(fields.map(k=>[k,Number.isInteger(input?.[k])?
    Math.max(0,Math.min(100,input[k])):presets.clear[k]]));
}

// Keep the foreground icons opaque. Only the single layer behind them
// receives the tint, rim and displacement map, in both preview and live Dock.
export function paintGlass(el,glass,dark,concentric,scale=1) {
  // The default follows the corners of the outer icons as sizes change.
  // A smaller custom percentage keeps the original 8px lower limit.
  const radius=(8+(concentric-8)*glass.radius/100)*scale;
  el.style.setProperty('--si-glass-radius',radius+'px');
  paintSurface(el,{...glass,radius,dark,dock:true,palette:'catppuccin'});
}

export function glassEditor(ui,picker,dock,get,change,artwork,backIcon) {
  const doc=ui.ownerDocument;
  const entry=picker.querySelector('.si-open-glass');
  const page=doc.createElement('section');
  page.hidden=true;
  page.className='si-picker si-glass';
  page.setAttribute('aria-label','Dock 玻璃效果');
  page.innerHTML=`
    <style>${dockEdgeCSS('.si-glass-preview','.si-glass-preview[data-night]')}</style>
    <div class="si-toolbar">
      <button type="button" class="si-glass-back">${backIcon}返回</button>
      <strong>玻璃效果</strong>
      <button type="button" class="si-glass-reset">恢复默认</button>
    </div>
    <div class="si-glass-body">
      <div class="si-glass-look">
        <div class="si-glass-scene" aria-hidden="true">
          <div class="si-glass-preview"><div class="si-glass-icons"></div></div>
        </div>
        <div class="si-glass-presets" role="group" aria-label="玻璃预设">
          ${Object.entries(presets).map(([id,p])=>`<button type="button" data-glass-preset="${id}">${p.label}</button>`).join('')}
        </div>
      </div>
      <div class="si-glass-controls">
        ${fields.map(k=>`<div><label for="si-glass-${k}">${labels[k]}<output aria-hidden="true" for="si-glass-${k}"></output></label>
          <input type="range" data-glass="${k}" id="si-glass-${k}" min="0" max="100" step="1"></div>`).join('')}
      </div>
    </div>
    <div class="si-glass-note" role="status"></div>`;
  ui.append(page);
  const back=page.querySelector('.si-glass-back');
  const sample=picker.querySelector('.si-dock-sample');
  const scene=page.querySelector('.si-glass-scene');
  const look=page.querySelector('.si-glass-look');
  const preview=page.querySelector('.si-glass-preview');
  const icons=page.querySelector('.si-glass-icons');
  const notice=page.querySelector('.si-glass-note');
  const inputs=Array.from(page.querySelectorAll('input'));
  const buttons=Array.from(page.querySelectorAll('[data-glass-preset]'));
  const night=matchMedia('(prefers-color-scheme: dark)');
  const reduced=matchMedia('(forced-colors: active), (prefers-reduced-transparency: reduce)');
  let scroll=0,signature='';
  // Use a constant scale at each viewport size so changing padding or
  // spacing cannot make the preview icons shrink, even at maximum values.
  function drawSample(){
    if(!scene.clientWidth || !scene.clientHeight)return;
    const {size,spacing,padding,glass}=get();
    const count=Math.max(1,icons.childElementCount);
    const scale=Math.min(1,(scene.clientWidth-16)/(count*160+(count-1)*32+64),
      (scene.clientHeight-12)/(160+64));
    if(scale<=0)return;
    preview.style.padding=padding*scale+'px';
    preview.style.setProperty('--si-sample-size',size*scale+'px');
    icons.style.gap=spacing*scale+'px';
    const inside=size*dock.iconRadius()/100;
    preview.style.setProperty('--si-sample-corner',inside*scale+'px');
    preview.toggleAttribute('data-night',night.matches);
    paintGlass(preview,glass,night.matches,inside+padding,scale);
  }
  const resize=new ResizeObserver(drawSample);
  resize.observe(scene);
  function render(){
    const state=get(),glass=state.glass;
    const active=Object.keys(presets).find(id=>fields.every(k=>presets[id][k]===glass[k]));
    entry.querySelector('span').textContent=presets[active]?.label||'自定义';
    if(page.hidden && picker.hidden){clearSurface(preview);return;}
    const parent=page.hidden?sample:look;
    if(scene.parentElement!==parent)parent.prepend(scene);
    const apps=dock.apps();
    const samples=[...new Set([...state.pins,...apps.keys()])].map(id=>apps.get(id)).filter(Boolean).slice(0,page.hidden?3:4);
    const next=JSON.stringify(samples.map(app=>[app.id,app.src,app.name]));
    if(next!==signature){
      signature=next;
      icons.replaceChildren(...samples.map(app=>artwork(doc,app)));
    }
    drawSample();
    if(page.hidden)return;
    for(const button of buttons)button.setAttribute('aria-pressed',String(button.dataset.glassPreset===active));
    for(const input of inputs){
      const n=glass[input.dataset.glass];
      if(input.valueAsNumber!==n)input.value=n;
      input.style.setProperty('--si-percent',n+'%');
      const label=input.dataset.glass==='radius' && n===100?'同心':n+'%';
      input.setAttribute('aria-valuetext',label);
      input.parentNode.querySelector('output').value=label;
    }
    notice.textContent=reduced.matches?'系统已限制透明效果':!state.enabled || !state.pins.some(id=>apps.has(id))?
      '示例预览 · 开启 Dock 并添加应用后生效':ui.hasAttribute('data-phone')?'仅用于手机':'仅用于电脑';
  }
  function choose(id){change({glass:glassPreferences(presets[id])});}
  for(const button of buttons)button.onclick=()=>choose(button.dataset.glassPreset);
  page.querySelector('.si-glass-reset').onclick=()=>choose('clear');
  for(const input of inputs)input.oninput=()=>change({glass:{...get().glass,[input.dataset.glass]:input.valueAsNumber}});
  entry.onclick=()=>{
    scroll=ui.parentElement.scrollTop;
    picker.hidden=true;
    ui.dataset.editing='glass';
    page.hidden=false;
    ui.parentElement.scrollTop=0;
    page.querySelector('.si-glass-body').scrollTop=0;
    render();
    back.focus({preventScroll:true});
  };
  function leave(){
    page.hidden=true;
    ui.dataset.editing='dock';
    picker.hidden=false;
    render();
    ui.parentElement.scrollTop=scroll;
    entry.focus({preventScroll:true});
  }
  back.onclick=leave;
  page.addEventListener('keydown',e=>{
    if(e.key==='Escape' && !e.defaultPrevented){e.stopPropagation();e.preventDefault();leave();}
  });
  for(const mq of [night,reduced])mq.addEventListener('change',render);
  return {
    render,
    notice(text){if(!page.hidden)notice.textContent=text;},
    dispose(){
      resize.disconnect();
      for(const mq of [night,reduced])mq.removeEventListener('change',render);
      clearSurface(preview);
    }
  };
}
