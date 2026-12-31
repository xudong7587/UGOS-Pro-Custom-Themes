// Reuse Free Layout's sizing, optics and hover wave. The UGOS adapter only
// identifies desktop apps and hands activation back to the live Vue node.
import {dockConfig, dockLayout, magnifier} from 'free-layout/dock.js';
import {dockEdgeCSS} from 'free-layout/dock-tools.js';
import {glassPreferences,paintGlass} from './glass.js';
import {clearSurface, resizeSurfaces} from 'free-layout/surfaces.js';
import {bindTransfers} from './transfer.js';
import style from './dock.css';

const gridSelector = '.system-desktop .desktop-container > :is(.app-list,.icon-keeper-app-list) > .apply-list';
const base = dockConfig({toolMode:'classic'});
const validNumber = (x, lo, hi, fallback) => Number.isInteger(x) ? Math.max(lo,Math.min(hi,x)) : fallback;
export function dockPreferences(input) {
  const pins = Array.isArray(input?.pins) ? input.pins : [];
  return {
    enabled:input?.enabled !== false,
    pins:[...new Set(pins.filter(id=>typeof id==='string' && id.length>0 && id.length<=512))],
    size:validNumber(input?.size,44,160,base.size),
    spacing:validNumber(input?.spacing,0,32,base.spacing),
    padding:validNumber(input?.padding,0,32,base.padding),
    zoom:input?.zoom !== false,
    glass:glassPreferences(input?.glass),
  };
}

function themeUrl(theme,id,img) {
  if (!theme) return;
  const url = img?.getAttribute('data-src') || img?.getAttribute('src') || '';
  const file = url.match(/(?:^|\/)([a-z0-9_.-]+)\.(?:png|webp)(?:[?#]|$)/i)?.[1]?.toLowerCase();
  const key=id.toLowerCase();
  return (file && !['default','docker_default'].includes(file) && theme.get(file)) ||
    theme.get(key) || theme.get('com.ugreen.'+key);
}

// Preserve UGOS's lazy image, mask, badges and click target. Only fade the
// original after the replacement has actually loaded.
function decorate(img,url) {
  if (!img) return;
  const old=img.nextElementSibling;
  if (old?.classList.contains('si-art')) {
    if (old.src===url) return;
    old.remove();
  }
  if (!url) return;
  const overlay=new Image();
  overlay.alt='';
  overlay.className='si-art';
  overlay.draggable=false;
  overlay.referrerPolicy='no-referrer';
  overlay.onload=()=>overlay.toggleAttribute('data-ready',true);
  overlay.src=url;
  img.after(overlay);
}

function scan(grid,theme) {
  const apps = new Map();
  for (const node of grid.children) {
    if (!node.classList.contains('list-item')) continue;
    const id = node.getAttribute('moduleid') || node.getAttribute('module-id') ||
      (node.dataset.nodeKey?.startsWith('app:') && node.dataset.nodeKey.slice(4));
    const click = node.querySelector('.click-region');
    if (!id || !click || apps.has(id) || node.querySelector('.desktop-group-item')) continue;
    const name = node.querySelector('.app-name__text,.app-name')?.textContent.trim() || id;
    const img = click.querySelector('.app-img');
    const src = img?.getAttribute('src') ? img.src : '';
    const url = themeUrl(theme,id,img);
    decorate(img,url);
    apps.set(id,{id,node,name,click,native:src,src:url || src});
  }
  return apps;
}

// Never fetch data-src or retain service URLs in storage. UGOS replaces
// lazy placeholders with a rendered icon (usually a blob URL).
export function artwork(doc, app) {
  const fallback = doc.createElement('span');
  fallback.className = 'fallback';
  fallback.textContent = [...app.name][0];
  fallback.setAttribute('aria-hidden','true');
  if (!app.src) return fallback;
  const img = doc.createElement('img');
  img.alt = '';
  img.draggable = false;
  img.referrerPolicy='no-referrer';
  img.onerror=()=>{
    if (app.native && img.src!==app.native) img.src=app.native;
    else img.replaceWith(fallback);
  };
  img.src = app.src;
  return img;
}

function mount(container, activate) {
  const host = document.createElement('div');
  host.id = 'si-dock';
  const shadow = host.attachShadow({mode:'open'});
  shadow.innerHTML = `<style>${style}\n${dockEdgeCSS(':host',':host([dark])')}</style>
    <nav aria-label="常用应用 Dock"><div id="icons"></div>
      <button id="more" aria-label="更多应用" aria-controls="overflow" aria-expanded="false" hidden>
        <span class="mini" aria-hidden="true"></span><span class="total" aria-hidden="true"></span>
      </button><output hidden></output>
    </nav><section id="overflow" aria-label="更多应用" hidden></section>`;
  const nav = shadow.querySelector('nav');
  const icons = shadow.querySelector('#icons');
  const more = shadow.querySelector('#more');
  const popup = shadow.querySelector('#overflow');
  const mini=more.querySelector('.mini'),total=more.querySelector('.total');
  let folderArt='';
  const label = shadow.querySelector('output');
  const controller = new AbortController();
  const {signal} = controller;
  const magnify = magnifier(nav,icons,signal);
  const dark = matchMedia('(prefers-color-scheme: dark)');
  let current, last;
  container.append(host);

  function expand(open) {
    more.setAttribute('aria-expanded',String(open));
    popup.hidden = !open;
    if(open)popup.scrollTop=0;
    label.hidden = true;
  }
  more.onclick = () => {
    expand(popup.hidden);
    if (!popup.hidden) popup.querySelector('button')?.focus({preventScroll:true});
  };
  document.addEventListener('pointerdown',e=>{if(!e.composedPath().includes(host)) expand(false);},{capture:true,signal});
  document.addEventListener('focusin',e=>{if(e.target!==host) expand(false);},{signal});
  host.addEventListener('mousedown',e=>e.stopPropagation());
  host.addEventListener('keydown',e=>{
    if(e.key==='Escape' && !popup.hidden) {expand(false); more.focus();e.stopPropagation();}
  });
  const pictures = new WeakMap();
  function updateButton(btn,app,overflow) {
    const old = pictures.get(btn);
    if (old?.src===app.src && old?.name===app.name) return;
    btn.setAttribute('aria-label',app.name);
    btn.replaceChildren(artwork(document,app));
    if (overflow) {
      const caption = document.createElement('span');
      caption.textContent = app.name;
      btn.append(caption);
    }
    pictures.set(btn,{src:app.src,name:app.name});
  }
  function button(app, overflow) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.id = app.id;
    updateButton(btn,app,overflow);
    if (!overflow) {
      btn.onpointerenter = btn.onfocus = () => {
        if (!popup.hidden) return;
        label.textContent = btn.getAttribute('aria-label');
        label.hidden = false;
        const limit = (container.clientWidth-label.offsetWidth)/2 - 4;
        const offset = btn.offsetLeft+btn.offsetWidth/2 - nav.offsetWidth/2;
        label.style.left = (nav.offsetWidth/2+Math.max(-limit, Math.min(limit,offset))-label.offsetWidth/2)+'px';
      };
      btn.onpointerleave = btn.onblur = () => {label.hidden=true;};
    }
    btn.onclick = e => {e.stopPropagation(); expand(false); activate(app.id);};
    return btn;
  }
  function draw() {
    if (!current || !host.isConnected) return;
    const {apps,settings} = current;
    const css=getComputedStyle(container);
    const cutout=Math.max(parseFloat(css.getPropertyValue('--si-left'))||0,parseFloat(css.getPropertyValue('--si-right'))||0);
    const width = Math.max(container.clientWidth-2*cutout,1);
    const config = {...base,...settings};
    // Use actual available slots, including the last slot when there is no overflow.
    // Free Layout's phone preset has a fixed four-slot limit, so supply our grid.
    const usable=width-2*(config.inset+config.padding);
    const slots=Math.max(2,Math.floor((usable+settings.spacing)/(settings.size+settings.spacing)));
    const grid={width,cols:apps.length>slots?slots-1:slots};
    const layout=dockLayout(apps.length,config,grid,false,width);
    // Free Layout reserves extra space inside tight slots. UGOS icons already
    // have transparent edges, so changing spacing must not resize the art.
    layout.size=layout.slot;
    layout.inside=layout.size*settings.iconRadius/100;
    layout.radius=layout.inside+layout.pad;
    host.toggleAttribute('dark',dark.matches);
    for(const key of ['size','spacing','width','pad','slot','height','inset','inside']) {
      host.style.setProperty('--'+key,layout[key]+'px');
    }
    host.style.setProperty('--popup',Math.max(100,width-24)+'px');
    container.style.setProperty('--si-reserve',(layout.height+layout.inset+4)+'px');
    icons.toggleAttribute('zoom',settings.zoom);
    const signature = JSON.stringify([layout.visible,apps.map(a=>a.id)]);
    if (last !== signature) {
      last = signature;
      expand(false);
      icons.replaceChildren(...apps.slice(0,layout.visible).map(app=>button(app,false)));
      popup.replaceChildren(...apps.slice(layout.visible).map(app=>button(app,true)));
      more.hidden = !layout.overflow;
    } else {
      // UGOS resolves images asynchronously. A new blob must not dismiss a
      // popover, move keyboard focus, or replace an in-progress click.
      apps.forEach((app,i)=>{
        const overflow = i>=layout.visible;
        updateButton(overflow?popup.children[i-layout.visible]:icons.children[i],app,overflow);
      });
    }
    if(layout.overflow){
      const group=apps.slice(layout.visible,layout.visible+4);
      const key=JSON.stringify(group.map(a=>[a.id,a.src,a.name]));
      if(folderArt!==key){
        folderArt=key;
        mini.replaceChildren(...group.map(app=>artwork(document,app)));
      }
      const count=apps.length-layout.visible;
      more.setAttribute('aria-label','更多应用，'+count+' 个');
      total.textContent=count>99?'99+':String(count);
    }
    magnify(layout);
    paintGlass(nav,settings.glass,dark.matches,layout.radius);
  }
  dark.addEventListener('change',draw,{signal});
  const resize = new ResizeObserver(()=>{resizeSurfaces();draw();});
  resize.observe(container);
  return {
    host,
    update(apps,settings) {current={apps,settings};draw();},
    dispose() {
      controller.abort();
      resize.disconnect();
      clearSurface(nav);
      container.style.removeProperty('--si-reserve');
      host.remove();
    }
  };
}

export function createDock(savePins) {
  let settings, grid, view, container, theme;
  let apps = new Map();
  const listeners = new Set();
  bindTransfers(()=>({grid,container,host:view?.host,settings,apps}),savePins);
  function release() {
    container?.removeAttribute('data-si-bar');
    grid?.querySelectorAll(':scope > [data-si-pinned]').forEach(item=>item.removeAttribute('data-si-pinned'));
    view?.dispose();
    view = null;
  }
  function activate(id) {
    const app = apps.get(id);
    if (!app?.click.isConnected || app.node.parentNode!==grid || !grid.getClientRects().length ||
        grid.parentElement.matches('.freeze,.is-dragging') || grid.closest('.system-desktop.top')) return;
    app.click.click();
  }
  function render() {
    const pinned = settings.enabled ? settings.pins.map(id=>apps.get(id)).filter(Boolean) : [];
    if (!pinned.length) {if (view) release(); return;}
    try {
      if (view && !view.host.isConnected) release();
      view ??= mount(container,activate);
      view.update(pinned,settings);
      // Only remove a tile from the grid after the corresponding Dock action exists.
      const nodes = new Set(pinned.map(app=>app.node));
      for (const node of grid.children) node.toggleAttribute('data-si-pinned',nodes.has(node));
      container.setAttribute('data-si-bar','');
    } catch (error) {
      release();
      console.warn('[UGOS] Dock 已暂停，保留桌面图标',error);
    }
  }
  function refresh() {
    apps = grid ? scan(grid,theme) : new Map();
    render();
    for (const listener of listeners) listener();
  }
  const observer = new MutationObserver(refresh);
  function detect(changes) {
    if (grid?.isConnected && (!view || view.host.isConnected)) return;
    if (!grid && changes && !changes.some(c=>[...c.addedNodes].some(n=>n.nodeType===1 &&
        (n.matches('.apply-list') || (n.childElementCount && n.querySelector('.apply-list')))))) return;
    const next = document.querySelector(gridSelector);
    if (next===grid && !view) return;
    observer.disconnect();
    grid?.querySelectorAll("img.si-art").forEach(img=>img.remove());
    release();
    grid = next;
    container = grid?.parentElement.parentElement;
    if (grid) observer.observe(grid,{subtree:true,childList:true,characterData:true,attributes:true,
      attributeFilter:['src','data-src','lazy','moduleid','module-id','data-node-key']});
    refresh();
  }
  return {
    detect,
    setTheme(art) {
      if (art===theme) return;
      theme=art;
      if (grid?.isConnected) refresh();
    },
    // Arc centres include the transparent inset of each theme. Irregular
    // artwork keeps its silhouette, using the default for the glass only.
    iconRadius:()=>settings.iconRadius,
    update(value,id) {
      const iconRadius=({'nas-macos':28,'nas-luminous':28,'nas-liquid-fresh':29,
        'nas-liquid-rich':29,'nas-original':22})[id]??27;
      settings = {...value,iconRadius};
      if (grid?.isConnected) render();
      else detect();
    },
    grid:()=>grid,
    apps:()=>apps,
    subscribe(listener) {
      listeners.add(listener);
      return ()=>listeners.delete(listener);
    }
  };
}
