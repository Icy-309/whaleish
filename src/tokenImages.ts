import {geckoFetch, geckoInBackoff} from './geckoApi'

const GECKO='https://api.geckoterminal.com/api/v2/networks/solana'

export function httpsTokenImage(value:unknown){
 return typeof value==='string'&&value.startsWith('https://')?value:undefined
}

function mergeSignals(...parts:(AbortSignal|undefined)[]){
 const list=parts.filter(Boolean) as AbortSignal[]
 if(!list.length)return undefined
 if(typeof AbortSignal.any==='function')return AbortSignal.any(list)
 const merged=new AbortController()
 for(const signal of list){
  if(signal.aborted){merged.abort();break}
  signal.addEventListener('abort',()=>merged.abort(),{once:true})
 }
 return merged.signal
}

export async function fetchDexTokenImages(
 mints:string[],
 signal?:AbortSignal
){
 const found:Record<string,string>={}
 const ids=[...new Set(mints.filter(Boolean))]

 const batches:string[][]=[]
 for(let i=0;i<ids.length;i+=30)batches.push(ids.slice(i,i+30))

 await Promise.all(batches.map(async batch=>{
  try{
   const r=await fetch(
    'https://api.dexscreener.com/tokens/v1/solana/'+batch.join(','),
    {signal:mergeSignals(signal,AbortSignal.timeout(5000))}
   )
   if(!r.ok)return
   const data=await r.json()
   if(!Array.isArray(data))return

   for(const p of data){
    const mint=p.baseToken?.address
    const image=httpsTokenImage(p.info?.imageUrl)
    if(mint&&image)found[mint]=image
   }
  }catch{
   if(signal?.aborted)throw new Error('aborted')
  }
 }))

 return found
}

export async function fetchGeckoTokenImages(
 mints:string[],
 signal?:AbortSignal
){
 if(geckoInBackoff())return {} as Record<string,string>

 const found:Record<string,string>={}
 const ids=[...new Set(mints.filter(Boolean))]

 for(let i=0;i<ids.length;i+=30){
  const batch=ids.slice(i,i+30).join(',')
  try{
   const r=await geckoFetch(
    GECKO+'/tokens/multi/'+batch,
    {signal:mergeSignals(signal,AbortSignal.timeout(8000))}
   )
   if(r.status===429)break
   if(!r.ok)continue
   const payload=await r.json()
   const list=Array.isArray(payload?.data)?payload.data:[]
   for(const item of list){
    const mint=String(item?.attributes?.address||'')
     ||String(item?.id||'').replace(/^solana_/,'')
    const image=httpsTokenImage(item?.attributes?.image_url)
    if(mint&&image)found[mint]=image
   }
  }catch{
   if(signal?.aborted)break
  }
 }

 return found
}

export async function resolveTokenImages(
 mints:string[],
 signal?:AbortSignal
){
 const unique=[...new Set(mints.filter(Boolean))]
 if(!unique.length)return {}

 const [dexResult,geckoResult]=await Promise.allSettled([
  fetchDexTokenImages(unique,signal),
  fetchGeckoTokenImages(unique,signal)
 ])

 const dex=dexResult.status==='fulfilled'?dexResult.value:{}
 const gecko=geckoResult.status==='fulfilled'?geckoResult.value:{}
 return {...gecko,...dex}
}

const inflight=new Map<string,Promise<string|undefined>>()

export function prefetchTokenImage(
 mint:string,
 onFound:(mint:string,url:string)=>void
){
 if(!mint||inflight.has(mint))return

 const task=(async()=>{
  const map=await resolveTokenImages([mint])
  return map[mint]
 })().finally(()=>inflight.delete(mint))

 inflight.set(mint,task)
 void task.then(url=>{
  if(url)onFound(mint,url)
 })
}