import {installRail} from './mobile-rail.js';
import css from './mobile-services.css';

// Match the actual frames, not their dialogs. Keep the app's Vue components,
// router, disabled state and native permission checks in control.
const layouts={
  kvm:['#app .app-main > [class^="_home_"] > [class^="_nav_"]:has(> a[href="#/vm"])','a[href^="#/"]'],
  iscsi:['.iscsi-mgr-app > .layout-page > .arco-layout-sider:has(.san-menu)', '.san-menu .arco-menu-item'],
  aiconsole:['#_app_container_ > #video-custom-header + div:has(> aside.sidebar)', '.sidebar-item'],
  cameramgr:['#app section > #video-custom-header + div:has(> div > nav > button)', 'nav button, .arco-scrollbar-container [role=button]']
};

export function installServices(doc,signal,app) {
  const root=doc.documentElement;
  if (signal.aborted || !doc.head || !doc.body || root.hasAttribute('data-si-service') ||
      (!Object.hasOwn(layouts,app) && app!=='dlna' && app!=='vault')) return;
  const style=doc.createElement('style');
  style.textContent=css;
  doc.head.append(style);
  root.dataset.siService=app;
  let button,sidebar,content,observer;
  function detach(){
    sidebar?.removeAttribute('data-si-service-menu');
    content?.removeAttribute('data-si-service-content');
    sidebar=content=null;
    if(button)button.hidden=true;
  }
  if (Object.hasOwn(layouts,app)) {
    const [selector,item]=layouts[app];
    button=doc.createElement('button');
    button.type='button';
    button.className='si-service-nav';
    button.hidden=true;
    doc.body.append(button);
    function toggle(open) {
      root.toggleAttribute('data-si-service-open',open);
      button.textContent=open?'收起':'目录';
      button.setAttribute('aria-expanded',String(open));
    }
    function bind() {
      if (sidebar?.isConnected && content?.isConnected) return;
      detach();
      const side=doc.querySelector(selector);
      const next=side?.nextElementSibling;
      if (!next || !next.matches({
        kvm:'[class^="_content_"]',iscsi:'.layout-main-section',aiconsole:'section',cameramgr:'.content'
      }[app])) return;
      sidebar=side;content=next;
      sidebar.setAttribute('data-si-service-menu','');
      content.setAttribute('data-si-service-content','');
      toggle(false);
      button.hidden=false;
    }
    observer=new doc.defaultView.MutationObserver(bind);
    observer.observe(doc.body,{subtree:true,childList:true});
    bind();
    installRail(doc,signal,{
      source:'[data-si-service-menu]',items:item,offset:40,
      active:el=>el.matches('.arco-menu-selected,[class*="_active_"],[aria-selected=true],.bg-fill-2')||
        !!el.querySelector('.sidebar__selected')||el.getAttribute('href')===doc.location.hash
    });
    button.addEventListener('click',()=>toggle(!root.hasAttribute('data-si-service-open')),{signal});
    doc.addEventListener('click',e=>{
      if (!sidebar?.contains(e.target) || !e.target.closest?.(item) ||
          e.target.closest('[disabled],[aria-disabled=true],.arco-menu-disabled')) return;
      queueMicrotask(()=>{if(!signal.aborted)toggle(false);});
    },{capture:true,signal});
    doc.addEventListener('keydown',e=>{
      if (!e.isComposing && e.key==='Escape' && root.hasAttribute('data-si-service-open')) toggle(false);
    },{signal});
  }
  signal.addEventListener('abort',()=>{
    observer?.disconnect();
    detach();
    button?.remove();
    style.remove();
    root.removeAttribute('data-si-service-open');
    root.removeAttribute('data-si-service');
  },{once:true});
}
