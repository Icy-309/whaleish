export const MATRIX_SESSION_KEY='ip-matrix-passed'
export const LAST_ROUTE_KEY='ip-last-route'
export const BOOT_SESSION_KEY='ip-boot-session'
export const DEFAULT_ROUTE='home'

export function matrixNeeded(){
 try{
  return sessionStorage.getItem(MATRIX_SESSION_KEY)!=='1'
 }catch{
  return true
 }
}

export function markMatrixPassed(){
 try{
  sessionStorage.setItem(MATRIX_SESSION_KEY,'1')
 }catch{}
}

export function markBootSession(){
 try{
  sessionStorage.setItem(BOOT_SESSION_KEY,'1')
 }catch{}
}

export function bootNeededThisSession(){
 try{
  return sessionStorage.getItem(BOOT_SESSION_KEY)!=='1'
 }catch{
  return true
 }
}

export function readLastRoute(){
 try{
  const r=sessionStorage.getItem(LAST_ROUTE_KEY)
  if(r)return r
 }catch{}
 return DEFAULT_ROUTE
}

export function saveLastRoute(route:string){
 const base=route.split('/market/')[0]||DEFAULT_ROUTE
 if(!base)return
 try{sessionStorage.setItem(LAST_ROUTE_KEY,base)}catch{}
}

export function routePageKey(base:string){
 const b=base.toLowerCase()
 if(b==='desk'||b==='home')return'trending'
 if(b==='futures')return'perps'
 return b
}