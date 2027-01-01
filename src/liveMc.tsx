import {useEffect,useRef,useState} from 'react'

type McSource={
 cap:number|null
 fdv:number|null
 fast?:{
  cap?:number|null
  fdv?:number|null
 }
}

export function liveMarketCap(row:McSource){
 const fast=row.fast?.cap??row.fast?.fdv??null
 if(fast!==null&&fast>0)return fast
 return row.cap??row.fdv??null
}

/** Padre / pump list: $124K, $9.1K, $2.5M */
export function moneyPadreMc(n:number|null){
 if(n===null)return '—'
 const v=Math.abs(n)
 if(v>=1_000_000){
  const m=n/1_000_000
  const text=m>=10?m.toFixed(1):m.toFixed(2)
  return '$'+text.replace(/\.0$/,'')+'M'
 }
 if(v>=10_000)return '$'+Math.round(n/1000)+'K'
 if(v>=1_000)return '$'+(n/1000).toFixed(1).replace(/\.0$/,'')+'K'
 if(v>=1)return '$'+Math.round(n)
 return '$'+n.toFixed(2)
}

/** Pump.fun-style cap: $5.7k, $42.3k, $1.2M */
export function moneyLiveMc(n:number|null){
 if(n===null)return '—'
 const v=Math.abs(n)
 if(v>=1_000_000){
  const m=n/1_000_000
  const text=m>=10?m.toFixed(1):m.toFixed(2)
  return '$'+text.replace(/\.0+$/,'')+'M'
 }
 if(v>=1_000)return '$'+(n/1_000).toFixed(1)+'k'
 if(v>=1)return '$'+n.toFixed(0)
 return '$'+n.toFixed(2)
}

function useAnimatedMc(target:number|null){
 const [display,setDisplay]=useState(target)
 const displayRef=useRef(target)
 const frame=useRef(0)

 useEffect(()=>{
  displayRef.current=display
 },[display])

 useEffect(()=>{
  if(target===null){
   setDisplay(null)
   return
  }

  const from=displayRef.current??target
  if(from===null||Math.abs(from-target)<0.5){
   setDisplay(target)
   return
  }

  cancelAnimationFrame(frame.current)
  const start=performance.now()
  const duration=380

  const run=(now:number)=>{
   const t=Math.min(1,(now-start)/duration)
   const eased=1-Math.pow(1-t,3)
   setDisplay(from+(target-from)*eased)
   if(t<1)frame.current=requestAnimationFrame(run)
   else setDisplay(target)
  }

  frame.current=requestAnimationFrame(run)
  return ()=>cancelAnimationFrame(frame.current)
 },[target])

 return display
}

function useMcTick(cap:number|null){
 const prev=useRef<number|null>(null)
 const [tick,setTick]=useState<'up'|'down'|null>(null)

 useEffect(()=>{
  if(cap===null)return
  const last=prev.current
  if(last!==null&&last>0&&Math.abs(cap-last)>=0.5){
   setTick(cap>last?'up':'down')
   const t=window.setTimeout(()=>setTick(null),1100)
   prev.current=cap
   return ()=>window.clearTimeout(t)
  }
  prev.current=cap
 },[cap])

 return tick
}

function mcValueClass(tick:'up'|'down'|null){
 return [
  tick==='up'?'mc-flash-up mc-tick-up':'',
  tick==='down'?'mc-flash-down mc-tick-down':''
 ].filter(Boolean).join(' ')
}

/** Feed cards + panels */
export function LiveMcDisplay({
 cap,label='MC'
}:{
 cap:number|null
 label?:string
}){
 const shown=useAnimatedMc(cap)
 const tick=useMcTick(cap)

 return <div className="mc-stat">
  <small>{label}</small>
  <div className="mc-stat-line">
   <strong className={mcValueClass(tick)}>
    {moneyLiveMc(shown)}
   </strong>
   {tick==='up'&&<span className="mc-arrow green">↑</span>}
   {tick==='down'&&<span className="mc-arrow red">↓</span>}
  </div>
 </div>
}

/** Coin page metric tile */
export function LiveMcMetric({
 cap,label
}:{
 cap:number|null
 label:string
}){
 const shown=useAnimatedMc(cap)
 const tick=useMcTick(cap)

 return <>
  <small>{label}</small>
  <h3 className={'live-mc-metric '+mcValueClass(tick)}>
   {moneyLiveMc(shown)}
   {tick==='up'&&<span className="mc-arrow green"> ↑</span>}
   {tick==='down'&&<span className="mc-arrow red"> ↓</span>}
  </h3>
 </>
}

/** Trending list — MC on top, window % below (padre.gg). */
export function LiveMcPadre({
 cap,changePct
}:{
 cap:number|null
 changePct:number|null
}){
 const shown=useAnimatedMc(cap)
 const tick=useMcTick(cap)
 const pct=changePct

 return <div className="padre-mc">
  <strong className={mcValueClass(tick)}>
   {moneyPadreMc(shown)}
  </strong>
  {pct!==null&&
   <span className={
    'padre-mc-pct '+(pct>=0?'green':'red')
   }>
    {pct>=0?'+':''}{pct.toFixed(1)}%
   </span>
  }
 </div>
}

/** Top ticker chips */
export function LiveMcInline({cap}:{cap:number|null}){
 const shown=useAnimatedMc(cap)
 const tick=useMcTick(cap)

 return <span className={'live-mc-inline '+mcValueClass(tick)}>
  {moneyLiveMc(shown)}
 </span>
}