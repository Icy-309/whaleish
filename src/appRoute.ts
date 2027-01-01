import {readLastRoute} from './sessionGate'

function stripLeadingSlash(s:string){
 return s.replace(/^\/+/,'')
}

/** Path segment after the origin, e.g. `pulse` or `trending/market/abc`. */
export function readAppRoute(){
 return stripLeadingSlash(location.pathname)
}

function pathForRoute(route:string){
 const r=stripLeadingSlash(route)
 return r?'/'+r:'/'
}

/** Move legacy `#/pulse` URLs to `/pulse` once. */
export function migrateHashRoute(){
 const hash=location.hash
 if(!hash||hash==='#')return false
 const from=stripLeadingSlash(hash.slice(1))
 if(!from)return false
 history.replaceState(null,'',pathForRoute(from))
 location.hash=''
 return true
}

/** Ensure `/` becomes `/home` (or last remembered tab). */
export function ensureAppPath(){
 if(migrateHashRoute())return
 const path=readAppRoute()
 if(!path){
  history.replaceState(null,'',pathForRoute(readLastRoute()))
 }
}

export function setAppRoute(route:string,replace=false){
 const url=pathForRoute(route)
 if(replace)history.replaceState(null,'',url)
 else history.pushState(null,'',url)
}

export function listenAppRoute(onRoute:()=>void){
 const onPop=()=>onRoute()
 window.addEventListener('popstate',onPop)
 return ()=>window.removeEventListener('popstate',onPop)
}

export function appRouteFromLocation(){
 const path=readAppRoute()
 return path||readLastRoute()
}