import {useTrackedRows} from './trackedQuotes'
import TokenSearch from './TokenSearch'
import {useEffect,useMemo,useState} from 'react'
import {
 Activity,Flame,Heart,PieChart,
 LayoutGrid,ChartCandlestick
} from 'lucide-react'

import {
 MarketBoard,MarketTicker,useMarketBoard,
 type MarketRow
} from './MarketBoard'

import {useRealPaper} from './RealPractice'
import RealPortfolio from './RealPortfolio'
import InstaPaperLogo from './assets/InstaPaperLogo'
import RealCoinPage from './RealCoinPage'
import {useMarketObservation} from './useMarketObservation'
import './App.css'
import MatrixChoice from './MatrixChoice'
import PerpsDesk from './PerpsDesk'
import {usePerps} from './usePerps'
import {
 FUTURES_MARKETS,FUTURES_MINTS,futuresByMint,futuresForSearch,
 futuresRow,futuresRows
} from './futuresMarkets'
import {TradeToastHost} from './TradeToast'
import {
 matrixNeeded,readLastRoute,saveLastRoute,
 routePageKey,DEFAULT_ROUTE
} from './sessionGate'
import {
 appRouteFromLocation,ensureAppPath,readAppRoute,
 listenAppRoute,setAppRoute
} from './appRoute'

const pages=['Trending','Pulse','Perps','Watchlist','Portfolio']
const icons=[Flame,Activity,ChartCandlestick,Heart,PieChart]

function read<T,>(key:string,fallback:T):T{
 try{
  return JSON.parse(localStorage.getItem(key)||'null')??fallback
 }catch{return fallback}
}

function localAccountId(){
 try{
  const id=localStorage.getItem('ip-local-session-v1')||''
  if(id)return id
 }catch{}
 return 'guest'
}

function Dashboard({accountId}:{
  accountId:string
 }){
 const scope=(key:string)=>key+':'+accountId
 const [route,setRoute]=useState(()=>appRouteFromLocation())

 const [query,setQuery]=useState('')
 const [compact,setCompact]=useState(false)
 const [coinBook,setCoinBook]=useState<'spot'|'perps'>('spot')

 const [known,setKnown]=useState<Record<string,MarketRow>>(
  ()=>read(scope('ip-real-token-cache'),{})
 )

 const [watch,setWatch]=useState<string[]>(
  ()=>read(scope('ip-real-watchlist'),[])
 )

 const base=route.split('/market/')[0]
 const mint=route.split('/market/')[1]||''

 const page=pages.find(p=>
  p.toLowerCase()===routePageKey(base)
 )||'Trending'

 const market=useMarketBoard(true)

 const savedLedger=read<{
  holdings:Record<string,number>
 }>(scope('ip-real-data-practice-v1'),{holdings:{}})

 const held=Object.keys(
  savedLedger.holdings||{}
 ).filter(m=>savedLedger.holdings[m]>0)

 const tracked=useTrackedRows(known,mint,held)

 const trackedIds=new Set(
  tracked.map(r=>r.mint)
 )

 const liveRows=[
  ...tracked,
  ...market.trending.filter(r=>!trackedIds.has(r.mint)),
  ...market.rows.filter(r=>!trackedIds.has(r.mint))
 ]

 const row=tracked.find(r=>r.mint===mint)||
  liveRows.find(r=>r.mint===mint&&r.pool)||
  known[mint]||
  liveRows.find(r=>r.mint===mint)||null

 const observation=useMarketObservation(mint)
 const tradeRow=useMemo(()=>{
  if(!row)return null
  const q=observation.quote
  const price=q?.price??row.fast?.price??row.price
  return {
   ...row,
   pool:row.pool||q?.pair,
   price,
   cap:q?.cap??row.cap,
   fast:row.fast||(q?{
    price:q.price,
    cap:q.cap,
    fdv:row.fdv,
    volume:row.volume,
    liquidity:row.liquidity??null,
    received:q.received
   }:undefined)
  }
 },[row,observation.quote])

 const paper=useRealPaper(tradeRow,accountId)

 const watchPerps=[
  ...FUTURES_MINTS,
  mint,
  ...held,
  ...market.trending.slice(0,24).map(r=>r.mint)
 ].filter(Boolean)

 const perps=usePerps(accountId,watchPerps,liveRows)

 const searchOpensPerps=page==='Perps'||(!!mint&&coinBook==='perps')

 const searchRows=useMemo(()=>{
  const base=[...liveRows,...Object.values(known)]
  if(page==='Perps'||(mint&&coinBook==='perps')){
   return [...futuresRows(),...base]
  }
  return base
 },[liveRows,known,page,mint,coinBook])

 const perpsSelected=useMemo(()=>{
  if(!mint||page!=='Perps')return null
  const fut=futuresByMint(mint)
  const base=row||known[mint]||(fut?futuresRow(fut):null)
  if(!base)return null
  if(fut){
   return {...base,symbol:fut.symbol,name:fut.name,mint:fut.mint}
  }
  return base
 },[mint,page,row,known])

 useEffect(()=>{
  setCoinBook('spot')
 },[mint])

 useEffect(()=>{
  if(page!=='Perps'||mint)return
  const first=FUTURES_MARKETS[0]
  const target=futuresRow(first)
  setKnown(old=>({...old,[target.mint]:target}))
  const next='perps/market/'+target.mint
  setRoute(next)
  setAppRoute(next,true)
  saveLastRoute(next)
 },[page,mint])

 useEffect(()=>{
  document.title='WHALEISH PAPER'
  ensureAppPath()
  saveLastRoute(appRouteFromLocation())
  return listenAppRoute(()=>{
   const next=appRouteFromLocation()
   setRoute(next)
   saveLastRoute(next)
  })
 },[])

 useEffect(()=>{
  window.scrollTo(0,0)
 },[route])

 useEffect(()=>{
  localStorage.setItem(
   scope('ip-real-token-cache'),JSON.stringify(known)
  )
 },[known])

 useEffect(()=>{
  localStorage.setItem(
   scope('ip-real-watchlist'),JSON.stringify(watch)
  )
 },[watch])

 function navigate(p:string){
  const next=p.toLowerCase()
  setRoute(next)
  setAppRoute(next)
  saveLastRoute(next)
  setQuery('')
 }

 function spotRouteBase(){
  if(page==='Perps')return DEFAULT_ROUTE
  return page.toLowerCase()
 }

 function openCoin(r:MarketRow){
  setQuery('')
  setKnown(old=>({...old,[r.mint]:r}))
  const next=spotRouteBase()+'/market/'+r.mint
  setRoute(next)
  setAppRoute(next)
  saveLastRoute(next)
 }

 function openPerp(r:MarketRow){
  const target=futuresForSearch(r)
  setQuery('')
  setKnown(old=>({...old,[target.mint]:target}))
  const next='perps/market/'+target.mint
  setRoute(next)
  setAppRoute(next)
  saveLastRoute(next)
 }

 function openSearchResult(r:MarketRow){
  if(searchOpensPerps)openPerp(r)
  else openCoin(r)
 }

 function toggleWatch(r:MarketRow){
  setKnown(old=>({...old,[r.mint]:r}))
  setWatch(old=>old.includes(r.mint)
   ?old.filter(x=>x!==r.mint)
   :[...old,r.mint])
 }

 return <div className={'app '+(compact?'compact':'')}>

  <header>
   <button className="brand"
    onClick={()=>navigate(DEFAULT_ROUTE)}>
    <InstaPaperLogo size={22}/> WHALEISH PAPER
   </button>

   <nav>
    {pages.map((p,i)=>{
     const Icon=icons[i]
     const active=page===p||
      (p==='Trending'&&(
       base===DEFAULT_ROUTE||base==='desk'
      ))
     return <button key={p}
      className={active?'active':''}
      onClick={()=>navigate(
       p==='Trending'?DEFAULT_ROUTE:p
      )}>
      <Icon size={17}/>{p}
     </button>
    })}
   </nav>

 <TokenSearch
  query={query}
  onChange={setQuery}
  rows={searchRows}
  onOpen={openSearchResult}
 />

   <button className="blue balance"
    onClick={()=>navigate('Portfolio')}>
    {paper.ledger.cash.toFixed(2)} SOL
   </button>
   <button className="secondary header-perps"
    onClick={()=>navigate('Perps')}>
    {perps.equity.toFixed(3)} PERP
   </button>
</header>

  <MarketTicker feed={market} onOpen={openCoin}/>

  <main>

   {page==='Perps'?<PerpsDesk
     perps={perps}
     memes={liveRows}
     routeMint={mint}
     selected={perpsSelected}
     query={query}
     onSelect={openPerp}
    />:mint?<div className="real-coin-shell">

    {row&&<button className="secondary real-save"
     aria-label="Toggle watchlist"
     onClick={()=>toggleWatch(row)}>
     <Heart size={17}
      fill={watch.includes(row.mint)?
       'currentColor':'none'}/>
    </button>}

    <RealCoinPage
     row={tradeRow||row}
     paper={paper}
     perps={perps}
     book={coinBook}
     onBookChange={setCoinBook}
     onTradePerps={()=>{
      if(row)openPerp(row)
     }}
     onBack={()=>navigate(page)}/>

   </div>:<>

    <div className="heading">
     <h1>{page}</h1>
     <span className="pill">≋ Solana</span>

     <button className="display"
      onClick={()=>setCompact(v=>!v)}>
      <LayoutGrid size={17}/> Display
     </button>
    </div>

    {(page==='Pulse'||page==='Trending')&&
     <MarketBoard
      feed={market}
      query={query}
      discover={page==='Trending'}
      onOpen={openCoin}/>}

    {page==='Portfolio'&&
     <RealPortfolio
      paper={paper}
      perps={perps}
      market={tracked}
      known={known}
      onOpen={openCoin}
      onOpenPerp={openPerp}
      onBack={()=>navigate('Trending')}/>}

    {page==='Watchlist'&&
     <section className="panel">
      <div className="panel-head">
       <h3>Watchlist</h3>
       <small>{watch.length}</small>
      </div>

      {watch.map(m=>{
       const r=liveRows.find(x=>x.mint===m)||known[m]
       if(!r)return null

       if(!(r.symbol+' '+r.name+' '+r.mint)
        .toLowerCase().includes(query.toLowerCase())){
        return null
       }

       return <div className="position-row" key={m}>
        <b>{r.symbol}</b>
        <small>{r.name}</small>
        <button className="secondary"
         onClick={()=>openCoin(r)}>Chart</button>
        <button onClick={()=>toggleWatch(r)}>
         Remove
        </button>
       </div>
      })}

      {!watch.length&&
       <div className="empty">Your watchlist is empty.</div>}
     </section>}

   </>}

  </main>

  <footer>
   <span className="green">● {market.status}</span>

   <span>SOL · Perps · Virtual funds</span>
  </footer>

  <TradeToastHost/>

 </div>
}

export default function App(){
  const [matrix,setMatrix]=useState(matrixNeeded)

  useEffect(()=>{
   const w=window as Window&{
    __ipAppReady?:boolean
    __ipDismissBoot?:()=>void
    __ipPillPending?:boolean
   }
   w.__ipAppReady=true
   if(!w.__ipPillPending)w.__ipDismissBoot?.()
  },[])

  return <>
   {matrix&&<MatrixChoice onEnterApp={()=>{
    setMatrix(false)
    if(!readAppRoute()){
     setAppRoute(DEFAULT_ROUTE,true)
    }
   }}/>}
   <Dashboard accountId={localAccountId()}/>
  </>
}
