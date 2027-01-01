import {installRail} from './mobile-rail.js';
import css from './mobile-admin.css';

// 81070 uses different shells for these apps. Keep the original Vue menu
// mounted (including search, permission checks and submenu state).
const layouts = {
  helpmgr: ['.app-container > .header', '.app-container .app-body > .left'],
  ctlmgr: ['.app-container > .header', '.layout > .arco-layout > .arco-layout-sider'],
  storagemgr: ['.storage-mgr-app header', '.layout > .layout-aside'],
  taskmgr: ['.task-manage-app > header', '.layout > .menus'],
  logmgr: ['.app-container > header', '.main-area > .left-nav'],
  appmgr: ['.page-content > .header', '.page-content > .layout > .left']
};

export function installAdmin(doc, signal, app) {
  if (!Object.hasOwn(layouts,app) || signal.aborted || !doc.head || !doc.body) return;
  const root=doc.documentElement;
  if (root.hasAttribute('data-si-admin')) return;
  const [headerSelector,sideSelector]=layouts[app];
  const style=doc.createElement('style');
  style.textContent=css;
  doc.head.append(style);
  root.dataset.siAdmin=app;
  if(app==='taskmgr') installTaskColumns(doc,signal);

  const trigger=doc.createElement('button');
  trigger.type='button';
  trigger.dataset.siAdminMenu='';
  trigger.hidden=true;
  doc.body.append(trigger);
  let header,side,showing=false;
  function toggle(open) {
    if (open && (!side?.isConnected || trigger.hidden)) return;
    showing=open;
    trigger.textContent=open?'返回':'目录';
    trigger.setAttribute('aria-expanded',String(open));
    trigger.setAttribute('aria-label',open?'收起导航':'展开导航');
    side?.toggleAttribute('data-si-admin-open',open);
  }
  function detach() {
    toggle(false);
    trigger.hidden=true;
    header?.removeAttribute('data-si-admin-header');
    side?.removeAttribute('data-si-admin-side');
    sizes.disconnect();
    header=side=null;
  }
  function measure() {
    // If the firmware no longer provides a title strip, leave the sidebar
    // in place. Never put the trigger on top of the first form control.
    const rect=header.getBoundingClientRect();
    const ready=rect.width>0 && rect.height>=36 && rect.top>=-1 && rect.top<5;
    trigger.hidden=!ready;
    side.toggleAttribute('data-si-admin-side',ready);
    header.toggleAttribute('data-si-admin-header',ready);
    if (!ready) toggle(false);
  }
  const sizes=new ResizeObserver(()=>{ if (header && side) measure(); });
  function bind() {
    if (header?.isConnected && side?.isConnected) return;
    if (header || side) detach();
    const next=doc.querySelector(sideSelector);
    if (!next) return;
    const title=doc.querySelector(headerSelector);
    if (!title) return;
    header=title;
    side=next;
    toggle(false);
    sizes.observe(header);
    measure();
  }
  const observer=new MutationObserver(bind);
  observer.observe(doc.body,{childList:true,subtree:true});
  bind();
  trigger.addEventListener('click',()=>toggle(!showing),{signal});
  installRail(doc,signal,{
    source:sideSelector,offset:40,
    items:app==='appmgr'?'.item-list,.child-item,.menu-footer .icon-ac-setting':'.arco-menu-item',
    label:el=>el.matches('.icon-ac-setting')?'设置':(el.querySelector('.line-text,.menu-item-name')||el).textContent.trim(),
    active:el=>el.matches('.arco-menu-selected,.active')
  });
  doc.addEventListener('click',e=>{
    if (!showing || !side?.contains(e.target)) return;
    if (e.target.closest('.arco-menu-item:not(.arco-menu-disabled),.nav-menu-item,.layout-back,.menu-item-content,.search-result-item,.item-list,.child-item,.menu-footer .menu-icon')) {
      // Some menu handlers stop propagation. Capture the intent but let the
      // native click finish before hiding the menu.
      queueMicrotask(()=>{ if (!signal.aborted) toggle(false); });
    }
  },{capture:true,signal});
  doc.addEventListener('keydown',e=>{
    if (!showing || e.isComposing) return;
    if (e.key==='Escape') {
      e.preventDefault();
      e.stopPropagation();
      toggle(false);
      trigger.focus({preventScroll:true});
    } else if (e.key==='Enter' && app==='appmgr' && side?.contains(e.target) &&
               e.target.matches('.input-box input') && e.target.value.trim()) {
      queueMicrotask(()=>{ if (!signal.aborted) toggle(false); });
    }
  },{capture:true,signal});
  signal.addEventListener('abort',()=>{
    observer.disconnect();
    detach();
    trigger.remove();
    style.remove();
    root.removeAttribute('data-si-admin');
  },{once:true});
}

// Preserve UGOS's virtual row height, original sort buttons and row actions.
// Only collapse the service/process tables that expose the known metric pairs.
function installTaskColumns(doc,signal) {
  const list='.monitor-page:is(.monitor-task,.monitor-process)';
  function sync(){
    for(const scope of doc.querySelectorAll(list)){
      const bar=scope.querySelector('.task-operator');
      if(!bar||bar.querySelector('.si-columns'))continue;
      const headers=scope.querySelectorAll('.virtual-table-th');
      if(!headers[0]?.matches('.name')||![5,7,9].includes(headers.length))continue;
      const control=doc.createElement('select');
      control.className='si-columns';
      control.setAttribute('aria-label','显示列');
      for(let i=1;i<headers.length;i+=2){
        const option=doc.createElement('option');
        option.textContent=[headers[i],headers[i+1]].map(h=>h.textContent.trim()).join(' · ');
        option.value=String(i+1);
        option.selected=headers[i].matches('.cpu');
        control.append(option);
      }
      const set=()=>scope.dataset.siPair=control.value;
      control.onchange=set;
      bar.append(control);
      set();
    }
  }
  const observer=new doc.defaultView.MutationObserver(sync);
  observer.observe(doc.body,{childList:true,subtree:true});
  sync();
  signal.addEventListener('abort',()=>{
    observer.disconnect();
    doc.querySelectorAll(list).forEach(scope=>{
      delete scope.dataset.siPair;
      scope.querySelector('.si-columns')?.remove();
    });
  },{once:true});
}
