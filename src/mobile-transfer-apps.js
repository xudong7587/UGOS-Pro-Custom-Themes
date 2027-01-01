import {installRail} from './mobile-rail.js';
import css from './mobile-transfer-apps.css';

// Only position the native views. Reparenting a Vue tree would lose its
// virtual-list position and the form state of the current task.
const routes={
  syncbackup:['#app .page-content > .menu-box','.content-box','.menu_item:not(.ivu-menu-item-disabled)','.ivu-menu-item-active .menu-item-text'],
  netdisk:['.netdisk-app-container .layout > .wrapper > .sider','.content','.arco-menu-item:not(.arco-menu-disabled),.add-disk','.arco-menu-selected'],
  versionmgr:['.version-manage-app > .container > .left','.right','.tree-item,.setting-btn','.tree-item.active .title']
};
export function installTransferApps(doc,signal,app){
  if(signal.aborted)return;
  if(app==='syncbackupmgr')app='syncbackup';
  const root=doc.documentElement,win=doc.defaultView;
  root.dataset.siTransferApp=app;
  const style=doc.createElement('style');
  style.textContent=css;
  doc.head.append(style);
  signal.addEventListener('abort',()=>{
    style.remove();
    delete root.dataset.siTransferApp;
  },{once:true});
  if(app==='downloadmgr'||app==='versionmgr')installRowDetails(doc,signal,app);
  if(app==='snapshot'||app==='syncbackup')labelRows(doc,signal,app);
  if(!routes[app])return;
  const [selector,panel,entry,selected]=routes[app];
  installRail(doc,signal,{
    source:selector,
    items:app==='versionmgr'?'.tree-item.root,.setting-btn':entry,
    label:el=>el.matches('.setting-btn')?'设置':el.title || el.textContent,
    host:()=>doc.querySelector(selector)?.parentElement?.parentElement
  });
  const bar=doc.createElement('div'),label=doc.createElement('span'),button=doc.createElement('button');
  bar.className='si-transfer-head';
  button.type='button';
  button.dataset.siTransferMenu='';
  bar.append(label,button);
  let side,body,host,frame=0;
  function text(){
    const active=host?.hasAttribute('data-si-x-open');
    const title=active?'目录':side?.querySelector(selected)?.textContent.trim()||'';
    if(label.textContent!==title)label.textContent=title;
  }
  function toggle(open){
    if(!host)return;
    host.toggleAttribute('data-si-x-open',open);
    button.textContent=open?'收起':'目录';
    button.setAttribute('aria-expanded',String(open));
    text();
  }
  function detach(){
    bar.remove();
    side?.removeAttribute('data-si-x-side');
    body?.removeAttribute('data-si-x-content');
    host?.removeAttribute('data-si-x-open');
    host?.removeAttribute('data-si-x-shell');
    side=body=host=null;
  }
  function refresh(){
    frame=0;
    if(side?.isConnected && body?.isConnected && bar.isConnected){text();return;}
    detach();
    const el=doc.querySelector(selector),parent=el?.parentElement;
    const view=parent?.querySelector(':scope > '+panel);
    if(!view)return;
    side=el;body=view;host=parent;
    side.dataset.siXSide='';
    body.dataset.siXContent='';
    host.dataset.siXShell='';
    host.append(bar);
    toggle(false);
  }
  const observer=new win.MutationObserver(changes=>{
    if(!frame && changes.some(r=>r.type==='childList'||side?.contains(r.target)))frame=win.requestAnimationFrame(refresh);
  });
  observer.observe(doc.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class']});
  refresh();
  button.addEventListener('click',()=>toggle(!host?.hasAttribute('data-si-x-open')),{signal});
  doc.addEventListener('click',e=>{
    if(!host?.hasAttribute('data-si-x-open')||!side?.contains(e.target))return;
    if(e.target.closest('.arrow-area,.arrow,.expand-icon,.arco-menu-icon-suffix,input'))return;
    if(e.target.closest(entry))queueMicrotask(()=>{if(!signal.aborted)toggle(false);});
  },{signal,capture:true});
  doc.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&host?.hasAttribute('data-si-x-open')){
      e.stopPropagation();
      toggle(false);
      button.focus({preventScroll:true});
    }
  },{signal,capture:true});
  signal.addEventListener('abort',()=>{
    observer.disconnect();
    win.cancelAnimationFrame(frame);
    detach();
  },{once:true});
}

// These two apps use fixed-height, recycled rows. Show the full row on
// demand instead of changing its height or asking the user to pan sideways.
function installRowDetails(doc,signal,app){
  const down=app==='downloadmgr',win=doc.defaultView;
  const table=down?'.download-virtual-table':'.resources-list';
  const row=down?'.download-virtual-table__row':'.file-item.list .list-wrap';
  const cell=down?'.download-virtual-table__cell':'.u-table-td';
  const title=down?'.download-virtual-table__header-text':'.u-table-th .name';
  const modal=doc.createElement('dialog'),close=doc.createElement('button');
  modal.className='si-x-modal'; modal.setAttribute('aria-label','详情');
  close.type='button';close.textContent='关闭';
  close.addEventListener('click',()=>modal.close(),{signal});
  function show(target){
    const list=doc.createElement('dl'),header=doc.createElement('strong');
    header.textContent='详情';
    const labels=target.closest(table).querySelectorAll(title);
    target.querySelectorAll(cell).forEach((el,index)=>{
      const dt=doc.createElement('dt'),dd=doc.createElement('dd');
      dt.textContent=labels[index]?.textContent.trim()||'';
      dd.textContent=el.title||el.textContent.trim()||'—';
      list.append(dt,dd);
    });
    modal.replaceChildren(header,close,list);
    doc.body.append(modal);
    modal.showModal();
  }
  let frame;
  const add=()=>{
    frame=0;
    for(const target of doc.querySelectorAll(table+' '+row)){
      if(target.querySelector('.si-x-info')||!target.querySelector(cell))continue;
      const button=doc.createElement('button');
      button.type='button';button.className='si-x-info';button.textContent='详情';
      target.append(button);
    }
  };
  const observer=new win.MutationObserver(()=>{if(!frame)frame=win.requestAnimationFrame(add);});
  observer.observe(doc.body,{childList:true,subtree:true});
  add();
  doc.addEventListener('click',event=>{
    const btn=event.target.closest?.('.si-x-info');
    if(!btn)return;
    event.stopPropagation();
    show(btn.closest(row));
  },{signal,capture:true});
  signal.addEventListener('abort',()=>{
    observer.disconnect();win.cancelAnimationFrame(frame);
    modal.remove();
    doc.querySelectorAll('.si-x-info').forEach(button=>button.remove());
  },{once:true});
}

// The two non-virtual tables can flow as records. Use each native, localized
// column name as its field's label and keep the original buttons in place.
function labelRows(doc,signal,app){
  const win=doc.defaultView;
  const selector=app==='snapshot'?'.folder-list .arco-table':'.table_content .ivu-table';
  let frame;
  function refresh(){
    frame=0;
    for(const table of doc.querySelectorAll(selector)){
      const fields=table.querySelectorAll('thead th');
      for(const row of table.querySelectorAll('tbody > tr')){
        for(const [index,el] of Array.from(row.cells).entries()){
          const name=fields[index]?.textContent.trim();
          if(name&&el.dataset.siXLabel!==name)el.dataset.siXLabel=name;
        }
      }
    }
  }
  const observer=new win.MutationObserver(()=>{if(!frame)frame=win.requestAnimationFrame(refresh);});
  observer.observe(doc.body,{subtree:true,childList:true});
  refresh();
  signal.addEventListener('abort',()=>{
    observer.disconnect();
    win.cancelAnimationFrame(frame);
    doc.querySelectorAll('[data-si-x-label]').forEach(el=>delete el.dataset.siXLabel);
  },{once:true});
}
