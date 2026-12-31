import {dockOrder,dockInsert} from 'free-layout/dock.js';
import {glassEditor} from './glass.js';
import {artwork} from './bottom-bar.js';

const paths = {
  plus:'M10 4v12M4 10h12', minus:'M4 10h12', up:'m5 12 5-5 5 5',
  down:'m5 8 5 5 5-5', back:'m12 4-6 6 6 6'
};
const icon = name => `<svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`;

export function dockPicker(ui, dock, get, update) {
  const doc = ui.ownerDocument;
  const entry = ui.querySelector('.si-open-dock');
  const picker = doc.createElement('section');
  picker.className = 'si-picker';
  picker.hidden = true;
  picker.innerHTML = `
    <div class="si-toolbar">
      <button class="si-back" type="button">${icon('back')}返回</button>
      <strong>底部 Dock</strong><span class="si-sync-group"><span class="si-sync" role="status"></span><button type="button" class="si-retry">立即同步</button></span>
      <label class="si-toggle">显示 Dock<input type="checkbox" role="switch" name="dock-enabled"></label>
    </div>
    <div class="si-dock-design">
      <div class="si-dock-sample"></div>
      <div class="si-options" role="group" aria-label="Dock 布局">
        ${[['size','图标大小',44,160],['spacing','图标间距',0,32],['padding','内边距',0,32]].map(([key,label,min,max])=>`
          <div><label for="si-dock-${key}">${label}</label>
            <input id="si-dock-${key}" name="dock-${key}" type="range" min="${min}" max="${max}">
            <output for="si-dock-${key}" aria-hidden="true"></output></div>`).join('')}
      </div>
      <button type="button" class="si-open-glass">
        <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M10 2C8 5 4 9 4 12a6 6 0 0 0 12 0c0-3-4-7-6-10Z"/><path d="M7 12a3 3 0 0 0 3 3" stroke-linecap="round"/></svg>
        玻璃效果<span></span><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="m6 3 5 5-5 5"/></svg>
      </button>
      <label class="si-toggle">悬停放大<input type="checkbox" role="switch" name="dock-zoom"></label>
    </div>
    <div class="si-library">
      <div class="si-column">
        <div class="si-list-title"><strong>桌面应用</strong>
          <input type="search" placeholder="搜索应用" aria-label="搜索桌面应用" autocomplete="off"></div>
        <div class="si-list si-available" role="list" aria-label="桌面应用"></div>
      </div>
      <div class="si-column">
        <div class="si-list-title"><strong class="si-fixed-title"></strong>
          <span class="si-feedback" role="status"></span></div>
        <div class="si-list si-fixed" role="list" aria-label="Dock 顺序"></div>
      </div>
    </div>`;
  ui.append(picker);
  const back = picker.querySelector('.si-back');
  const query = picker.querySelector('[type=search]');
  const available = picker.querySelector('.si-available');
  const pinned = picker.querySelector('.si-fixed');
  const message = picker.querySelector('.si-feedback');
  const controls = [...picker.querySelectorAll('input[name]')];
  const glass=glassEditor(ui,picker,dock,get,change,artwork,icon('back'));
  let key;

  function action(kind,title,handler,disabled=false) {
    const btn = doc.createElement('button');
    btn.type = 'button';
    btn.title = title;
    btn.setAttribute('aria-label',title);
    btn.dataset.action = kind;
    btn.disabled = disabled;
    btn.innerHTML = icon(kind);
    btn.onclick = handler;
    return btn;
  }
  function row(app) {
    const item = doc.createElement('div');
    item.className = 'si-app';
    item.setAttribute('role','listitem');
    item.dataset.id = app.id;
    const name = doc.createElement('span');
    name.className = 'si-name';
    name.textContent = name.title = app.name;
    item.append(artwork(doc,app),name);
    return item;
  }
  function list(el,rows,empty) {
    const pos = el.scrollTop;
    el.replaceChildren(...rows);
    if (!rows.length) {
      const hint = doc.createElement('span');
      hint.className = 'si-empty';
      hint.textContent = empty;
      el.append(hint);
    }
    el.scrollTop = pos;
  }
  function notice(text,error=false) {
    glass.notice(text);
    message.textContent=text;
    message.toggleAttribute('data-error',error);
  }
  function change(patch) {
    notice('');
    update({...get(),...patch});
  }
  function render() {
    const state = get();
    const apps = dock.apps();
    const fixed = state.pins.map(id=>apps.get(id)).filter(Boolean);
    entry.querySelector('.si-count').textContent = !state.enabled?'已关闭':fixed.length?'已固定 '+fixed.length+' 个':'选择常用应用';
    glass.render();
    if (picker.hidden) return;
    for (const input of controls) {
      const value = state[input.name.slice(5)];
      if (input.type==='checkbox') input.checked=value;
      else {
        input.value=value;
        input.style.setProperty('--si-percent',100*(value-input.min)/(input.max-input.min)+'%');
        input.parentElement.querySelector('output').value=value+' px';
        input.setAttribute('aria-valuetext',value+' 像素');
      }
    }
    const filter = query.value.trim().toLowerCase();
    const signature = JSON.stringify([filter,state.pins,[...apps.values()].map(a=>[a.id,a.name,a.src])]);
    if (key === signature) return;
    key = signature;
    const selected = new Set(state.pins);
    const rest = [...apps.values()].filter(a=>!selected.has(a.id) && a.name.toLowerCase().includes(filter));
    picker.querySelector('.si-fixed-title').textContent='已固定 · '+fixed.length;
    list(available,rest.map(app=>{
      const item = row(app);
      const add = action('plus','固定到 Dock：'+app.name,()=>{
        const i = rest.indexOf(app);
        change({pins:dockInsert(get().pins,app.id,null),enabled:true});
        if (!message.textContent) notice('已添加 '+app.name);
        pinned.scrollTop = pinned.scrollHeight;
        (available.children[Math.min(i,rest.length-2)]?.querySelector('button')||query).focus({preventScroll:true});
      });
      item.append(add);
      item.onclick = e=>{if(!e.target.closest('button')) add.click();};
      return item;
    }),filter?'没有匹配的应用':apps.size?'所有应用已固定':'暂无可选的桌面应用');
    list(pinned,fixed.map((app,i)=>{
      const item = row(app);
      function move(step) {
        change({pins:dockOrder(get().pins,app.id,fixed[i+step].id)});
        const buttons = pinned.children[i+step]?.querySelectorAll('button');
        const next = buttons?.[step<0?0:1];
        (next?.disabled?buttons[step<0?1:0]:next)?.focus();
      }
      item.append(
        action('up','前移 '+app.name,()=>move(-1),i===0),
        action('down','后移 '+app.name,()=>move(1),i===fixed.length-1),
        action('minus','移回桌面：'+app.name,()=>{
          change({pins:get().pins.filter(id=>id!==app.id)});
          notice(app.name+' 已移回桌面');
          (pinned.children[Math.min(i,fixed.length-2)]?.querySelector('[data-action=minus]')||query).focus({preventScroll:true});
        })
      );
      return item;
    }),'点 ＋ 添加，也可从桌面拖到底部');
  }
  entry.onclick = () => {
    picker.hidden=false;
    ui.dataset.editing='dock';
    ui.parentElement.scrollTop=0;
    query.value='';
    notice('');
    render();
    back.focus({preventScroll:true});
  };
  back.onclick = () => {
    picker.hidden=true;
    delete ui.dataset.editing;
    glass.render();
    entry.focus({preventScroll:true});
  };
  query.oninput = () => {available.scrollTop=0;render();};
  for(const input of controls) input.oninput=()=>{
    change({[input.name.slice(5)]:input.type==='range'?Number(input.value):input.checked});
  };
  const unsubscribe=dock.subscribe(render);
  return {render,notice,dispose(){unsubscribe();glass.dispose();}};
}
