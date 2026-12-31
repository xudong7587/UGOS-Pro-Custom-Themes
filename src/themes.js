import {githubThemes} from './github.js';
import {controls,catalog,messages} from './bridge.js';
export const themeId = key => typeof key==='string' && /^(system|nas-[a-z0-9-]{1,60}|local-\d{1,12})$/.test(key) ? key : '';

// Only a selected theme id is persisted. The catalog is requested after the
// desktop has mounted, or when explicitly opening the theme chooser.
export function createThemes(dock) {
  let id='', fromGitHub=false, list=[], library=[], state='idle', pending;
  const listeners = new Set();
  function notify(){for (const fn of listeners) fn();}
  const github=githubThemes(rebuild);
  function current(){return list.find(t=>t.id===id);}
  function rebuild(change=false) {
    if(change) {
      // A signed-in Library edit takes precedence over its public snapshot.
      const merged=new Map(library.map(t=>[t.id,t]));
      for(const row of github.saved.values()){
        if(merged.get(row.id)?.local && !(fromGitHub && row.id===id))continue;
        const duplicate=library.find(t=>t.local && t.name===row.name);
        if(duplicate && duplicate.id!==row.id) {
          if(id===row.id)merged.delete(duplicate.id);
          else continue;
        }
        merged.set(row.id,row);
      }
      const next=[...merged.values()];
      if(next.length!==list.length || next.some((row,i)=>row!==list[i]))list=next;
      dock.setTheme(current()?.art);
    }
    notify();
  }
  function load(only) {
    github.restore();
    if (pending) {
      if(!only && pending.only)pending.all=true;
      return;
    }
    state='loading';
    pending={only};
    notify();
    catalog(github,only).then(data=>{
      library=data.list;
      state=data.state;
    }).catch(()=>{state='offline';}).finally(()=>{
      const {all}=pending;
      pending=null;
      rebuild(true);
      if(all)load();
    });
  }
  function check() {
    if (id && state==='idle' && dock.apps().size) load(id);
  }
  dock.subscribe(check);
  return {
    publicTheme(next){return github.saved.has(next) && !list.find(t=>t.id===next)?.local;},
    select(next,download) {
      if (next===id && download===fromGitHub) return;
      id=next;
      fromGitHub=download;
      if(download && id.startsWith('nas-'))github.selected(id);
      rebuild(true);
      check();
    },
    load, github, catalog:()=>({list,state}),
    subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn);}
  };
}

export function themePicker(ui,library,dock,get,update) {
  const doc=ui.ownerDocument;
  const entry=ui.querySelector('.si-open-theme');
  const area=doc.createElement('section');
  area.className='si-picker si-themes';
  area.hidden=true;
  area.innerHTML=`
    <div class="si-toolbar">
      <button class="si-back" type="button"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="m10 3-5 5 5 5"/></svg>返回</button>
      <strong>图标主题</strong>
      ${controls}
      <button class="si-github" type="button">
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2v8m-3-3 3 3 3-3M2 10v2a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-2"/></svg>
        从 GitHub 更新
      </button>
    </div>
    <div class="si-gallery" role="group" aria-label="选择图标主题"></div>
    <div class="si-theme-status"><span class="si-feedback" role="status"></span><span class="si-account" role="status"></span></div>`;
  ui.append(area);
  const back=area.querySelector('.si-back');
  const reload=area.querySelector('.si-refresh');
  const download=area.querySelector('.si-github');
  const gallery=area.querySelector('.si-gallery');
  const message=area.querySelector('.si-feedback');
  let shown;
  function notice(text,error=false) {
    message.textContent=text;
    message.toggleAttribute('data-error',error);
  }
  function choice(theme) {
    const btn=doc.createElement('button');
    btn.type='button';
    btn.dataset.theme=theme.id;
    const strip=doc.createElement('span');
    strip.className='si-sample';
    const label=doc.createElement('span');
    label.textContent=btn.title=theme.name;
    const samples=['com.ugreen.filemgr','com.ugreen.photo','com.ugreen.docker','com.ugreen.ctlmgr'];
    const apps=[...dock.apps().values()];
    const sources=theme.art ?
      [...samples.map(k=>theme.art.get(k)),...theme.art.values()] :
      [...samples.map(k=>dock.apps().get(k)?.native),...apps.map(a=>a.native)];
    for(const src of [...new Set(sources.filter(Boolean))].slice(0,4)){
      const image=doc.createElement('img');
      image.alt='';
      image.draggable=false;
      image.referrerPolicy='no-referrer';
      image.onerror=()=>image.remove();
      image.src=src;
      strip.append(image);
    }
    btn.append(strip,label);
    btn.onclick=()=>{
      library.github.clear();
      update(theme.id);
      if (!theme.id || theme.id.startsWith('nas-')) {
        notice('点「确定」保存。已启用 App 同步时，绑定账号的选择会影响全机。');
      }
    };
    return btn;
  }
  function render() {
    const {state,list}=library.catalog();
    const id=get(), selected=list.find(t=>t.id===id);
    entry.querySelector('.si-count').textContent=!id?'跟随系统':selected?.name || (state==='loading'?'读取中…':'暂不可用');
    if (area.hidden) return;
    if (shown!==list) {
      gallery.replaceChildren(...[{name:'跟随系统',id:''},...list].map(choice));
      shown=list;
    }
    if(reload)reload.disabled=state==='loading';
    for (const btn of gallery.children) btn.setAttribute('aria-pressed',String(btn.dataset.theme===(selected?.id||'')));
    const {busy,message,error}=library.github.info();
    download.disabled=busy;
    download.setAttribute('aria-busy',String(busy));
    if(message)notice(message,error);
    else if (state==='loading') notice(messages.loading);
    else if (state==='offline' && library.github.saved.size) notice('连接失败，已下载的主题仍可使用。');
    else if (state==='offline') notice(messages.offline,true);
    else if (id && !selected) notice(messages.missing);
    else if (selected && library.github.saved.has(id)) notice('已下载到本机，点「确定」保存主题选择。');
    else if (state==='builtin') notice(messages.builtin);
    else notice('桌面和 Dock 同步预览，缺少的图标沿用系统原图。');
  }
  entry.onclick=()=>{
    area.hidden=false;
    ui.dataset.editing='theme';
    shown=null;
    library.github.clear();
    library.load();
    render();
    back.focus({preventScroll:true});
  };
  if(reload)reload.onclick=()=>{library.github.clear();library.load();};
  download.onclick=library.github.update;
  back.onclick=()=>{
    area.hidden=true;
    gallery.replaceChildren();
    shown=null;
    delete ui.dataset.editing;
    entry.focus({preventScroll:true});
  };
  return {render,notice,dispose:library.subscribe(render)};
}
