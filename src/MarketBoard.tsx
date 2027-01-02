import {useFastQuotes,type FastQuote} from './fastQuotes'
import {prefetchChart} from './chartPrefetch'
import {geckoFetch, geckoInBackoff} from './geckoApi'
import {
 httpsTokenImage,
 prefetchTokenImage,
 resolveTokenImages
} from './tokenImages'
import {
 isFeedReady,
 isTrendingFeedReady,
 preloadTokenImage
} from './feedReady'
import {
 LiveMcDisplay,LiveMcInline,LiveMcPadre,liveMarketCap
} from './liveMc'
import {
 useCallback,useEffect,useMemo,useRef,useState,
 type Dispatch,type SetStateAction
} from 'react'
import {Activity,Flame} from 'lucide-react'

export type Stage='New Pairs'|'Final Stretch'|'Migrated'

type Launch={
 graduation_percentage?:number
 completed?:boolean
 migrated_destination_pool_address?:string|null
}

type TokenInfo={
 id:string
 attributes:{
  name?:string
  symbol?:string
  image_url?:string
  launchpad_details?:Launch
 }
}

type TrendingDuration='5m'|'1h'|'6h'|'24h'
export type TrendingTab='5m'|'1h'

type Pool={
 id:string
 attributes:{
  name:string
  address?:string
  pool_created_at?:string
  market_cap_usd?:string|null
  fdv_usd?:string|null
  base_token_price_usd?:string|null
  volume_usd?:{
   m5?:string
   m15?:string
   h1?:string
   h6?:string
   h24?:string
  }
  transactions?:Partial<Record<
   TrendingDuration,
   {buys?:number;sells?:number}
  >>
  price_change_percentage?:Partial<Record<
   'm5'|'m15'|'m30'|'h1'|'h6'|'h24',
   string
  >>
  reserve_in_usd?:string|null
  launchpad_details?:Launch
 }
 relationships?:{
  base_token?:{data:{id:string}}
  dex?:{data:{id:string}}
 }
}

type ResponseData={
 data:Pool[]
 included?:TokenInfo[]
}

type ProfileMint={
 mint:string
 image?:string
 received:number
}

type DexPair={
 chainId?:string
 dexId?:string
 pairAddress?:string
 pairCreatedAt?:number
 priceUsd?:string
 marketCap?:number
 fdv?:number
 volume?:{h24?:number}
 liquidity?:{usd?:number}
 baseToken?:{address?:string;name?:string;symbol?:string}
 info?:{imageUrl?:string}
}

export type MarketRow={
 fast?:FastQuote
 socials?:FastQuote['socials']
 pool?:string
 mint:string
 name:string
 symbol:string
 image?:string
 created:number
 cap:number|null
 fdv:number|null
 price:number|null
 volume:number|null
 liquidity:number|null
 stage:Stage|null
 progress?:number
 pending:boolean
 dex?:string
 /** Order from Gecko `trending_pools` (Padre uses this list as-is). */
 geckoRank?:number
 trend?:{
  duration:TrendingTab
  volume:number
  buys:number
  sells:number
  changePct:number|null
  momentum:number
 }
}

const API='https://api.geckoterminal.com/api/v2/networks/solana'
const SNAPSHOT='ip-market-snapshot-v1'
const TRENDING_STORAGE='ip-trending-cache-v1'
const TRENDING_MIN_VOLUME_USD=750
const TRENDING_MIN_VOLUME_1H_USD=2500
const TRENDING_MIN_TRADES=6
const TRENDING_MIN_MARKET_CAP_USD=20000
const TRENDING_RUG_MC_USD=1500
const TRENDING_MIN_LIQUIDITY_USD=3500
const TRENDING_MIN_PRICE_USD=0.0000005
const TRENDING_MAX_ROWS=56
const LAUNCH_DEX=new Set([
 'pump-fun','pumpfun','moonshot','boop-fun','believe',
 'launchlab','raydium-launchlab','meteora-dbc'
])
const MIGRATED_DEX=new Set([
 'pumpswap','raydium','raydium-clmm','meteora','orca',
 'meteora-damm','meteora-dlmm'
])

function number(v:unknown){
 if(v==null||v==='')return null
 const n=Number(v)
 return Number.isFinite(n)&&n>=0?n:null
}

function money(n:number|null){
 if(n===null)return '—'
 return '$'+Intl.NumberFormat('en-US',{
  notation:'compact',
  maximumFractionDigits:2
 }).format(n)
}

export function trendingLiveCap(row:MarketRow){
 return liveMarketCap(row)
}

function empty():ResponseData{
 return {data:[],included:[]}
}

function trendingVolumeKey(d:TrendingDuration){
 if(d==='5m')return 'm5'
 if(d==='1h')return 'h1'
 if(d==='6h')return 'h6'
 return 'h24'
}

function trendingChangeKey(duration:TrendingDuration){
 if(duration==='5m')return 'm5'
 if(duration==='1h')return 'h1'
 if(duration==='6h')return 'h6'
 return 'h24'
}

function trendingMomentumScore(
 p:Pool,
 duration:TrendingDuration
){
 const window=trendingActivity(p,duration)
 const v=p.attributes.volume_usd
 let baseline=0

 if(duration==='5m'){
  baseline=(number(v?.h1)??0)/12
 }else if(duration==='1h'){
  baseline=(number(v?.h6)??0)/6
 }

 const ratio=baseline>80
  ?window.volume/baseline
  :window.volume>0?2:0
 const accel=Math.min(4,Math.max(0.6,ratio))
 const ch=number(
  p.attributes.price_change_percentage?.[trendingChangeKey(duration)]
 )??0

 return window.score*accel+ch*30
}

function trendingActivity(
 p:Pool,
 duration:TrendingDuration
){
 const key=trendingVolumeKey(duration)
 const volume=number(p.attributes.volume_usd?.[key])??0
 const tx=p.attributes.transactions?.[duration]
 const trades=(tx?.buys??0)+(tx?.sells??0)
 return {volume,trades,score:volume+trades*40}
}

function poolValuation(p:Pool){
 const cap=number(p.attributes.market_cap_usd)
 const fdv=number(p.attributes.fdv_usd)
 const liquidity=number(p.attributes.reserve_in_usd)
 const price=number(p.attributes.base_token_price_usd)
 const mc=cap??fdv
 return {cap,fdv,mc,liquidity,price}
}

function trendingActivityBest(
 p:Pool,
 duration:TrendingDuration
){
 const primary=trendingActivity(p,duration)
 if(primary.volume>=TRENDING_MIN_VOLUME_USD
  &&primary.trades>=TRENDING_MIN_TRADES)return primary

 const h1=trendingActivity(p,'1h')
 if(h1.volume>=TRENDING_MIN_VOLUME_USD
  &&h1.trades>=TRENDING_MIN_TRADES)return h1

 return primary.score>=h1.score?primary:h1
}

/** Trust Gecko trending membership; only skip obvious dust pools. */
function isTrendingGeckoPool(p:Pool){
 const {mc,price}=poolValuation(p)
 if(price!==null&&price>0&&price<TRENDING_MIN_PRICE_USD)return false
 if(mc!==null&&mc>0&&mc<TRENDING_RUG_MC_USD)return false
 return true
}

/** $20k+ sanity for Pulse / merge candidates (not Gecko trending rows). */
function isTrendingCandidate(p:Pool){
 const {mc,liquidity,price}=poolValuation(p)
 if(mc===null||mc<TRENDING_MIN_MARKET_CAP_USD)return false
 if(liquidity!==null&&liquidity<TRENDING_MIN_LIQUIDITY_USD)return false
 if(price!==null&&price<TRENDING_MIN_PRICE_USD)return false
 return true
}

/** Stricter gate for Pulse-sourced “rising” merges. */
function isTrendingViable(
 p:Pool,
 duration:TrendingDuration
){
 if(!isTrendingCandidate(p))return false
 const {volume,trades}=trendingActivityBest(p,duration)
 return volume>=TRENDING_MIN_VOLUME_USD&&trades>=TRENDING_MIN_TRADES
}

function trendingMcGate(row:MarketRow){
 const parts=[
  row.cap,row.fdv,
  row.fast?.cap,row.fast?.fdv
 ].filter((n):n is number=>n!==null&&n!==undefined&&n>0)
 if(!parts.length)return null
 return Math.max(...parts)
}

function hotVolumeForPool(p:Pool,duration:TrendingDuration){
 const key=trendingVolumeKey(duration)
 const v=p.attributes.volume_usd
 return number(v?.[key])
  ??number(v?.m15)
  ??number(v?.h1)
  ??number(v?.h24)
  ??0
}

function attachTrendMeta(
 row:MarketRow,
 p:Pool,
 duration:TrendingTab
){
 const tx=p.attributes.transactions?.[duration]
 const vol=hotVolumeForPool(p,duration)
 const changePct=number(
  p.attributes.price_change_percentage?.[trendingChangeKey(duration)]
 )

 return {
  ...row,
  volume:vol||row.volume,
  trend:{
   duration,
   volume:vol,
   buys:tx?.buys??0,
   sells:tx?.sells??0,
   changePct,
   momentum:trendingMomentumScore(p,duration)
  }
 }
}

export function trendingMarketCap(row:MarketRow):number|null{
 const base=row.cap??row.fdv??null
 const fast=row.fast?.cap??row.fast?.fdv??null
 if(fast!==null&&fast>=TRENDING_MIN_MARKET_CAP_USD)return fast
 if(base!==null&&base>=TRENDING_MIN_MARKET_CAP_USD)return base
 return null
}

export function trendingHotVolume(row:MarketRow){
 if(row.trend&&row.trend.volume>0)return row.trend.volume
 if(row.volume!==null&&row.volume>0)return row.volume
 const fast=row.fast?.volume
 return fast??null
}

export function isTrendingRowLive(row:MarketRow){
 if(row.geckoRank!==undefined&&row.trend){
  const price=row.fast?.price??row.price
  if(price!==null&&price>0&&price<TRENDING_MIN_PRICE_USD)return false
  return true
 }
 const gecko=row.cap??row.fdv??null
 const mc=gecko??trendingMcGate(row)
 if(mc!==null&&mc<TRENDING_RUG_MC_USD)return false
 if(mc===null&&row.trend)return true
 const price=row.fast?.price??row.price
 if(price!==null&&price>0&&price<TRENDING_MIN_PRICE_USD)return false
 return mc!==null||row.trend!==undefined
}

function refreshTrendingList(
 response:ResponseData,
 _duration:TrendingDuration
):ResponseData{
 /** Padre / GeckoTerminal: keep API order; do not re-rank locally. */
 const data=response.data.filter(p=>isTrendingGeckoPool(p))
 return {
  ...response,
  data:(data.length?data:response.data)
   .slice(0,TRENDING_MAX_ROWS)
 }
}

function emptyTrendingWindows():Record<TrendingTab,ResponseData>{
 return {'5m':empty(),'1h':empty()}
}

type TrendingStorage={
 '5m'?:ResponseData
 '1h'?:ResponseData
 updated?:number
}

function readTrendingStorage():TrendingStorage{
 try{
  const raw=JSON.parse(
   localStorage.getItem(TRENDING_STORAGE)||'null'
  )
  return raw&&typeof raw==='object'?raw:{}
 }catch{
  return {}
 }
}

function writeTrendingStorage(tab:TrendingTab,fresh:ResponseData){
 try{
  const prev=readTrendingStorage()
  localStorage.setItem(
   TRENDING_STORAGE,
   JSON.stringify({
    ...prev,
    [tab]:fresh,
    updated:Date.now()
   })
  )
 }catch{}
}

function readCachedTrendingWindows(
 cached:ReturnType<typeof readSnapshot>
){
 const windows=emptyTrendingWindows()
 const persisted=readTrendingStorage()
 const snap5m=(cached as {trending5m?:ResponseData})?.trending5m
  ||cached?.trending
  ||persisted['5m']
 const snap1h=(cached as {trending1h?:ResponseData})?.trending1h
  ||persisted['1h']

 if(snap5m?.data?.length){
  windows['5m']=refreshTrendingList(snap5m,'5m')
 }
 if(snap1h?.data?.length){
  windows['1h']=refreshTrendingList(snap1h,'1h')
 }

 return windows
}

function rowFromTrendingPool(
 p:Pool,
 toRow:(p:Pool,isNew?:boolean)=>MarketRow|null,
 duration:TrendingTab,
 isNew=false,
 strict=false,
 fromGecko=false
){
 const ok=strict
  ?isTrendingViable(p,duration)
  :fromGecko
  ?isTrendingGeckoPool(p)
  :isTrendingCandidate(p)
 if(!ok)return null
 const row=toRow(p,isNew)
 if(!row)return null
 return attachTrendMeta(row,p,duration)
}

function buildTrendingRows(
 gecko:ResponseData,
 _launch:ResponseData,
 _fresh:ResponseData,
 toRow:(p:Pool,isNew?:boolean)=>MarketRow|null,
 duration:TrendingTab
){
 const out:MarketRow[]=[]
 const seen=new Set<string>()

 for(let i=0;i<gecko.data.length;i++){
  const p=gecko.data[i]
  const row=rowFromTrendingPool(
   p,toRow,duration,false,false,true
  )
  if(!row||seen.has(row.mint))continue
  seen.add(row.mint)
  out.push({...row,geckoRank:i+1})
 }

 return out.slice(0,TRENDING_MAX_ROWS)
}

function readSnapshot(){
 try{
  const raw=JSON.parse(sessionStorage.getItem(SNAPSHOT)||'null')
  if(raw&&Array.isArray(raw.newPools?.data))return raw
 }catch{}
 return null
}

function writeSnapshot(patch:Record<string,unknown>){
 try{
  const prev=readSnapshot()||{}
  const next={...prev}
  for(const [key,value] of Object.entries(patch)){
   if(value!==undefined)(next as Record<string,unknown>)[key]=value
  }
  sessionStorage.setItem(SNAPSHOT,JSON.stringify(next))
 }catch{}
}

const IMAGE_CACHE='ip-token-images-v1'
function imagesFromIncluded(data:ResponseData){
 const found:Record<string,string>={}
 for(const t of data.included||[]){
  const mint=t.id.replace(/^solana_/,'')
  const image=httpsImage(t.attributes?.image_url)
  if(mint&&image)found[mint]=image
 }
 return found
}

function mergeImageMap(
 setImageMap:Dispatch<SetStateAction<Record<string,string>>>,
 found:Record<string,string>
){
 if(!Object.keys(found).length)return
 setImageMap(old=>{
  const merged={...old,...found}
  writeImageCache(merged)
  return merged
 })
}

function readImageCache():Record<string,string>{
 try{
  const raw=JSON.parse(sessionStorage.getItem(IMAGE_CACHE)||'{}')
  return raw&&typeof raw==='object'?raw:{}
 }catch{
  return {}
 }
}

function writeImageCache(map:Record<string,string>){
 try{
  const entries=Object.entries(map).slice(-500)
  sessionStorage.setItem(IMAGE_CACHE,JSON.stringify(Object.fromEntries(entries)))
 }catch{}
}

const httpsImage=httpsTokenImage

function mergeResponse(
 old:ResponseData,
 incoming:ResponseData
):ResponseData{
 return {
  data:[...new Map(
   [...incoming.data,...old.data].map(p=>[p.id,p])
  ).values()].slice(0,220),
  included:[...new Map(
   [...(incoming.included||[]),...(old.included||[])]
    .map(t=>[t.id,t])
  ).values()].slice(0,440)
 }
}

function stageRank(stage:Stage|null){
 if(stage==='Migrated')return 3
 if(stage==='Final Stretch')return 2
 if(stage==='New Pairs')return 1
 return 0
}

export function useMarketBoard(enabled:boolean){
 const cached=readSnapshot()
 const [newPools,setNewPools]=useState<ResponseData>(
  cached?.newPools||empty()
 )
 const [launchPools,setLaunchPools]=useState<ResponseData>(
  cached?.launchPools||empty()
 )
 const [trendingWindows,setTrendingWindows]=useState(
  ()=>readCachedTrendingWindows(cached)
 )
 const [profiles,setProfiles]=useState<ProfileMint[]>(
  cached?.profiles||[]
 )
 const [dexPairs,setDexPairs]=useState<DexPair[]>(
  cached?.dexPairs||[]
 )
 const [imageMap,setImageMap]=useState<Record<string,string>>(
  ()=>readImageCache()
 )
 const [status,setStatus]=useState(
  cached?'Cached':'Connecting'
 )
 const [updated,setUpdated]=useState(cached?.updated||0)
 const refreshTrendingRef=useRef<()=>void>(()=>{})

 useEffect(()=>{
  if(!enabled)return

  let active=true
  let timer:number
  let delay=16000
  let cycle=0
  const controller=new AbortController()

  async function fetchJson(path:string){
   const r=await geckoFetch(API+path,{
    signal:typeof AbortSignal.any==='function'
     ?AbortSignal.any([controller.signal,AbortSignal.timeout(8000)])
     :AbortSignal.timeout(8000)
   })

   if(r.status===429){
    delay=Math.min(45000,delay*1.6)
    throw Error('429')
   }

   if(!r.ok)throw Error(String(r.status))
   const data=await r.json()
   if(!Array.isArray(data.data))throw Error('Invalid response')
   return data as ResponseData
  }

  async function loadProfiles(){
   try{
    const r=await fetch(
     'https://api.dexscreener.com/token-profiles/latest/v1',
     {signal:AbortSignal.any([
      controller.signal,
      AbortSignal.timeout(7000)
     ])}
    )
    if(!r.ok)return
    const data=await r.json()
    if(!active||!Array.isArray(data))return

    const next=data
     .filter((t:any)=>
      t.chainId==='solana'&&t.tokenAddress
     )
     .map((t:any)=>({
      mint:String(t.tokenAddress),
      image:typeof t.icon==='string'?t.icon:undefined,
      received:Date.parse(t.updatedAt||'')||Date.now()
     }))

    setProfiles(next)
    const icons:Record<string,string>={}
    for(const t of next){
     const image=httpsImage(t.image)
     if(image)icons[t.mint]=image
    }
    mergeImageMap(setImageMap,icons)
    void hydrate(next.map((t:ProfileMint)=>t.mint))
   }catch{}
  }

  async function loadDexSearch(){
   const queries=['pumpfun','pumpswap']
   const found:DexPair[]=[]

   for(const q of queries){
    try{
     const r=await fetch(
      'https://api.dexscreener.com/latest/dex/search?q='+q,
      {signal:AbortSignal.any([
       controller.signal,
       AbortSignal.timeout(7000)
      ])}
     )
     if(!r.ok)continue
     const data=await r.json()
     if(Array.isArray(data.pairs))found.push(...data.pairs)
    }catch{}
   }

   if(active&&found.length){
    setDexPairs(old=>{
     const map=new Map<string,DexPair>()
     for(const p of [...old,...found]){
      const mint=p.baseToken?.address
      if(!mint||!p.pairAddress||p.chainId&&p.chainId!=='solana')continue
      const prev=map.get(mint)
      const betterStage=
       String(p.dexId||'').includes('pumpswap')&&
       !String(prev?.dexId||'').includes('pumpswap')
      if(!prev||betterStage||
       (Number(p.liquidity?.usd)||0)>(Number(prev.liquidity?.usd)||0)){
       const keepImage=httpsImage(prev?.info?.imageUrl)
       const nextImage=httpsImage(p.info?.imageUrl)
       map.set(mint,!nextImage&&keepImage
        ?{...p,info:{...p.info,imageUrl:keepImage}}
        :p)
      }else if(prev&&!httpsImage(prev.info?.imageUrl)){
       const nextImage=httpsImage(p.info?.imageUrl)
       if(nextImage)map.set(mint,{...prev,info:{...prev.info,imageUrl:nextImage}})
      }
     }
     return [...map.values()].slice(0,240)
    })
    setStatus('Live')
    setUpdated(Date.now())
   }
  }

  async function hydrate(mints:string[]){
   const ids=[...new Set(mints.filter(Boolean))].slice(0,60)
   if(!ids.length)return

   const batches:string[][]=[]
   for(let i=0;i<ids.length;i+=30)batches.push(ids.slice(i,i+30))

   const found:DexPair[]=[]

   for(const batch of batches){
    try{
     const r=await fetch(
      'https://api.dexscreener.com/tokens/v1/solana/'+batch.join(','),
      {signal:AbortSignal.any([
       controller.signal,
       AbortSignal.timeout(7000)
      ])}
     )
     if(!r.ok)continue
     const data=await r.json()
     if(Array.isArray(data))found.push(...data)
    }catch{}
   }

   if(active&&found.length){
    setDexPairs(old=>{
     const map=new Map<string,DexPair>()
     for(const p of [...old,...found]){
      const mint=p.baseToken?.address
      if(!mint||!p.pairAddress)continue
      const prev=map.get(mint)
      if(!prev||(Number(p.liquidity?.usd)||0)>(Number(prev.liquidity?.usd)||0)){
       const keepImage=httpsImage(prev?.info?.imageUrl)
       const nextImage=httpsImage(p.info?.imageUrl)
       map.set(mint,!nextImage&&keepImage
        ?{...p,info:{...p.info,imageUrl:keepImage}}
        :p)
      }else if(prev&&!httpsImage(prev.info?.imageUrl)){
       const nextImage=httpsImage(p.info?.imageUrl)
       if(nextImage)map.set(mint,{...prev,info:{...prev.info,imageUrl:nextImage}})
      }
     }
     return [...map.values()].slice(0,240)
    })
    setStatus('Live')
    setUpdated(Date.now())
   }
  }

  async function enrichLaunch(pools:Pool[]){
   const addresses=[...new Set(
    pools.map(p=>p.id.replace(/^solana_/,''))
   )].slice(0,30)

   if(!addresses.length)return

   try{
    const detail=await fetchJson(
     '/pools/multi/'+addresses.join(',')
     +'?include=base_token,dex'
    )

    if(!active)return

    setLaunchPools(old=>mergeResponse(old,detail))
    setNewPools(old=>mergeResponse(old,{
     data:detail.data.filter(p=>
      old.data.some(x=>x.id===p.id)
     ),
     included:detail.included
    }))
   }catch{}
  }

  async function load(){
   if(document.hidden){
    timer=window.setTimeout(load,delay)
    return
   }

   void loadProfiles()
   void loadDexSearch()

   cycle+=1

   async function pullTrending(tab:TrendingTab){
    try{
     const value=await fetchJson(
      '/trending_pools?duration='+tab
      +'&include=base_token,dex'
     )
     if(!active)return
     const fresh=refreshTrendingList(value,tab)
     mergeImageMap(setImageMap,imagesFromIncluded(fresh))
     setTrendingWindows(old=>({...old,[tab]:fresh}))
     setUpdated(Date.now())
     setStatus('Live')
     delay=16000
     const snapKey=tab==='5m'?'trending5m':'trending1h'
     writeSnapshot({[snapKey]:fresh,updated:Date.now()})
     writeTrendingStorage(tab,fresh)
    }catch{
     if(!active)return
     if(geckoInBackoff()){
      setStatus(prev=>
       prev==='Live'?'Rate limited — using cache':prev
      )
     }
    }
   }

   refreshTrendingRef.current=()=>{
    void pullTrending('5m')
    void pullTrending('1h')
   }

   void (async()=>{
    await pullTrending('5m')
    if(!active)return
    await new Promise<void>(r=>window.setTimeout(r,1400))
    if(!active)return
    await pullTrending('1h')
   })()

   const results=await Promise.allSettled([
    fetchJson('/new_pools?include=base_token,dex'),
    fetchJson('/dexes/pump-fun/pools?include=base_token,dex')
   ])

   if(!active)return

   const page1=results[0]
   const pump=results[1]

   if(page1?.status==='fulfilled'){
    mergeImageMap(setImageMap,imagesFromIncluded(page1.value))
    setNewPools(old=>mergeResponse(old,page1.value))
    setUpdated(Date.now())
    delay=16000
    setStatus('Live')
   }else if(results.every(r=>r.status==='rejected')){
    setStatus('Live')
   }

   if(pump?.status==='fulfilled'){
    mergeImageMap(setImageMap,imagesFromIncluded(pump.value))
    setLaunchPools(old=>mergeResponse(old,pump.value))
   }

   const candidates=[
    ...(page1?.status==='fulfilled'?page1.value.data:[]),
    ...(pump?.status==='fulfilled'?pump.value.data:[])
   ]

   if(candidates.length&&!geckoInBackoff()){
    void enrichLaunch(candidates.slice(0,24))
   }
   const geckoMints=candidates
    .map(p=>p.relationships?.base_token?.data.id.replace(/^solana_/,'')||'')
    .filter(Boolean)
   if(geckoMints.length){
    void hydrate(geckoMints)
    void resolveTokenImages(geckoMints.slice(0,48)).then(found=>{
     if(!active||!Object.keys(found).length)return
     setImageMap(old=>{
      const merged={...old,...found}
      writeImageCache(merged)
      return merged
     })
    })
   }

   writeSnapshot({
    newPools:page1?.status==='fulfilled'?page1.value:undefined,
    launchPools:pump?.status==='fulfilled'?pump.value:undefined,
    profiles,
    dexPairs,
    updated:Date.now()
   })

   if(active)timer=window.setTimeout(load,delay)
  }

  load()

  const onVis=()=>{
   if(!document.hidden)void load()
  }
  document.addEventListener('visibilitychange',onVis)

  return ()=>{
   active=false
   controller.abort()
   window.clearTimeout(timer)
   document.removeEventListener('visibilitychange',onVis)
  }
 },[enabled])

 const refreshTrending=useCallback(
  ()=>refreshTrendingRef.current(),
  []
 )

 const result=useMemo(()=>{
  const metadata=new Map<string,TokenInfo>()

  for(const response of [
   newPools,launchPools,
   trendingWindows['5m'],trendingWindows['1h']
  ]){
   for(const t of response.included||[]){
    metadata.set(t.id,t)
   }
  }

  function convert(p:Pool,isNew=false):MarketRow|null{
   const tokenId=p.relationships?.base_token?.data.id
   if(!tokenId)return null

   const mint=tokenId.replace(/^solana_/,'')
   const t=metadata.get(tokenId)?.attributes
   const a=p.attributes
   const dex=p.relationships?.dex?.data.id||''
   const launch={
    ...t?.launchpad_details,
    ...a.launchpad_details
   }
   const progress=number(launch?.graduation_percentage)
   const dest=launch?.migrated_destination_pool_address
   const launchDex=LAUNCH_DEX.has(dex)
   const cap=number(a.market_cap_usd)??number(a.fdv_usd)

   let stage:Stage|null=null

   if(dest||(launch?.completed===true&&!launchDex&&MIGRATED_DEX.has(dex))){
    stage='Migrated'
   }else if(launch?.completed===true&&dest){
    stage='Migrated'
   }else if(progress!==null&&progress>=80){
    stage='Final Stretch'
   }else if(launchDex&&cap!==null&&cap>=12000){
    stage='Final Stretch'
   }else if(launch?.completed===true){
    stage='New Pairs'
   }else if(isNew||launchDex||progress!==null){
    stage='New Pairs'
   }else if(MIGRATED_DEX.has(dex)&&mint.toLowerCase().endsWith('pump')){
    stage='Migrated'
   }

   return {
    mint,
    pool:p.id.replace(/^solana_/,''),
    name:t?.name||a.name,
    symbol:t?.symbol||a.name.split('/')[0].trim(),
    image:httpsImage(t?.image_url),
    created:Date.parse(a.pool_created_at||'')||0,
    cap:number(a.market_cap_usd),
    fdv:number(a.fdv_usd),
    price:number(a.base_token_price_usd),
    volume:number(a.volume_usd?.h24),
    liquidity:number(a.reserve_in_usd),
    progress:progress??undefined,
    stage,
    pending:false,
    dex
   }
  }

  const rows=new Map<string,MarketRow>()

  function take(row:MarketRow){
   const old=rows.get(row.mint)
   if(!old){
    rows.set(row.mint,row)
    return
   }

   if(stageRank(old.stage)>stageRank(row.stage)){
    rows.set(row.mint,{
     ...row,
     stage:old.stage,
     progress:old.progress??row.progress,
     pool:old.stage==='Migrated'?old.pool:row.pool||old.pool,
     image:row.image||old.image,
     name:row.name&&row.name!=='New token'?row.name:old.name,
     symbol:row.symbol||old.symbol
    })
    return
   }

   rows.set(row.mint,{
    ...old,
    ...row,
    image:row.image||old.image,
    name:row.name&&row.name!=='New token'?row.name:old.name,
    symbol:row.symbol||old.symbol,
    created:Math.min(old.created||row.created,row.created||old.created)||row.created,
    stage:row.stage||old.stage
   })
  }

  for(const pool of trendingWindows['5m'].data){
   const row=convert(pool)
   if(row)take(row)
  }

  for(const pool of launchPools.data){
   const row=convert(pool,true)
   if(row)take(row)
  }

  for(const pool of newPools.data){
   const row=convert(pool,true)
   if(row)take(row)
  }

  function fromDex(p:DexPair):MarketRow|null{
   const mint=p.baseToken?.address
   if(!mint||!p.pairAddress||p.chainId&&p.chainId!=='solana')return null

   const dex=String(p.dexId||'').toLowerCase()
   const cap=number(p.marketCap)??number(p.fdv)
   const launchDex=[...LAUNCH_DEX].some(x=>dex.includes(x.replace('-',''))||dex.includes(x))
    ||dex.includes('pump')
   const migratedDex=[...MIGRATED_DEX].some(x=>dex.includes(x))

   let stage:Stage='New Pairs'
   if(migratedDex)stage='Migrated'
   else if(launchDex&&cap!==null&&cap>=12000)stage='Final Stretch'

   return {
    mint,
    pool:p.pairAddress,
    name:p.baseToken?.name||mint.slice(0,6),
    symbol:p.baseToken?.symbol||mint.slice(0,4).toUpperCase(),
    image:httpsImage(p.info?.imageUrl),
    created:Number(p.pairCreatedAt)||0,
    cap:number(p.marketCap),
    fdv:number(p.fdv),
    price:number(p.priceUsd),
    volume:number(p.volume?.h24),
    liquidity:number(p.liquidity?.usd),
    stage,
    pending:false,
    dex
   }
  }

  for(const pair of dexPairs){
   const row=fromDex(pair)
   if(row)take(row)
  }

  for(const t of profiles){
   if(rows.has(t.mint)){
    const old=rows.get(t.mint)!
    const image=httpsImage(t.image)
    if(!old.image&&image){
     rows.set(t.mint,{...old,image})
    }
    continue
   }

   if(Date.now()-t.received>6*3600000)continue

   rows.set(t.mint,{
    mint:t.mint,
    name:'New token',
    symbol:t.mint.slice(0,4).toUpperCase(),
    image:httpsImage(t.image),
    created:t.received,
    cap:null,
    fdv:null,
    price:null,
    volume:null,
    liquidity:null,
    stage:'New Pairs',
    pending:true
   })
  }

  return {
   rows:[...rows.values()].sort(
    (a,b)=>b.created-a.created
   ),
   trendingByDuration:{
    '5m':buildTrendingRows(
     trendingWindows['5m'],launchPools,newPools,convert,'5m'
    ),
    '1h':buildTrendingRows(
     trendingWindows['1h'],launchPools,newPools,convert,'1h'
    )
   }
  }
 },[newPools,launchPools,trendingWindows,profiles,dexPairs])

 useEffect(()=>{
  const next:Record<string,string>={}
  for(const p of dexPairs){
   const mint=p.baseToken?.address
   const image=httpsImage(p.info?.imageUrl)
   if(mint&&image)next[mint]=image
  }
  for(const t of profiles){
   const image=httpsImage(t.image)
   if(image&&!next[t.mint])next[t.mint]=image
  }
  if(!Object.keys(next).length)return
  setImageMap(old=>{
   let changed=false
   const merged={...old}
   for(const [mint,image] of Object.entries(next)){
    if(merged[mint]===image)continue
    merged[mint]=image
    changed=true
   }
   if(!changed)return old
   writeImageCache(merged)
   return merged
  })
 },[dexPairs,profiles])

 const imageLastAttempt=useRef(new Map<string,number>())
 const [imageRetryTick,setImageRetryTick]=useState(0)
 const imageDecodeAttempted=useRef(new Set<string>())
 const [decodedImages,setDecodedImages]=useState<Set<string>>(
  ()=>new Set()
 )

 const markImageDecoded=useCallback((mint:string)=>{
  if(!mint)return
  setDecodedImages(old=>{
   if(old.has(mint))return old
   const next=new Set(old)
   next.add(mint)
   return next
  })
 },[])

 useEffect(()=>{
  if(!enabled)return
  const pending=result.rows.some(r=>
   !httpsImage(r.image)&&!httpsImage(imageMap[r.mint])
  )
  if(!pending)return
  const timer=window.setInterval(
   ()=>setImageRetryTick(t=>t+1),6_000
  )
  return ()=>window.clearInterval(timer)
 },[enabled,result.rows,imageMap])

 const missingImageKey=[...result.rows]
  .sort((a,b)=>{
   const rank=(r:MarketRow)=>
    r.stage==='New Pairs'?0:r.stage==='Final Stretch'?1:2
   const d=rank(a)-rank(b)
   if(d)return d
   return b.created-a.created
  })
  .filter(r=>!httpsImage(r.image)&&!httpsImage(imageMap[r.mint]))
  .slice(0,60)
  .map(r=>r.mint)
  .join(',')

 useEffect(()=>{
  if(!enabled||!missingImageKey)return

  const now=Date.now()
  const missing=missingImageKey
   .split(',')
   .filter(mint=>{
    if(!mint)return false
    const last=imageLastAttempt.current.get(mint)||0
    return now-last>6_000
   })

  if(!missing.length)return
  for(const mint of missing)imageLastAttempt.current.set(mint,now)

  let active=true
  const controller=new AbortController()

  async function fill(){
   const found=await resolveTokenImages(missing,controller.signal)
   if(!active||!Object.keys(found).length)return

   setImageMap(old=>{
    const merged={...old,...found}
    writeImageCache(merged)
    return merged
   })
  }

  void fill()
  return ()=>{
   active=false
   controller.abort()
  }
 },[enabled,missingImageKey,imageRetryTick])

 useEffect(()=>{
  if(!enabled)return

  const trendingMints=[
   ...result.trendingByDuration['5m'],
   ...result.trendingByDuration['1h']
  ]
  for(const r of [...result.rows,...trendingMints]){
   const url=httpsImage(r.image)||httpsImage(imageMap[r.mint])
   if(!url||imageDecodeAttempted.current.has(r.mint))continue
   imageDecodeAttempted.current.add(r.mint)

   preloadTokenImage(url,ok=>{
    if(ok)markImageDecoded(r.mint)
   })
  }
 },[
  enabled,result.rows,result.trendingByDuration,imageMap,
  markImageDecoded
 ])

 const fastQuotes=useFastQuotes(
  enabled?[
   ...result.trendingByDuration['5m'],
   ...result.trendingByDuration['1h'],
   ...result.rows
  ]:[],
  2200
 )

 function fastQuoteOk(any:FastQuote|undefined){
  if(!any||Date.now()-any.received>=20000)return false
  const p=any.price
  return p!==null&&p!==undefined&&Number.isFinite(p)&&p>0
 }

 function enrich(r:MarketRow):MarketRow{
  const any=(r.pool?fastQuotes[r.pool+':'+r.mint]:undefined)
   ||fastQuotes[r.mint]
  const image=httpsImage(r.image)
   ||httpsImage(any?.image)
   ||httpsImage(imageMap[r.mint])
  const liveFast=fastQuoteOk(any)?any:undefined

  return {
   ...r,
   image,
   pool:r.pool||any?.pool,
   socials:any?.socials||r.socials,
   fast:liveFast,
   price:liveFast?.price??r.price,
   cap:any?.cap??r.cap,
   fdv:any?.fdv??r.fdv,
   liquidity:any?.liquidity??r.liquidity,
   volume:r.trend?r.volume:(any?.volume??r.volume),
   pending:r.pending&&!any
  }
 }

 const requestImage=useCallback((mint:string)=>{
  if(!mint||httpsImage(imageMap[mint]))return
  prefetchTokenImage(mint,(m,url)=>{
   setImageMap(old=>{
    if(old[m]===url)return old
    const merged={...old,[m]:url}
    writeImageCache(merged)
    return merged
   })
  })
 },[imageMap])

 const feedReady=(r:MarketRow)=>
  isFeedReady(r,decodedImages.has(r.mint))

 const enrichedRows=useMemo(
  ()=>result.rows.map(enrich),
  [result.rows,fastQuotes,imageMap]
 )
 const enrichTrending=useMemo(()=>{
  const map=(list:MarketRow[])=>
   list
    .map(enrich)
    .filter(r=>isTrendingFeedReady(r)&&isTrendingRowLive(r))
    .sort((a,b)=>
     (a.geckoRank??999)-(b.geckoRank??999)
    )
  return {
   '5m':map(result.trendingByDuration['5m']),
   '1h':map(result.trendingByDuration['1h'])
  }
 },[result.trendingByDuration,fastQuotes,imageMap,decodedImages])

 return {
  ...result,
  rows:enrichedRows.filter(feedReady),
  trending:enrichTrending['5m'],
  trendingByDuration:enrichTrending,
  status,updated,
  requestImage,
  markImageDecoded,
  refreshTrending
 }
}

type Feed=ReturnType<typeof useMarketBoard>

function age(time:number,now:number){
 if(!time)return '—'
 const seconds=Math.max(0,Math.floor((now-time)/1000))
 if(seconds<60)return seconds+'s'
 if(seconds<3600)return Math.floor(seconds/60)+'m'
 if(seconds<86400)return Math.floor(seconds/3600)+'h'
 return Math.floor(seconds/86400)+'d'
}

function ageTone(created:number,now:number){
 if(!created)return ''
 const s=Math.max(0,now-created)
 if(s<5*60*1000)return 'age-fresh'
 if(s<60*60*1000)return 'age-warm'
 return 'age-old'
}

function dexBadge(dex?:string){
 const d=String(dex||'').toLowerCase()
 if(d.includes('pump'))return 'pill'
 if(d.includes('raydium'))return 'ray'
 return ''
}

function PadreTrendCard({row,now,isNew,onOpen,onRequestImage,onImageDecoded}:{
 onOpen:()=>void
 onRequestImage?:(mint:string)=>void
 onImageDecoded?:(mint:string)=>void
 row:MarketRow
 now:number
 isNew?:boolean
}){
 const cap=liveMarketCap(row)
 const fresh=row.created>0&&now-row.created<15*60*1000
 const badge=dexBadge(row.dex)
 const t=row.trend

 return <article className={
   'padre-trend-row'+(isNew?' is-new':'')
  }
  role="button"
  tabIndex={0}
  onClick={onOpen}
  onPointerEnter={()=>{
   prefetchChart(row.mint,row.pool,1,row.created)
   if(!row.image)onRequestImage?.(row.mint)
  }}
  onFocus={()=>{
   prefetchChart(row.mint,row.pool,1,row.created)
   if(!row.image)onRequestImage?.(row.mint)
  }}
  onKeyDown={e=>{
   if(e.key==='Enter'||e.key===' '){
    e.preventDefault()
    onOpen()
   }
  }}>

  <div className="padre-trend-avatar">
   <span>{row.symbol.slice(0,2).toUpperCase()}</span>
   {row.image?.startsWith('https://')&&
    <img key={row.image}
     src={row.image}
     alt=""
     loading={fresh?'eager':'lazy'}
     decoding="async"
     referrerPolicy="no-referrer"
     onLoad={()=>onImageDecoded?.(row.mint)}
     onError={e=>{e.currentTarget.hidden=true}}/>
   }
   {badge&&<i className={'padre-dex-badge '+badge}/>}
  </div>

  <div className="padre-trend-info">
   <div className="padre-trend-title">
    <strong>{row.symbol}</strong>
    <span className="padre-trend-name">
     {row.name}
    </span>
   </div>
   <div className="padre-trend-meta">
    <span className={'padre-age '+ageTone(row.created,now)}>
     {age(row.created,now)}
    </span>
    {!t&&row.progress!==undefined&&
     <span className="padre-progress">
      {Math.round(row.progress)}% curve
     </span>
    }
    {(()=>{
     const vol=t?.volume
      ??row.fast?.volume
      ??row.volume
     if(vol===null||vol<=0)return null
     return <span className="padre-vol">
      V {money(vol)}
     </span>
    })()}
   </div>
  </div>

  <LiveMcPadre
   cap={cap}
   changePct={t?.changePct??null}/>
 </article>
}

function MarketCard({row,now,padreUi,isNew,onOpen,onRequestImage,onImageDecoded}:{
 onOpen:()=>void
 onRequestImage?:(mint:string)=>void
 onImageDecoded?:(mint:string)=>void
 row:MarketRow
 now:number
 padreUi?:boolean
 isNew?:boolean
}){
 if(padreUi){
  return <PadreTrendCard
   row={row}
   now={now}
   isNew={isNew}
   onOpen={onOpen}
   onRequestImage={onRequestImage}
   onImageDecoded={onImageDecoded}/>
 }

 const price=row.fast?.price??row.price
 const cap=liveMarketCap(row)
 const mcLabel=(row.fast?.cap??row.cap)!==null?'MC':'FDV'
 const volume=row.fast?.volume??row.volume
 const fresh=row.created>0&&now-row.created<15*60*1000

 return <article className="unified-token"
  role="button"
  tabIndex={0}
  onClick={onOpen}
  onPointerEnter={()=>{
   prefetchChart(row.mint,row.pool,1,row.created)
   if(!row.image)onRequestImage?.(row.mint)
  }}
  onFocus={()=>{
   prefetchChart(row.mint,row.pool,1,row.created)
   if(!row.image)onRequestImage?.(row.mint)
  }}
  onKeyDown={e=>{
   if(e.key==='Enter'||e.key===' '){
    e.preventDefault()
    onOpen()
   }
  }}>

  <div className="unified-avatar">
   <span>{row.symbol.slice(0,2).toUpperCase()}</span>

   {row.image?.startsWith('https://')&&
    <img key={row.image}
     src={row.image}
     alt=""
     loading={fresh?'eager':'lazy'}
     fetchPriority={fresh?'high':'auto'}
     decoding="async"
     referrerPolicy="no-referrer"
     onLoad={()=>onImageDecoded?.(row.mint)}
     onError={e=>{e.currentTarget.hidden=true}}/>
   }
  </div>

  <div className="unified-info">
   <div className="unified-name">
    <strong>{row.symbol}</strong>
    <small>{row.name}</small>
   </div>

   <div className="unified-age">
    {age(row.created,now)}
    <span>{row.mint.slice(0,5)}...{row.mint.slice(-5)}</span>
   </div>

   <small>
    Price: {price===null?'—':'$'+price.toPrecision(5)}
   </small>

   {row.progress!==undefined&&
    <div className="curve-progress">
     <i style={{
      width:Math.min(100,row.progress)+'%'
     }}/>
    </div>
   }
  </div>

  <div className="unified-stats">
   <LiveMcDisplay cap={cap} label={mcLabel}/>
   <div>
    <small>
      {'Volume'}
    </small>
    <b>{money(volume)}</b>
   </div>
  </div>

 </article>
}

export function MarketTicker({feed,onOpen}:{
  feed:Feed
  onOpen:(row:MarketRow)=>void
 }){
 return <div className="ticker">
  <b><Flame size={17}/> Trending</b>
  {feed.trending.slice(0,10).map((r,i)=>
   <button className="market-ticker-item"
    key={r.mint}
    onPointerEnter={()=>prefetchChart(r.mint,r.pool,1,r.created)}
    onClick={()=>onOpen(r)}>
    <small>#{i+1}</small>
    {r.symbol}
    <LiveMcInline cap={liveMarketCap(r)}/>
   </button>
  )}
 </div>
}

const TREND_TABS:TrendingTab[]=['5m','1h']

export function MarketBoard({feed,query,discover,onOpen}:{
 onOpen:(row:MarketRow)=>void
 feed:Feed
 query:string
 discover:boolean
}){
 const [now,setNow]=useState(Date.now)
 const [pausedPairs,setPausedPairs]=useState<MarketRow[]|null>(null)
 const [trendTab,setTrendTab]=useState<TrendingTab>('5m')
 const [pausedTrending,setPausedTrending]=
  useState<MarketRow[]|null>(null)
 const [newMints,setNewMints]=useState<Set<string>>(
  ()=>new Set()
 )
 const [newPairMints,setNewPairMints]=useState<Set<string>>(
  ()=>new Set()
 )
 const prevTrendMints=useRef<Record<TrendingTab,Set<string>>>({
  '5m':new Set(),
  '1h':new Set()
 })
 const prevNewPairMints=useRef<Set<string>>(new Set())

 useEffect(()=>{
  const timer=window.setInterval(
   ()=>setNow(Date.now()),5000
  )
  return ()=>window.clearInterval(timer)
 },[])

 useEffect(()=>{
  if(!discover)return
  feed.refreshTrending()
 },[discover,feed.refreshTrending])

 const trendList=discover
  ?feed.trendingByDuration[trendTab]
  :feed.trending

 const source=discover
  ?trendList.filter((r,i,all)=>
   all.findIndex(x=>x.mint===r.mint)===i
  )
  :feed.rows

 const rows=source.filter(r=>
  (r.symbol+' '+r.name+' '+r.mint)
   .toLowerCase().includes(query.toLowerCase())
 )

 useEffect(()=>{
  if(!discover||pausedTrending!==null)return

  const reloadKey='ip-trending-enter-reload'
  if(sessionStorage.getItem(reloadKey))return

  const timer=window.setTimeout(()=>{
   if(rows.length>0)return
   if(feed.status==='Connecting')return
   sessionStorage.setItem(reloadKey,'1')
   window.location.reload()
  },700)

  return ()=>window.clearTimeout(timer)
 },[
  discover,trendTab,rows.length,feed.status,pausedTrending
 ])

 useEffect(()=>{
  if(!discover||pausedTrending!==null)return

  const prev=prevTrendMints.current[trendTab]
  const next=new Set(rows.map(r=>r.mint))
  const added=[...next].filter(m=>!prev.has(m))

  prevTrendMints.current[trendTab]=next

  if(!prev.size||!added.length)return

  setNewMints(new Set(added))
  const timer=window.setTimeout(
   ()=>setNewMints(new Set()),7000
  )
  return ()=>window.clearTimeout(timer)
 },[rows,trendTab,discover,pausedTrending])

 const newPairRows=discover?[]:feed.rows.filter(r=>r.stage==='New Pairs')

 useEffect(()=>{
  if(discover||pausedPairs!==null)return

  const prev=prevNewPairMints.current
  const next=new Set(newPairRows.map(r=>r.mint))
  const added=[...next].filter(m=>!prev.has(m))

  prevNewPairMints.current=next

  if(!prev.size||!added.length)return

  setNewPairMints(new Set(added))
  const timer=window.setTimeout(
   ()=>setNewPairMints(new Set()),7000
  )
  return ()=>window.clearTimeout(timer)
 },[newPairRows,discover,pausedPairs])

 const sections=discover?
  ['Trending']:
  ['New Pairs','Final Stretch','Migrated']

 return <>
  <div className={
   'market-feed-status'+(discover?' padre-feed-status':'')
  }>
   <Activity size={13}/>
   {feed.status}
   <span>
    {feed.updated?
     'Updated '+age(feed.updated,now)+' ago':
     'Loading market data'}
   </span>
  </div>

  <div className={
   discover?'unified-discover':'columns pulse-columns'
  }>
   {sections.map(section=>{
    const liveList=discover?rows:
      rows.filter(r=>r.stage===section)
    const list=section==='Trending'&&pausedTrending!==null
      ?pausedTrending
      :section==='New Pairs' && pausedPairs!==null
      ? pausedPairs : liveList

    return <section className={
      'panel'+(discover?' padre-panel':'')
     } key={section}>
     {discover?(
      <div className="padre-toolbar">
       <span className="padre-toolbar-title">Trending</span>
       <button
        type="button"
        className="padre-tool-btn"
        aria-pressed={pausedTrending!==null}
        onClick={()=>setPausedTrending(
         pausedTrending===null
          ?liveList.map(row=>({...row}))
          :null
        )}>
        {pausedTrending!==null?'▶ Resume':'Ⅱ Pause'}
       </button>
       <small className="padre-count">{list.length}</small>
       <span className="padre-toolbar-fill"/>
       <span className="trend-tabs">
        {TREND_TABS.map(tab=>
         <button
          key={tab}
          type="button"
          className={
           tab===trendTab?'trend-tab-active':'secondary'
          }
          aria-pressed={tab===trendTab}
          onClick={()=>setTrendTab(tab)}>
          {tab}
         </button>
        )}
       </span>
      </div>
     ):(
      <div className="panel-head">
       <span className="diamond">◆</span>
       <h3>{section}</h3>
       {section==='New Pairs'&&
        <button
         type="button"
         className="secondary"
         aria-pressed={pausedPairs!==null}
         onClick={()=>setPausedPairs(
          pausedPairs===null
           ?liveList.map(row=>({...row}))
           :null
         )}
         style={{
          cursor:'pointer',
          padding:'5px 10px',
          borderRadius:6,
          fontSize:12
         }}>
         {pausedPairs!==null?'▶ Resume':'Ⅱ Pause'}
        </button>
       }
       <small>{list.length}</small>
      </div>
     )}

     {(discover||section==='New Pairs')&&
      <div className="padre-trend-head">
       <span>Pair info</span>
       <span>Market Cap</span>
      </div>
     }

     <div className={
      section==='New Pairs'||discover
       ?'feed padre-feed':'feed'
     }>
      {list.map(row=>
       <MarketCard key={row.mint}
        row={row} now={now}
        padreUi={discover||section==='New Pairs'}
        isNew={
         (discover&&newMints.has(row.mint))||
         (section==='New Pairs'&&newPairMints.has(row.mint))
        }
        onRequestImage={feed.requestImage}
        onImageDecoded={feed.markImageDecoded}
        onOpen={()=>onOpen(row)}/>
      )}

      {!list.length&&
       <div className="empty">
        {feed.status.includes('Rate limited')
         ?'GeckoTerminal rate limit — list will refill shortly. Hard-refresh if this persists.'
         :'No verified entries available yet.'}
       </div>
      }
     </div>
    </section>
   })}
  </div>
 </>
}
