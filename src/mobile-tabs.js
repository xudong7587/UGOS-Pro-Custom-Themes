import {glyph} from './mobile-symbols.js';
import {installRail} from './mobile-rail.js';
import css from './mobile-tabs.css';

const primaryTabs=new Set(['downloadmgr','snapshot','taskcenter','personalization']);
const textOf=tab=>{
  const title=tab.querySelector('.arco-tabs-tab-title')||tab;
  return Array.from(title.childNodes).filter(c=>c.nodeType!==8 && !c.classList?.contains('si-glyph')).map(c=>c.textContent).join('').trim().replace(/\s*[(（]\d+[)）]$/,'');
};
export function installTabs(doc,signal){
  enableNames(doc,signal);
  const app=doc.documentElement.dataset.siApp;
  const primary=primaryTabs.has(app);
  const primaryList=()=>Array.from(doc.querySelectorAll('.arco-tabs-nav-tab-list')).find(el=>!el.closest('[role=dialog],.arco-modal,.arco-drawer'));
  if(primary)installRail(doc,signal,{
    source:primaryList,
    items:'.arco-tabs-tab',
    label:textOf
  });
  const style=doc.createElement('style');
  style.textContent=css;
  doc.head.append(style);
  const win=doc.defaultView,marked=new Map();
  let frame,head;
  function restore(el,old){
    old.icon.remove();
    delete el.dataset.siTab;
    for(const [key,value] of old.attrs)if(value===null)el.removeAttribute(key);else el.setAttribute(key,value);
    marked.delete(el);
  }
  function refresh(){
    frame=0;
    const main=primary ? primaryList() : null;
    if(head!==main){
      head?.removeAttribute('data-si-primary-tabs');
      if(main)main.setAttribute('data-si-primary-tabs','');
      head=main;
    }
    for(const [el,data] of marked)if(!el.isConnected || el.closest('[data-si-primary-tabs]'))restore(el,data);
    for(const row of doc.querySelectorAll('.arco-tabs-nav-tab-list,.ivu-tabs-nav')){
      if(row===head || row.closest('.arco-modal,.arco-drawer,[role=dialog],.ivu-modal,.ivu-drawer'))continue;
      const tabs=row.querySelectorAll(':scope>.arco-tabs-tab,:scope>.ivu-tabs-tab');
      if(tabs.length<2 || row.querySelector('.arco-tabs-close-btn,.ivu-tabs-close'))continue;
      tabs.forEach((tab,i)=>{
        const name=textOf(tab);
        if(!name)return;
        let data=marked.get(tab);
        if(data?.name===name && tab.contains(data.icon))return;
        if(data)restore(tab,data);
        const attrs=['title','aria-label'].map(k=>[k,tab.getAttribute(k)]);
        const icon=glyph(doc,name,i);
        tab.dataset.siTab='';
        tab.title=name;
        tab.setAttribute('aria-label',name);
        tab.append(icon);
        marked.set(tab,{name,attrs,icon});
      });
    }
  }
  const observer=new win.MutationObserver(records=>{
    const row='.arco-tabs-nav-tab-list,.ivu-tabs-nav';
    if(frame)return;
    for(const rec of records){
      if(rec.target.parentElement?.closest(row) || rec.target.matches?.(row) ||
        [...rec.addedNodes,...rec.removedNodes].some(el=>el.matches?.(row)||el.querySelector?.(row))){
        frame=win.requestAnimationFrame(refresh);
        break;
      }
    }
  });
  observer.observe(doc.body,{subtree:true,childList:true,characterData:true});
  refresh();
  signal.addEventListener('abort',()=>{
    observer.disconnect();win.cancelAnimationFrame(frame);
    head?.removeAttribute('data-si-primary-tabs');
    for(const [el,data] of marked)restore(el,data);
    style.remove();
  },{once:true});
}

// A touch user cannot hover to discover an unfamiliar glyph. A hold shows its
// accessible name. The next normal tap still follows the original UGOS action.
function enableNames(doc,signal){
  const win=doc.defaultView;
  const targets='.si-rail>button,[data-si-tab],.si-note-sections>button,.ug-submenu .ug-menu-item[aria-label]';
  const options={signal,capture:true};
  const tip=doc.createElement('div');
  tip.className='si-nav-hint';
  tip.setAttribute('aria-hidden','true');
  let hold,block,expiry;
  function end(){
    if(hold)win.clearTimeout(hold.timer);
    hold=null;tip.remove();
  }
  doc.addEventListener('pointerdown',e=>{
    end();block=null;
    const el=e.target.closest?.(targets);
    if(!el || e.pointerType!=='touch' || !e.isPrimary)return;
    const name=el.getAttribute('aria-label');
    if(!name)return;
    hold={x:e.clientX,y:e.clientY,timer:win.setTimeout(()=>{
      if(!el.isConnected)return;
      const r=el.getBoundingClientRect();
      tip.textContent=name;
      doc.body.append(tip);
      const left=el.closest('.si-rail');
      const x=left?r.right+6:(r.left+r.right-tip.offsetWidth)/2;
      const y=left?(r.top+r.bottom-tip.offsetHeight)/2:r.bottom+4;
      tip.style.left=Math.max(4,Math.min(win.innerWidth-tip.offsetWidth-4,x))+'px';
      tip.style.top=Math.max(4,Math.min(win.innerHeight-tip.offsetHeight-4,y))+'px';
      block=el;
    },410)};
  },options);
  doc.addEventListener('pointermove',e=>{
    if(hold&&Math.hypot(hold.x-e.clientX,hold.y-e.clientY)>10)end();
  },{...options,passive:true});
  for(const evt of ['pointerup','pointercancel'])doc.addEventListener(evt,()=>{
    end();
    win.clearTimeout(expiry);
    if(block)expiry=win.setTimeout(()=>{block=null},650);
  },options);
  doc.addEventListener('contextmenu',e=>{if(hold||block?.contains(e.target))e.preventDefault()},options);
  doc.addEventListener('click',e=>{
    if(!block?.contains(e.target))return;
    e.preventDefault();e.stopImmediatePropagation();block=null;
  },options);
  signal.addEventListener('abort',()=>{end();win.clearTimeout(expiry)},{once:true});
}
