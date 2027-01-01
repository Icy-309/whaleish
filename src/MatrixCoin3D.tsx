import {motion,useMotionValue,useReducedMotion,useSpring,useTransform} from 'motion/react'
import {useRef} from 'react'

export default function MatrixCoin3D({
 src,tone,active,spinning
}:{
 src:string
 tone:'red'|'blue'
 active?:boolean
 spinning:boolean
}){
 const ref=useRef<HTMLDivElement>(null)
 const reduce=useReducedMotion()
 const tiltX=useMotionValue(0)
 const tiltY=useMotionValue(0)
 const smoothX=useSpring(tiltX,{stiffness:160,damping:20})
 const smoothY=useSpring(tiltY,{stiffness:160,damping:20})
 const glareX=useTransform(smoothY,v=>v*1.2)
 const glareY=useTransform(smoothX,v=>v*1)

 function onMove(e:React.PointerEvent){
  if(reduce)return
  const el=ref.current
  if(!el)return
  const r=el.getBoundingClientRect()
  const px=(e.clientX-r.left)/r.width-.5
  const py=(e.clientY-r.top)/r.height-.5
  tiltY.set(px*18)
  tiltX.set(-py*14)
 }

 function onLeave(){
  tiltX.set(0)
  tiltY.set(0)
 }

 return <div
  className={'matrix-coin-stage matrix-coin-stage--'+tone+(active?' matrix-coin-stage--active':'')}
  ref={ref}
  onPointerMove={onMove}
  onPointerLeave={onLeave}
 >
  <div className="matrix-coin-reflection" aria-hidden/>
  <motion.div
   className="matrix-coin-tilt"
   style={{rotateX:smoothX,rotateY:smoothY}}
  >
   <motion.div
    className="matrix-coin-spin"
    animate={spinning&&!reduce?{rotateY:360}:undefined}
    transition={{duration:8,repeat:Infinity,ease:'linear'}}
   >
    <div className="matrix-coin-3d">
     <div className="matrix-coin-face matrix-coin-face--front">
      <img src={src} alt="" draggable={false}/>
     </div>
     <div className="matrix-coin-rim" aria-hidden/>
     <div className="matrix-coin-face matrix-coin-face--back">
      <img src={src} alt="" draggable={false}/>
     </div>
    </div>
   </motion.div>
  </motion.div>
  <motion.div className="matrix-coin-glare" style={{x:glareX,y:glareY}} aria-hidden/>
 </div>
}
