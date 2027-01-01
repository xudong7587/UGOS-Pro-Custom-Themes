import css from './mobile-rail.css';
import {glyph} from './mobile-symbols.js';

const getLabel=el=>[el.getAttribute('aria-label'),el.textContent,el.title,el.querySelector('img')?.alt].map(s=>s?.trim()).find(Boolean)||'';
const disabled=el=>!!el.closest('[disabled],[aria-disabled=true],.arco-menu-disabled,.arco-menu-item-disabled,.disabled');
const selected=el=>el.matches('[aria-selected=true],[aria-current=page],.arco-menu-selected,.arco-menu-item-selected') ||
  /(?:^|[ _-])(current|selected|active|checked)(?:$|[ _-])/i.test(el.className);
const stylesheet=(doc,signal)=>{
  const style=doc.createElement('style');
  style.textContent=css;doc.head.append(style);
  signal.addEventListener('abort',()=>style.remove(),{once:true});
};
export function installRail(doc,signal,{source,items,label=getLabel,active=selected,select=el=>el.click(),host='body',offset=0}){
  if(signal.aborted)return;
  const win=doc.defaultView,root=doc.documentElement;
  stylesheet(doc,signal);
  const nav=doc.createElement('nav');
  nav.className='si-rail';
  nav.setAttribute('aria-label','一级菜单');
  nav.style.setProperty('--si-rail-top',typeof offset==='number'?offset+'px':offset);
  const resolve=sel=>typeof sel==='function'?sel():typeof sel==='string'?doc.querySelector(sel):sel;
  let container,frame,oldActive;
  const targets=new WeakMap();
  function release(){
    if(container)container.removeAttribute('data-si-rail-host');
    root.removeAttribute('data-si-rail');
    nav.remove();
    container=null;
  }
  function update(){
    frame=0;
    const side=resolve(source),parent=resolve(host);
    const nodes=side && parent ? Array.from(typeof items==='function'?items(side):side.querySelectorAll(items)):[];
    const entries=[];
    for(const [idx,node] of nodes.entries()){
      const name=label(node,idx)?.trim();
      if(name && !node.closest('[hidden]'))entries.push({node,name,idx});
    }
    if(!entries.length){if(container)release();return}
    if(container!==parent) {
      release();container=parent;
      container.setAttribute('data-si-rail-host','');
      root.setAttribute('data-si-rail','');
      doc.body.append(nav);
    }
    let current;
    for(const [i,{node,name,idx}] of entries.entries()){
      let b=nav.children[i];
      if(!b){
        b=doc.createElement('button');b.type='button';nav.append(b);
      }
      if(b.title!==name){
        b.title=name;
        b.setAttribute('aria-label',name);
        b.replaceChildren(glyph(doc,name,i));
      }
      targets.set(b,node);
      const on=!!active(node,idx);
      if(on)current=b;
      if(b.hasAttribute('aria-current')!==on){
        if(on)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
      }
      const off=disabled(node);
      if(b.disabled!==off)b.disabled=off;
    }
    while(nav.childElementCount>entries.length)nav.lastElementChild.remove();
    if(current && oldActive!==current){
      const y=current.offsetTop;
      if(y<nav.scrollTop || y+current.offsetHeight>nav.scrollTop+nav.clientHeight)
        nav.scrollTop=Math.max(0,y-(nav.clientHeight-current.offsetHeight)/2);
    }
    oldActive=current;
  }
  function schedule(){if(!frame&&!signal.aborted)frame=win.requestAnimationFrame(update)}
  const observer=new win.MutationObserver(changes=>{
    if(changes.some(c=>!nav.contains(c.target)))schedule();
  });
  nav.addEventListener('click',e=>{
    const b=e.target.closest('button'),target=targets.get(b);
    if(!target?.isConnected || disabled(target))return;
    select(target,b);
    schedule();
  });
  observer.observe(doc.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['class','aria-selected','aria-current','aria-disabled','disabled','hidden','title']});
  win.addEventListener('hashchange',schedule,{signal});
  update();
  signal.addEventListener('abort',()=>{observer.disconnect();win.cancelAnimationFrame(frame);release()},{once:true});
  return nav;
}
