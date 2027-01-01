import {initialize, accepts, effective, remember} from './bridge.js';
import {installMobileWindows} from './mobile-windows.js';
import {installMobileMenu} from './mobile-menu.js';
import {bindPreview} from './live-preview.js';
import {accountPreferences,shared} from './account.js';
import {createThemes, themePicker, themeId} from './themes.js';
import transferCSS from './transfer.css';
import desktopCSS from './desktop.css';
import panelCSS from './panel.css';
import {createDock, dockPreferences} from './bottom-bar.js';
import {glassPreferences} from './glass.js';
import {dockPicker} from './picker.js';

// Run once in the host desktop. The settings window can be a same-origin iframe.
export function mount(host,attachUpdates) {
  initialize(host);
  if (window !== window.top || !accepts() ||
      !/^\/desktop(?:\/|$)/.test(location.pathname) || document.getElementById('sunny-ugos-icons')) return;
  const LEGACY = 'sunny-ugos-icons-v1';
  const hosted = document.body?.dataset.versionnumber==='81070';
  let KEY = hosted ? '' : LEGACY;
  const phone = matchMedia('(max-width: 800px), (max-width: 1024px) and (max-height: 540px), (max-width: 1024px) and (pointer: coarse)');
  const small = Object.freeze({size:56,gap:24,dockSize:56,dockSpacing:6,dockPadding:13});
  let sync, syncText=hosted?'正在同步':'';
  const defaults = Object.freeze({ enabled: true, size: 60, gap: 44, frame: false });
  const limits = { size: [36, 160], gap: [24, 112] };
  const dock = createDock(savePins);
  const library = createThemes(dock);
  const root = document.documentElement;
  const panels = new Map();
  const watched = new Map();

  function read() {
    const result = { ...defaults, mobile:{...small,glass:glassPreferences()}, theme:'', github:false, dock: dockPreferences() };
    if (!KEY) return result;
    try {
      const data = JSON.parse(localStorage.getItem(KEY));
      if (!data) return result;
      result.theme = themeId(data.theme);
      result.github = data.github===true && result.theme.startsWith('nas-');
      for(const [k,[lo,hi]] of Object.entries({...limits,dockSize:[44,160],dockSpacing:[0,32],dockPadding:[0,32]})){
        if(Number.isInteger(data.mobile?.[k]))result.mobile[k]=Math.max(lo,Math.min(hi,data.mobile[k]));
      }
      result.dock = dockPreferences(data.dock);
      result.mobile.glass=glassPreferences(data.mobile?.glass);
      result.dockCleared = data.dockCleared===true && !result.dock.pins.length;
      for (const name of ['enabled', 'frame']) {
        if (typeof data[name] === 'boolean') result[name] = data[name];
      }
      for (const [name, [min, max]] of Object.entries(limits)) {
        if (Number.isInteger(data[name])) result[name] = Math.max(min, Math.min(max, data[name]));
      }
    } catch { /* Settings may be unavailable in private windows. */ }
    return result;
  }
  function write(value) {
    if(!KEY) throw Error('账号载入中');
    const previous=read(),before=shared(previous);
    value.dockCleared=!value.dock.pins.length && Boolean(previous.dock.pins.length || previous.dockCleared);
    localStorage.setItem(KEY,JSON.stringify(value));
    if(shared(value)!==before)sync?.changed(value,before);
  }
  function scope(id) {
    KEY=id?LEGACY+':'+id:'';
    if (KEY) {
      try {
        const previous=localStorage.getItem(LEGACY);
        if (previous && !localStorage.getItem(KEY) && !localStorage.getItem(LEGACY+':migrated')) {
          localStorage.setItem(KEY,previous);
          localStorage.setItem(LEGACY+':migrated',id);
        }
      } catch {}
    }
    restore();
  }
  function restore() {
    apply(read());
    for(const p of panels.values()) p.reset();
  }
  function receive({enabled,pins,theme,github,cleared}) {
    const value=read();
    Object.assign(value.dock,{enabled,pins});
    Object.assign(value,{theme,github,dockCleared:cleared===true});
    localStorage.setItem(KEY,JSON.stringify(value));
    restore();
  }
  function viewDock(value) {
    const {dockSize:size,dockSpacing:spacing,dockPadding:padding,glass}=value.mobile;
    return phone.matches?{...value.dock,size,spacing,padding,glass}:value.dock;
  }
  function savePins(pins) {
    // An open settings panel owns the live preview, including direct drops.
    // Outside it, store the change immediately, preserving every other field.
    const panel = [...panels.values()].find(p=>p.isDirty()) || panels.values().next().value;
    if (panel) return panel.previewPins(pins);
    const value=read();
    value.dock.pins=pins;
    try {
      write(value);
      apply(value);
    } catch {
      const msg=document.createElement('div');
      msg.setAttribute('role','alert');
      msg.className='si-save-error';
      msg.textContent='浏览器无法保存 Dock 设置';
      document.body.append(msg);
      setTimeout(()=>msg.remove(),3000);
    }
  }
  function apply(value) {
    const layout=phone.matches?value.mobile:value;
    dock.update(viewDock(value),effective(value.theme));
    library.select(effective(value.theme),value.github);
    if (!value.enabled) {
      root.removeAttribute('data-sunny-icons');
      root.style.removeProperty('--si-icon');
      root.style.removeProperty('--si-gap');
      return;
    }
    root.style.setProperty('--si-icon', layout.size + 'px');
    root.style.setProperty('--si-gap', layout.gap + 'px');
    root.dataset.sunnyIcons = value.frame ? 'framed' : 'clean';
  }
  function addStyle(doc, id, css) {
    if (doc.getElementById(id)) return;
    const style = doc.createElement('style');
    style.id = id;
    style.textContent = css;
    (doc.head || doc.documentElement).appendChild(style);
  }

  function makePanel(shell, footer) {
    const doc = shell.ownerDocument;
    const ui = doc.createElement('section');
    ui.className = 'si-settings';
    ui.setAttribute('aria-label', '桌面图标');
    ui.innerHTML = `
      <label class="si-heading si-toggle">自定义桌面图标<input type="checkbox" name="enabled" role="switch"></label>
      <div class="si-range">
        <label for="si-size">图标大小<output for="si-size" aria-hidden="true"></output></label>
        <input type="range" id="si-size" name="size">
      </div>
      <div class="si-range">
        <label for="si-gap">图标间距<output for="si-gap" aria-hidden="true"></output></label>
        <input type="range" id="si-gap" name="gap">
      </div>
      <label class="si-toggle">显示图标底框<input type="checkbox" name="frame" role="switch"></label>
      <button class="si-open-theme" type="button"><span>图标主题</span><span class="si-count"></span>
        <svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true" viewBox="0 0 16 16"><path d="m6 3 5 5-5 5"/></svg></button>
      <button class="si-open-dock" type="button"><span>底部 Dock</span><span class="si-count"></span>
        <svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true" viewBox="0 0 16 16"><path d="m6 3 5 5-5 5"/></svg></button>
      <div class="si-program">
        <div class="si-program-line"><span class="si-program-version"></span>
          <button type="button" class="si-program-check">更新主程序</button>
          <button type="button" class="si-program-reload" hidden>刷新启用</button>
        </div>
        <div class="si-program-line"><span class="si-program-status" role="status"></span>
          <button type="button" class="si-program-reset" hidden>恢复内置版</button>
        </div>
      </div>
      <div class="si-note"><span aria-live="polite"></span><button type="button">恢复默认</button></div>`;
    const note = ui.querySelector('.si-note span');
    const inputs = [...ui.querySelectorAll('input')];
    const draft = read();
    let dirty = false;
    const picker = dockPicker(ui, dock, () => viewDock(draft), value => {
      if (!phone.matches) return edit({dock:value});
      const {size,spacing,padding,glass,...shared}=value;
      edit({dock:{...draft.dock,...shared},mobile:{...draft.mobile,dockSize:size,dockSpacing:spacing,dockPadding:padding,glass}});
    });
    const detachUpdates=attachUpdates(ui,()=>dirty || [...panels.values()].some(p=>p.isDirty()));
    const stopPreview=bindPreview(ui,phone);
    const themes = themePicker(ui, library, dock, () => effective(draft.theme), theme => edit({theme:remember(theme),github:library.publicTheme(theme)}));
    const retry=ui.querySelector('.si-retry');
    retry.hidden=!sync;
    retry.addEventListener('click',()=>{
      if(dirty)return picker.notice('请先确定或取消更改');
      sync?.refresh();
    });
    const updateStatus=()=>{
      retry.disabled=syncText==='正在同步';
      ui.querySelector('.si-sync').textContent=syncText;
      const themeStatus=syncText==='主题已同步，等待 Dock'?'已同步':syncText;
      ui.querySelector('.si-account').textContent=themeStatus?'绿联账号 · '+themeStatus:'';
    };
    updateStatus();
    function render() {
      ui.toggleAttribute('data-phone',phone.matches);
      for (const input of inputs) {
        const key = input.name;
        const value = phone.matches && key in limits ? draft.mobile[key] : draft[key];
        input.disabled = key !== 'enabled' && !draft.enabled;
        if (key in limits) {
          [input.min, input.max] = limits[key];
          input.value = value;
          const [low,high] = limits[key];
          input.style.setProperty('--si-percent', ((value-low)/(high-low)*100)+'%');
          input.setAttribute('aria-valuetext', value + ' 像素');
          input.parentElement.querySelector('output').value = value + ' px';
        } else input.checked = value;
      }
      picker.render();
      themes.render();
      note.removeAttribute('role');
      note.textContent = !KEY ? '正在确认绿联账号…' : draft.enabled ? (phone.matches?'大小和间距仅用于手机':'大小和间距仅用于电脑') : '使用系统原始布局';
    }
    function edit(patch) {
      Object.assign(draft, patch);
      dirty = true;
      render();
      apply(draft);
    }
    function reset() {
      dirty = false;
      Object.assign(draft, read());
      render();
      apply(draft);
    }
    function confirm(event) {
      const button = event.target.closest('button');
      if (!button || button.disabled || !dirty) return;
      if (!button.matches('.arco-btn-primary')) return reset();
      try {
        write(draft);
        dirty = false;
        note.textContent = syncText==='正在同步'?'已保存，正在同步':'已保存到当前浏览器';
        picker.notice(note.textContent);
        themes.notice(note.textContent);
      } catch {
        note.setAttribute('role','alert');
        note.textContent = KEY?'浏览器无法保存图标设置':'绿联账号未就绪，请稍后重试';
        picker.notice(note.textContent, true);
        themes.notice(note.textContent, true);
      }
    }
    ui.addEventListener('input', ({target}) => {
      if (!inputs.includes(target)) return;
      const patch={ [target.name]: target.type === 'range' ? Number(target.value) : target.checked };
      edit(phone.matches && target.name in limits ? {mobile:{...draft.mobile,...patch}}:patch);
    });
    ui.querySelector('.si-note button').addEventListener('click', () => edit(phone.matches ? {enabled:true,frame:false,mobile:{...draft.mobile,size:small.size,gap:small.gap}}:defaults));
    // Do not swallow UGOS actions. Its own form still owns wallpapers and other tabs.
    footer.addEventListener('click', confirm, true);
    shell.dataset.siPanel = '';
    const first = shell.querySelector('.arco-tabs-tab-title');
    if (first && first.textContent.trim() === '壁纸') first.append('与图标');
    render();
    return {
      ui, footer, reset, updateStatus,
      resize(){render();apply(draft);},
      previewPins(pins) {edit({dock:{...draft.dock,pins}});picker.notice('点确定保存');},
      isDirty: () => dirty,
      unmount() {
        footer.removeEventListener('click', confirm, true);
        detachUpdates();
        stopPreview();
        picker.dispose();
        themes.dispose();
        ui.remove();
        delete shell.dataset.siPanel;
        if (dirty) apply(read());
      }
    };
  }

  function attach(doc) {
    const shell = doc.querySelector('.ug-personalization');
    const wallpaper = shell?.querySelector('.personalization-change-wallpaper');
    const footer = shell?.querySelector(':scope > footer');
    if (!wallpaper || !footer?.querySelector('.arco-btn-primary')) return;
    if (!panels.has(shell)) {
      addStyle(doc, 'sunny-icon-controls', panelCSS);
      panels.set(shell, makePanel(shell, footer));
    }
    // Vue may recreate the contents of a tab without closing the window.
    const {ui} = panels.get(shell);
    if (ui.parentNode !== wallpaper) wallpaper.appendChild(ui);
  }
  function inspectFrame(frame) {
    try {
      const doc = frame.contentDocument;
      if (!doc || doc.location.origin !== location.origin ||
          !/^\/(?:desktop|personalization)(?:\/|$)/.test(doc.location.pathname)) return;
      watch(doc, frame);
    } catch { /* Other applications may be cross-origin. */ }
  }
  function cleanUp() {
    for (const [doc, entry] of watched) {
      if (entry.frame && (!entry.frame.isConnected || entry.frame.contentDocument !== doc)) {
        entry.observer.disconnect();
        doc.removeEventListener('load', onLoad, true);
        watched.delete(doc);
      }
    }
    for (const [shell, panel] of panels) {
      if (!shell.isConnected || !panel.footer.isConnected || !watched.has(shell.ownerDocument)) {
        panels.delete(shell);
        panel.unmount();
      }
    }
  }
  function onLoad(event) {
    if (event.target.tagName === 'IFRAME') {
      cleanUp();
      inspectFrame(event.target);
    }
  }
  function watch(doc, frame) {
    if (watched.has(doc)) return;
    const observer = new MutationObserver(changes => {
      if (doc === document && changes.some(c => c.addedNodes.length || c.removedNodes.length)) dock.detect(changes);
      if ((panels.size || watched.size > 1) && changes.some(c => c.removedNodes.length)) cleanUp();
      for (const change of changes) {
        for (const node of change.addedNodes) {
          if (node.nodeType !== 1) continue;
          if (node.matches('iframe')) inspectFrame(node);
          else if (node.childElementCount) node.querySelectorAll('iframe').forEach(inspectFrame);
          if (node.matches('.ug-personalization,.personalization-change-wallpaper,footer') ||
              (node.childElementCount && node.querySelector('.ug-personalization,.personalization-change-wallpaper'))) attach(doc);
        }
      }
    });
    watched.set(doc, {observer, frame});
    doc.addEventListener('load', onLoad, true);
    observer.observe(doc.documentElement, {childList: true, subtree: true});
    doc.querySelectorAll('iframe').forEach(inspectFrame);
    attach(doc);
  }
  addStyle(document, 'sunny-ugos-icons', desktopCSS+'\n'+transferCSS);
  installMobileMenu(phone);
  installMobileWindows(phone);
  if(hosted)sync=accountPreferences({
    dock,phone,scope,receive,read,
    dirty:()=>[...panels.values()].some(p=>p.isDirty()),
    status(text){syncText=text;for(const p of panels.values())p.updateStatus();}
  });
  phone.addEventListener('change',()=>{
    if (!panels.size)apply(read());
    for (const panel of panels.values())panel.resize();
  });
  apply(read());
  watch(document, null);
  window.addEventListener('storage', event => {
    if (event.key !== KEY && event.key !== null) return;
    if ([...panels.values()].some(p => p.isDirty())) return;
    apply(read());
    for (const panel of panels.values()) panel.reset();
  });
}
