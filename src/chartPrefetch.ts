import {geckoFetch, geckoInBackoff} from './geckoApi'
import {chartFrames} from './chartFrames'

export const YOUNG_POOL_MS=5*60*1000

export type ChartEntry={rows:number[][];at:number;source?:'gecko'|'paprika'}

export function isYoungPool(poolCreatedMs:number){
 if(!poolCreatedMs||poolCreatedMs<=0)return false
 return Date.now()-poolCreatedMs<YOUNG_POOL_MS
}

export function chartFetchFrame(frame:number,poolCreatedMs:number){
 return isYoungPool(poolCreatedMs)?1:frame
}

export function chartHistoryUnder5Minutes(rows:number[][]){
 if(!rows.length)return false
 if(rows.length===1)return true
 return rows[rows.length-1][0]-rows[0][0]<5*60
}

export function shouldUnifyChartIntervals(
 poolCreatedMs:number,
 rows:number[][]
){
 return isYoungPool(poolCreatedMs)||chartHistoryUnder5Minutes(rows)
}

const chartCache=new Map<string,ChartEntry>()
const inflight=new Map<string,Promise<ChartEntry|undefined>>()
const CACHE_MS=600_000
const STALE_OK_MS=1_800_000

export function chartCacheKey(
 mint:string,
 pool:string,
 frame:number
){
 return mint+':'+pool+':'+frame
}

export function getCachedChart(key:string){
 const memory=chartCache.get(key)
 const maxAge=geckoInBackoff()?STALE_OK_MS:CACHE_MS
 if(memory&&Date.now()-memory.at<maxAge)return memory
 if(memory)chartCache.delete(key)

 try{
  const saved=JSON.parse(
   sessionStorage.getItem('ip-chart-cache')||'{}'
  ) as Record<string,ChartEntry>

  const entry=saved[key]
  if(entry&&Array.isArray(entry.rows)&&
   Date.now()-entry.at<maxAge){
   chartCache.set(key,entry)
   return entry
  }
 }catch{}

 return undefined
}

export function getCachedChartForMint(mint:string,frame=1){
 if(!mint)return undefined
 const suffix=':'+frame
 const memoryKey=[...chartCache.keys()].find(k=>
  k.startsWith(mint+':')&&k.endsWith(suffix)
 )
 if(memoryKey){
  const hit=chartCache.get(memoryKey)
  if(hit)return hit
 }

 try{
  const saved=JSON.parse(
   sessionStorage.getItem('ip-chart-cache')||'{}'
  ) as Record<string,ChartEntry>

  for(const [key,entry] of Object.entries(saved)){
   if(!key.startsWith(mint+':')||!key.endsWith(suffix))continue
   if(entry&&Array.isArray(entry.rows)&&entry.rows.length){
    chartCache.set(key,entry)
    return entry
   }
  }
 }catch{}

 return undefined
}

function hydrateChartCacheFromSession(){
 try{
  const saved=JSON.parse(
   sessionStorage.getItem('ip-chart-cache')||'{}'
  ) as Record<string,ChartEntry>
  const maxAge=STALE_OK_MS
  for(const [key,entry] of Object.entries(saved)){
   if(!entry?.rows?.length)continue
   if(Date.now()-entry.at>maxAge)continue
   if(!chartCache.has(key))chartCache.set(key,entry)
  }
 }catch{}
}
hydrateChartCacheFromSession()

export function saveCachedChart(key:string,entry:ChartEntry){
 chartCache.set(key,entry)

 try{
  const saved=JSON.parse(
   sessionStorage.getItem('ip-chart-cache')||'{}'
  ) as Record<string,ChartEntry>

  saved[key]=entry

  const recent=Object.entries(saved)
   .sort((a,b)=>b[1].at-a[1].at)
   .slice(0,40)

  sessionStorage.setItem(
   'ip-chart-cache',
   JSON.stringify(Object.fromEntries(recent))
  )
 }catch{}

 while(chartCache.size>32){
  const oldest=chartCache.keys().next().value
  if(oldest===undefined)break
  chartCache.delete(oldest)
 }
}

function mergeSignals(...parts:(AbortSignal|undefined)[]){
 const list=parts.filter(Boolean) as AbortSignal[]
 if(!list.length)return undefined
 if(typeof AbortSignal.any==='function'){
  return AbortSignal.any(list)
 }
 const merged=new AbortController()
 for(const signal of list){
  if(signal.aborted){
   merged.abort()
   break
  }
  signal.addEventListener('abort',()=>merged.abort(),{once:true})
 }
 return merged.signal
}

function withTimeout(ms:number,signal?:AbortSignal){
 return mergeSignals(signal,AbortSignal.timeout(ms))
}

function ohlcvUrl(pool:string,frame:number){
 const span=chartFrame(frame)
 const unit=span<60?'minute':span<1440?'hour':'day'
 const aggregate=span<60?span:span<1440?span/60:span/1440

 return 'https://api.geckoterminal.com/api/v2/networks/solana/pools/'
  +encodeURIComponent(pool)
  +'/ohlcv/'+unit
  +'?aggregate='+aggregate
  +'&limit=300&currency=usd&token=base'
}

function paprikaInterval(frame:number){
 const span=chartFrame(frame)
 if(span<=60)return '1h'
 if(span<=240)return '6h'
 if(span<=720)return '12h'
 return '24h'
}

async function geckoRows(
 pool:string,
 frame:number,
 signal?:AbortSignal
){
 if(geckoInBackoff())throw Error('gecko-backoff')

 const r=await geckoFetch(ohlcvUrl(pool,frame),{
  signal:withTimeout(8000,signal)
 })

 const data=await r.json()
 if(!r.ok||data?.status?.error_code){
  throw Error('HTTP '+ (r.status||data?.status?.error_code))
 }

 return normalize(data.data?.attributes?.ohlcv_list)
}

async function paprikaRows(
 pool:string,
 frame:number,
 signal?:AbortSignal
){
 const interval=paprikaInterval(frame)
 const url='https://api.dexpaprika.com/networks/solana/pools/'
  +encodeURIComponent(pool)
  +'/ohlcv?start=-24h&interval='+interval

 const r=await fetch(url,{
  signal:withTimeout(10000,signal),
  headers:{Accept:'application/json'}
 })

 if(!r.ok)throw Error('paprika HTTP '+r.status)

 const data=await r.json()
 if(!Array.isArray(data)){
  if(data?.error)throw Error(String(data.error))
  return [] as number[][]
 }

 const rows:number[][]=[]

 for(const bar of data){
  if(!bar||typeof bar!=='object')continue
  const t=Math.floor(Date.parse(String(bar.time_open))/1000)
  const o=Number(bar.open)
  const h=Number(bar.high)
  const l=Number(bar.low)
  const c=Number(bar.close)
  const v=Number(bar.volume)
  if(!Number.isFinite(t)||t<=0)continue
  if(!Number.isFinite(o)||!Number.isFinite(c)||c<=0)continue
  rows.push([
   t,
   o,
   Number.isFinite(h)?h:Math.max(o,c),
   Number.isFinite(l)?l:Math.min(o,c),
   c,
   Number.isFinite(v)&&v>=0?v:0
  ])
 }

 return normalize(rows)
}

async function loadRows(
 pool:string,
 frame:number,
 signal?:AbortSignal
){
 if(!pool)return [] as number[][]

 try{
  const rows=await geckoRows(pool,frame,signal)
  if(rows.length)return rows
 }catch{}

 try{
  return await paprikaRows(pool,frame,signal)
 }catch{
  return [] as number[][]
 }
}

const poolResolveInflight=new Map<string,Promise<string>>()

export async function resolvePoolForMint(
 mint:string,
 signal?:AbortSignal
){
 if(!mint)return ''
 const pending=poolResolveInflight.get(mint)
 if(pending)return pending

 const task=fallbackPool(mint,signal).finally(()=>{
  poolResolveInflight.delete(mint)
 })
 poolResolveInflight.set(mint,task)
 return task
}

async function fallbackPool(
 mint:string,
 signal?:AbortSignal
){
 try{
  const r=await fetch(
   'https://api.dexscreener.com/tokens/v1/solana/'+mint,
   {signal:withTimeout(6000,signal)}
  )
  if(r.ok){
   const data=await r.json()
   const best=[...(Array.isArray(data)?data:[])]
    .filter((p:any)=>p.chainId==='solana'&&p.pairAddress)
    .sort((a:any,b:any)=>
     (Number(b.liquidity?.usd)||0)-(Number(a.liquidity?.usd)||0)
    )[0]
   if(best?.pairAddress)return String(best.pairAddress)
  }
 }catch{}

 if(geckoInBackoff())return ''

 try{
  const r=await geckoFetch(
   'https://api.geckoterminal.com/api/v2/networks/solana/tokens/'
    +encodeURIComponent(mint)+'/pools',
   {signal:withTimeout(6000,signal)}
  )
  if(!r.ok)return ''
  const data=await r.json()
  const pool=data.data?.[0]?.attributes?.address
   ||String(data.data?.[0]?.id||'').replace(/^solana_/,'')
  return pool||''
 }catch{
  return ''
 }
}

function mirrorYoungCache(
 mint:string,
 pool:string,
 entry:ChartEntry
){
 for(const frame of chartFrames){
  saveCachedChart(chartCacheKey(mint,pool,frame),entry)
 }
}

function normalize(raw:unknown){
 if(!Array.isArray(raw))return [] as number[][]

 const unique=new Map<number,number[]>()

 for(const x of raw){
  if(!Array.isArray(x)||x.length<6)continue
  const row=x.slice(0,6).map(Number)
  if(row.every(Number.isFinite)&&row[0]>0&&row[4]>0){
   unique.set(row[0],row)
  }
 }

 return [...unique.values()].sort((a,b)=>a[0]-b[0])
}

function chartFrame(frame:number){
 return frame<1?1:frame
}

export async function fetchChartRows(
 mint:string,
 pool:string,
 frame:number,
 signal?:AbortSignal,
 poolCreatedMs=0,
 urgent=false
){
 const young=isYoungPool(poolCreatedMs)
 const fetchFrame=chartFetchFrame(frame,poolCreatedMs)
 const key=young
  ?mint+':'+pool+':young'
  :chartCacheKey(mint,pool,frame)

 const cached=getCachedChart(chartCacheKey(mint,pool,frame))
  ??getCachedChartForMint(mint,frame)
  ??(young?getCachedChart(chartCacheKey(mint,pool,1)):undefined)

 const minRefresh=geckoInBackoff()?45_000:young?8_000:20_000
 if(cached?.rows.length&&urgent){
  const stale=Date.now()-cached.at>=minRefresh
  if(!stale)return cached
 }
 if(cached&&Date.now()-cached.at<minRefresh&&!urgent)return cached

 const pending=inflight.get(key)
 if(pending){
  const shared=await pending
  if(shared?.rows.length){
   if(urgent&&cached?.rows.length)return cached
   return shared
  }
 }

 const task=(async()=>{
  let rows=await loadRows(pool,fetchFrame,signal)

  if(rows.length<2&&fetchFrame!==1){
   const finer=await loadRows(pool,1,signal)
   if(finer.length>=rows.length)rows=finer
  }

  if(!rows.length){
   const alt=await fallbackPool(mint,signal)
   if(alt&&alt!==pool){
    rows=await loadRows(alt,fetchFrame,signal)
    if(rows.length<2){
     const finer=await loadRows(alt,1,signal)
     if(finer.length>=rows.length)rows=finer
    }
   }
  }

  if(!rows.length){
   if(cached?.rows.length)return cached
   throw Error('no-chart-data')
  }

  const entry:ChartEntry={rows,at:Date.now()}
  if(shouldUnifyChartIntervals(poolCreatedMs,rows)){
   mirrorYoungCache(mint,pool,entry)
  }else{
   saveCachedChart(chartCacheKey(mint,pool,frame),entry)
  }
  return entry
  })().catch(err=>{
   if(signal?.aborted)return cached
   if(cached?.rows.length)return cached
   throw err
  }).finally(()=>inflight.delete(key))

 inflight.set(key,task)

 if(urgent&&cached?.rows.length){
  void task.catch(()=>{})
  return cached
 }

 return task
}

export function warmChartForCoin(
 mint:string,
 pool?:string,
 created=0,
 frame=1
){
 if(!mint)return
 void (async()=>{
  const resolved=pool||await resolvePoolForMint(mint)
  if(!resolved)return
  await fetchChartRows(
   mint,resolved,frame,undefined,created,true
  ).catch(()=>{})
 })()
}

export function prefetchChart(
 mint:string,
 pool?:string,
 frame=1,
 created=0
){
 if(!mint)return
 warmChartForCoin(mint,pool,created,frame)
}