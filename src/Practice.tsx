import {marketPrice,marketTime} from './market'
import {setAppRoute} from './appRoute'
import {useState,useEffect} from 'react'

type Position = {
 id:number
 name:string
 qty:number
 cost:number
}

type Trade = {
 name:string
 side:string
 amount:number
 fee:number
 time:number
}

type Account = {
 cash:number
 positions:Position[]
 trades:Trade[]
 realized:number
 fees:number
}

const FEE=0.003
const KEY='instapaper-practice-v1'

const initial=():Account=>({
 cash:100,
 positions:[],
 trades:[],
 realized:0,
 fees:0
})

export const sol=(n:number)=>n.toFixed(5)+' SOL'

export function usePractice(){

 const [now,setNow]=useState(marketTime)

 useEffect(()=>{
  const update=()=>setNow(marketTime())
  const timer=window.setInterval(update,1000)

  document.addEventListener('visibilitychange',update)

  return ()=>{
   window.clearInterval(timer)
   document.removeEventListener('visibilitychange',update)
  }
 },[])

 const quote=(id:number)=>marketPrice(id,now)

 const [account,setAccount]=useState<Account>(()=>{
  try{
   const raw=localStorage.getItem(KEY)
   if(raw){
    const a=JSON.parse(raw)
    if(Number.isFinite(a.cash)&&
       Array.isArray(a.positions)&&
       Array.isArray(a.trades)&&
       Number.isFinite(a.realized)&&
       Number.isFinite(a.fees))return a
   }
  }catch{}
  return initial()
 })

 useEffect(()=>{
  try{
   localStorage.setItem(KEY,JSON.stringify(account))
  }catch{}
 },[account])

 function purchase(id:number,name:string,amount:number){
  setAccount(a=>{
   if(!Number.isFinite(amount)||amount<=0||amount>a.cash)return a

   const fee=amount*FEE
   const qty=(amount-fee)/quote(id)
   const existing=a.positions.find(p=>p.id===id)

   const positions=existing
    ?a.positions.map(p=>p.id===id
     ?{...p,qty:p.qty+qty,cost:p.cost+amount}:p)
    :[...a.positions,{id,name,qty,cost:amount}]

   return {
    ...a,
    cash:a.cash-amount,
    positions,
    fees:a.fees+fee,
    trades:[{
     name,side:'Buy',amount,fee,time:Date.now()
    },...a.trades]
   }
  })
 }


 function sell(id:number,requested?:number){
  setAccount(a=>{
   const p=a.positions.find(x=>x.id===id)
   if(!p)return a

   const qty=requested??p.qty
   if(!Number.isFinite(qty)||qty<=0||qty>p.qty)return a

   const fraction=qty/p.qty
   const cost=p.cost*fraction
   const gross=qty*quote(id)
   const fee=gross*FEE
   const proceeds=gross-fee

   return {
    ...a,
    cash:a.cash+proceeds,
    positions:qty===p.qty
     ?a.positions.filter(x=>x.id!==id)
     :a.positions.map(x=>x.id===id
      ?{...x,qty:x.qty-qty,cost:x.cost-cost}:x),
    realized:a.realized+proceeds-cost,
    fees:a.fees+fee,
    trades:[{
     name:p.name,
     side:'Sell',
     amount:proceeds,
     fee,
     time:Date.now()
    },...a.trades]
   }
  })
 }

 const value=account.positions.reduce(
  (s,p)=>s+p.qty*quote(p.id)*(1-FEE),0
 )

 const open=account.positions.reduce(
  (s,p)=>s+p.qty*quote(p.id)*(1-FEE)-p.cost,0
 )

 return {
  account,
  quote,
  now,
  purchase,
  sell,
  value:account.cash+value,
  open,
  reset:()=>setAccount(initial())
 }
}

export type Practice=ReturnType<typeof usePractice>


export function PracticeControls({p,id,name}:{
 p:Practice,id:number,name:string
}){
 const [side,setSide]=useState<'BUY'|'SELL'>('BUY')
 const [amount,setAmount]=useState('1')
 const [percent,setPercent]=useState(0)

 const position=p.account.positions.find(x=>x.id===id)
 const available=side==='BUY'
  ?p.account.cash
  :(position?.qty||0)

 const n=Number(amount)
 const valid=Number.isFinite(n)&&n>0&&n<=available

 useEffect(()=>{
  setSide('BUY')
  setAmount('1')
  setPercent(0)
 },[id])

 function changeSide(next:'BUY'|'SELL'){
  setSide(next)
  setAmount('')
  setPercent(0)
 }

 return <div className="practice-controls">

  <div className="paper-tabs">
   <button className={side==='BUY'?'buy-selected':''}
    onClick={()=>changeSide('BUY')}>BUY</button>
   <button className={side==='SELL'?'sell-selected':''}
    onClick={()=>changeSide('SELL')}>SELL</button>
  </div>

  <small>Paper trading · Fictional market</small>

  <div className="paper-available">
   Available: {available.toFixed(5)}
   {side==='BUY'?' SOL':' tokens'}
  </div>

  <label>
   Amount ({side==='BUY'?'SOL':'tokens'})
   <input type="number" min="0" step="any"
    placeholder="Enter amount"
    value={amount}
    onChange={e=>{
     setAmount(e.target.value)
     setPercent(0)
    }}/>
  </label>

  <div className="paper-pcts">
   {[25,50,75,100].map(x=>
    <button key={x}
     className={percent===x?'pct-selected':''}
     onClick={()=>{
      setPercent(x)
      setAmount(String(available*(x/100)))
     }}>{x}%</button>
   )}
  </div>

  
 {side==='BUY'&&<div className="token-preview">
  <small>Estimated tokens received</small>
  <strong>
   {(valid?n*(1-FEE)/p.quote(id):0)
    .toLocaleString('en-US',{
     maximumFractionDigits:4
    })} {name}
  </strong>
  <div className="preview-fee">
   <span>Pool fee (0.3%)</span>
   <span>{sol(valid?n*FEE:0)}</span>
  </div>
 </div>}

 {side==='SELL'&&<small>
   Estimated proceeds: {sol(
    valid?n*p.quote(id)*(1-FEE):0
   )}
  </small>}

  <button
   className={side==='BUY'?'paper-buy':'paper-sell'}
   disabled={!valid}
   onClick={()=>{
    if(side==='BUY')p.purchase(id,name,n)
    else p.sell(id,n)
    setAmount('')
    setPercent(0)
   }}>
   {side}
  </button>

  <small>Sample fee: 0.3% · Virtual funds only</small>
 </div>
}

export function PracticePortfolio({p}:{
 p:Practice
}){
 const [history,setHistory]=useState(false)
 const a=p.account

 const metrics=[
  ['Portfolio value',p.value],
  ['Available',a.cash],
  ['Total P&L',p.value-100],
  ['Realized P&L',a.realized],
  ['Open P&L',p.open],
  ['Pool fees',a.fees]
 ] as const

 return <section className="panel">
  <div className="portfolio-head">
   <div>
    <h2>Practice portfolio</h2>
    <small>100 virtual SOL to start · Saved in this browser</small>
   </div>
   <button className="secondary reset"
    onClick={()=>{
     if(window.confirm('Reset portfolio to 100 virtual SOL?'))p.reset()
    }}>Start over</button>
  </div>

  <div className="metrics">
   {metrics.map(([name,value],i)=>
    <div key={name}>
     <small>{name}</small>
     <h3 className={i>=2&&i<=4
      ?value>0?'green':value<0?'negative':'':''}>
      {sol(value)}
     </h3>
    </div>
   )}
  </div>

  <p className="portfolio-note">
   Portfolio value includes available funds and estimated
   sale proceeds after sample fees.
  </p>

  <div className="tabs">
   <button className={!history?'active':''}
    onClick={()=>setHistory(false)}>
    Positions · {a.positions.length}
   </button>
   <button className={history?'active':''}
    onClick={()=>setHistory(true)}>
    Trade history · {a.trades.length}
 </button>

 <button className="back-pulse"
 onClick={()=>setAppRoute('pulse')}>
 Back to Pulse ›
 </button>
  </div>

  {!history&&a.positions.map(x=>
   <div className="position-row" key={x.id}>
    <div><b>{x.name}</b><small>Sample asset</small></div>
    <div><small>Tokens</small>{x.qty.toFixed(2)}</div>
    <div><small>Paid</small>{sol(x.cost)}</div>
    <div><small>If sold now</small>{sol(x.qty*p.quote(x.id)*(1-FEE))}</div>
    
<div>
 <small>Open P&L</small>
 <b className={
 x.qty*p.quote(x.id)*(1-FEE)-x.cost>=0
 ?'green':'negative'}>
 {sol(x.qty*p.quote(x.id)*(1-FEE)-x.cost)}
 </b>
</div>

<div className="position-actions">
 <button className="secondary"
 onClick={()=>setAppRoute('coin/'+x.id)}>
 Chart
 </button>

 <button className="paper-sell"
 onClick={()=>p.sell(x.id)}>
 SELL ALL
 </button>
</div>
   </div>
  )}

  {history&&a.trades.map((t,i)=>
   <div className="position-row" key={i}>
    <b>{t.name}</b>
    <span>{t.side}</span>
    <span>{sol(t.amount)}</span>
    <small>Fee: {sol(t.fee)}</small>
    <small>{new Date(t.time).toLocaleTimeString()}</small>
   </div>
  )}

  {!history&&!a.positions.length&&
   <div className="empty">No open positions</div>}
  {history&&!a.trades.length&&
   <div className="empty">No transaction history</div>}
 </section>
}
