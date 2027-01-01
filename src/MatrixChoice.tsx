import {useCallback,useEffect,useRef,useState} from 'react'
import {motion,useReducedMotion} from 'motion/react'
import MatrixGlovedHand from './MatrixGlovedHand'
import MatrixCoin3D from './MatrixCoin3D'
import {markMatrixPassed} from './sessionGate'
import './MatrixChoice.css'

const COMMUNITY_URL='https://t.me/+oBgfnEhTbmVhMzhh'
const PILL_IMGS=['/whaleish-pill-red.jpg','/whaleish-pill-blue.jpg']

type BootTone='app'|'community'
type Win=Window&{
 __ipStartBoot?:(tone:BootTone|(()=>void),done?:()=>void)=>void
 __ipDismissBoot?:()=>void
}

function MatrixRain({paused}:{paused:boolean}){
 const ref=useRef<HTMLCanvasElement>(null)
 const reduce=useReducedMotion()
 const pauseRef=useRef(paused)
 pauseRef.current=paused

 useEffect(()=>{
  const canvas=ref.current
  if(!canvas)return
  const ctx=canvas.getContext('2d')
  if(!ctx)return

  let raf=0
  let w=0
  let h=0
  const cols:number[]=[]
  const chars='ｦｱｳｴｵｶｷｸｹｺｻｼｽｾｿ0123456789ABCDEF$WHALE'
  const fontSize=14
  const staticRain=!!reduce

  function resize(){
   if(!canvas||!ctx)return
   const dpr=Math.min(window.devicePixelRatio||1,1.75)
   w=window.innerWidth
   h=window.innerHeight
   canvas.width=Math.floor(w*dpr)
   canvas.height=Math.floor(h*dpr)
   canvas.style.width=w+'px'
   canvas.style.height=h+'px'
   ctx.setTransform(dpr,0,0,dpr,0,0)
   const count=Math.floor(w/fontSize)
   cols.length=0
   for(let i=0;i<count;i++){
    cols[i]=Math.random()*h
   }
  }

  function draw(){
   if(!ctx)return
   if(pauseRef.current||document.hidden){
    raf=requestAnimationFrame(draw)
    return
   }
   ctx.fillStyle='rgba(2,8,4,.09)'
   ctx.fillRect(0,0,w,h)
   if(!staticRain){
    ctx.font=fontSize+'px "Share Tech Mono",monospace'
    for(let i=0;i<cols.length;i++){
     const ch=chars[Math.floor(Math.random()*chars.length)]
     const x=i*fontSize
     const y=cols[i]
     const grad=ctx.createLinearGradient(x,y-fontSize*8,x,y)
     grad.addColorStop(0,'rgba(0,255,70,0)')
     grad.addColorStop(1,'#6dffb0')
     ctx.fillStyle=grad
     ctx.fillText(ch,x,y)
     if(y>h&&Math.random()>.975)cols[i]=0
     cols[i]+=fontSize*.82
    }
   }else{
    ctx.fillStyle='rgba(80,255,140,.12)'
    for(let x=0;x<w;x+=fontSize*2){
     for(let y=0;y<h;y+=fontSize*3){
      ctx.fillRect(x,y,1,fontSize*2)
     }
    }
   }
   raf=requestAnimationFrame(draw)
  }

  resize()
  draw()
  window.addEventListener('resize',resize)
  return ()=>{
   cancelAnimationFrame(raf)
   window.removeEventListener('resize',resize)
  }
 },[reduce])

 return <canvas className="matrix-rain" ref={ref} aria-hidden/>
}

function useSceneFit(){
 const wrapRef=useRef<HTMLDivElement>(null)
 const sceneRef=useRef<HTMLDivElement>(null)
 const [scale,setScale]=useState(1)

 useEffect(()=>{
  function fit(){
   const wEl=wrapRef.current
   const sEl=sceneRef.current
   if(!wEl||!sEl)return
   const sw=sEl.offsetWidth
   const sh=sEl.offsetHeight
   if(!sw||!sh)return
   const s=Math.min(1,(wEl.clientWidth-6)/sw,(wEl.clientHeight-6)/sh)
   setScale(s)
  }
  fit()
  const ro=new ResizeObserver(fit)
  const wEl=wrapRef.current
  const sEl=sceneRef.current
  if(wEl)ro.observe(wEl)
  if(sEl)ro.observe(sEl)
  window.addEventListener('resize',fit)
  return ()=>{
   ro.disconnect()
   window.removeEventListener('resize',fit)
  }
 },[])

 return {wrapRef,sceneRef,scale}
}

function PillOffering({
 tone,src,label,tag,onPick,autoFocus,side,spinning,choosing
}:{
 tone:'red'|'blue'
 src:string
 label:string
 tag:string
 onPick:()=>void
 autoFocus?:boolean
 side:'left'|'right'
 spinning:boolean
 choosing:boolean
}){
 const aria=tone==='red'
  ?'Red pill — enter WHALEISH Paper trading app'
  :'Blue pill — join the Whaleish community on Telegram'

 return <motion.div
  className={'matrix-offering matrix-offering--'+tone}
  initial={{opacity:0,y:36}}
  animate={{opacity:1,y:0}}
  transition={{duration:.85,delay:side==='left'?0:.15}}
 >
  <div className="matrix-offering__float">
   {tone==='red'&&<div className="matrix-fx matrix-fx--ember" aria-hidden/>}
   {tone==='blue'&&<div className="matrix-fx matrix-fx--bolt" aria-hidden/>}

   <button
    type="button"
    className={'matrix-pill-hit matrix-pill-hit--'+tone+(autoFocus?' matrix-pill-hit--focus':'')+(choosing?' matrix-pill-hit--choose':'')}
    onClick={onPick}
    aria-label={aria}
   >
    <span className="matrix-pill__aura" aria-hidden/>
    <MatrixCoin3D
     src={src}
     tone={tone}
     active={autoFocus}
     spinning={spinning}
    />
   </button>
  </div>

  <MatrixGlovedHand side={side}/>

  <div className="matrix-offering__copy">
   <span className="matrix-pill__cap">{label}</span>
   <small>{tag}</small>
  </div>
 </motion.div>
}

export default function MatrixChoice({onEnterApp}:{
 onEnterApp:()=>void
}){
 const w=window as Win
 const [exiting,setExiting]=useState(false)
 const [choosing,setChoosing]=useState<'red'|'blue'|null>(null)
 const [spinning,setSpinning]=useState(true)
 const {wrapRef,sceneRef,scale}=useSceneFit()
 const reduce=useReducedMotion()

 useEffect(()=>{
  PILL_IMGS.forEach(src=>{const i=new Image();i.src=src})
 },[])

 const beginExit=useCallback((tone:'red'|'blue',boot:BootTone,after:()=>void)=>{
  setChoosing(tone)
  setSpinning(false)
  setExiting(true)
  setTimeout(()=>{
   onEnterApp()
   if(w.__ipStartBoot){
    w.__ipStartBoot(boot,after)
    return
   }
   setTimeout(after,2400)
  },reduce?120:380)
 },[onEnterApp,reduce,w])

 const chooseApp=useCallback(()=>{
  if(choosing)return
  markMatrixPassed()
  beginExit('red','app',()=>w.__ipDismissBoot?.())
 },[beginExit,choosing,w])

 const chooseCommunity=useCallback(()=>{
  if(choosing)return
  beginExit('blue','community',()=>{
   window.location.href=COMMUNITY_URL
  })
 },[beginExit,choosing])

 useEffect(()=>{
  const onKey=(e:KeyboardEvent)=>{
   if(choosing||exiting)return
   if(e.key==='ArrowLeft'||e.key==='1')chooseApp()
   if(e.key==='ArrowRight'||e.key==='2')chooseCommunity()
  }
  window.addEventListener('keydown',onKey)
  return ()=>window.removeEventListener('keydown',onKey)
 },[chooseApp,chooseCommunity,choosing,exiting])

 return <div
  className={'matrix-gate'+(exiting?' matrix-gate--exit':'')}
  role="dialog"
  aria-modal="true"
  aria-label="Choose red pill or blue pill"
 >
  <MatrixRain paused={exiting}/>
  <div className="matrix-floor" aria-hidden/>
  <div className="matrix-vignette" aria-hidden/>

  <header className="matrix-head">
   <motion.p
    className="matrix-quote"
    initial={{opacity:0}}
    animate={{opacity:1}}
    transition={{delay:.3,duration:.9}}
   >
    This is your last chance. After this, there is no turning back.
   </motion.p>

   <motion.h1
    className={reduce?undefined:'matrix-title-glitch'}
    initial={{opacity:0,y:-10}}
    animate={{opacity:1,y:0}}
    transition={{duration:1}}
   >
    <span className="matrix-title-main">Whaleish Cabal</span>
    <span className="matrix-title-sub">Red pill · Blue pill</span>
   </motion.h1>
  </header>

  <div className="matrix-scene-wrap" ref={wrapRef}>
   <motion.div
    className="matrix-scene"
    ref={sceneRef}
    style={{scale}}
   >
    <PillOffering
     tone="red"
     side="left"
     src="/whaleish-pill-red.jpg"
     label="Red pill"
     tag="Enter the app"
     onPick={chooseApp}
     spinning={spinning}
     choosing={choosing==='red'}
    />
    <PillOffering
     tone="blue"
     side="right"
     src="/whaleish-pill-blue.jpg"
     label="Blue pill"
     tag="Join the community"
     onPick={chooseCommunity}
     autoFocus
     spinning={spinning}
     choosing={choosing==='blue'}
    />
   </motion.div>
  </div>

  <p className="matrix-hint">← → or 1 / 2 · coins spin in 3D</p>
 </div>
}