import {useEffect,useState} from 'react'

export type Observation={
 mint:string
 price:number
 cap:number|null
 buys:number
 sells:number
 pair?:string
 published:number
 received:number
}

function num(v:unknown){
 if(v==null||v==='')return null
 const n=Number(v)
 return Number.isFinite(n)&&n>=0?n:null
}

export function useMarketObservation(mint:string){
 const [quote,setQuote]=useState<Observation|null>(null)
 const [status,setStatus]=useState('Connecting')

 useEffect(()=>{
  setQuote(null)
  setStatus('Connecting')

  if(!mint)return

  let active=true
  let timer:number
  const controller=new AbortController()

  async function load(){
   if(document.hidden){
    timer=window.setTimeout(load,4000)
    return
   }

   try{
    const r=await fetch(
     'https://api.dexscreener.com/tokens/v1/solana/'+mint,
     {signal:AbortSignal.any([
      controller.signal,
      AbortSignal.timeout(6000)
     ])}
    )

    if(!r.ok)throw Error(String(r.status))

    let data=await r.json()
    let pairs=Array.isArray(data)?data:[]

    if(!pairs.length){
     const alt=await fetch(
      'https://api.dexscreener.com/latest/dex/tokens/'+mint,
      {signal:AbortSignal.any([
       controller.signal,
       AbortSignal.timeout(6000)
      ])}
     )
     if(alt.ok){
      data=await alt.json()
      pairs=Array.isArray(data.pairs)?data.pairs:[]
     }
    }

    const best=[...pairs]
     .filter((p:any)=>
      p.chainId==='solana'&&
      p.baseToken?.address===mint&&
      Number(p.priceUsd)>0
     )
     .sort((a:any,b:any)=>
      (Number(b.liquidity?.usd)||0)-
      (Number(a.liquidity?.usd)||0)
     )[0]

    if(!active)return

    if(best){
     const price=Number(best.priceUsd)
     setQuote({
      mint,
      price,
      cap:num(best.marketCap)??num(best.fdv),
      buys:Number(best.txns?.h24?.buys)||0,
      sells:Number(best.txns?.h24?.sells)||0,
      pair:best.pairAddress?String(best.pairAddress):undefined,
      published:Date.now(),
      received:Date.now()
     })
     setStatus('Live quote')
    }else{
     setStatus('Waiting for quote')
    }
   }catch{
    if(active)setStatus('Quote retrying')
   }

   if(active)timer=window.setTimeout(load,4000)
  }

  load()

  return ()=>{
   active=false
   controller.abort()
   window.clearTimeout(timer)
  }
 },[mint])

 return {
  quote:quote?.mint===mint?quote:null,
  status
 }
}
