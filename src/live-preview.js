import previewCSS from './live-preview.css';

const adjustment = /^(Arrow(Left|Right|Up|Down)|Home|End|PageUp|PageDown)$/;
const marker = 'data-si-preview';

// Keep the original slider in its scroll container. In a frame, clear its
// canvas too, but never walk beyond the personalization window in the desktop.
function surfaces(row) {
  const marks = new Map([[row,'control']]);
  let node = row.parentElement;
  while (node) {
    const doc = node.ownerDocument;
    const frame = doc.defaultView.frameElement;
    const cloud = node.closest('.cloud-window-main');
    if (cloud && cloud.dataset.name !== 'personalization') return;
    const stop = cloud || (frame ? doc.documentElement : node.closest('.ug-personalization') || node);
    for (; node; node = node.parentElement) {
      marks.set(node, 'surface');
      if (node === stop) break;
    }
    if (cloud) {
      const mask = doc.querySelector('body > #cloud-window-modal-mask');
      if (mask) marks.set(mask,'mask');
      break;
    }
    node = frame;
  }
  return marks;
}

export function bindPreview(ui, phone) {
  let finish;
  function begin(event) {
    const input = event.target;
    if (!phone.matches || finish || !input.matches('input[type=range]:enabled')) return;
    // Keep the sample visible when the user has no live Dock yet.
    if ((input.hasAttribute('data-glass') || input.name.startsWith('dock-')) && !document.querySelector('#si-dock')) return;
    const keyboard = event.type === 'keydown';
    if (keyboard ? !adjustment.test(event.key) : event.button !== 0) return;
    const marks = surfaces(input.parentElement);
    if (!marks || [...marks.keys()].some(node => node.hasAttribute(marker))) return;

    const cleanup = new AbortController();
    const {signal} = cleanup;
    const styles = [];
    const end = finish = () => {
      cleanup.abort();
      for (const node of marks.keys()) node.removeAttribute(marker);
      for (const style of styles) style.remove();
      finish = null;
    };
    const release = e => { if (e.pointerId === event.pointerId) end(); };
    const documents = new Set([...marks.keys()].map(node => node.ownerDocument));
    for (const doc of documents) {
      const style = doc.createElement('style');
      style.textContent = previewCSS;
      doc.head.append(style);
      styles.push(style);
      const win = doc.defaultView;
      const capture = {signal, capture:true};
      // Focusing a range inside the iframe also blurs the parent window.
      win.addEventListener('blur', () => {
        if (doc === input.ownerDocument || !doc.hasFocus()) end();
      }, {signal});
      win.addEventListener('pagehide', end, {signal});
      doc.addEventListener('visibilitychange', end, {signal});
      win.addEventListener('keydown', e => {
        if (e.key === 'Escape' || e.key === 'Tab') end();
      }, capture);
      if (keyboard) {
        win.addEventListener('keyup', e => { if (adjustment.test(e.key)) end(); }, capture);
      } else {
        for (const type of ['pointerup','pointercancel','lostpointercapture']) {
          win.addEventListener(type, release, capture);
        }
      }
    }
    phone.addEventListener('change', end, {signal});
    input.addEventListener('blur', end, {signal});
    for (const [node, value] of marks) node.setAttribute(marker, value);
  }
  ui.addEventListener('pointerdown', begin);
  ui.addEventListener('keydown', begin);
  return () => {
    finish?.();
    ui.removeEventListener('pointerdown', begin);
    ui.removeEventListener('keydown', begin);
  };
}
