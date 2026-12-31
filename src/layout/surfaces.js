// Dock glass uses generated displacement maps and a continuous rim mask.
const blend = (color, amount, base = 'transparent') => `color-mix(in srgb,${color} ${amount}%,${base})`;

// Encode the inward normal of a rounded rectangle. The bevel only refracts the
// edge of the background. Centre pixels have neutral displacement.
function normals(width,height,r) {
  const scale=Math.min(Math.min(2,devicePixelRatio||1),640/Math.max(width,height));
  const canvas=document.createElement('canvas');
  const w=canvas.width=Math.max(1,Math.round(width*scale));
  const h=canvas.height=Math.max(1,Math.round(height*scale));
  const ctx=canvas.getContext('2d');
  if (!ctx) return '';
  const pixels=ctx.createImageData(w,h), data=pixels.data;
  // Dock bevels ease along a circular section like SunnyUI's primary
  // controls. Smooth the normal across the transition to the flat sides.
  const shoulder=Math.min(r/2,Math.min(width,height)/2-r);
  let i=0;
  for(let row=0;row<h;row++) {
    const y=((row+.5)/h-.5)*height;
    const dy=Math.abs(y)+r-height/2;
    for(let col=0;col<w;col++) {
      const x=((col+.5)/w-.5)*width;
      const dx=Math.abs(x)+r-width/2;
      const ax=Math.max(0,dx), ay=Math.max(0,dy);
      const length=Math.sqrt(ax*ax+ay*ay);
      const depth=r-length-Math.min(0,Math.max(dx,dy));
      const extent=Math.max(0,1-Math.max(depth,0)/18);
      const amount=127*(1-Math.sqrt(1-extent*extent));
      const gx=Math.max(0,dx+shoulder),gy=Math.max(0,dy+shoulder);
      const norm=shoulder?Math.sqrt(gx*gx+gy*gy):length;
      const nx=norm?gx/norm:Number(dx>dy), ny=norm?gy/norm:Number(dx<=dy);
      data[i++]=128-Math.sign(x)*nx*amount;
      data[i++]=128-Math.sign(y)*ny*amount;
      data[i++]=0;
      data[i++]=255;
    }
  }
  ctx.putImageData(pixels,0,0);
  return canvas.toDataURL();
}

// One continuous alpha field for the Dock. At odd heights (e.g.
// 33px) independently rounded corner tiles can leave a half-pixel seam.
// Only sample the geometry, never pixels from the page behind the lens.
function glassRim(state,width,height,r,bevel){
  if(!width||!height)return
  const key=[width,height,r,bevel].join('/')
  if(key===state.rim)return
  const canvas=document.createElement('canvas')
  const factor=Math.min(2,2048/Math.max(width,height))
  const w=canvas.width=Math.max(1,Math.round(width*factor))
  const h=canvas.height=Math.max(1,Math.round(height*factor))
  const ctx=canvas.getContext('2d')
  if(!ctx)return
  const pixels=ctx.createImageData(w,h)
  for(let y=0;y<h;y++){
    const dy=Math.abs((y+.5)/h-.5)*height+r-height/2
    for(let x=0;x<w;x++){
      const dx=Math.abs((x+.5)/w-.5)*width+r-width/2
      const depth=r-Math.sqrt(Math.max(0,dx)**2+Math.max(0,dy)**2)-Math.min(0,Math.max(dx,dy))
      const t=Math.max(0,Math.min(1,1-depth/Math.max(1,bevel)))
      pixels.data[4*(y*w+x)+3]=255*t*t*(.12+.88*t)
    }
  }
  ctx.putImageData(pixels,0,0)
  state.layer.style.setProperty('--spt-glass-rim','url("'+canvas.toDataURL()+'")')
  state.rim=key
}

function makeLens(layer) {
  const id='spt-lens-'+Math.random().toString(36).slice(2);
  const add=(parent,tag,attrs)=>{
    const el=document.createElementNS('http://www.w3.org/2000/svg',tag);
    for(const [key,value] of Object.entries(attrs)) el.setAttribute(key,value);
    parent.append(el);
    return el;
  };
  // Local IDs keep URL resolution inside the same shadow tree as the backdrop.
  const svg=add(layer,'svg',{width:0,height:0,style:'position:absolute;overflow:hidden'});
  const filter=add(svg,'filter',{id,x:0,y:0,width:'100%',height:'100%','color-interpolation-filters':'sRGB'});
  const image=add(filter,'feImage',{x:0,y:0,width:'100%',height:'100%',preserveAspectRatio:'none',result:'normals'});
  const map=add(filter,'feDisplacementMap',{in:'SourceGraphic',in2:'normals',xChannelSelector:'R',yChannelSelector:'G'});
  return {id,image,map,svg,filter};
}

// Rasterizing displacement maps and the glass rim on every resize can
// take longer than a frame. Keep the current map while the viewport is
// in motion. Rebuild only the last size, spreading work over idle frames.
const pendingSurfaces=new Set()
let settling,job
export function resizeSurfaces(){
  clearTimeout(settling)
  if(job){cancelAnimationFrame(job);job=0}
  settling=setTimeout(()=>{
    settling=0
    if(pendingSurfaces.size)job=requestAnimationFrame(drainSurfaces)
  },100)
}
function drainSurfaces(){
  job=0
  const start=performance.now()
  for(const state of pendingSurfaces){
    pendingSurfaces.delete(state)
    if(state.layer.isConnected)draw(state)
    if(performance.now()-start>=5)break
  }
  if(pendingSurfaces.size)job=requestAnimationFrame(drainSurfaces)
}

const painted=new WeakMap();
function releaseLens(state) {
  state.lens?.svg.remove();
  state.lens=null;
}

function draw(state) {
  const {layer,settings:s,media}=state;
  const {dark,radius,opacity,highlight,shadow,refraction,frost}=s;
  if(settling){
    pendingSurfaces.add(state)
    layer.style.borderRadius=radius+'px'
    if(state.signature)return
  }else pendingSurfaces.delete(state)
  // Only optical maps use the measured size. A new layer during a
  // profile switch can paint its tint without flushing layout first.
  const measure=!settling
  const width=measure?layer.offsetWidth:0,height=measure?layer.offsetHeight:0;
  const r=Math.min(radius,width/2,height/2);
  const signature=[state.key,width,height,media.matches,state.visible].join('/');
  if(signature===state.signature)return;
  state.signature=settling?'pending':signature;
  layer.removeAttribute('data-dock-glass');
  let background,boxShadow='none',filter='none';
  if(media.matches || (!CSS.supports('backdrop-filter','blur(1px)') && !CSS.supports('-webkit-backdrop-filter','blur(1px)'))) {
    background=dark?'#192332':'#f5f8fe';
    releaseLens(state);
  } else {
    const tint=blend(dark?'#f0acc7':'#c14f7c',28,dark?'#122238':'#fff');
    background=blend(tint,opacity);
    layer.setAttribute('data-dock-glass','');
    layer.style.setProperty('--shine',highlight/100);
    const bevel=Math.min(r,3+refraction*.11)
    if(!settling)glassRim(state,width,height,r,bevel)
    if(shadow)boxShadow=`0 5px 18px -3px rgb(12 31 60 / ${.0046*shadow}),0 1px 4px rgb(12 31 60 / ${.0023*shadow})`;
    const blur=frost?`blur(${.04*frost+.0008*frost*frost}px)`:'';
    const effects=[blur];
    if(!settling && refraction && width && height && state.visible && /(?:Chrome|Chromium)\//.test(navigator.userAgent)
      && CSS.supports('backdrop-filter','url(#spt)')) {
      const lens=state.lens??=makeLens(layer);
      const geometry=[width,height,r].join('/');
      if(lens.geometry!==geometry) {
        lens.geometry=geometry;
        // Use the same CSS pixel coordinates as the face, including at
        // Retina zoom. Give displaced samples room outside the filter.
        lens.filter.setAttribute('filterUnits','userSpaceOnUse')
        for(const node of [lens.filter,lens.image]){
          const pad=node===lens.filter?40:0
          node.setAttribute('x',String(-pad))
          node.setAttribute('y',String(-pad))
          node.setAttribute('width',String(width+2*pad))
          node.setAttribute('height',String(height+2*pad))
        }
        lens.image.setAttribute('href',normals(width,height,r));
      }
      lens.map.setAttribute('scale',String(refraction*.32));
      effects.push(`url(#${lens.id})`);
    } else releaseLens(state);
    filter=effects.filter(Boolean).join(' ')||'none';
  }
  Object.assign(layer.style,{background,borderRadius:radius+'px',boxShadow,
    webkitBackdropFilter:filter,backdropFilter:filter});
}

function makeState(el) {
  const restore=[];
  // The host nav establishes the positioning and isolation context.
  const layer=document.createElement('div');
  layer.setAttribute('data-spt-surface','');
  layer.setAttribute('aria-hidden','true');
  layer.style.cssText='position:absolute;inset:0;pointer-events:none;user-select:none;z-index:-1;corner-shape:round';
  el.append(layer);
  const media=matchMedia('(forced-colors: active), (prefers-reduced-transparency: reduce)');
  const state={layer,media,restore,visible:!window.IntersectionObserver};
  const update=()=>draw(state);
  const observer=new ResizeObserver(update);
  observer.observe(layer);
  restore.push(()=>observer.disconnect());
  if(window.IntersectionObserver) {
    const io=new IntersectionObserver(([entry])=>{
      state.visible=entry.isIntersecting;
      update();
    },{rootMargin:'100px'});
    io.observe(layer);
    restore.push(()=>io.disconnect());
  }
  media.addEventListener('change',update);
  restore.push(()=>media.removeEventListener('change',update));
  painted.set(el,state);
  return state;
}

export function clearSurface(el) {
  const state=painted.get(el);
  if(!state)return;
  pendingSurfaces.delete(state)
  for(const dispose of state.restore)dispose();
  state.layer.remove();
  painted.delete(el);
}

export function paintSurface(el,config={}) {
  let state=painted.get(el);
  if(state && state.layer.parentNode!==el) {
    clearSurface(el);
    state=null;
  }
  const settings={dark:config.dark===true};
  for(const [key,value] of Object.entries({radius:18,opacity:0,frost:0,highlight:17,shadow:59,refraction:66})) {
    const input=Number(config[key]??value);
    settings[key]=Number.isFinite(input)?Math.max(0,Math.min(input,key==='radius'?999:100)):value;
  }
  const key=JSON.stringify(settings);
  if(state?.key===key)return;
  state??=makeState(el);
  state.key=key;
  state.settings=settings;
  draw(state);
}
