import {glyph} from './mobile-symbols.js';
import {installRail} from './mobile-rail.js';
import css from './mobile-library.css';

// The native menus own the selected item, route guards, badges and history.
// The phone layout changes only which pane is visible. Keep search and forms
// mounted so that returning from the menu preserves focusable values.
const navigation={
  globalsearch:['.setting-layout > .setting-layout-left','.arco-menu-item'],
  accountsettings:['.account-setting-layout > .account-setting-menu','.arco-menu-item'],
  comic:['.app-container > .comic-nav-menu','.nav-menu-item'],
  office:['.office-layout > .side','.arco-menu-item'],
  ebookmgr:['.sidebar-shell:has(aside.sidebar)','.arco-menu-item,.arco-tree-node-title'],
  videomgr:['.app-content > .nav-menu-wrapper','.ug-menu-item'],
  note:['#_app_container_ > main:has(aside.sidebar)','aside.sidebar [data-note-id],aside.sidebar [data-page-id],#_app_container_ > main > div:nth-child(2) aside.sidebar div.group.cursor-pointer']
};

export function installLibrary(doc,signal,app,head) {
  const style=doc.createElement('style');
  style.textContent=css;
  doc.head.append(style);
  signal.addEventListener('abort',()=>style.remove(),{once:true});
  if(!head || !Object.hasOwn(navigation,app))return;
  const [selector,item]=navigation[app],root=doc.documentElement;
  const button=head.ownerDocument.createElement('button');
  button.className='si-directory';
  button.type='button';
  let current;
  function show(open) {
    if(open && !current?.isConnected)return;
    root.toggleAttribute('data-si-directory',open);
    button.setAttribute('aria-expanded',String(open));
    button.setAttribute('aria-label',open?'返回正文':'打开目录');
    button.textContent=open?'返回':'目录';
  }
  function bind(){
    if(app==='videomgr'){
      for(const li of doc.querySelectorAll('.nav-menu-wrapper .ug-submenu .ug-menu-item')){
        const text=li.querySelector('.ug-menu-item-title')?.textContent.trim();
        if(!text||li.getAttribute('aria-label')===text)continue;
        li.title=text;
        li.setAttribute('aria-label',text);
      }
    }
    if(current?.isConnected)return;
    const side=doc.querySelector(selector);
    if(current===side)return;
    current=side;
    if(!side){
      show(false);
      button.remove();
      root.removeAttribute('data-si-navigation');
      return;
    }
    root.setAttribute('data-si-navigation','');
    head.prepend(button);
    show(app==='note');
  }
  if(app==='note'){
    installSections(doc,signal,show);
    installRail(doc,signal,{
      source:'#_app_container_ > main > div:first-child',
      items:'aside.sidebar .arco-scrollbar-container > div > div.group.cursor-pointer,button.h-9',
      active:el=>!!el.querySelector('.rotate-90'),
      select:el=>{
        if(!el.matches('button')){
          show(true);
          if(el.querySelector('.rotate-90'))return;
        }
        el.click();
      }
    });
  }else{
    installRail(doc,signal,{source:selector,
      items:app==='videomgr'?'.ug-nav-menu > .ug-menu-item-wrap > .ug-menu-item':
        app==='ebookmgr'?'.arco-menu-item':item,
      offset:app==='videomgr'?44:0
    });
  }
  const observer=new doc.defaultView.MutationObserver(bind);
  observer.observe(doc.body,{childList:true,subtree:true});
  bind();
  button.addEventListener('mousedown',e=>e.stopPropagation());
  button.addEventListener('click',e=>{
    e.stopPropagation();
    show(!root.hasAttribute('data-si-directory'));
  });
  const close=()=>{if(root.hasAttribute('data-si-directory'))show(false);};
  doc.addEventListener('click',e=>{
    if(!root.hasAttribute('data-si-directory')||!current?.contains(e.target))return;
    if(app==='note' && e.target.closest('button,span.cursor-pointer,[role=button]'))return;
    if(e.target.closest(item) && !e.target.closest('input,textarea,.arco-menu-disabled,[aria-disabled=true]'))
      queueMicrotask(close);
  },{signal,capture:true});
  doc.defaultView.addEventListener('hashchange',close,{signal});
  doc.addEventListener('keydown',e=>{if(e.key==='Escape'&&!e.isComposing)close();},{signal});
  signal.addEventListener('abort',()=>{
    observer.disconnect();
    button.remove();
    root.removeAttribute('data-si-directory');
    root.removeAttribute('data-si-navigation');
  },{once:true});
}

// Only the open notebook(s) supply sections. Keep full titles, operations
// and the list of notes inside their native tree.
function installSections(doc,signal,show){
  const win=doc.defaultView,nav=doc.createElement('nav');
  nav.className='si-note-sections';
  nav.setAttribute('aria-label','笔记分区');
  let frame,sections=[];
  function render(){
    frame=0;
    sections=[...doc.querySelectorAll('#_app_container_ > main > div:first-child .sidebar .pl-5 div.group.cursor-pointer')];
    if(!sections.length){nav.remove();return}
    if(!nav.isConnected)doc.body.append(nav);
    for(const [i,section] of sections.entries()){
      let b=nav.children[i];
      if(!b){
        b=doc.createElement('button');b.type='button';nav.append(b);
      }
      const label=section.querySelector('.truncate')?.textContent.trim()||section.textContent.trim();
      if(b.title!==label){
        b.title=label;b.setAttribute('aria-label',label);
        b.replaceChildren(glyph(doc,label,i));
      }
      if(section.querySelector('.text-primary-6'))b.setAttribute('aria-current','page');
      else b.removeAttribute('aria-current');
    }
    while(nav.children.length>sections.length)nav.lastElementChild.remove();
  }
  nav.addEventListener('click',e=>{
    const i=[...nav.children].indexOf(e.target.closest('button'));
    if(!sections[i]?.isConnected)return;
    show(true);
    sections[i].click();
  });
  const observer=new win.MutationObserver(records=>{
    if(!frame && records.some(r=>!nav.contains(r.target)))frame=win.requestAnimationFrame(render);
  });
  observer.observe(doc.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['class']});
  render();
  signal.addEventListener('abort',()=>{observer.disconnect();win.cancelAnimationFrame(frame);nav.remove()},{once:true});
}
