export const PERP_FEE=0.0005
export const PERP_MMR=0.005
export const PERP_MAX_LEV=20
export const PERP_START=100
export const PERP_MAX_POSITIONS=8
export const FUNDING_8H=0.0001
export const FUNDING_MS=8*60*60*1000

export type PerpSide='LONG'|'SHORT'

export type PerpPosition={
 id:string
 mint:string
 symbol:string
 name:string
 image?:string
 side:PerpSide
 leverage:number
 margin:number
 qty:number
 entry:number
 tp:number|null
 sl:number|null
 opened:number
 funding:number
}

export type PerpFill={
 id:string
 mint:string
 symbol:string
 side:PerpSide
 action:'OPEN'|'ADD'|'CLOSE'|'LIQUIDATE'|'TP'|'SL'
 qty:number
 price:number
 margin:number
 pnl:number
 fee:number
 leverage:number
 time:number
}

export type PerpLedger={
 cash:number
 positions:PerpPosition[]
 fills:PerpFill[]
 lastFunding:number
}

export type PerpError=
 |'no-quote'
 |'stale-quote'
 |'invalid-amount'
 |'invalid-leverage'
 |'insufficient-margin'
 |'max-positions'
 |'opposite-side'
 |'no-position'
 |'invalid-tpsl'

export const PERP_ERROR:Record<PerpError,string>={
 'no-quote':'Waiting for a live mark price',
 'stale-quote':'Mark price is stale. Wait for a fresh quote',
 'invalid-amount':'Enter a valid margin amount',
 'invalid-leverage':'Leverage must be between 1x and 20x',
 'insufficient-margin':'Not enough perps margin',
 'max-positions':'Close a position before opening another',
 'opposite-side':'Close the opposite side first',
 'no-position':'No open position on this market',
 'invalid-tpsl':'Take profit and stop loss must sit on the correct side of mark'
}

export function emptyLedger():PerpLedger{
 return {
  cash:PERP_START,
  positions:[],
  fills:[],
  lastFunding:Date.now()
 }
}

const MINT_RE=/^[1-9A-HJ-NP-Za-km-z]{32,44}$/

function sanitizePosition(raw:unknown):PerpPosition|null{
 if(!raw||typeof raw!=='object')return null
 const p=raw as Record<string,unknown>
 const mint=typeof p.mint==='string'?p.mint:''
 const side=p.side==='SHORT'?'SHORT':'LONG'
 const leverage=Number(p.leverage)
 const margin=Number(p.margin)
 const qty=Number(p.qty)
 const entry=Number(p.entry)
 if(!MINT_RE.test(mint))return null
 if(!(qty>0)||!(margin>0)||!(entry>0))return null
 if(!Number.isFinite(leverage)||leverage<1||leverage>PERP_MAX_LEV)return null
 let tp=p.tp==null?null:Number(p.tp)
 let sl=p.sl==null?null:Number(p.sl)
 if(tp!=null&&(!Number.isFinite(tp)||tp<=0))tp=null
 if(sl!=null&&(!Number.isFinite(sl)||sl<=0))sl=null
 if(!validTpSl(side,entry,tp,sl)){tp=null;sl=null}
 return {
  id:typeof p.id==='string'&&p.id?p.id:'',
  mint,
  symbol:typeof p.symbol==='string'?p.symbol:mint.slice(0,6),
  name:typeof p.name==='string'?p.name:'',
  image:typeof p.image==='string'?p.image:undefined,
  side,
  leverage,
  margin,
  qty,
  entry,
  tp,
  sl,
  opened:Number(p.opened)||Date.now(),
  funding:Number.isFinite(Number(p.funding))?Number(p.funding):0
 }
}

function sanitizeFill(raw:unknown):PerpFill|null{
 if(!raw||typeof raw!=='object')return null
 const f=raw as Record<string,unknown>
 const action=f.action
 if(
  action!=='OPEN'&&action!=='ADD'&&action!=='CLOSE'&&
  action!=='LIQUIDATE'&&action!=='TP'&&action!=='SL'
 )return null
 const qty=Number(f.qty)
 const price=Number(f.price)
 if(!(price>0))return null
 if(action!=='ADD'&&!(qty>0))return null
 return {
  id:typeof f.id==='string'?f.id:uidFill(),
  mint:typeof f.mint==='string'?f.mint:'',
  symbol:typeof f.symbol==='string'?f.symbol:'',
  side:f.side==='SHORT'?'SHORT':'LONG',
  action,
  qty:qty>0?qty:0,
  price,
  margin:Number(f.margin)||0,
  pnl:Number(f.pnl)||0,
  fee:Number(f.fee)||0,
  leverage:Number(f.leverage)||1,
  time:Number(f.time)||Date.now()
 }
}

function uidFill(){
 return Date.now().toString(36)+Math.random().toString(36).slice(2,8)
}

export function parseLedger(raw:unknown):PerpLedger|null{
 if(!raw||typeof raw!=='object')return null
 const o=raw as Record<string,unknown>
 const cash=Number(o.cash)
 if(!Number.isFinite(cash)||cash<0)return null
 if(!Array.isArray(o.positions)||!Array.isArray(o.fills))return null
 const positions=o.positions
  .map(sanitizePosition)
  .filter((p):p is PerpPosition=>p!=null)
  .map(p=>(p.id?p:{...p,id:uidFill()}))
 const byMint=new Map<string,PerpPosition>()
 for(const pos of positions){
  const prev=byMint.get(pos.mint)
  if(!prev)byMint.set(pos.mint,pos)
 }
 const fills=o.fills
  .map(sanitizeFill)
  .filter((f):f is PerpFill=>f!=null)
  .slice(0,200)
 return {
  cash,
  positions:[...byMint.values()],
  fills,
  lastFunding:Number(o.lastFunding)||Date.now()
 }
}

export function notional(qty:number,price:number){
 return qty*price
}

export function unrealized(pos:PerpPosition,mark:number){
 if(!(mark>0)||!(pos.qty>0))return 0
 return pos.side==='LONG'
  ?pos.qty*(mark-pos.entry)
  :pos.qty*(pos.entry-mark)
}

export function equity(pos:PerpPosition,mark:number){
 return pos.margin+unrealized(pos,mark)-pos.funding
}

export function liqPrice(pos:PerpPosition){
 if(!(pos.qty>0))return 0
 const locked=Math.max(0,pos.margin-pos.funding)
 if(pos.side==='LONG'){
  return Math.max(0,(pos.entry-locked/pos.qty)/(1-PERP_MMR))
 }
 return (pos.entry+locked/pos.qty)/(1+PERP_MMR)
}

export function shouldLiquidate(pos:PerpPosition,mark:number){
 if(!(mark>0))return false
 return equity(pos,mark)<=PERP_MMR*notional(pos.qty,mark)
}

export function hitTp(pos:PerpPosition,mark:number){
 if(pos.tp==null||!(mark>0))return false
 return pos.side==='LONG'?mark>=pos.tp:mark<=pos.tp
}

export function hitSl(pos:PerpPosition,mark:number){
 if(pos.sl==null||!(mark>0))return false
 return pos.side==='LONG'?mark<=pos.sl:mark>=pos.sl
}

export function rejectsOppositeSide(
 ledger:PerpLedger,
 mint:string,
 side:PerpSide
){
 const existing=ledger.positions.find(p=>p.mint===mint)
 return !!(existing&&existing.side!==side)
}

export function closePositionAtMark(
 current:PerpLedger,
 pos:PerpPosition,
 mark:number,
 fraction:number,
 action:PerpFill['action'],
 id=uidFill
):{ledger:PerpLedger;fill:PerpFill|null}{
 const live=current.positions.find(p=>p.id===pos.id)
 if(!live||!(mark>0)||!(fraction>0))return {ledger:current,fill:null}

 const qty=live.qty*fraction
 const margin=live.margin*fraction
 const funding=live.funding*fraction
 const pnl=unrealized({...live,qty},mark)
 const fee=action==='LIQUIDATE'?0:qty*mark*PERP_FEE
 const returned=action==='LIQUIDATE'
  ?0
  :Math.max(0,margin+pnl-funding-fee)

 const fill:PerpFill={
  id:id(),
  mint:live.mint,
  symbol:live.symbol,
  side:live.side,
  action,
  qty,
  price:mark,
  margin,
  pnl:action==='LIQUIDATE'?-margin:pnl-funding-fee,
  fee,
  leverage:live.leverage,
  time:Date.now()
 }

 const left=1-fraction
 const positions=left<=0.0000001
  ?current.positions.filter(p=>p.id!==pos.id)
  :current.positions.map(p=>p.id===pos.id?{
   ...p,
   qty:p.qty*left,
   margin:p.margin*left,
   funding:p.funding*left
  }:p)

 return {
  ledger:{
   ...current,
   cash:current.cash+returned,
   positions,
   fills:[fill,...current.fills].slice(0,200)
  },
  fill
 }
}

/** Liquidation / TP / SL sweep (same rules as usePerps 1s interval). */
export function applyAutoCloses(
 ledger:PerpLedger,
 solMarks:Record<string,number>,
 id=uidFill
):PerpLedger{
 let next=ledger
 for(const pos of [...next.positions]){
  const live=next.positions.find(p=>p.id===pos.id)
  if(!live)continue
  const mark=solMarks[live.mint]
  if(!(mark>0))continue
  if(shouldLiquidate(live,mark)){
   const out=closePositionAtMark(next,live,mark,1,'LIQUIDATE',id)
   if(out.fill)next=out.ledger
   continue
  }
  if(hitTp(live,mark)){
   const out=closePositionAtMark(next,live,mark,1,'TP',id)
   if(out.fill)next=out.ledger
   continue
  }
  if(hitSl(live,mark)){
   const out=closePositionAtMark(next,live,mark,1,'SL',id)
   if(out.fill)next=out.ledger
  }
 }
 return next
}

export const MARK_STALE_MS=20000
export const SOL_STALE_MS=120000

export function isQuoteReady(input:{
 markSol:number
 solUsd:number
 solAt:number
 quoteAt:number
 now:number
}){
 const {markSol,solUsd,solAt,quoteAt,now}=input
 return !!(
  markSol>0&&solUsd>0&&
  solAt>0&&
  now-solAt<=SOL_STALE_MS&&
  quoteAt>0&&
  now-quoteAt<=MARK_STALE_MS
 )
}

export function validTpSl(
 side:PerpSide,
 mark:number,
 tp:number|null,
 sl:number|null
){
 if(tp!=null){
  if(!(tp>0))return false
  if(side==='LONG'&&tp<=mark)return false
  if(side==='SHORT'&&tp>=mark)return false
 }
 if(sl!=null){
  if(!(sl>0))return false
  if(side==='LONG'&&sl>=mark)return false
  if(side==='SHORT'&&sl<=mark)return false
 }
 return true
}

export function previewOpen(
 margin:number,
 leverage:number,
 mark:number,
 side:PerpSide
){
 const size=margin*leverage
 const fee=size*PERP_FEE
 const qty=mark>0?size/mark:0
 const locked=margin
 const sample:PerpPosition={
  id:'preview',
  mint:'',
  symbol:'',
  name:'',
  side,
  leverage,
  margin:locked,
  qty,
  entry:mark,
  tp:null,
  sl:null,
  opened:0,
  funding:0
 }
 return {
  size,
  fee,
  qty,
  cost:margin+fee,
  liq:liqPrice(sample)
 }
}

export function accountEquity(
 ledger:PerpLedger,
 marks:Record<string,number>
){
 return ledger.cash+ledger.positions.reduce((sum,pos)=>{
  const mark=marks[pos.mint]||pos.entry
  return sum+equity(pos,mark)
 },0)
}

export function usedMargin(ledger:PerpLedger){
 return ledger.positions.reduce((sum,pos)=>sum+pos.margin,0)
}

export function formatSol(n:number|null,digits=4){
 if(n===null||!Number.isFinite(n))return '—'
 const sign=n>0?'+':''
 return sign+n.toFixed(digits)+' SOL'
}

export function formatPx(n:number|null){
 if(n===null||!Number.isFinite(n)||n<=0)return '—'
 if(n>=1)return n.toFixed(4)
 if(n>=0.0001)return n.toFixed(6)
 return n.toExponential(3)
}
