import {useEffect,useState} from 'react'

type Token={
 mint:string
 pool?:string
}


type SocialInfo={
 label:string
 value:string
 url?:string
}

function readSocials(info:any):SocialInfo[]{
 const out:SocialInfo[]=[]

 for(const item of info?.socials||[]){
  const platform=String(
   item.platform||item.type||''
  ).toLowerCase()

  const labels:Record<string,string>={
   twitter:'X',
   x:'X',
   telegram:'Telegram',
   discord:'Discord'
  }

  const hosts:Record<string,string[]>={
   twitter:['x.com','twitter.com','www.x.com','www.twitter.com'],
   x:['x.com','twitter.com','www.x.com','www.twitter.com'],
   telegram:['t.me','telegram.me'],
   discord:['discord.com','discord.gg']
  }

  const label=labels[platform]
  if(!label)continue

  try{
   let raw=String(item.url||'')
   const handle=String(item.handle||'').replace(/^@/,'')

   if(!raw&&/^[a-zA-Z0-9_]+$/.test(handle)){
    if(label==='X')raw='https://x.com/'+handle
    if(label==='Telegram')raw='https://t.me/'+handle
   }

   const u=new URL(raw)

   if(u.protocol!=='https:'||
    u.username||u.password||
    !hosts[platform]?.includes(u.hostname))continue

   out.push({
    label,
    value:u.pathname.slice(1,81),
    url:u.href
   })
  }catch{}
 }

 for(const item of info?.websites||[]){
  try{
   const u=new URL(item.url)

   if(u.protocol==='https:'&&!u.username&&!u.password){
    out.push({
     label:'Website',
     value:u.hostname,
     url:u.href
    })
   }
  }catch{}
 }

 return out.slice(0,6)
}

export type FastQuote={
  socials?:SocialInfo[]
 pool?:string
 image?:string
 price:number|null
 cap:number|null
 fdv:number|null
 volume:number|null
 liquidity:number|null
 received:number
}

function num(v:unknown){
 if(v==null||v==='')return null
 const n=Number(v)
 return Number.isFinite(n)&&n>=0?n:null
}

export function useFastQuotes(rows:Token[],pollMs=4000){
 const [quotes,setQuotes]=useState<
 Record<string,FastQuote>
 >({})

 const ids=[...new Set(
  rows.map(r=>r.mint).filter(Boolean)
 )].slice(0,90).sort().join(',')

 useEffect(()=>{
  if(!ids)return

  let active=true
  let timer:number
  const controller=new AbortController()

  async function refresh(){
   let delay=pollMs

   if(document.hidden){
    timer=window.setTimeout(refresh,pollMs)
    return
   }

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
       AbortSignal.timeout(8000)
      ])}
     )

     if(r.status===429){
      delay=60000
      throw Error('Rate limited')
     }

     if(!r.ok)throw Error(String(r.status))

     return await r.json()
    })
   )

   if(!active)return

   const next:Record<string,FastQuote>={}

   for(const result of results){
    if(result.status!=='fulfilled')continue
    if(!Array.isArray(result.value))continue

    for(const p of result.value){
     if(p.chainId!=='solana')continue
     if(!p.pairAddress||!p.baseToken?.address)continue

     const id=p.pairAddress+':'+p.baseToken.address

     const image=typeof p.info?.imageUrl==='string'&&
      p.info.imageUrl.startsWith('https://')
      ?p.info.imageUrl
      :undefined

     next[id]={
      pool:p.pairAddress,
      image,
      price:num(p.priceUsd),
      socials:readSocials(p.info),
      cap:num(p.marketCap),
      fdv:num(p.fdv),
      volume:num(p.volume?.h24),
      liquidity:num(p.liquidity?.usd),
      received:Date.now()
     }

     next[p.baseToken.address]={
      pool:p.pairAddress,
      image,
      price:num(p.priceUsd),
      socials:readSocials(p.info),
      cap:num(p.marketCap),
      fdv:num(p.fdv),
      volume:num(p.volume?.h24),
      liquidity:num(p.liquidity?.usd),
      received:Date.now()
     }
    }
   }

   setQuotes(old=>({...old,...next}))
   timer=window.setTimeout(refresh,delay)
  }

  refresh()

  return ()=>{
   active=false
   controller.abort()
   window.clearTimeout(timer)
  }
 },[ids,pollMs])

 return quotes
}
