import type {MarketRow} from './MarketBoard'
import {httpsTokenImage} from './tokenImages'

export function rowHasDisplayImage(row:MarketRow){
 return Boolean(httpsTokenImage(row.image))
}

export function rowHasLiveQuote(row:MarketRow){
 const price=row.fast?.price??row.price
 return price!==null&&Number.isFinite(price)&&price>0
}

/** Gate feed cards: no placeholders or “loading” copy — drop in when complete. */
export function isFeedReady(
 row:MarketRow,
 imageDecoded:boolean
){
 if(row.pending)return false
 if(!rowHasDisplayImage(row))return false
 if(!imageDecoded)return false
 if(!rowHasLiveQuote(row))return false
 if(!row.pool)return false

 if(row.name==='New token'){
  const stub=row.mint.slice(0,4).toUpperCase()
  if(row.symbol===stub)return false
 }

 return true
}

function trendingDisplayPrice(row:MarketRow){
 const fast=row.fast?.price
 if(fast!==null&&fast!==undefined
  &&Number.isFinite(fast)&&fast>0)return fast
 const base=row.price
 if(base!==null&&Number.isFinite(base)&&base>0)return base
 return null
}

/** Trending: match Padre — Gecko price ok; avatar can load async. */
export function isTrendingFeedReady(row:MarketRow){
 if(row.pending)return false
 if(!row.pool)return false
 const price=trendingDisplayPrice(row)
 if(price===null)return false
 if(row.name==='New token'){
  const stub=row.mint.slice(0,4).toUpperCase()
  if(row.symbol===stub)return false
 }
 return true
}

export function preloadTokenImage(
 url:string,
 onDone:(ok:boolean)=>void
){
 const img=new Image()
 img.referrerPolicy='no-referrer'
 img.onload=()=>onDone(true)
 img.onerror=()=>onDone(false)
 img.src=url
}