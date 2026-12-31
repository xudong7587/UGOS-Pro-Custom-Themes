// Free Layout's classic Dock. UGOS supplies its own app IDs, visibility
// and pin order. Only the geometry and the glass finish have defaults here.
export function dockConfig() {
  return {
    size: 80, spacing: 6, padding: 13, inset: 14, iconRadius: 24,
    opacity: 14, frost: 42, highlight: 22, shadow: 45, refraction: 66
  }
}

export function dockOrder(pins,id,target){
  const from=pins.indexOf(id),to=pins.indexOf(target)
  if(from<0||to<0||from===to)return pins
  const next=[...pins]
  next.splice(from,1)
  next.splice(to,0,id)
  return next
}

// Use a card ID as the insertion anchor so filtering a group or hiding
// overflow entries cannot shift unrelated pins.
export function dockInsert(pins,id,before){
  if(before===id)return pins
  const rest=pins.filter(k=>k!==id)
  const at=rest.indexOf(before)
  rest.splice(at<0?rest.length:at,0,id)
  return rest.length===pins.length&&rest.every((key,i)=>pins[i]===key)?pins:rest
}

// Fit the row by reducing gaps before shrinking its touch targets. The
// caller reserves one column for More when the UGOS grid has overflow.
export function dockLayout(count,settings,grid,phone,viewport){
  const limit=phone?(count>4?3:4):Math.max(1,Math.floor(grid.cols))
  const visible=Math.min(count,limit)
  const overflow=count>visible,slots=Math.max(1,visible+Number(overflow))
  const {inset,padding,iconRadius:corner}=settings
  const side=Math.min(inset,Math.max(0,Math.floor((viewport-(phone?5:6)*44)/2)))
  const available=Math.max(1,Math.floor(Math.min(viewport-2*side,grid.width)))
  const pad=Math.min(padding,Math.max(0,Math.floor((available-slots*32)/2)))
  const room=available-2*pad
  const spacing=slots===1?0:Math.min(settings.spacing,Math.max(0,Math.floor((room-slots*44)*64/(slots-1))/64))
  const gaps=spacing*(slots-1)
  const slot=Math.min(Math.max(settings.size,44),Math.floor((room-gaps)*64/slots)/64)
  const size=Math.min(settings.size,slots===1?slot:Math.max(1,slot-Math.max(0,4-spacing)))
  const width=Math.round(slot*slots+gaps+2*pad)
  const height=slot+2*pad
  const iconRadius=size*corner/100
  const inside=iconRadius+(slot-size)/2
  const radius=inside+pad
  return {visible,overflow,available,width,pad,inset,spacing,slot,size,height,radius,inside}
}

// The pointer drives a smooth wave from untransformed slot centres across
// the artwork and its neighbours, with no layout changes or idle animation.
export function magnifier(nav,icons,signal){
  const motion=matchMedia('(any-hover:hover) and (any-pointer:fine) and (prefers-reduced-motion:no-preference)')
  let buttons=[],frame=0,x,layout,hoverMotion=false
  function reset(){
    cancelAnimationFrame(frame);frame=0
    if(!nav.hasAttribute('magnifying'))return
    nav.removeAttribute('magnifying')
    nav.style.removeProperty('--stretch')
    for(const btn of buttons){
      for(const prop of ['--push','--lift','--scale','z-index'])btn.style.removeProperty(prop)
    }
  }
  function paint(){
    frame=0
    const {slot,size,pad,width,spacing}=layout
    const pitch=slot+spacing
    const weights=buttons.map((btn,i)=>{
      const center=pad+slot/2+i*pitch
      return (1+Math.cos(Math.min(1,Math.abs(center-x)/(2.4*pitch))*Math.PI))/2
    })
    const total=weights.reduce((sum,value)=>sum+value,0)*size
    const gain=Math.max(0,Math.min(.46,(Math.min(innerWidth-width-6,layout.available-width)+pad*2)/Math.max(1,total)))
    nav.style.setProperty('--stretch',String(Math.min(layout.available/width,1+total*gain/width)))
    let shift=-total*gain/2
    hoverMotion=true
    nav.setAttribute('magnifying','')
    buttons.forEach((btn,i)=>{
      const factor=weights[i]*gain
      btn.style.setProperty('--push',(shift+size*factor/2).toFixed(2)+'px')
      btn.style.setProperty('--lift',(-size*factor*.22).toFixed(2)+'px')
      btn.style.setProperty('--scale',(1+factor).toFixed(3))
      btn.style.zIndex=String(Math.round(weights[i]*100))
      shift+=size*factor
    })
  }
  nav.onpointermove=e=>{
    if(!motion.matches||!icons.hasAttribute('zoom')||e.pointerType!=='mouse'||e.buttons||nav.querySelector('[aria-expanded=true]'))return reset()
    x=e.clientX-nav.getBoundingClientRect().left
    if(!frame)frame=requestAnimationFrame(paint)
  }
  nav.onpointerleave=nav.onpointerdown=reset
  motion.addEventListener('change',reset,{signal})
  window.addEventListener('blur',reset,{signal})
  signal.addEventListener('abort',reset)
  return geometry=>{
    reset()
    // Do not carry a hover transform from a wider row into a new viewport.
    if(hoverMotion&&layout&&layout.width!==geometry.width){
      hoverMotion=false
      for(const effect of nav.getAnimations({subtree:true})){
        if(effect.transitionProperty==='transform')effect.cancel()
      }
    }
    layout=geometry
    buttons=[...icons.children,...nav.querySelectorAll(':scope > button:not([hidden])')]
  }
}
