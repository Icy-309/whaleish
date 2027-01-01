import {useEffect,useState} from 'react'
import type {MarketRow} from './MarketBoard'

function num(v:unknown){
 if(v==null||v==='')return null
 const n=Number(v)
 return Number.isFinite(n)&&n>=0?n:null
}

export function useTrackedRows(
 known:Record<string,MarketRow>,
 activeMint:string,
 holdings:string[]
){
 const [snapshots,setSnapshots]=useState<
 Record<string,{pairs:any[];at:number}>
 >({})

 const ids=[...new Set([
  activeMint,...holdings
 ])].filter(x=>
  /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(x)
 ).slice(0,90).sort().join(',')

 useEffect(()=>{
  if(!ids)return

  let running=true
  let timer:number
  const controller=new AbortController()

  async function refresh(){
   let delay=5000

   try{
    if(document.hidden)return

    const list=ids.split(',')
    const batches:string[][]=[]

    for(let i=0;i<list.length;i+=30){
     batches.push(list.slice(i,i+30))
    }

    const results=await Promise.allSettled(
     batches.map(async batch=>{
      const r=await fetch(
       'https://api.dexscreener.com/tokens/v1/solana/'
       +batch.join(','),
       {signal:AbortSignal.any([
        controller.signal,
        AbortSignal.timeout(5000)
       ])}
      )

      if(r.status===429)delay=60000
      if(!r.ok)throw Error(String(r.status))

      const data=await r.json()
      if(!Array.isArray(data))throw Error('Invalid data')

      return {batch,data}
     })
    )

    if(!running)return

    const next:Record<string,{
     pairs:any[];at:number
    }>={}

    for(const result of results){
     if(result.status!=='fulfilled')continue

     for(const mint of result.value.batch){
      next[mint]={
       at:Date.now(),
       pairs:result.value.data.filter((p:any)=>
        p.chainId==='solana'&&
        p.baseToken?.address===mint&&
        p.pairAddress&&
        Number(p.priceUsd)>0
       )
      }
     }
    }

    setSnapshots(old=>({...old,...next}))

   }catch{
    if(running)setSnapshots(old=>({...old}))
   }finally{
    if(running){
     timer=window.setTimeout(refresh,delay)
    }
   }
  }

  refresh()

  return ()=>{
   running=false
   controller.abort()
   window.clearTimeout(timer)
  }
 },[ids])

 const rows:MarketRow[]=[]

 for(const mint of ids.split(',')){
  const saved=snapshots[mint]

  if(!saved||Date.now()-saved.at>20000){
   continue
  }

  const base=known[mint]

  const pairs=[...saved.pairs].sort((a,b)=>
   (Number(b.liquidity?.usd)||0)-
   (Number(a.liquidity?.usd)||0)
  )

  const p=pairs.find(x=>
   x.pairAddress===base?.pool
  )||pairs[0]

  if(!p)continue

  const quote={
   price:num(p.priceUsd),
   cap:num(p.marketCap),
   fdv:num(p.fdv),
   volume:num(p.volume?.h24),
   liquidity:num(p.liquidity?.usd),
   received:saved.at
  }

  rows.push({
   ...base,
   mint,
   pool:p.pairAddress,
   name:p.baseToken.name||base?.name||mint,
   symbol:p.baseToken.symbol||base?.symbol||'—',
   image:p.info?.imageUrl||base?.image,
   created:Number(p.pairCreatedAt)||base?.created||0,
   stage:base?.stage??null,
   pending:false,
   price:quote.price,
   cap:quote.cap,
   fdv:quote.fdv,
   volume:quote.volume,
   fast:quote
  })
 }

 return rows
}
