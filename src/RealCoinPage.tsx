import {LiveMcMetric} from './liveMc'
import {useMarketObservation} from './useMarketObservation'
import type {MarketRow} from './MarketBoard'
import DexDataChart from './DexDataChart'
import RealPractice,{useRealPaper} from './RealPractice'
import {PerpTicket} from './PerpsDesk'
import type {PerpsApi} from './usePerps'

function displayQuote(row:MarketRow){
 const q=row.fast

 if(q&&Date.now()-q.received<20000&&
    q.price!==null&&q.price>0){
  return {
   price:q.price,
   cap:q.cap,
   fdv:q.fdv,
   volume:q.volume
  }
 }

 return {
  price:row.price,
  cap:row.cap,
  fdv:row.fdv,
  volume:row.volume
 }
}

export default function RealCoinPage({
 row,onBack,paper,perps,onTradePerps,book,onBookChange
}:{
 row:MarketRow|null
 onBack:()=>void
 paper:ReturnType<typeof useRealPaper>
 perps:PerpsApi
 onTradePerps:()=>void
 book:'spot'|'perps'
 onBookChange:(tab:'spot'|'perps')=>void
}){
 const observation=useMarketObservation(row?.mint||'')
 const observed=observation.quote

 const marketDisplay=row&&observed?{
  ...row,
  price:observed.price,
  cap:observed.cap,
  fdv:row.fdv,
  fast:row.fast?{
   ...row.fast,
   price:observed.price,
   cap:observed.cap,
   received:observed.received
  }:undefined
 }:row

 const usd=(n:number|null)=>
  n===null?'—':'$'+n.toLocaleString('en-US',{
   maximumSignificantDigits:6
  })

 const shown=marketDisplay||row
 const q=shown?displayQuote(shown):null

 return <div className="coin-page real-coin-page">

  <button className="secondary back-button"
   onClick={onBack}>← Back</button>

  {!row||!shown||!q?<div className="empty">
   Loading token information...
  </div>:<>

  <div className="coin-header">
   <div className="unified-avatar">
    <span>{row.symbol.slice(0,2)}</span>
    {row.image?.startsWith('https://')&&
     <img src={row.image} alt=""
      onError={e=>{e.currentTarget.hidden=true}}/>
    }
   </div>

   <div>
    <h1>{row.symbol}</h1>
    <small>{row.name} · Solana</small>
   </div>
  </div>

 <div className="contract-row">
  <small>CA</small>
  <code title={row.mint}>
   {row.mint.slice(0,7)}...{row.mint.slice(-6)}
  </code>

  <button className="copy-contract"
   onClick={async e=>{
    const button=e.currentTarget

    try{
     await navigator.clipboard.writeText(row.mint)
     button.textContent='Copied ✓'
     window.setTimeout(()=>{
      button.textContent='Copy CA'
     },1500)
    }catch{
     window.prompt('Copy contract address',row.mint)
    }
   }}>
   Copy CA
  </button>
 </div>

 {(row.socials||[]).length>0&&
  <div className="coin-socials">
   {row.socials!.map((social,i)=>
 <a className="social-chip"
  key={i}
  href={social.url}
  target="_blank"
  rel="noopener noreferrer"
  onClick={e=>{
   if(!social.url||
    !confirm('Open unverified external website?')){
    e.preventDefault()
   }
  }}>
  <b>{social.label}</b>
  <span>↗</span>
 </a>
   )}
   <small>Reported social metadata · Unverified</small>
  </div>
 }

 <small style={{
  display:'block',
  marginBottom:8,
  color:'#9299aa'
 }}>
  {observation.status}
  {observed&&' · '+
   new Date(observed.received).toLocaleTimeString()}
 </small>

  <div className="coin-metrics">
   <div>
    <small>Price</small>
    <h3>{usd(q.price)}</h3>
   </div>
   <div>
    <LiveMcMetric
     cap={q.cap??q.fdv}
     label={q.cap!==null?'Market cap':'FDV'}/>
   </div>
   <div>
    <small>24h volume</small>
    <h3>{usd(q.volume)}</h3>
   </div>
   <div>
    <small>Network</small>
    <h3>Solana</h3>
   </div>
  </div>

  <section className="panel coin-chart">
   <DexDataChart
    mint={row.mint}
    created={row.created}
    symbol={row.symbol}/>
  </section>

  <div className="coin-trade-tabs">
   <button
    className={book==='spot'?'on':''}
    onClick={()=>onBookChange('spot')}>
    Degen
   </button>
   <button
    className={book==='perps'?'on':''}
    onClick={()=>onBookChange('perps')}>
    Perps
   </button>
  </div>

  {book==='spot'
   ?<RealPractice key={row.mint} paper={paper} symbol={row.symbol}/>
   :<>
    <PerpTicket key={row.mint} row={shown} perps={perps}/>
    <button className="secondary" onClick={onTradePerps}>
     Open full perps desk
    </button>
   </>}
  </>}
 </div>
}