import {installRail} from './mobile-rail.js';
import css from './mobile-files.css';

// Keep the original tree mounted so its selection and scroll position survive.
export function installFiles(doc, signal) {
  if(signal.aborted)return;
  const win=doc.defaultView, root=doc.documentElement;
  const style=doc.createElement('style');
  style.textContent=css;
  doc.head.append(style);
  root.dataset.siFiles='';
  const shell='.container.file-manage-page';
  const item='.resources-list .file-item';
  const excluded='input,textarea,button,a,[contenteditable],.rename-input,.empty-box,.u-table-checkbox,.arco-checkbox,.ivu-checkbox-wrapper';
  function control(name,label,icon) {
    const btn=doc.createElement('button');
    btn.type='button';
    btn.dataset.siFile=name;
    btn.setAttribute('aria-label',label);
    btn.title=label;
    if(icon) {
      const svg=doc.createElementNS('http://www.w3.org/2000/svg','svg');
      const path=doc.createElementNS(svg.namespaceURI,'path');
      svg.setAttribute('viewBox','0 0 24 24');
      svg.setAttribute('aria-hidden','true');
      path.setAttribute('d',icon);
      svg.append(path);
      btn.append(svg);
    } else btn.textContent=label;
    return btn;
  }
  const menu=control('menu','文件位置','M4 4h16v16H4z M10 4v16 M6.5 8h1 M6.5 12h1');
  const closeTree=control('close-tree','收起');
  const title=doc.createElement('div');
  title.className='si-file-tree-title';
  title.textContent='文件位置';
  title.append(closeTree);
  const search=control('search','搜索文件','M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0 M15 15l6 6');
  const open=control('open','打开'), more=control('more','更多');
  const tools=control('tools','工具'), info=control('info','详情');
  const actions=doc.createElement('div');
  actions.className='si-file-actions';
  actions.append(open,info,more);
  const details=doc.createElement('dialog');
  details.className='si-file-info';
  details.setAttribute('aria-label','文件详情');
  const close=control('close-info','关闭');
  function showInfo(row){
    const head=doc.createElement('h3');
    head.textContent='文件详情';
    const list=doc.createElement('dl');
    const titles=row.closest('.resources-list').querySelectorAll('.u-table-th .name');
    row.querySelectorAll('.u-table-td').forEach((cell,index)=>{
      const field=doc.createElement('dt'), value=doc.createElement('dd');
      field.textContent=titles[index]?.textContent.trim()||'';
      value.textContent=cell.title||cell.textContent.trim()||'—';
      list.append(field,value);
    });
    details.replaceChildren(head,close,list);
    doc.body.append(details);
    details.showModal();
  }
  function toolbar(on) {
    root.toggleAttribute('data-si-file-tools',on);
    tools.setAttribute('aria-expanded',String(on));
    tools.textContent=on?'收起':'工具';
    tools.title=on?'收起工具':'展开工具';
    tools.setAttribute('aria-label',tools.title);
  }
  function drawer(on) {
    root.toggleAttribute('data-si-tree',on);
    menu.setAttribute('aria-expanded',String(on));
    title.hidden=!on;
  }
  function searching(on) {
    root.toggleAttribute('data-si-search',on);
    search.setAttribute('aria-expanded',String(on));
    search.title=on?'收起搜索':'搜索文件';
    search.setAttribute('aria-label',search.title);
    if(on)search.parentElement?.querySelector('.head-router-search input:enabled')?.focus();
  }
  function usable(row) {
    return row?.isConnected && !row.matches('.disabled,.renaming,.empty,.empty-box') &&
      !row.querySelector('.rename-input,.renaming,[contenteditable="true"]');
  }
  function selection() {
    return Array.from(actions.closest('.file-manage-page')?.querySelectorAll(item+'.active')||[]);
  }
  let first, frame=0;
  function refresh() {
    frame=0;
    const page=doc.querySelector(shell);
    const router=page?.querySelector('.head-area .head-router');
    const bar=page?.querySelector('.head-area > .container.between');
    if(menu.parentElement!==page){
      drawer(false);
      if(page)page.append(menu,title);
    }
    if(search.parentElement!==router) {
      searching(false);
      router?.append(search);
    }
    if(!bar)return;
    if(actions.parentElement!==bar){
      bar.prepend(actions);
      toolbar(false);
    }
    if(tools.parentElement!==bar)bar.append(tools);
    const rows=selection();
    actions.hidden=!usable(rows[0]);
    open.hidden=rows.length!==1;
    info.hidden=open.hidden||!rows[0]?.querySelector('.u-table-td');
    first=rows[0];
  }
  // The native collapsed controls are keyed to the *permitted* roots. Unlike
  // the virtual tree they stay mounted when a very large folder is expanded.
  const locations={collect:'收藏',user:'个人文件夹',group:'共享文件夹',user_group:'用户文件夹',
    Network1:'远程挂载',equipment:'外部设备',mirror:'镜像',share:'分享的目录',tags1:'标签',
    information:'搜索',setting:'设置','a-other-delete-line':'回收站'};
  const locationName=el=>{
    const type=Array.from(el.querySelector('i')?.classList||[]).find(key=>key.startsWith('icon-pfm-'));
    return el.getAttribute('aria-label')||el.title||locations[type?.slice(9)]||'';
  };
  installRail(doc,signal,{
    source:shell+' > .left .left-menu-area',
    host:'#app.file-manage-app',
    offset:44,
    items:side=>{
      const controls=side.querySelectorAll('.collapsed-tree-rail button.collapsed-tree-icon');
      return controls.length?controls:side.querySelectorAll('.tree-item.root[title]');
    },
    label:locationName,
    select:el=>{
      cancelTap();
      drawer(false);
      toolbar(false);
      searching(false);
      el.click();
    }
  });
  drawer(false);
  searching(false);
  refresh();
  // UGOS replaces routes and recycles virtual rows. Never clone those nodes.
  const observer=new win.MutationObserver(records=>{
    if(!frame && records.some(r=>r.type==='childList'||r.target.matches('.file-item')))
      frame=win.requestAnimationFrame(refresh);
  });
  observer.observe(doc.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class']});

  function invoke(row,type,origin) {
    if(signal.aborted || !usable(row))return;
    const r=origin.getBoundingClientRect(), context=type==='contextmenu';
    row.dispatchEvent(new win.MouseEvent(type,{
      bubbles:true,cancelable:true,view:win,detail:context?1:2,button:context?2:0,
      clientX:r.x+r.width/2,clientY:r.y+r.height/2
    }));
  }
  let touch=false,last,pending;
  function cancelTap() {
    win.clearTimeout(pending);
    last=null;
  }
  function click(e) {
    const button=e.target.closest?.('[data-si-file]');
    if(button) {
      cancelTap();
      e.stopPropagation();
      if(button===menu || button===closeTree)drawer(button===menu);
      if(button===tools)toolbar(!root.hasAttribute('data-si-file-tools'));
      if(button===close)details.close();
      if(button===info && first && selection()[0]===first)showInfo(first);
      if(button===search)searching(!root.hasAttribute('data-si-search'));
      if(button===open || button===more){
        const rows=selection();
        if(rows[0]===first && (button===more || rows.length===1))
          invoke(first,button===more?'contextmenu':'dblclick',button);
      }
      return;
    }
    const el=e.target;
    if(!el.closest || el.closest(excluded)){cancelTap();return;}
    if(el.closest('.left-menu-area .tree-item') && !el.closest('.arrow-area,.arrow,.expand-icon'))drawer(false);
    const row=el.closest(item);
    if(!touch || !usable(row)){cancelTap();return;}
    const now=win.performance.now(), name=row.title||row.querySelector('.name-text')?.textContent;
    if(last && last.row===row && last.name===name && now-last.time<360 &&
        Math.hypot(e.clientX-last.x,e.clientY-last.y)<24) {
      cancelTap();
      // Browsers that emit a native dblclick cancel this fallback first.
      pending=win.setTimeout(()=>{
        if(row.matches('.active') && (row.title||row.querySelector('.name-text')?.textContent)===name)
          invoke(row,'dblclick',row);
      },70);
    } else last={row,name,time:now,x:e.clientX,y:e.clientY};
  }
  function keydown(e) {
    if(e.key!=='Escape'||details.open)return;
    if(root.hasAttribute('data-si-tree'))drawer(false);
    else if(root.hasAttribute('data-si-search'))searching(false);
    else if(root.hasAttribute('data-si-file-tools'))toolbar(false);
    else return;
    e.stopPropagation();
  }
  doc.addEventListener('pointerdown',e=>{touch=e.pointerType==='touch';},{signal,capture:true});
  doc.addEventListener('pointercancel',cancelTap,{signal,capture:true});
  doc.addEventListener('dblclick',cancelTap,{signal,capture:true});
  doc.addEventListener('click',click,{signal,capture:true});
  doc.addEventListener('keydown',keydown,{signal,capture:true});
  signal.addEventListener('abort',()=>{
    observer.disconnect();
    win.cancelAnimationFrame(frame);
    cancelTap();
    for(const node of [style,menu,title,search,actions,tools,details])node.remove();
    for(const attr of ['data-si-files','data-si-tree','data-si-search','data-si-file-tools'])root.removeAttribute(attr);
  },{once:true});
}
