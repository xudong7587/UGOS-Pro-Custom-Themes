import {installTabs} from './mobile-tabs.js';
import {installLibrary} from './mobile-library.js';
import {installPhoto} from './mobile-photo.js';
import {installDocker} from './mobile-docker.js';
import {installTransferApps} from './mobile-transfer-apps.js';
import {installServices} from './mobile-services.js';
import hostCSS from './mobile-windows.css';
import uiCSS from './mobile-ui.css';
import pageCSS from './mobile-pages.css';
import {installFiles} from './mobile-files.js';
import {installMusic} from './mobile-music.js';
import {installAdmin} from './mobile-admin.js';

const library=new Set(['globalsearch','videomgr','comic','ebookmgr','editor','office','note','accountsettings']);
const aliases={'pro.videomgr':'videomgr',provideomgr:'videomgr',albummgr:'photo',syncbackupmgr:'syncbackup',
  'account.setting':'accountsettings',task_center_page:'taskcenter','notifycenter.page':'notifycenter'};
const canonical=id=>Object.hasOwn(aliases,id)?aliases[id]:id;
const transfers=new Set(['netdisk','downloadmgr','syncbackup','versionmgr','snapshot']);
const services=new Set(['cameramgr','kvm','aiconsole','iscsi','dlna','vault']);
const families = new Set([...library,...transfers,...services,'filemgr','ctlmgr','storagemgr','taskmgr','appmgr','logmgr',
  'helpmgr','globalsearch','accountsettings','notifycenter','taskcenter','clientsetting','personalization',
  'photo','albummgr','videomgr','music','docker','syncbackup','downloadmgr','securitymgr','backup','useraccount']);
const admin = new Set(['helpmgr','ctlmgr','storagemgr','taskmgr','appmgr','logmgr']);
const panels = '.arco-trigger-popup,.arco-dropdown-popup,.ivu-select-dropdown,.ivu-poptip-popper,.context-menu,.ug-context-menu,.icon-keeper-group-popover';
const windowSelector = '.cloud-window-main[data-name]';
const nameOf = el => canonical((el.dataset.name||'').toLowerCase().replace(/^com\.ugreen\./,'').replace(/\d+$/,''));
const captions = {
  kvm:'虚拟机',aiconsole:'AI 管理',iscsi:'iSCSI',dlna:'DLNA',vault:'保险箱',cameramgr:'监控',
  netdisk:'网盘工具',snapshot:'快照',versionmgr:'版本管理',
  comic:'漫画',ebookmgr:'电子书',editor:'文本编辑器',office:'在线文档',note:'笔记',
  music:'音乐',filemgr:'文件管理',photo:'相册',albummgr:'相册',videomgr:'影视中心',docker:'Docker',
  syncbackup:'同步与备份',downloadmgr:'下载中心',globalsearch:'全局搜索',accountsettings:'账号设置',
  notifycenter:'通知中心',taskcenter:'任务中心',personalization:'个性化设置'
};
const controls = {mini:'最小化',close:'关闭',help:'帮助'};

function sheet(doc, text, signal) {
  const style = doc.createElement('style');
  style.textContent = text;
  doc.head.append(style);
  signal.addEventListener('abort',()=>style.remove(),{once:true});
}

// Popups are teleported outside the window. Offset only clipped edges after
// UGOS positions the anchor, preserving its transform, placement and close logic.
function fitFloating(doc,signal) {
  const win=doc.defaultView;
  const floating=new Set();
  let tick;
  function place() {
    tick=0;
    const view=win.visualViewport;
    const l=(view?.offsetLeft||0)+5, t=(view?.offsetTop||0)+5;
    const r=l+(view?.width||win.innerWidth)-10, b=t+(view?.height||win.innerHeight)-10;
    for(const el of floating) {
      if(!el.isConnected){size.unobserve(el);floating.delete(el);continue;}
      if (!el.getClientRects().length || el.parentElement?.closest(panels)) continue;
      const rect=el.getBoundingClientRect();
      const x=rect.left-(parseFloat(el.style.getPropertyValue('--si-offset-x'))||0);
      const y=rect.top-(parseFloat(el.style.getPropertyValue('--si-offset-y'))||0);
      const dx=Math.round(Math.max(l,Math.min(x,r-rect.width))-x);
      const dy=Math.round(Math.max(t,Math.min(y,b-rect.height))-y);
      if(dx || dy) {
        el.style.setProperty('--si-offset-x',dx+'px');
        el.style.setProperty('--si-offset-y',dy+'px');
        el.setAttribute('data-si-clamp','');
      } else if(el.hasAttribute('data-si-clamp')) reset(el);
    }
  }
  function reset(el){
    el.removeAttribute('data-si-clamp');
    el.style.removeProperty('--si-offset-x');
    el.style.removeProperty('--si-offset-y');
  }
  const schedule=()=>{if(!tick && floating.size)tick=win.requestAnimationFrame(place);};
  const size=new win.ResizeObserver(schedule);
  function collect(node) {
    if(node.nodeType!==1)return;
    const add = el => {if(!floating.has(el)){floating.add(el);size.observe(el);schedule();}};
    if(node.matches(panels))add(node);
    if(node.childElementCount)node.querySelectorAll(panels).forEach(add);
  }
  const observer=new win.MutationObserver(records=>{
    for(const rec of records) {
      rec.addedNodes.forEach(collect);
      if (floating.size && rec.removedNodes.length) schedule();
    }
  });
  collect(doc.body);
  observer.observe(doc.body,{subtree:true,childList:true});
  win.addEventListener('resize',schedule,{signal});
  win.visualViewport?.addEventListener('resize',schedule,{signal});
  doc.addEventListener('transitionend',e=>{if(floating.has(e.target))schedule();},{signal,capture:true});
  signal.addEventListener('abort',()=>{
    win.cancelAnimationFrame(tick);
    observer.disconnect();
    size.disconnect();
    floating.forEach(reset);
    floating.clear();
  },{once:true});
}

// UGOS teleports both file and music menus to the top document. On iOS
// tapping back inside the iframe need not bubble a mouse event or move focus.
// Use the app's existing blur handler for outside touches only.
function dismissNativeMenu(e) {
  if(e.pointerType!=='touch' || e.target.closest?.('.cloud-context-menu,.context-menu'))return;
  const active=document.activeElement;
  if(active?.matches('.cloud-context-menu[tabindex]'))active.blur();
}

function adapt(doc, app, signal, head) {
  const root=doc.documentElement;
  root.dataset.siApp=app;
  signal.addEventListener('abort',()=>delete root.dataset.siApp,{once:true});
  sheet(doc,uiCSS+pageCSS,signal);
  fitFloating(doc,signal);
  installTabs(doc,signal);
  doc.addEventListener('pointerdown',dismissNativeMenu,{signal,capture:true});
  if(app==='filemgr')installFiles(doc,signal);
  else if(app==='music')installMusic(doc,signal);
  else if(services.has(app))installServices(doc,signal,app);
  else if(transfers.has(app))installTransferApps(doc,signal,app);
  else if(library.has(app))installLibrary(doc,signal,app,head);
  else if(app==='photo')installPhoto(doc,signal);
  else if(app==='docker')installDocker(doc,signal);
  else if(admin.has(app))installAdmin(doc,signal,app);
}

// Never move an application frame or rewrite its URL. The wide view is a
// scrollable viewport onto the same document, including its unsaved inputs.
function setup(win,frame) {
  const app=nameOf(win);
  const head=win.querySelector(':scope > .header');
  const content=frame.parentElement;
  const events=new AbortController(), {signal}=events;
  let child, current, toggle, grip;
  const labels=[];
  const nativeWidth=parseInt(frame.style.minWidth)||parseInt(win.style.width)||960;
  const nativeHeight=parseInt(frame.style.minHeight)||parseInt(win.style.height)||580;
  win.setAttribute('data-si-window',app);
  win.style.setProperty('--si-full-w', Math.min(2400,Math.max(760,nativeWidth))+'px');
  win.style.setProperty('--si-full-h', Math.min(1600,Math.max(500,nativeHeight))+'px');
  const wide=()=>win.hasAttribute('data-si-wide');
  function refresh() {
    let doc,id=app;
    try {
      doc=frame.contentDocument;
      if(!doc?.body || !doc.head || doc.location.origin!==location.origin || wide())doc=null;
      if(doc){
        // Some firmware builds use a window alias or a numbered tab ID.
        const declared=String(doc.defaultView.ugosAppId || '').toLowerCase().replace(/^com\.ugreen\./,'');
        if(families.has(canonical(declared)))id=canonical(declared);
        if(!families.has(id))doc=null;
      }
    } catch {doc=null;}
    if(current===doc)return;
    child?.abort();
    current=doc;
    if(!doc)return;
    // Use the child's realm: Safari rejects a parent AbortSignal on some frames.
    child=new doc.defaultView.AbortController();
    if(head && Object.hasOwn(captions,id))head.dataset.siCaption=captions[id];
    try {adapt(doc,id,child.signal,head);}
    catch {child.abort();console.warn('[UGOS] 保留应用原始布局',app);}
  }
  function switchMode() {
    const on=win.toggleAttribute('data-si-wide');
    toggle.textContent=on?'适屏':'宽屏';
    toggle.title=on?'返回手机布局':'查看完整桌面布局，可上下左右滑动';
    toggle.setAttribute('aria-pressed',String(on));
    content.scrollTo(0,0);
    refresh();
  }
  if(head){
    // In full mode UGOS leaves only the window buttons over the app. Once
    // separated on phones the strip needs its own surface and caption.
    if(Object.hasOwn(captions,app)) head.dataset.siCaption=captions[app];
    for(const [cls,label] of Object.entries(controls)){
      const action=head.querySelector('.control-area .action.'+cls);
      if(action && !action.hasAttribute('aria-label')){
        action.setAttribute('aria-label',label);
        labels.push(action);
      }
    }
    if(app!=='personalization') {
      toggle=document.createElement('button');
      toggle.type='button';
      toggle.className='si-window-view';
      toggle.title='查看完整桌面布局，可上下左右滑动';
      toggle.textContent='宽屏';
      toggle.setAttribute('aria-pressed','false');
      toggle.addEventListener('mousedown',e=>e.stopPropagation());
      toggle.addEventListener('click',switchMode);
      // Some desktop applications consume every touchmove in their canvas.
      // Provide a second way to reach the off-screen edges in wide view.
      grip=document.createElement('div');
      grip.className='si-window-pan';
      grip.textContent='拖动查看';
      grip.setAttribute('role','group');
      grip.tabIndex=0;
      let drag;
      grip.addEventListener('mousedown',e=>{e.preventDefault();e.stopPropagation();});
      grip.addEventListener('pointerdown',e=>{
        if(!e.isPrimary || e.button!==0)return;
        grip.setPointerCapture(e.pointerId);
        drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:content.scrollLeft,top:content.scrollTop};
      });
      grip.addEventListener('pointermove',e=>{
        if(drag && drag.id===e.pointerId)
          content.scrollTo(drag.left+(drag.x-e.clientX)*2,drag.top+(drag.y-e.clientY)*2);
      });
      grip.addEventListener('lostpointercapture',()=>{drag=null;});
      grip.addEventListener('keydown',e=>{
        const delta={ArrowUp:[0,-80],ArrowDown:[0,80],ArrowLeft:[-80,0],ArrowRight:[80,0]}[e.key];
        if(delta){content.scrollBy(...delta);e.preventDefault();e.stopPropagation();}
      });
      head.append(grip,toggle);
    }
  }
  frame.addEventListener('load',refresh,{signal});
  refresh();
  return {
    frame, head, app,
    update(){
      if(grip && !grip.isConnected)head.append(grip);
      if(toggle && !toggle.isConnected)head.append(toggle);
      refresh();
    },
    dispose(){
      events.abort();
      child?.abort();
      head?.removeAttribute('data-si-caption');
      grip?.remove();
      toggle?.remove();
      labels.forEach(a=>a.removeAttribute('aria-label'));
      if(wide()) content.scrollTo(0,0);
      win.removeAttribute('data-si-wide');
      win.removeAttribute('data-si-window');
      win.style.removeProperty('--si-full-w');
      win.style.removeProperty('--si-full-h');
    }
  };
}

export function installMobileWindows(phone) {
  let active;
  function mode(){
    active?.abort();
    if(!phone.matches)return;
    active=new AbortController();
    const {signal}=active, windows=new Map(), root=document.documentElement;
    root.setAttribute('data-si-handset','');
    sheet(document,hostCSS+uiCSS,signal);
    fitFloating(document,signal);
    document.addEventListener('pointerdown',dismissNativeMenu,{signal,capture:true});
    function viewport(){
      const vv=window.visualViewport;
      // Never reflow content during pinch zoom or pan.
      if(vv && Math.abs(vv.scale-1)>.02)return;
      root.style.setProperty('--si-view-h', Math.round(vv?.height||innerHeight)+'px');
      root.style.setProperty('--si-view-y', Math.round(vv?.offsetTop||0)+'px');
    }
    viewport();
    window.addEventListener('resize',viewport,{signal});
    window.visualViewport?.addEventListener('resize',viewport,{signal});
    window.visualViewport?.addEventListener('scroll',viewport,{signal});
    function scan(){
      for(const [win,entry] of windows){
        if(!win.isConnected || !entry.frame.isConnected || nameOf(win)!==entry.app ||
           entry.frame!==win.querySelector(':scope > .container > iframe') ||
           entry.head!==win.querySelector(':scope > .header')){
          entry.dispose();windows.delete(win);
        }
      }
      for(const win of document.querySelectorAll(windowSelector)){
        const frame=win.querySelector(':scope > .container > iframe');
        if(!frame)continue;
        const app=nameOf(win);
        if(!app || /^(?:musicplugin|widget|tray|floating|pictureinpicture)/.test(app))continue;
        if(!families.has(app) && (!win.querySelector(':scope > .header .control-area .close') ||
            (parseInt(win.style.width)<500 && parseInt(win.style.height)<400)))continue;
        const entry=windows.get(win);
        if(entry)entry.update();
        else windows.set(win,setup(win,frame));
      }
    }
    const observer=new MutationObserver(records=>{
      if(records.some(r=>r.type==='attributes'||r.target.matches?.(windowSelector+',.cloud-window-main > .header,.cloud-window-main > .container') ||
        [...r.addedNodes,...r.removedNodes].some(n=>n.nodeType===1 && (n.matches(windowSelector) ||
          n.childElementCount && n.querySelector(windowSelector)))))scan();
    });
    observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['data-name']});
    signal.addEventListener('abort',()=>{
      observer.disconnect();
      windows.forEach(win=>win.dispose());
      root.removeAttribute('data-si-handset');
      root.style.removeProperty('--si-view-h');
      root.style.removeProperty('--si-view-y');
    },{once:true});
    scan();
  }
  phone.addEventListener('change',mode);
  mode();
}
