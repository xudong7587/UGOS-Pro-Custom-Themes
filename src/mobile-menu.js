import css from './mobile-menu.css';

// UGOS measures .nav-operate to decide how many open apps fit on the left.
// Constrain its footprint and leave every Vue-owned button in place.
export function installMobileMenu(phone) {
  const selector = '.system-desktop .task-bar > .nav-operate';
  const style = document.createElement('style');
  style.textContent = css;
  document.head.append(style);
  let tray, toggle, controller;

  function setOpen(open) {
    tray.toggleAttribute('data-si-expanded', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.title = open ? '收起顶部工具栏' : '展开顶部工具栏';
    toggle.setAttribute('aria-label', toggle.title);
    // With UGOS's row-reverse, zero is the right edge (avatar).
    if (open) tray.scrollLeft = 0;
  }
  function detach() {
    controller?.abort();
    toggle?.remove();
    tray?.removeAttribute('data-si-expanded');
    tray?.removeAttribute('data-si-tools');
    tray = toggle = controller = null;
  }
  function attach(next) {
    tray = next;
    controller = new AbortController();
    const {signal} = controller;
    toggle = document.createElement('button');
    toggle.className = 'si-tools-toggle';
    toggle.type = 'button';
    toggle.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' +
      '<g><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></g>' +
      '<path d="m6 6 12 12M6 18 18 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
    tray.prepend(toggle);
    tray.setAttribute('data-si-tools','');
    setOpen(false);
    toggle.addEventListener('click', e => {
      e.stopPropagation();
      setOpen(!tray.hasAttribute('data-si-expanded'));
    }, {signal});
    // UGOS teleports popups (including avatar > personalization) into body.
    // Allow the original click to finish before collapsing its anchor.
    // iOS may not synthesize a click on blank desktop space.
    document.addEventListener('pointerdown', e => {
      if (!tray.hasAttribute('data-si-expanded') || e.composedPath().includes(tray)) return;
      if (!e.target.closest?.('.avatar-dropdown,.arco-trigger-popup,.arco-dropdown,.arco-popover,.ivu-poptip-popper')) setOpen(false);
    }, {capture:true, signal});
    document.addEventListener('click', e => {
      if (!tray.hasAttribute('data-si-expanded') || e.composedPath().includes(tray)) return;
      requestAnimationFrame(() => { if (!signal.aborted) setOpen(false); });
    }, {capture:true, signal});
    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape' || e.defaultPrevented || !tray.hasAttribute('data-si-expanded')) return;
      const restore = tray.contains(document.activeElement);
      setOpen(false);
      if (restore) toggle.focus({preventScroll:true});
    }, {signal});
  }
  function sync() {
    if (tray?.isConnected && toggle.parentNode === tray) return;
    detach();
    const next = document.querySelector(selector);
    if (next) attach(next);
  }
  const observer = new MutationObserver(sync);
  function mode() {
    observer.disconnect();
    detach();
    if (!phone.matches) return;
    observer.observe(document.body,{childList:true,subtree:true});
    sync();
  }
  phone.addEventListener('change',mode);
  mode();
}
