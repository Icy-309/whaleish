import {motion} from 'motion/react'

export default function MatrixGlovedHand({side}:{
 side:'left'|'right'
}){
 const flip=side==='left'

 return <motion.div
  className={'matrix-hand matrix-hand--'+side}
  initial={{opacity:0,y:48}}
  animate={{opacity:1,y:0}}
  transition={{duration:1,delay:flip?0:.12}}
 >
  <motion.svg
   viewBox="0 0 240 360"
   className="matrix-hand__svg"
   style={flip?{transform:'scaleX(-1)'}:undefined}
   animate={{y:[0,-10,0],rotateZ:flip?[-1.5,1.5,-1.5]:[1.5,-1.5,1.5]}}
   transition={{duration:4.2,repeat:Infinity,ease:'easeInOut'}}
   aria-hidden
  >
   <defs>
    <linearGradient id={'sleeve-'+side} x1="0" y1="0" x2="1" y2="1">
     <stop offset="0%" stopColor="#0a0a0c"/>
     <stop offset="45%" stopColor="#1a1a22"/>
     <stop offset="100%" stopColor="#050508"/>
    </linearGradient>
    <linearGradient id={'glove-'+side} x1=".2" y1="0" x2=".8" y2="1">
     <stop offset="0%" stopColor="#2e2e38"/>
     <stop offset="35%" stopColor="#121218"/>
     <stop offset="100%" stopColor="#08080c"/>
    </linearGradient>
    <radialGradient id={'palm-'+side} cx="50%" cy="38%" r="55%">
     <stop offset="0%" stopColor="#3d3d4a"/>
     <stop offset="100%" stopColor="#101015"/>
    </radialGradient>
    <filter id={'hand-shadow-'+side} x="-30%" y="-20%" width="160%" height="160%">
     <feDropShadow dx="0" dy="14" stdDeviation="12" floodColor="#000" floodOpacity=".75"/>
    </filter>
   </defs>

   <g filter={'url(#hand-shadow-'+side+')'}>
    <path
     fill={'url(#sleeve-'+side+')'}
     d="M48 358 L192 358 L176 210 Q120 198 64 210 Z"
    />
    <path
     fill={'url(#glove-'+side+')'}
     d="M58 215 Q120 188 182 215 L198 128 Q176 92 120 88 Q64 92 42 128 Z"
    />
    <ellipse cx="120" cy="168" rx="72" ry="54" fill={'url(#palm-'+side+')'}/>

    <motion.g
     animate={{rotate:[0,-4,0]}}
     transition={{duration:3.1,repeat:Infinity,delay:.1}}
     style={{transformOrigin:'92px 118px'}}
    >
     <path fill="#15151c" d="M52 118 Q48 52 64 28 Q78 18 88 34 Q92 72 92 118 Z"/>
     <path fill="#22222c" d="M58 118 Q56 62 68 42 Q74 36 80 48 Q82 78 84 118 Z"/>
    </motion.g>

    <motion.g
     animate={{rotate:[0,-3,0]}}
     transition={{duration:2.8,repeat:Infinity,delay:.2}}
     style={{transformOrigin:'108px 108px'}}
    >
     <path fill="#15151c" d="M88 108 Q86 38 98 14 Q108 4 116 22 Q118 62 118 108 Z"/>
    </motion.g>

    <motion.g
     animate={{rotate:[0,-2.5,0]}}
     transition={{duration:2.6,repeat:Infinity,delay:.35}}
     style={{transformOrigin:'128px 104px'}}
    >
     <path fill="#15151c" d="M112 104 Q114 28 126 8 Q136 0 142 18 Q140 58 138 104 Z"/>
    </motion.g>

    <motion.g
     animate={{rotate:[0,-2,0]}}
     transition={{duration:2.9,repeat:Infinity,delay:.45}}
     style={{transformOrigin:'148px 112px'}}
    >
     <path fill="#15151c" d="M136 112 Q142 44 152 24 Q160 18 166 36 Q162 74 158 112 Z"/>
    </motion.g>

    <motion.g
     animate={{rotate:[0,-5,0]}}
     transition={{duration:3.3,repeat:Infinity,delay:.55}}
     style={{transformOrigin:'172px 128px'}}
    >
     <path fill="#15151c" d="M158 128 Q168 72 178 52 Q188 46 190 64 Q184 98 176 132 Z"/>
    </motion.g>

    <path
     fill="rgba(255,255,255,.06)"
     d="M72 168 Q120 140 168 168 Q150 198 120 206 Q90 198 72 168 Z"
    />
    <ellipse cx="120" cy="198" rx="34" ry="18" fill="rgba(0,0,0,.45)"/>
   </g>
  </motion.svg>
  <div className="matrix-hand__glow" aria-hidden/>
 </motion.div>
}