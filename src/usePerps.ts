import {useEffect,useMemo,useRef,useState} from 'react'
import type {MarketRow} from './MarketBoard'
import {FUTURES_MIN_PAIR_LIQ_USD} from './futuresMarkets'
import {
 PERP_ERROR,PERP_FEE,PERP_MAX_LEV,PERP_MAX_POSITIONS,PERP_START,
 FUNDING_8H,FUNDING_MS,MARK_STALE_MS,SOL_STALE_MS,
 accountEquity,applyAutoCloses,closePositionAtMark,emptyLedger,
 isQuoteReady,parseLedger,
 liqPrice,previewOpen,rejectsOppositeSide,
 unrealized,usedMargin,validTpSl,
 type PerpError,type PerpFill,type PerpLedger,
 type PerpPosition,type PerpSide
} from './perpsEngine'

const KEY='ip-perps-ledger-v1'
const SOL='So11111111111111111111111111111111111111112'
const MINT_RE=/^[1-9A-HJ-NP-Za-km-z]{32,44}$/

export type PerpMark={
 usd:number
 sol:number
 received:number
}

export type PerpResult=
 |{ok:true;fill:PerpFill}
 |{ok:false;error:PerpError}

const SOL_USD_CACHE_KEY='ip-perps-sol-usd-v1'

function readCachedSolUsd(){
 try{
  const raw=sessionStorage.getItem(SOL_USD_CACHE_KEY)
  if(!raw)return {usd:0,at:0}
  const parsed=JSON.parse(raw)as{usd?:number;at?:number}
  const usd=Number(parsed.usd)
  const at=Number(parsed.at)
  if(!(usd>0)||!(at>0)||Date.now()-at>SOL_STALE_MS)return {usd:0,at:0}
  return {usd,at}
 }catch{
  return {usd:0,at:0}
 }
}

function readLedger(accountId:string):PerpLedger{
 try{
  const parsed=parseLedger(
   JSON.parse(localStorage.getItem(KEY+':'+accountId)||'null')
  )
  if(parsed)return parsed
 }catch{}
 return emptyLedger()
}

function uid(){
 return Date.now().toString(36)+Math.random().toString(36).slice(2,8)
}

async function fetchUsd(mints:string[],signal:AbortSignal){
 const out:Record<string,number>={}
 if(!mints.length)return out

 const batches:string[][]=[]
 for(let i=0;i<mints.length;i+=20){
  batches.push(mints.slice(i,i+20))
 }

 for(const batch of batches){
  const r=await fetch(
   'https://api.dexscreener.com/tokens/v1/solana/'+batch.join(','),
   {signal}
  )
  if(!r.ok)continue
  const data=await r.json()
  const pairs=Array.isArray(data)?data:[]
  const best=new Map<string,{price:number,liq:number}>()

  for(const p of pairs){
   const mint=String(p.baseToken?.address||'')
   const price=Number(p.priceUsd)
   const liq=Number(p.liquidity?.usd)||0
   if(!mint||!(price>0)||liq<FUTURES_MIN_PAIR_LIQ_USD)continue
   const prev=best.get(mint)
   if(!prev||liq>prev.liq)best.set(mint,{price,liq})
  }

  for(const [mint,row] of best)out[mint]=row.price
 }

 return out
}

export function usePerps(
 accountId:string,
 watchMints:string[],
 rows:MarketRow[]
){
 const accountKey=KEY+':'+accountId
 const [ledger,setLedger]=useState<PerpLedger>(
  ()=>readLedger(accountId)
 )
 const ledgerRef=useRef(ledger)
 ledgerRef.current=ledger

 const cachedSol=readCachedSolUsd()
 const [solUsd,setSolUsd]=useState(cachedSol.usd)
 const [solAt,setSolAt]=useState(cachedSol.at)
 const [usdMarks,setUsdMarks]=useState<Record<string,number>>({})
 const [usdMarkAt,setUsdMarkAt]=useState<Record<string,number>>({})

 const rowMap=useMemo(()=>{
  const map=new Map<string,MarketRow>()
  for(const row of rows)map.set(row.mint,row)
  return map
 },[rows])

 const mintKey=[...new Set([
  ...watchMints,
  ...ledger.positions.map(p=>p.mint)
 ])].filter(m=>MINT_RE.test(m)).sort().join(',')

 useEffect(()=>{
  localStorage.setItem(accountKey,JSON.stringify(ledger))
 },[ledger,accountKey])

 useEffect(()=>{
  ledgerRef.current=readLedger(accountId)
  setLedger(ledgerRef.current)
  setUsdMarks({})
  setUsdMarkAt({})
 },[accountId])

 useEffect(()=>{
  let active=true
  const controller=new AbortController()

  async function loadSol(){
   try{
    const r=await fetch(
     'https://api.dexscreener.com/tokens/v1/solana/'+SOL,
     {signal:controller.signal}
    )
    if(!r.ok)return
    const d=await r.json()
    const pair=Array.isArray(d)
     ?d.find((p:any)=>Number(p.priceUsd)>0):null
    const value=Number(pair?.priceUsd)
    if(active&&value>0){
     const at=Date.now()
     setSolUsd(value)
     setSolAt(at)
     try{
      sessionStorage.setItem(
       SOL_USD_CACHE_KEY,
       JSON.stringify({usd:value,at})
      )
     }catch{}
    }
   }catch{}
  }

  loadSol()
  const timer=window.setInterval(loadSol,30000)
  return ()=>{
   active=false
   controller.abort()
   window.clearInterval(timer)
  }
 },[])

 useEffect(()=>{
  if(!mintKey)return
  let active=true
  let timer=0
  const controller=new AbortController()

  async function load(){
   if(document.hidden){
    timer=window.setTimeout(load,4000)
    return
   }
   try{
    const next=await fetchUsd(
     mintKey.split(','),
     controller.signal
    )
    if(active&&Object.keys(next).length){
     const now=Date.now()
     setUsdMarks(old=>({...old,...next}))
     setUsdMarkAt(old=>{
      const merged={...old}
      for(const mint of Object.keys(next))merged[mint]=now
      return merged
     })
    }
   }catch{}
   if(active)timer=window.setTimeout(load,4000)
  }

  load()
  return ()=>{
   active=false
   controller.abort()
   window.clearTimeout(timer)
  }
 },[mintKey])

 const marks=useMemo(()=>{
  const out:Record<string,PerpMark>={}
  if(!(solUsd>0))return out
  const now=Date.now()
  for(const [mint,usd] of Object.entries(usdMarks)){
   if(usd>0){
    out[mint]={
     usd,
     sol:usd/solUsd,
     received:usdMarkAt[mint]||now
    }
   }
  }
  return out
 },[usdMarks,usdMarkAt,solUsd])

 const solMarks=useMemo(()=>{
  const out:Record<string,number>={}
  for(const [mint,mark] of Object.entries(marks)){
   out[mint]=mark.sol
  }
  return out
 },[marks])

 function commit(next:PerpLedger){
  ledgerRef.current=next
  setLedger(next)
 }

 function closeInternal(
  current:PerpLedger,
  pos:PerpPosition,
  mark:number,
  fraction:number,
  action:PerpFill['action']
 ){
  return closePositionAtMark(current,pos,mark,fraction,action,uid)
 }

 useEffect(()=>{
  const timer=window.setInterval(()=>{
   const current=ledgerRef.current
   if(!current.positions.length)return

   let next=current
   const now=Date.now()
   const elapsed=Math.max(0,now-current.lastFunding)
   const fundShare=elapsed>=15000
    ?elapsed/FUNDING_MS*FUNDING_8H:0

   if(fundShare>0){
    next={
     ...next,
     lastFunding:now,
     positions:next.positions.map(pos=>{
      const mark=solMarks[pos.mint]||pos.entry
      const pay=pos.qty*mark*fundShare*(pos.side==='LONG'?1:-1)
      return {...pos,funding:pos.funding+pay}
     })
    }
   }

   const afterAuto=applyAutoCloses(next,solMarks,uid)
   if(afterAuto!==next)next=afterAuto

   if(next!==current)commit(next)
  },1000)

  return ()=>window.clearInterval(timer)
 },[solMarks])

 function markOf(mint:string){
  return marks[mint]?.sol||0
 }

 function ready(mint:string){
  const mark=marks[mint]
  const quoteAt=usdMarkAt[mint]||0
  return isQuoteReady({
   markSol:mark?.sol||0,
   solUsd,
   solAt,
   quoteAt,
   now:Date.now()
  })
 }

 function open(input:{
  row:MarketRow
  side:PerpSide
  margin:number
  leverage:number
  tp:number|null
  sl:number|null
 }):PerpResult{
  const {row,side,margin,leverage,tp,sl}=input
  const mark=markOf(row.mint)
  if(!(mark>0))return {ok:false,error:'no-quote'}
  if(!ready(row.mint))return {ok:false,error:'stale-quote'}
  if(!Number.isFinite(margin)||margin<=0){
   return {ok:false,error:'invalid-amount'}
  }
  const current=ledgerRef.current
  const existing=current.positions.find(p=>p.mint===row.mint)
  const useLev=existing?existing.leverage:leverage
  if(!Number.isFinite(useLev)||useLev<1||useLev>PERP_MAX_LEV){
   return {ok:false,error:'invalid-leverage'}
  }
  if(!validTpSl(side,mark,tp,sl)){
   return {ok:false,error:'invalid-tpsl'}
  }
  if(rejectsOppositeSide(current,row.mint,side)){
   return {ok:false,error:'opposite-side'}
  }
  if(!existing&&current.positions.length>=PERP_MAX_POSITIONS){
   return {ok:false,error:'max-positions'}
  }

  const preview=previewOpen(margin,useLev,mark,side)
  if(preview.cost>current.cash){
   return {ok:false,error:'insufficient-margin'}
  }

  const fill:PerpFill={
   id:uid(),
   mint:row.mint,
   symbol:row.symbol,
   side,
   action:existing?'ADD':'OPEN',
   qty:preview.qty,
   price:mark,
   margin,
   pnl:-preview.fee,
   fee:preview.fee,
   leverage:useLev,
   time:Date.now()
  }

  let positions:PerpPosition[]
  if(existing){
   const qty=existing.qty+preview.qty
   const nextMargin=existing.margin+margin
   const nextTp=tp!==null?tp:existing.tp
   const nextSl=sl!==null?sl:existing.sl
   if(!validTpSl(side,mark,nextTp,nextSl)){
    return {ok:false,error:'invalid-tpsl'}
   }
   positions=current.positions.map(p=>p.id===existing.id?{
    ...p,
    qty,
    margin:nextMargin,
    entry:(p.qty*p.entry+preview.qty*mark)/qty,
    leverage:qty*mark/nextMargin,
    tp:nextTp,
    sl:nextSl
   }:p)
  }else{
   positions=[{
    id:uid(),
    mint:row.mint,
    symbol:row.symbol,
    name:row.name,
    image:row.image,
    side,
    leverage:useLev,
    margin,
    qty:preview.qty,
    entry:mark,
    tp,
    sl,
    opened:Date.now(),
    funding:0
   },...current.positions]
  }

  commit({
   ...current,
   cash:current.cash-preview.cost,
   positions,
   fills:[fill,...current.fills].slice(0,200)
  })

  return {ok:true,fill}
 }

 function close(mint:string,fraction=1):PerpResult{
  const current=ledgerRef.current
  const pos=current.positions.find(p=>p.mint===mint)
  if(!pos)return {ok:false,error:'no-position'}
  const mark=markOf(mint)
  if(!(mark>0))return {ok:false,error:'no-quote'}
  if(!ready(mint))return {ok:false,error:'stale-quote'}
  const part=Math.min(1,Math.max(0.01,fraction))
  const result=closeInternal(current,pos,mark,part,'CLOSE')
  if(!result.fill)return {ok:false,error:'no-position'}
  commit(result.ledger)
  return {ok:true,fill:result.fill}
 }

 function setRisk(
  mint:string,
  tp:number|null,
  sl:number|null
 ):PerpResult{
  const current=ledgerRef.current
  const pos=current.positions.find(p=>p.mint===mint)
  if(!pos)return {ok:false,error:'no-position'}
  const mark=markOf(mint)
  if(!(mark>0))return {ok:false,error:'no-quote'}
  if(!ready(mint))return {ok:false,error:'stale-quote'}
  if(!validTpSl(pos.side,mark,tp,sl)){
   return {ok:false,error:'invalid-tpsl'}
  }
  commit({
   ...current,
   positions:current.positions.map(p=>
    p.mint===mint?{...p,tp,sl}:p
   )
  })
  return {
   ok:true,
   fill:{
    id:uid(),
    mint,
    symbol:pos.symbol,
    side:pos.side,
    action:'ADD',
    qty:0,
    price:mark,
    margin:0,
    pnl:0,
    fee:0,
    leverage:pos.leverage,
    time:Date.now()
   }
  }
 }

 const equityNow=accountEquity(ledger,solMarks)
 const locked=usedMargin(ledger)

 return {
  ledger,
  marks,
  solUsd,
  ready,
  markOf,
  open,
  close,
  setRisk,
  errorText:(error:PerpError)=>PERP_ERROR[error],
  equity:equityNow,
  locked,
  available:ledger.cash,
  pnl:equityNow-PERP_START,
  rowOf:(mint:string)=>rowMap.get(mint)||null,
  liqOf:liqPrice,
  usdOf:(mint:string)=>{
   const v=usdMarks[mint]
   return v>0?v:0
  },
  reset:()=>commit(emptyLedger())
 }
}

export type PerpsApi=ReturnType<typeof usePerps>
