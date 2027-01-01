import type {ReactNode} from 'react'

type IconProps={
 size?:number
 filled?:boolean
}

function Svg({
 size=18,
 children
}:{
 size?:number
 children:ReactNode
}){
 return <svg
  width={size}
  height={size}
  viewBox="0 0 24 24"
  fill="none"
  aria-hidden="true"
  className="ip-icon"
 >
  {children}
 </svg>
}

export function PulseIcon({size=18,filled=false}:IconProps){
 return <Svg size={size}>
  <path
   d="M3.5 12.5h3.2l1.7-5.2 2.6 9.4 2.1-6.4 1.5 2.2H20.5"
   stroke="currentColor"
   strokeWidth="1.9"
   strokeLinecap="round"
   strokeLinejoin="round"
  />
  {filled&&
   <circle cx="12" cy="12" r="9.2" fill="currentColor" opacity=".12"/>
  }
 </Svg>
}

export function TrendIcon({size=18,filled=false}:IconProps){
 return <Svg size={size}>
  <path
   d="M4 16.5 9.2 11l3.1 3.1L20 6.5"
   stroke="currentColor"
   strokeWidth="1.9"
   strokeLinecap="round"
   strokeLinejoin="round"
  />
  <path
   d="M14.2 6.5H20V12"
   stroke="currentColor"
   strokeWidth="1.9"
   strokeLinecap="round"
   strokeLinejoin="round"
  />
  {filled&&
   <path d="M4 18.5h16" stroke="currentColor" strokeWidth="1.6" opacity=".35"/>
  }
 </Svg>
}

export function StarIcon({size=18,filled=false}:IconProps){
 return <Svg size={size}>
  <path
   d="M12 3.6 14.4 9l5.8.5-4.4 3.8 1.4 5.6L12 16.2 6.8 18.9l1.4-5.6L3.8 9.5 9.6 9 12 3.6Z"
   stroke="currentColor"
   strokeWidth="1.8"
   strokeLinejoin="round"
   fill={filled?'currentColor':'none'}
  />
 </Svg>
}

export function PieIcon({size=18,filled=false}:IconProps){
 return <Svg size={size}>
  <path
   d="M12 3.5A8.5 8.5 0 1 0 20.5 12H12V3.5Z"
   stroke="currentColor"
   strokeWidth="1.8"
   fill={filled?'currentColor':'none'}
   opacity={filled?.9:1}
  />
  <path
   d="M13.4 3.7A8.5 8.5 0 0 1 20.3 10.6H13.4V3.7Z"
   fill="currentColor"
   opacity={filled?1:.85}
  />
 </Svg>
}

export function SearchIcon({size=18}:IconProps){
 return <Svg size={size}>
  <circle cx="11" cy="11" r="6.2" stroke="currentColor" strokeWidth="1.9"/>
  <path d="M16 16.2 20.2 20.4" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round"/>
 </Svg>
}

export function GridIcon({size=18}:IconProps){
 return <Svg size={size}>
  <rect x="4" y="4" width="6.4" height="6.4" rx="1.6" stroke="currentColor" strokeWidth="1.8"/>
  <rect x="13.6" y="4" width="6.4" height="6.4" rx="1.6" stroke="currentColor" strokeWidth="1.8"/>
  <rect x="4" y="13.6" width="6.4" height="6.4" rx="1.6" stroke="currentColor" strokeWidth="1.8"/>
  <rect x="13.6" y="13.6" width="6.4" height="6.4" rx="1.6" stroke="currentColor" strokeWidth="1.8"/>
 </Svg>
}

export function DownloadIcon({size=18}:IconProps){
 return <Svg size={size}>
  <path d="M12 4.5v10.2" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round"/>
  <path d="M8.2 11.4 12 15.2l3.8-3.8" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"/>
  <path d="M5 18.8h14" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round"/>
 </Svg>
}

export function PauseIcon({size=18}:IconProps){
 return <Svg size={size}>
  <rect x="7" y="5.5" width="3.2" height="13" rx="1" fill="currentColor"/>
  <rect x="13.8" y="5.5" width="3.2" height="13" rx="1" fill="currentColor"/>
 </Svg>
}

export function PlayIcon({size=18}:IconProps){
 return <Svg size={size}>
  <path d="M8 6.2v11.6L18.2 12 8 6.2Z" fill="currentColor"/>
 </Svg>
}

export function LiveIcon({size=18}:IconProps){
 return <Svg size={size}>
  <circle cx="12" cy="12" r="3.1" fill="currentColor"/>
  <circle cx="12" cy="12" r="6.4" stroke="currentColor" strokeWidth="1.6" opacity=".45"/>
 </Svg>
}

export function CopyIcon({size=18}:IconProps){
 return <Svg size={size}>
  <rect x="8.2" y="8.2" width="10.2" height="10.2" rx="2" stroke="currentColor" strokeWidth="1.8"/>
  <path d="M15.6 8.2V6.6A2.1 2.1 0 0 0 13.5 4.5H6.6A2.1 2.1 0 0 0 4.5 6.6v6.9A2.1 2.1 0 0 0 6.6 15.6h1.6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
 </Svg>
}

export const pageIcons=[PulseIcon,TrendIcon,StarIcon,PieIcon]
