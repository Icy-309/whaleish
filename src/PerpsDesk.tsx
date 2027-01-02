import {useEffect,useMemo,useState} from 'react'
import DexDataChart from './DexDataChart'
import type {MarketRow} from './MarketBoard'
import {
 FUTURES_MARKETS,futuresByMint,futuresRow,pairLabel,pairLabelForMint
} from './futuresMarkets'
import {
 PERP_MAX_LEV,formatPx,formatSol,previewOpen,
 unrealized,type PerpFill,type PerpSide
} from './perpsEngine'
import {showTradeToast} from './TradeToast'
import type {PerpsApi} from './usePerps'
import './Perps.css'

type BookTab='positions'|'history'
type MarketTab='futures'|'memes'

function parseLevel(value:string){
 const n=Number(value)
 return value.trim()&&Number.isFinite(n)&&n>0?n:null
}

function usd(n:number|null|undefined){
 if(n==null||!Number.isFinite(n)||n<=0)return '—'
 if(n>=1000)return '$'+n.toLocaleString('en-US',{maximumFractionDigits:2})
 if(n>=1)return '$'+n.toFixed(4)
 if(n>=0.0001)return '$'+n.toFixed(6)
 return '$'+n.toExponential(3)
}

function displayUsd(
 perps:PerpsApi,
 mint:string,
 rowPrice?:number|null
){
 const markUsd=perps.marks[mint]?.usd
 if(markUsd&&markUsd>0)return markUsd
 const cached=perps.usdOf(mint)
 if(cached>0)return cached
 if(rowPrice&&rowPrice>0)return rowPrice
 return null
}

function ticketSubmitLabel(
 row:MarketRow,
 side:PerpSide,
 perps:PerpsApi,
 live:boolean
){
 if(!displayUsd(perps,row.mint,row.price))return 'No live mark'
 if(!live)return 'Mark updating…'
 return side+' '+pairLabel(row)
}

export function PerpFillReceipt({
 fill,
 marketLabel,
 compact=false,
 onClose
}:{
 fill:PerpFill
 marketLabel:string
 compact?:boolean
 onClose:()=>void
}){
 const notional=fill.qty*fill.price
 const opened=fill.action==='OPEN'||fill.action==='ADD'
 return <section
  className={'perp-fill-receipt'+(compact?' compact':'')}
  role="status"
  aria-live="polite">
  <div className="perp-fill-receipt-head">
   <small>{opened?'Entry':'Exit'}</small>
   <h3 className={fill.side==='LONG'?'green':'negative'}>
    {fill.action} · {fill.side}
   </h3>
   <b>{marketLabel}</b>
  </div>
  <div className="perp-fill-receipt-grid">
   <div><small>{opened?'Fill price':'Exit price'}</small>
    <b>{formatPx(fill.price)}</b></div>
   <div><small>Margin</small>
    <b>{formatSol(fill.margin,4)}</b></div>
   <div><small>Leverage</small>
    <b>{fill.leverage.toFixed(1)}x</b></div>
   <div><small>Notional</small>
    <b>{formatSol(notional,3)}</b></div>
   <div><small>Fee</small>
    <b>{formatSol(fill.fee,4)}</b></div>
   {!opened&&<div><small>Realized P&amp;L</small>
    <b className={fill.pnl>=0?'green':'negative'}>
     {formatSol(fill.pnl,4)}
    </b></div>}
  </div>
  <button type="button" className="blue perp-fill-close" onClick={onClose}>
   Close
  </button>
 </section>
}

export function PerpTicket({
 row,
 perps,
 compact=false,
 initialSide='LONG',
 onFilled
}:{
 row:MarketRow
 perps:PerpsApi
 compact?:boolean
 initialSide?:PerpSide
 onFilled?:()=>void
}){
 const [side,setSide]=useState<PerpSide>(initialSide)
 useEffect(()=>{setSide(initialSide)},[initialSide])
 const [margin,setMargin]=useState('')
 const [leverage,setLeverage]=useState(5)
 const [tp,setTp]=useState('')
 const [sl,setSl]=useState('')
 const [receipt,setReceipt]=useState<PerpFill|null>(null)

 const mark=perps.marks[row.mint]
 const markSol=mark?.sol||0
 const live=perps.ready(row.mint)
 const amount=Number(margin)
 const preview=previewOpen(
  Number.isFinite(amount)?amount:0,
  leverage,
  markSol,
  side
 )
 const pos=perps.ledger.positions.find(p=>p.mint===row.mint)||null
 const maxMargin=Math.max(0,perps.available/(1+leverage*0.0005))

 function submit(){
  const result=perps.open({
   row,
   side,
   margin:amount,
   leverage,
   tp:parseLevel(tp),
   sl:parseLevel(sl)
  })
  if(!result.ok){
   showTradeToast('err',perps.errorText(result.error))
   return
  }
  setMargin('')
  setTp('')
  setSl('')
  setReceipt(result.fill)
 }

 function dismissReceipt(){
  setReceipt(null)
  onFilled?.()
 }

 if(receipt){
  return <PerpFillReceipt
   fill={receipt}
   marketLabel={pairLabel(row)}
   compact={compact}
   onClose={dismissReceipt}/>
 }

 return <section className={'perp-ticket'+(compact?' compact':'')}>
  <div className="perp-ticket-head">
   <div>
    <small>Perps</small>
    <h3>{pairLabel(row)}</h3>
   </div>
   <div className="perp-mark">
    <small>Mark</small>
    <b>{usd(displayUsd(perps,row.mint,row.price))}</b>
    <span>{formatPx(markSol||null)} SOL</span>
   </div>
  </div>

  <div className="perp-sides">
   <button
    className={side==='LONG'?'long-on':''}
    onClick={()=>setSide('LONG')}>
    Long
   </button>
   <button
    className={side==='SHORT'?'short-on':''}
    onClick={()=>setSide('SHORT')}>
    Short
   </button>
  </div>

  <label>
   Margin (SOL)
   <input
    type="number"
    min="0"
    step="any"
    inputMode="decimal"
    value={margin}
    onChange={e=>setMargin(e.target.value)}
    placeholder="0.00"/>
  </label>

  <div className="perp-pcts">
   {[25,50,75,100].map(p=>
    <button
     key={p}
     type="button"
     onClick={()=>setMargin((maxMargin*p/100).toFixed(4))}>
     {p}%
    </button>
   )}
  </div>

  <label className="perp-lev">
   <span>Leverage <b>{leverage}x</b></span>
   <input
    type="range"
    min={1}
    max={PERP_MAX_LEV}
    step={1}
    value={leverage}
    onChange={e=>setLeverage(Number(e.target.value))}/>
   <div className="perp-lev-marks">
    {[1,5,10,20].map(n=>
     <button
      key={n}
      type="button"
      className={leverage===n?'on':''}
      onClick={()=>setLeverage(n)}>
      {n}x
     </button>
    )}
   </div>
  </label>

  <div className="perp-risk">
   <label>
    Take profit
    <input
     type="number"
     min="0"
     step="any"
     inputMode="decimal"
     value={tp}
     onChange={e=>setTp(e.target.value)}
     placeholder="Optional SOL"/>
   </label>
   <label>
    Stop loss
    <input
     type="number"
     min="0"
     step="any"
     inputMode="decimal"
     value={sl}
     onChange={e=>setSl(e.target.value)}
     placeholder="Optional SOL"/>
   </label>
  </div>

  <div className="perp-preview">
   <div><small>Size</small><b>{preview.size.toFixed(3)} SOL</b></div>
   <div><small>Qty</small><b>{preview.qty?preview.qty.toPrecision(5):'—'}</b></div>
   <div><small>Fee</small><b>{preview.fee.toFixed(4)} SOL</b></div>
   <div><small>Liq. price</small><b>{formatPx(preview.liq||null)}</b></div>
  </div>

  <button
   className={side==='LONG'?'perp-long-btn':'perp-short-btn'}
   disabled={!live||!(amount>0)}
   onClick={submit}>
   {ticketSubmitLabel(row,side,perps,live)}
  </button>

  <small className="perp-note">
   {!live&&(!displayUsd(perps,row.mint,row.price)
    ?'DexScreener mark required — ticket disabled until a liquid SOL pair is live.'
    :'Refreshing live mark…')}
   {live&&<>Available {perps.available.toFixed(3)} SOL · Max {PERP_MAX_LEV}x · Fee 0.05%</>}
   {live&&pos?' · Open '+pos.side+' '+pos.leverage.toFixed(1)+'x':''}
  </small>
 </section>
}

export default function PerpsDesk({
 perps,
 memes,
 selected,
 routeMint,
 onSelect,
 query
}:{
 perps:PerpsApi
 memes:MarketRow[]
 selected:MarketRow|null
 routeMint:string
 onSelect:(row:MarketRow)=>void
 query:string
}){
 const [marketTab,setMarketTab]=useState<MarketTab>('futures')
 const [bookTab,setBookTab]=useState<BookTab>('positions')
 const [sheet,setSheet]=useState(false)
 const [sheetSide,setSheetSide]=useState<PerpSide>('LONG')
 const [marketSheet,setMarketSheet]=useState(false)
 const [editMint,setEditMint]=useState<string|null>(null)
 const [editTp,setEditTp]=useState('')
 const [editSl,setEditSl]=useState('')
 const [fillReceipt,setFillReceipt]=useState<PerpFill|null>(null)
 const [closePrompt,setClosePrompt]=useState<{
  mint:string
  fraction:number
 }|null>(null)

 const futures=useMemo(()=>FUTURES_MARKETS.map(m=>{
  const live=memes.find(r=>r.mint===m.mint)
  return live?{...futuresRow(m),...live,symbol:m.symbol,name:m.name}:futuresRow(m)
 }),[memes])

 const memeRows=useMemo(()=>{
  const seen=new Set(futures.map(r=>r.mint))
  const out:MarketRow[]=[]
  for(const row of memes){
   if(seen.has(row.mint))continue
   seen.add(row.mint)
   out.push(row)
   if(out.length>=40)break
  }
  return out
 },[memes,futures])

 const list=(marketTab==='futures'?futures:memeRows).filter(r=>{
  const q=query.trim().toLowerCase()
  if(!q)return true
  return (r.symbol+' '+r.name+' '+r.mint+' '+pairLabel(r))
   .toLowerCase().includes(q)
 })

 const row=selected||(
  routeMint
   ?(futures.find(r=>r.mint===routeMint)
     ||memes.find(r=>r.mint===routeMint)
     ||(futuresByMint(routeMint)
      ?futuresRow(futuresByMint(routeMint)!):null))
   :futures[0]
 )
 const mark=row?perps.marks[row.mint]:undefined

 function openMarket(next:MarketRow){
  onSelect(next)
  setSheet(false)
  setMarketSheet(false)
 }

 function openTrade(side:PerpSide){
  setSheetSide(side)
  setSheet(true)
 }

 function closePos(mint:string,fraction=1){
  const result=perps.close(mint,fraction)
  if(!result.ok){
   showTradeToast('err',perps.errorText(result.error))
   return
  }
  setFillReceipt(result.fill)
  setBookTab('positions')
 }

 function confirmClose(){
  if(!closePrompt)return
  const {mint,fraction}=closePrompt
  setClosePrompt(null)
  closePos(mint,fraction)
 }

 function saveRisk(){
  if(!editMint)return
  const result=perps.setRisk(
   editMint,
   parseLevel(editTp),
   parseLevel(editSl)
  )
  if(!result.ok){
   showTradeToast('err',perps.errorText(result.error))
   return
  }
  showTradeToast('ok','Updated TP / SL')
  setEditMint(null)
 }

 const upnl=perps.ledger.positions.reduce((sum,pos)=>{
  const px=perps.markOf(pos.mint)||pos.entry
  return sum+unrealized(pos,px)
 },0)

 return <div className="perps-desk">
  <header className="perps-banner">
   <div className="perps-banner-copy">
    <h1>Perps</h1>
    <span className="perps-paper-pill">Simulated</span>
   </div>
   <p className="perps-banner-note">
    Simulated isolated margin · marks from live SOL pairs · not real funds
   </p>
  </header>

  <div className="perps-account">
   <div className="perps-account-metric perps-account-equity">
    <small>Perps equity</small>
    <h2>{perps.equity.toFixed(3)} <span>SOL</span></h2>
   </div>
   <div className="perps-account-metric">
    <small>Available</small>
    <b>{perps.available.toFixed(3)} SOL</b>
   </div>
   <div className="perps-account-metric">
    <small>Used margin</small>
    <b>{perps.locked.toFixed(3)} SOL</b>
   </div>
   <div className="perps-account-metric">
    <small>Unrealized</small>
    <b className={upnl>=0?'green':'negative'}>{formatSol(upnl,3)}</b>
   </div>
   <div className="perps-account-metric">
    <small>Session P&amp;L</small>
    <b className={perps.pnl>=0?'green':'negative'}>
     {formatSol(perps.pnl,3)}
    </b>
   </div>
   <div className="perps-account-actions">
    <button
     className="secondary"
     type="button"
     onClick={()=>{
      if(confirm('Reset perps to 100 SOL?'))perps.reset()
     }}>
     Reset perps
    </button>
   </div>
  </div>

  <div className="perps-market-picker panel">
   <div className="perps-picker-head">
    <button
     type="button"
     className="perps-picker-current"
     onClick={()=>setMarketSheet(true)}>
     <span className="perps-avatar">
      {row?.symbol.slice(0,2)}
      {row?.image?.startsWith('https://')&&
       <img src={row.image} alt=""
        onError={e=>{e.currentTarget.hidden=true}}/>}
     </span>
     <span className="perps-picker-label">
      <b>{row?pairLabel(row):'Market'}</b>
      <small>{row?usd(displayUsd(perps,row.mint,row.price)):'Tap to change'}</small>
     </span>
     <span className="perps-picker-chevron" aria-hidden>▾</span>
    </button>
    <div className="perps-switch perps-picker-switch">
     <button
      className={marketTab==='futures'?'on':''}
      onClick={()=>setMarketTab('futures')}>
      Futures
     </button>
     <button
      className={marketTab==='memes'?'on':''}
      onClick={()=>setMarketTab('memes')}>
      Memes
     </button>
    </div>
   </div>
   <div className="perps-picker-scroll" role="listbox" aria-label="Markets">
    {list.map(item=>{
     const active=row?.mint===item.mint
     return <button
      key={item.mint}
      type="button"
      role="option"
      aria-selected={active}
      className={'perps-picker-chip'+(active?' active':'')}
      onClick={()=>openMarket(item)}>
      <b>{item.symbol}</b>
      <small>{usd(displayUsd(perps,item.mint,item.price))}</small>
     </button>
    })}
   </div>
  </div>

  <div className="perps-layout">
   <aside className="panel perps-markets">
    <div className="panel-head perps-markets-head">
     <h3>Markets</h3>
     <small className="perps-live-tag">Live USD marks</small>
     <div className="perps-switch">
      <button
       className={marketTab==='futures'?'on':''}
       onClick={()=>setMarketTab('futures')}>
       Futures
      </button>
      <button
       className={marketTab==='memes'?'on':''}
       onClick={()=>setMarketTab('memes')}>
       Memes
      </button>
     </div>
    </div>
    <div className="perps-market-list">
     {list.map(item=>{
      const active=row?.mint===item.mint
      return <button
       key={item.mint}
       className={'perps-market'+(active?' active':'')}
       onClick={()=>openMarket(item)}>
       <span className="perps-avatar">
        {item.symbol.slice(0,2)}
        {item.image?.startsWith('https://')&&
         <img src={item.image} alt=""
          onError={e=>{e.currentTarget.hidden=true}}/>}
       </span>
       <span>
        <b>{pairLabel(item)}</b>
        <small>{item.name}</small>
       </span>
       <span className="perps-market-px">
        <b>{usd(displayUsd(perps,item.mint,item.price))}</b>
        <small>{futuresByMint(item.mint)?'Futures':'Meme'}</small>
       </span>
      </button>
     })}
     {!list.length&&
      <div className="empty">No markets match that search.</div>}
    </div>
   </aside>

   <section className="panel perps-chart">
    {row?<>
     <div className="perps-chart-head">
      <div>
       <h2>{pairLabel(row)}</h2>
       <small>{row.name} · Isolated margin · Up to {PERP_MAX_LEV}x</small>
      </div>
      <div className="perps-chart-stats">
       <div><small>Mark</small>
        <b>{row?usd(displayUsd(perps,row.mint,row.price)):''}</b></div>
       <div><small>SOL</small><b>{formatPx(mark?.sol||null)}</b></div>
       <div>
        <small>Funding / 8h</small>
        <b>0.01%</b>
       </div>
      </div>
     </div>
     <DexDataChart
      mint={row.mint}
      created={row.created}
      symbol={row.symbol}/>
    </>:<div className="empty">Pick a market to trade.</div>}
   </section>

   <div className="perps-ticket-col">
    {row&&<PerpTicket row={row} perps={perps}/>}
   </div>
  </div>

  <section className="panel perps-book">
   <div className="perps-book-bar">
    <div className="tabs perps-book-tabs">
     <button
      type="button"
      className={bookTab==='positions'?'active':''}
      onClick={()=>setBookTab('positions')}>
      Positions · {perps.ledger.positions.length}
     </button>
     <button
      type="button"
      className={bookTab==='history'?'active':''}
      onClick={()=>setBookTab('history')}>
      Fills · {perps.ledger.fills.length}
     </button>
    </div>
    <small className="perps-paper-pill perps-book-pill">Ledger</small>
   </div>

   {bookTab==='positions'&&<>
    <div className="perps-book-columns perps-book-columns--pos">
     <span>Market</span>
     <span>Size</span>
     <span>Entry</span>
     <span>Mark</span>
     <span>Liq.</span>
     <span>TP / SL</span>
     <span>uPnL</span>
     <span/>
    </div>
    {perps.ledger.positions.map(pos=>{
     const px=perps.markOf(pos.mint)||pos.entry
     const pnl=unrealized(pos,px)
     const live=perps.rowOf(pos.mint)
     return <div className="perp-pos" key={pos.id}>
      <button
       type="button"
       className="perp-pos-id"
       onClick={()=>{
        const next=live||futures.find(r=>r.mint===pos.mint)
        if(next)openMarket(next)
       }}>
       <b>{pairLabelForMint(pos.mint,pos.symbol)}</b>
       <small className={pos.side==='LONG'?'green':'negative'}>
        {pos.side} {pos.leverage.toFixed(1)}x
       </small>
      </button>
      <div className="perp-pos-grid">
       <div><small>Size</small><b>{(pos.qty*px).toFixed(3)} SOL</b></div>
       <div><small>Entry</small><b>{formatPx(pos.entry)}</b></div>
       <div><small>Mark</small><b>{formatPx(px)}</b></div>
       <div><small>Liq.</small><b>{formatPx(perps.liqOf(pos))}</b></div>
       <div className="perp-pos-tpsl">
        <small>TP / SL</small>
        <b>{formatPx(pos.tp)} / {formatPx(pos.sl)}</b>
       </div>
       <div className="perp-pos-upnl">
        <small>uPnL</small>
        <b className={pnl>=0?'green':'negative'}>{formatSol(pnl,4)}</b>
       </div>
      </div>
      <div className="perp-pos-actions">
       <button type="button" className="secondary" onClick={()=>{
        setEditMint(pos.mint)
        setEditTp(pos.tp?String(pos.tp):'')
        setEditSl(pos.sl?String(pos.sl):'')
       }}>TP/SL</button>
       <button type="button" className="secondary"
        onClick={()=>setClosePrompt({mint:pos.mint,fraction:0.5})}>
        50%
       </button>
       <button type="button"
        onClick={()=>setClosePrompt({mint:pos.mint,fraction:1})}>
        Close
       </button>
      </div>
     </div>
    })}
   </>}

   {bookTab==='history'&&<>
    <div className="perps-book-columns perps-book-columns--fill">
     <span>Market</span>
     <span>Action</span>
     <span>Lev.</span>
     <span>Price</span>
     <span>P&amp;L</span>
     <span>Time</span>
    </div>
    {perps.ledger.fills.map(fill=>
     <div className="perp-fill" key={fill.id}>
      <b>{pairLabelForMint(fill.mint,fill.symbol)}</b>
      <span className={fill.side==='LONG'?'green':'negative'}>
       {fill.action} {fill.side}
      </span>
      <span>{fill.leverage.toFixed(1)}x</span>
      <span>{formatPx(fill.price)}</span>
      <b className={fill.pnl>=0?'green':'negative'}>
       {formatSol(fill.pnl,4)}
      </b>
      <small>{new Date(fill.time).toLocaleString()}</small>
     </div>
    )}
   </>}

   {bookTab==='positions'&&!perps.ledger.positions.length&&
    <div className="empty">No open perp positions.</div>}
   {bookTab==='history'&&!perps.ledger.fills.length&&
    <div className="empty">No perp fills yet.</div>}
  </section>

  {row&&!sheet&&!marketSheet&&!editMint&&!closePrompt&&
   !fillReceipt&&<div className="perps-mobile-bar">
   <button className="perp-long-btn" onClick={()=>openTrade('LONG')}>
    Long
   </button>
   <button className="perp-short-btn" onClick={()=>openTrade('SHORT')}>
    Short
   </button>
  </div>}

  {marketSheet&&<div className="perp-sheet perp-market-sheet"
   role="dialog" aria-label="Choose market">
   <button
    className="perp-sheet-backdrop"
    type="button"
    aria-label="Dismiss"
    onClick={()=>setMarketSheet(false)}/>
   <div className="perp-sheet-card">
    <div className="perp-sheet-handle" aria-hidden/>
    <div className="perps-picker-sheet-head">
     <h3>Markets</h3>
     <div className="perps-switch">
      <button
       className={marketTab==='futures'?'on':''}
       onClick={()=>setMarketTab('futures')}>
       Futures
      </button>
      <button
       className={marketTab==='memes'?'on':''}
       onClick={()=>setMarketTab('memes')}>
       Memes
      </button>
     </div>
    </div>
    <div className="perps-market-list perps-sheet-list">
     {list.map(item=>{
      const px=perps.marks[item.mint]
      const active=row?.mint===item.mint
      return <button
       key={item.mint}
       type="button"
       className={'perps-market'+(active?' active':'')}
       onClick={()=>openMarket(item)}>
       <span className="perps-avatar">
        {item.symbol.slice(0,2)}
        {item.image?.startsWith('https://')&&
         <img src={item.image} alt=""
          onError={e=>{e.currentTarget.hidden=true}}/>}
       </span>
       <span>
        <b>{pairLabel(item)}</b>
        <small>{item.name}</small>
       </span>
       <span className="perps-market-px">
        <b>{usd(displayUsd(perps,item.mint,item.price))}</b>
        <small>{futuresByMint(item.mint)?'Futures':'Meme'}</small>
       </span>
      </button>
     })}
     {!list.length&&
      <div className="empty">No markets match that search.</div>}
    </div>
   </div>
  </div>}

  {closePrompt&&(()=>{
   const pos=perps.ledger.positions
    .find(p=>p.mint===closePrompt.mint)
   if(!pos)return null
   const px=perps.markOf(pos.mint)||pos.entry
   const pnl=unrealized(pos,px)
   const partial=closePrompt.fraction<1
   return <div className="overlay perp-fill-overlay"
    onClick={()=>setClosePrompt(null)}>
    <div className="modal perp-close-confirm"
     onClick={e=>e.stopPropagation()}
     role="dialog" aria-label="Confirm close">
     <small>Perps</small>
     <h3>Close {partial?'50%':'this'} position?</h3>
     <p className="perp-close-copy">
      {pairLabelForMint(pos.mint,pos.symbol)} · {pos.side}{' '}
      {pos.leverage.toFixed(1)}x
      {partial
       ?' — closes half at the current mark.'
       :' — closes the full position at the current mark.'}
     </p>
     <div className="perp-close-stats">
      <section>
       <small>Mark</small>
       <b>{formatPx(px)}</b>
      </section>
      <section>
       <small>uPnL (full position)</small>
       <b className={pnl>=0?'green':'negative'}>
        {formatSol(pnl,4)}
       </b>
      </section>
     </div>
     <div className="perp-edit-actions">
      <button type="button" className="secondary"
       onClick={()=>setClosePrompt(null)}>
       Cancel
      </button>
      <button type="button" className="blue"
       onClick={confirmClose}>
       {partial?'Close 50%':'Close position'}
      </button>
     </div>
    </div>
   </div>
  })()}

  {fillReceipt&&!sheet&&<div className="overlay perp-fill-overlay"
   onClick={()=>setFillReceipt(null)}>
   <div className="modal perp-fill-modal" onClick={e=>e.stopPropagation()}
    role="dialog" aria-label="Fill confirmation">
    <PerpFillReceipt
     fill={fillReceipt}
     marketLabel={pairLabelForMint(fillReceipt.mint,fillReceipt.symbol)}
     onClose={()=>setFillReceipt(null)}/>
   </div>
  </div>}

  {sheet&&row&&<div className="perp-sheet" role="dialog" aria-label="Place perp order">
   <button
    className="perp-sheet-backdrop"
    type="button"
    aria-label="Dismiss"
    onClick={()=>setSheet(false)}/>
   <div className="perp-sheet-card">
    <div className="perp-sheet-handle" aria-hidden/>
    <button
     type="button"
     className="perp-sheet-close"
     onClick={()=>setSheet(false)}>
     Dismiss
    </button>
    <PerpTicket
     key={row.mint+'-'+sheetSide}
     row={row}
     perps={perps}
     compact
     initialSide={sheetSide}
     onFilled={()=>setSheet(false)}/>
   </div>
  </div>}

  {editMint&&<div className="overlay" onClick={()=>setEditMint(null)}>
   <div className="modal perp-edit" onClick={e=>e.stopPropagation()}>
    <h3>Edit TP / SL</h3>
    <label>
     Take profit (SOL)
     <input value={editTp} onChange={e=>setEditTp(e.target.value)}/>
    </label>
    <label>
     Stop loss (SOL)
     <input value={editSl} onChange={e=>setEditSl(e.target.value)}/>
    </label>
    <div className="perp-edit-actions">
     <button className="secondary" onClick={()=>setEditMint(null)}>Cancel</button>
     <button className="blue" onClick={saveRisk}>Save</button>
    </div>
   </div>
  </div>}
 </div>
}
