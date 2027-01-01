import {installRail} from './mobile-rail.js';
import css from './mobile-music.css';

// Music 2062 keeps the search, playlists and current selection in its Vue
// sidebar. Leave that component and the audio element mounted across resizes.
export function installMusic(doc, signal) {
  const root=doc.documentElement;
  const style=doc.createElement('style');
  style.textContent=css;
  doc.head.append(style);
  const trigger=doc.createElement('button');
  trigger.type='button';
  trigger.className='si-music-nav';
  const isOpen=()=>root.hasAttribute('data-si-music-open');
  function toggle(open) {
    const side=doc.querySelector('.music-content > .left-menu');
    if(open && !side)return;
    if(!open && side?.contains(doc.activeElement)) doc.activeElement.blur();
    root.toggleAttribute('data-si-music-open',open);
    trigger.setAttribute('aria-expanded',String(open));
    trigger.textContent=open?'返回':'目录';
  }
  installRail(doc,signal,{source:'.music-content > .left-menu',items:'.menu-li',
    host:'.music-content',offset:'var(--si-music-top)'});
  toggle(false);
  trigger.addEventListener('click',()=>toggle(!isOpen()));
  doc.addEventListener('click',e=>{
    if(isOpen() && e.target.closest?.('.left-menu :is(.menu-li,.sheet-li),.app-header .right-wrap .icon-bg') &&
      !e.target.closest('input,.sheet-rename,.right-layer-wrap'))toggle(false);
  },{capture:true,signal});
  doc.addEventListener('keyup',e=>{
    if(isOpen() && !e.isComposing && (e.key==='Escape' ||
      (e.key==='Enter' && e.target.closest?.('.left-menu .search-input'))))toggle(false);
  },{signal});
  doc.body.append(trigger);
  signal.addEventListener('abort',()=>{
    root.removeAttribute('data-si-music-open');
    for(const el of [trigger,style])el.remove();
  },{once:true});
}
