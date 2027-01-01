import {dockInsert} from 'free-layout/dock.js';

const inside = (r,x,y,pad=0) => x>=r.left-pad && x<=r.right+pad && y>=r.top-pad && y<=r.bottom+pad;

// A Dock reorder and a transfer use the same id-based insertion rule as
// the settings picker. Never reparent Vue tiles or simulate a launch.
export function bindTransfers(state, save) {
  let drag, swallowUntil=0;
  const stop=e=>{e.stopImmediatePropagation();if(e.cancelable)e.preventDefault();};
  window.addEventListener('pointerdown', start, true);
  window.addEventListener('click',e=>{
    if (e.detail && performance.now()<swallowUntil) stop(e);
  },true);

  function start(e) {
    if (drag) {if (e.pointerId!==drag.pointer) cancel();return;}
    swallowUntil=0;
    if (e.button!==0 || !e.isPrimary || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    const {grid,host,container,apps,settings}=state();
    if (!settings || (!settings.enabled && e.pointerType!=='touch') || !grid?.isConnected || grid.closest('.system-desktop.top') ||
        grid.parentElement.matches('.freeze,.is-dragging') || !grid.getClientRects().length) return;
    const btn=host && e.composedPath().find(n=>n.matches?.('button[data-id]') && n.getRootNode()===host.shadowRoot);
    const region=e.target.closest?.('.click-region') || (e.pointerType==='touch' &&
      e.target.closest?.('.app-name')?.parentElement?.querySelector('.click-region'));
    if (!btn && (!region || !grid.contains(region))) return;
    const app=btn?apps.get(btn.dataset.id):[...apps.values()].find(a=>a.click===region);
    if (!app || (!btn && app.node.hasAttribute('data-si-pinned'))) return;
    const abort=new AbortController();
    const d=drag={grid,host,container,btn,app,abort,source:btn||region,pointer:e.pointerId,
      touch:e.pointerType==='touch',since:performance.now(),x:e.clientX,y:e.clientY,pins:settings.pins};
    const options={capture:true,signal:abort.signal};
    window.addEventListener('pointermove',move,options);
    window.addEventListener('pointerup',end,options);
    window.addEventListener('pointercancel',cancel,options);
    window.addEventListener('blur',cancel,{signal:abort.signal});
    window.addEventListener('pagehide',cancel,options);
    window.addEventListener('keydown',ev=>{
      if (ev.key==='Escape' && d.active) {stop(ev);cancel();}
    },options);
    if (d.touch) {
      // Keep quick swipes available to the native scroller. A stationary
      // press arms the drag before the first movement of the finger.
      window.addEventListener('touchmove',ev=>{
        if(ev.touches.length!==1) {cancel();return;}
        if((d.active || d.armed) && ev.cancelable)ev.preventDefault();
      },{...options,passive:false});
      window.addEventListener('contextmenu',ev=>{
        if(ev.composedPath().includes(d.source) || d.app.node.contains(ev.target)) {
          stop(ev);
          d.context=true;
        }
      },options);
      // A pause is not a drag. Wait for movement so a slow tap can still open
      // the app, or a stationary long press can request its native actions.
      if(settings.enabled)d.hold=setTimeout(()=>{if(drag===d)d.armed=true;},340);
    }
  }
  function begin(d) {
    d.active=true;
    try { d.source.setPointerCapture(d.pointer); } catch {}
    const layer=d.layer=document.createElement('div');
    layer.id='si-transfer';
    layer.setAttribute('aria-hidden','true');
    layer.innerHTML='<div class="si-drop">拖到这里固定到 Dock</div><div class="si-mark"></div><div class="si-carry"></div><div class="si-target"></div>';
    [d.empty,d.mark,d.ghost,d.label]=layer.children;
    d.empty.hidden=!!d.host || !!d.btn;
    if (!d.empty.hidden) {
      const r=d.container.getBoundingClientRect();
      d.empty.style.left=(r.left+r.width/2)+'px';
      d.empty.style.bottom=(innerHeight-r.bottom+10)+'px';
    }
    if(d.btn || d.touch) {
      const img=document.createElement('img');
      if (d.app.src) {img.referrerPolicy='no-referrer';img.src=d.app.src;d.ghost.append(img);}
      else d.ghost.textContent=[...d.app.name][0];
      d.source.setAttribute('data-si-moving','');
    } else d.ghost.hidden=true;
    d.host?.setAttribute('data-transferring','');
    document.body.append(layer);
    preview(d,d.x,d.y);
  }
  function move(e) {
    const d=drag;
    if (!d || d.pointer!==e.pointerId) return;
    if (!d.active) {
      const dist=Math.hypot(e.clientX-d.x,e.clientY-d.y);
      if (d.touch) {
        if(dist<8)return;
        if(!d.armed){
          clear();
          swallowUntil=performance.now()+500;
          return;
        }
      } else if (dist<(d.btn?6:3)) return;
      begin(d);
    }
    if(!d.grid.isConnected || !d.source.isConnected) return cancel();
    preview(d,e.clientX,e.clientY);
  }
  function target(d,x,y) {
    const top=document.elementFromPoint(x,y);
    if(!top || !d.container.contains(top) && top!==d.container && !top.contains(d.container)) return;
    if (top.closest('.cloud-window-main,#cloud-window-modal-mask,.widget-container')) return;
    if (!d.host) {
      if (inside(d.empty.getBoundingClientRect(),x,y,10)) return {pin:true};
      return;
    }
    const shadow=d.host.shadowRoot;
    const nav=shadow.querySelector('nav'), popup=shadow.querySelector('#overflow');
    const bar=nav.getBoundingClientRect();
    const inPopup=!popup.hidden && inside(popup.getBoundingClientRect(),x,y);
    if (!inPopup && !inside(bar,x,y,10)) {
      if (d.btn && inside(d.container.getBoundingClientRect(),x,y) && y<bar.top-10) return {remove:true};
      return;
    }
    const buttons=[...shadow.querySelectorAll('button[data-id]')];
    const row=buttons.filter(b=>popup.contains(b)===inPopup);
    if (!row.length) return;
    let button=row.find(b=>inside(b.getBoundingClientRect(),x,y));
    if (!button && inPopup) return;
    if (!button) button=row.reduce((a,b)=>Math.abs(a.getBoundingClientRect().x+a.offsetWidth/2-x)<
      Math.abs(b.getBoundingClientRect().x+b.offsetWidth/2-x)?a:b);
    const rect=button.getBoundingClientRect();
    const at=buttons.indexOf(button);
    const after=d.btn && button!==d.btn ? buttons.indexOf(d.btn)<at : x>rect.left+rect.width/2;
    const before=buttons[at+Number(after)]?.dataset.id;
    return {pin:true,before,line:after?rect.right:rect.left,rect};
  }
  function preview(d,x,y) {
    const dest=target(d,x,y);
    d.empty.toggleAttribute('data-over',!!dest);
    d.host?.toggleAttribute('data-over',!!dest?.pin);
    d.mark.hidden=!dest?.rect;
    if (dest?.rect) {
      d.mark.style.left=dest.line+'px';
      d.mark.style.top=dest.rect.top+4+'px';
      d.mark.style.height=dest.rect.height-8+'px';
    }
    d.ghost.style.transform='translate('+(x-30)+'px,'+(y-(d.touch?82:30))+'px)';
    d.label.hidden=!dest?.remove && !(dest?.pin && !d.btn && d.host);
    if (!d.label.hidden) {
      d.label.textContent=dest.remove?'移回桌面':'固定到 Dock';
      d.label.style.left=Math.max(56,Math.min(innerWidth-56,x))+'px';
      d.label.style.top=Math.max(4,y-(d.touch?120:86))+'px';
    }
  }
  function clear() {
    const d=drag;
    drag=null;
    d.abort.abort();
    clearTimeout(d.hold);
    if(d.active) {
      d.layer.remove();
      d.source.removeAttribute('data-si-moving');
      d.host?.removeAttribute('data-transferring');
      d.host?.removeAttribute('data-over');
      if (d.source.hasPointerCapture(d.pointer)) d.source.releasePointerCapture(d.pointer);
      swallowUntil=performance.now()+500;
    }
    return d;
  }
  function abortGrid(d) {
    // Both UGOS 81070 renderers restore the original tile order on window
    // blur. Reuse that cancellation path before their mouseup commits a sort.
    if (!d.btn && !d.touch && d.active && d.grid.isConnected)
      window.dispatchEvent(new Event('blur'));
  }
  function cancel(e) {
    if (!drag) return;
    const d=clear();
    if (e?.type!=='blur') abortGrid(d);
  }
  function end(e) {
    if (!drag || drag.pointer!==e.pointerId) return;
    if (!drag.active) {
      const d=clear();
      if(d.touch && (d.context || performance.now()-d.since>=520)) {
        swallowUntil=performance.now()+550;
        if(d.app.click.isConnected) d.app.click.dispatchEvent(new MouseEvent('contextmenu',{
          view:window,bubbles:true,cancelable:true,button:2,clientX:e.clientX,clientY:e.clientY
        }));
      }
      return;
    }
    const dest=target(drag,e.clientX,e.clientY);
    const d=clear();
    if (!dest) {
      // Legacy UGOS otherwise sorts to the nearest tile even if a foreground
      // window covers the release point. The new grid has its own drop targets.
      if (!d.btn && d.grid.parentElement.matches('.app-list')) {
        const hit=document.elementFromPoint(e.clientX,e.clientY);
        if (!inside(d.grid.getBoundingClientRect(),e.clientX,e.clientY) ||
            !(d.grid.contains(hit) || hit?.contains(d.grid))) abortGrid(d);
      }
      return;
    }
    const {grid,settings,apps}=state();
    const ids=!d.btn && d.app.node.matches('.drag-source')?
      [...apps.values()].filter(a=>a.node.matches('.drag-source')).map(a=>a.id):[d.app.id];
    abortGrid(d);
    if (grid!==d.grid || !settings.enabled || !apps.has(d.app.id) ||
        JSON.stringify(d.pins)!==JSON.stringify(settings.pins)) return;
    const pins=dest.remove ? d.pins.filter(id=>id!==d.app.id) :
      ids.reduce((pins,id)=>dockInsert(pins,id,dest.before),d.pins);
    if (pins!==d.pins) save(pins);
  }
}
