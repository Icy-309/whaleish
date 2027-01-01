import {useState} from 'react'
import type {useRealPaper} from './RealPractice'
import type {MarketRow} from './MarketBoard'

type Paper=ReturnType<typeof useRealPaper>

const sol=(n:number|null)=>
 n===null?'—':n.toFixed(5)+' SOL'

export default function RealPortfolio({
 paper,market,known,onOpen,onBack
}:{
 paper:Paper
 market:MarketRow[]
 known:Record<string,MarketRow>
 onOpen:(row:MarketRow)=>void
 onBack:()=>void
}){
 const [history,setHistory]=useState(false)
 const a=paper.ledger
 const quotes=new Map(market.map(r=>[r.mint,r]))

 const basis=new Map<string,{qty:number,cost:number}>()
 let realized=0
 let fees=0

 for(const t of [...a.trades].reverse()){
  const b=basis.get(t.mint)||{qty:0,cost:0}

  if(t.side==='BUY'){
   b.qty+=t.qty
   b.cost+=t.sol
   fees+=t.sol*.003
  }else{
   const qty=Math.min(t.qty,b.qty)
   const cost=b.qty>0?b.cost*qty/b.qty:0
   b.qty-=qty
   b.cost-=cost
   realized+=t.sol-cost
   fees+=t.sol*.003/.997
  }

  basis.set(t.mint,b)
 }

 const positions=Object.entries(a.holdings)
 .filter(([,qty])=>qty>0.000000001)
 .map(([mint,qty])=>{
  const quote=quotes.get(mint)
  const row=quote||known[mint]
  const paid=basis.get(mint)?.cost||0

  const value=quote?.price!=null&&paper.solUsd>0
   ?qty*quote.price/paper.solUsd*.997:null

  return {
   mint,qty,row,paid,value,
   profit:value===null?null:value-paid
  }
 })

 const complete=positions.every(x=>x.value!==null)

 const total=complete
 ?a.cash+positions.reduce((s,x)=>s+(x.value??0),0)
 :null

 const open=complete
 ?positions.reduce((s,x)=>s+(x.profit??0),0)
 :null

 const metrics=[
  ['Portfolio value',total],
  ['Available',a.cash],
  ['Total P&L',total===null?null:total-100],
  ['Realized P&L',realized],
  ['Open P&L',open],
  ['Pool fees',fees]
 ] as const

 return <section className="panel">
  <div className="portfolio-head">
   <div>
    <h2>Paper portfolio</h2>
    <small>Solana · Virtual funds · Saved in browser</small>
   </div>

  </div>

  <div className="metrics">
   {metrics.map(([label,value],i)=>
    <div key={label}>
     <small>{label}</small>
     <h3 className={
      i>=2&&i<=4&&value!==null
       ?value>=0?'green':'negative':''
     }>{sol(value)}</h3>
    </div>
   )}
  </div>

  <p className="portfolio-note">
   Virtual positions valued using available market quotes.
   {!complete&&' Some market quotes are unavailable.'}
  </p>

  <div className="tabs">
   <button className={!history?'active':''}
    onClick={()=>setHistory(false)}>
    Positions · {positions.length}
   </button>

   <button className={history?'active':''}
    onClick={()=>setHistory(true)}>
    Trade history · {a.trades.length}
   </button>

   <button className="back-pulse" onClick={onBack}>
    Back to Trending ›
   </button>
  </div>

  {!history&&positions.map(x=>
   <div className="position-row" key={x.mint}>
    <div>
     <b>{x.row?.symbol||x.mint.slice(0,8)}</b>
     <small>{x.mint.slice(0,6)}...{x.mint.slice(-4)}</small>
    </div>

    <div>
     <small>Tokens</small>
     {x.qty.toLocaleString('en-US',{
      maximumFractionDigits:4
     })}
    </div>

    <div>
     <small>Paid</small>{sol(x.paid)}
    </div>

    <div>
     <small>Estimated value</small>{sol(x.value)}
    </div>

    <div>
     <small>Open P&L</small>
     <b className={x.profit===null?'muted':
      x.profit>=0?'green':'negative'}>
      {sol(x.profit)}
     </b>
    </div>

    <button className="secondary"
     disabled={!x.row}
     onClick={()=>{if(x.row)onOpen(x.row)}}>
     Chart
    </button>
   </div>
  )}

  {history&&a.trades.map((t,i)=>
   <div className="position-row" key={i}>
    <b>{(quotes.get(t.mint)||known[t.mint])?.symbol||
     t.mint.slice(0,8)}</b>
    <b className={t.side==='BUY'?'green':'negative'}>
     {t.side}
    </b>
    <span>{sol(t.sol)}</span>
    <span>{t.qty.toFixed(4)} tokens</span>
    <small>{new Date(t.time).toLocaleString()}</small>
   </div>
  )}

  {!history&&!positions.length&&
   <div className="empty">No open positions</div>}

  {history&&!a.trades.length&&
   <div className="empty">No transaction history</div>}
 </section>
}
