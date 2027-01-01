import {installRail} from './mobile-rail.js';
import css from './mobile-photo.css';

// Keep the native Vue sidebar, router, upload dialog and virtual gallery mounted.
export function installPhoto(doc,signal) {
  const root=doc.documentElement;
  if (signal.aborted || !doc.head || !doc.body || root.hasAttribute('data-si-photo')) return;
  const style=doc.createElement('style');
  style.textContent=css;
  const button=doc.createElement('button');
  button.type='button';
  button.dataset.siPhotoMenu='';
  let showing=false;
  function show(open) {
    root.toggleAttribute('data-si-photo-open',open);
    button.setAttribute('aria-expanded',String(open));
    button.setAttribute('aria-label',open?'收起相册导航':'展开相册导航');
    button.textContent=open?'返回':'目录';
    showing=open;
  }
  root.setAttribute('data-si-photo','');
  doc.head.append(style);
  doc.body.append(button);
  show(false);
  installRail(doc,signal,{
    source:'.app-container > .sidebar-container',offset:56,
    items:'.nav-menu-item,.custom-menu-item,#sidebar-settings-guide',
    label:el=>el.id==='sidebar-settings-guide'?'设置':(el.querySelector('.nav-menu-item-title,.custom-menu-item-name')||el).textContent.trim(),
    active:el=>el.classList.contains('active')
  });
  button.addEventListener('click',()=>show(!showing),{signal});
  doc.addEventListener('click',event=>{
    if (showing && event.target.closest?.('.sidebar-container :is(.nav-menu-item,.custom-menu-item,.setting-container-item)'))
      queueMicrotask(()=>{if(!signal.aborted) show(false);});
  },{capture:true,signal});
  doc.addEventListener('keydown',event=>{
    if (event.key==='Escape' && !event.isComposing && showing) {
      event.preventDefault();
      event.stopPropagation();
      show(false);
      button.focus({preventScroll:true});
    }
  },{capture:true,signal});
  doc.defaultView.addEventListener('hashchange',()=>show(false),{signal});
  signal.addEventListener('abort',()=>{
    root.removeAttribute('data-si-photo');
    root.removeAttribute('data-si-photo-open');
    button.remove();
    style.remove();
  },{once:true});
}
