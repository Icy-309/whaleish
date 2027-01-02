import {useEffect,useRef,useState} from 'react'
import type {MarketRow} from './MarketBoard'

export type PaperTrade={
 mint:string
 side:'BUY'|'SELL'
 qty:number
 usd:number
 time:number
 sol:number
}

type Ledger={
 cash:number
 holdings:Record<string,number>
 trades:PaperTrade[]
}

export type TradeError=
 |'no-quote'
 |'stale-quote'
 |'no-pool'
 |'invalid-amount'
 |'insufficient-cash'
 |'insufficient-tokens'

export type FillOk={
 ok:true
 side:'BUY'|'SELL'
 mint:string
 symbol:string
 qty:number
 sol:number
 fee:number
 price:number
 cashAfter:number
 qtyAfter:number
 time:number
}

export type FillResult=FillOk|{
 ok:false
 error:TradeError
}

const KEY='ip-real-data-practice-v1'
export const FEE=0.003
const SOL='So11111111111111111111111111111111111111112'

const ERROR_TEXT:Record<TradeError,string>={
 'no-quote':'Waiting for a market quote',
 'stale-quote':'Quote is stale. Wait for a fresh price',
 'no-pool':'No verified pool for this token',
 'invalid-amount':'Enter a valid amount',
 'insufficient-cash':'Not enough SOL',
 'insufficient-tokens':'Not enough tokens to sell'
}

export function tradeErrorText(error:TradeError){
 return ERROR_TEXT[error]
}

export function average(
 trades:PaperTrade[],
 side:'BUY'|'SELL'
){
 const list=trades.filter(t=>t.side===side)
 const qty=list.reduce((s,t)=>s+t.qty,0)
 return qty>0
 ?list.reduce((s,t)=>s+t.usd*t.qty,0)/qty
 :0
}

function formatQty(n:number){
 return n.toLocaleString('en-US',{
  maximumFractionDigits:5
 })
}

function openPnlFromTrades(
 trades:PaperTrade[],
 quantity:number,
 price:number,
 ready:boolean
){
 let held=0
 let cost=0

 for(const t of [...trades].reverse()){
  if(t.side==='BUY'){
   held+=t.qty
   cost+=t.sol
  }else if(held>0){
   const sold=Math.min(t.qty,held)
   const basis=cost*sold/held
   held-=sold
   cost-=basis
  }
 }

 if(quantity<=0)return 0
 if(!ready)return null
 return quantity*price*(1-FEE)-cost
}

export function useRealPaper(row:MarketRow|null,accountId:string){
  const accountKey=KEY+':'+accountId
 const [ledger,setLedger]=useState<Ledger>(()=>{
  try{
   const a=JSON.parse(localStorage.getItem(accountKey)||'null')
   if(a&&Number.isFinite(a.cash)&&a.holdings&&
    Array.isArray(a.trades))return a
  }catch{}
  return {cash:100,holdings:{},trades:[]}
 })

 const ledgerRef=useRef(ledger)
 ledgerRef.current=ledger

 const [solUsd,setSolUsd]=useState(0)
 const [quoteTime,setQuoteTime]=useState(0)

 useEffect(()=>{
  localStorage.setItem(accountKey,JSON.stringify(ledger))
 },[ledger])

 useEffect(()=>{


  let active=true
  const controller=new AbortController()

  async function load(){
   try{
    const r=await fetch(
     'https://api.dexscreener.com/tokens/v1/solana/'+SOL,
     {signal:controller.signal}
    )
    if(!r.ok)throw Error(String(r.status))

    const d=await r.json()
    const pair=Array.isArray(d)?d.find((p:any)=>Number(p.priceUsd)>0):null
    const value=Number(pair?.priceUsd)

    if(active&&Number.isFinite(value)&&value>0){
     setSolUsd(value)
     setQuoteTime(Date.now())
    }
   }catch{}
  }

  load()
  const timer=window.setInterval(load,60000)

  return ()=>{
   active=false
   controller.abort()
   window.clearInterval(timer)
  }
 },[])

 const mint=row?.mint||''
 const usd=row?.fast?.price??row?.price??0
 const price=solUsd>0?usd/solUsd:0
 const quantity=ledger.holdings[mint]||0
 const trades=ledger.trades.filter(t=>t.mint===mint)

 function execute(
  side:'BUY'|'SELL',
  amount:number,
  symbol=row?.symbol||''
 ):FillResult{
  if(!mint||price<=0)return {ok:false,error:'no-quote'}
  if(!Number.isFinite(amount)||amount<=0){
   return {ok:false,error:'invalid-amount'}
  }
  if(Date.now()-quoteTime>120000){
   return {ok:false,error:'stale-quote'}
  }

  const current=ledgerRef.current
  const owned=current.holdings[mint]||0

  if(side==='BUY'&&amount>current.cash){
   return {ok:false,error:'insufficient-cash'}
  }
  if(side==='SELL'&&amount>owned){
   return {ok:false,error:'insufficient-tokens'}
  }

  const qty=side==='BUY'
   ?amount*(1-FEE)/price:amount

  const sol=side==='BUY'
   ?amount:qty*price*(1-FEE)

  const fee=side==='BUY'
   ?amount*FEE:qty*price*FEE

  const cashAfter=side==='BUY'
   ?current.cash-sol:current.cash+sol

  const qtyAfter=side==='BUY'
   ?owned+qty:owned-qty

  const time=Date.now()

  const next:Ledger={
   cash:cashAfter,
   holdings:{
    ...current.holdings,
    [mint]:qtyAfter
   },
   trades:[{
    mint,side,qty,usd,sol,time
   },...current.trades]
  }

  ledgerRef.current=next
  setLedger(next)

  return {
   ok:true,
   side,
   mint,
   symbol,
   qty,
   sol,
   fee,
   price,
   cashAfter,
   qtyAfter,
   time
  }
 }

 return {
  ledger,quantity,trades,price,execute,
  solUsd,quoteTime,
  reset:()=>setLedger({
   cash:100,holdings:{},trades:[]
  }),
  ready:price>0&&Date.now()-quoteTime<=120000,
  avgBuy:average(trades,'BUY'),
  avgSell:average(trades,'SELL')
 }
}

type Paper=ReturnType<typeof useRealPaper>

export default function RealPractice({paper,symbol}:{
 paper:Paper
 symbol:string
}){
 const [side,setSide]=useState<'BUY'|'SELL'>('BUY')
 const [amount,setAmount]=useState('')
 const [receipt,setReceipt]=useState<FillOk|null>(null)

 const available=side==='BUY'
  ?paper.ledger.cash:paper.quantity

 const n=Number(amount)

 const valid=paper.ready&&
  Number.isFinite(n)&&n>0&&n<=available

 const estimate=valid
  ?side==='BUY'
   ?n*(1-FEE)/paper.price
   :n*paper.price*(1-FEE)
  :0

 let held=0
 let cost=0
 let realized=0

 for(const t of [...paper.trades].reverse()){
  if(t.side==='BUY'){
   held+=t.qty
   cost+=t.sol
  }else if(held>0){
   const sold=Math.min(t.qty,held)
   const basis=cost*sold/held

   realized+=t.sol-basis
   held-=sold
   cost-=basis
  }
 }

 const openPnl=paper.quantity<=0
  ?0
  :paper.ready
   ?paper.quantity*paper.price*(1-FEE)-cost
   :null

 const pnlText=(value:number|null)=>
  value===null?'Unavailable':
   (value>0?'+':'')+value.toFixed(5)+' SOL'

 if(receipt){
  const got=receipt.side==='BUY'
   ?receipt.qty.toLocaleString('en-US',{maximumFractionDigits:5})+' '+symbol
   :receipt.sol.toFixed(5)+' SOL'
  return <section className="panel coin-practice spot-fill-receipt">
   <h2>Fill</h2>
   <div className="spot-fill-head">
    <small>{receipt.side}</small>
    <strong className={receipt.side==='BUY'?'green':'negative'}>
     {receipt.side} {symbol}
    </strong>
   </div>
   <div className="token-preview">
    <small>Received</small>
    <strong>{got}</strong>
   </div>
   <div className="position-pnl-detail">
    <span>Fee</span>
    <b>{receipt.fee.toFixed(5)} SOL</b>
   </div>
   <div className="position-pnl-detail">
    <span>Cash after</span>
    <b>{receipt.cashAfter.toFixed(5)} SOL</b>
   </div>
   <button type="button" className="blue"
    onClick={()=>setReceipt(null)}>
    Close
   </button>
  </section>
 }

 return <section className="panel coin-practice">
  <h2>Trade</h2>

  <div className="practice-controls">

   <div className="paper-tabs">
    <button className={side==='BUY'?'buy-selected':''}
     onClick={()=>{setSide('BUY');setAmount('')}}>
     BUY
    </button>

    <button className={side==='SELL'?'sell-selected':''}
     onClick={()=>{setSide('SELL');setAmount('')}}>
     SELL
    </button>
   </div>

   <small>Educational simulation · Delayed market quotes</small>

   <small>Available: {available.toFixed(5)}
    {side==='BUY'?' SOL':' '+symbol}
   </small>

   <label>
    Amount ({side==='BUY'?'SOL':symbol})
    <input type="number" min="0" step="any"
     value={amount}
     onChange={e=>setAmount(e.target.value)}/>
   </label>

   <div className="paper-pcts">
    {[25,50,75,100].map(p=>
     <button key={p}
      onClick={()=>setAmount(String(available*p/100))}>
      {p}%
     </button>
    )}
   </div>

   <div className="token-preview">
    <small>Estimated {side==='BUY'?'tokens':'SOL'} received</small>
    <strong>
     {estimate.toLocaleString('en-US',{
      maximumFractionDigits:5
     })} {side==='BUY'?symbol:'SOL'}
    </strong>
   </div>

   <button
    className={side==='BUY'?'paper-buy':'paper-sell'}
    disabled={!valid}
    onClick={()=>{
     const result=paper.execute(side,n,symbol)
     if(!result.ok)return
     setAmount('')
     setReceipt(result)
    }}>
    {side}
   </button>

   
 <div className="position-pnl-box">
  <small>Open P&L · SOL</small>
  <strong className={
   openPnl===null?'muted':
   openPnl>0?'green':
   openPnl<0?'negative':''
  }>{pnlText(openPnl)}</strong>

  <div className="position-pnl-detail">
   <span>Realized P&L</span>
   <b className={
    realized>0?'green':
    realized<0?'negative':''
   }>{pnlText(realized)}</b>
  </div>

  <small>
   Estimated using delayed market quotes
  </small>
 </div>


   <small>
    {!paper.ready?'Waiting for market quote · ':''}
    Virtual funds · Hypothetical fee 0.3%
   </small>

  </div>
 </section>
}
