import {installRail} from './mobile-rail.js';
import css from './mobile-docker.css';

// Keep the native Vue menu, permission checks and current route mounted.
export function installDocker(doc,signal) {
  const root=doc.documentElement;
  if (signal.aborted || !doc.head || !doc.body || root.hasAttribute('data-si-docker')) return;
  const style=doc.createElement('style');
  style.textContent=css;
  doc.head.append(style);
  root.setAttribute('data-si-docker','');
  const button=doc.createElement('button');
  button.type='button';
  button.className='si-docker-nav';
  const menu='#docker .docker_app > .arco-spin > .page-content > .menu-box';
  function toggle(open) {
    button.textContent=open?'收起':'目录';
    button.setAttribute('aria-expanded',String(open));
    root.toggleAttribute('data-si-docker-open',open);
  }
  toggle(false);
  doc.body.append(button);
  installRail(doc,signal,{source:menu,items:'.arco-menu-item',offset:40});
  button.addEventListener('click',()=>toggle(!root.hasAttribute('data-si-docker-open')),{signal});
  doc.addEventListener('click',e=>{
    if (!root.hasAttribute('data-si-docker-open') ||
        !e.target.closest?.(menu+' .arco-menu-item:not(.arco-menu-disabled,[aria-disabled=true])')) return;
    queueMicrotask(()=>{if(!signal.aborted)toggle(false);});
  },{capture:true,signal});
  doc.addEventListener('keydown',e=>{
    if (!e.isComposing && e.key==='Escape' && root.hasAttribute('data-si-docker-open')) toggle(false);
  },{signal});
  signal.addEventListener('abort',()=>{
    root.removeAttribute('data-si-docker');
    root.removeAttribute('data-si-docker-open');
    style.remove();button.remove();
  },{once:true});
}
