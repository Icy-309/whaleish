import {describe,expect,it} from 'vitest'
import {
 applyAutoCloses,
 closePositionAtMark,
 emptyLedger,
 isQuoteReady,
 MARK_STALE_MS,
 rejectsOppositeSide,
 SOL_STALE_MS,
 validTpSl,
 type PerpLedger,
 type PerpPosition
} from './perpsEngine'

const MINT='So11111111111111111111111111111111111111112'

function samplePos(over:Partial<PerpPosition>= {}):PerpPosition{
 return {
  id:'p1',
  mint:MINT,
  symbol:'SOL',
  name:'Solana',
  side:'LONG',
  leverage:5,
  margin:1,
  qty:5,
  entry:100,
  tp:null,
  sl:null,
  opened:Date.now(),
  funding:0,
  ...over
 }
}

function ledgerWith(pos:PerpPosition):PerpLedger{
 return {...emptyLedger(),positions:[pos]}
}

describe('validTpSl',()=>{
 it('accepts long TP above mark and SL below',()=>{
  expect(validTpSl('LONG',100,110,90)).toBe(true)
 })
 it('rejects long TP at or below mark',()=>{
  expect(validTpSl('LONG',100,100,90)).toBe(false)
  expect(validTpSl('LONG',100,95,90)).toBe(false)
 })
 it('rejects long SL at or above mark',()=>{
  expect(validTpSl('LONG',100,110,100)).toBe(false)
  expect(validTpSl('LONG',100,110,105)).toBe(false)
 })
 it('accepts short TP below mark and SL above',()=>{
  expect(validTpSl('SHORT',100,90,110)).toBe(true)
 })
 it('rejects short TP at or above mark',()=>{
  expect(validTpSl('SHORT',100,100,110)).toBe(false)
  expect(validTpSl('SHORT',100,105,110)).toBe(false)
 })
 it('rejects short SL at or below mark',()=>{
  expect(validTpSl('SHORT',100,90,100)).toBe(false)
  expect(validTpSl('SHORT',100,90,95)).toBe(false)
 })
})

describe('isQuoteReady',()=>{
 const now=1_000_000
 const freshSol=now-1000
 const freshQuote=now-1000

 it('passes with fresh sol and mark timestamps',()=>{
  expect(isQuoteReady({
   markSol:1.5,
   solUsd:200,
   solAt:freshSol,
   quoteAt:freshQuote,
   now
  })).toBe(true)
 })
 it('fails when mark quote older than MARK_STALE_MS',()=>{
  expect(isQuoteReady({
   markSol:1.5,
   solUsd:200,
   solAt:freshSol,
   quoteAt:now-MARK_STALE_MS-1,
   now
  })).toBe(false)
 })
 it('fails when SOL usd older than SOL_STALE_MS',()=>{
  expect(isQuoteReady({
   markSol:1.5,
   solUsd:200,
   solAt:now-SOL_STALE_MS-1,
   quoteAt:freshQuote,
   now
  })).toBe(false)
 })
 it('fails on zero mark or missing timestamps',()=>{
  expect(isQuoteReady({
   markSol:0,
   solUsd:200,
   solAt:freshSol,
   quoteAt:freshQuote,
   now
  })).toBe(false)
  expect(isQuoteReady({
   markSol:1,
   solUsd:200,
   solAt:0,
   quoteAt:freshQuote,
   now
  })).toBe(false)
 })
})

describe('rejectsOppositeSide',()=>{
 it('blocks opening short when long exists on mint',()=>{
  const ledger=ledgerWith(samplePos({side:'LONG'}))
  expect(rejectsOppositeSide(ledger,MINT,'SHORT')).toBe(true)
  expect(rejectsOppositeSide(ledger,MINT,'LONG')).toBe(false)
 })
 it('blocks opening long when short exists',()=>{
  const ledger=ledgerWith(samplePos({side:'SHORT'}))
  expect(rejectsOppositeSide(ledger,MINT,'LONG')).toBe(true)
 })
})

describe('applyAutoCloses',()=>{
 const id=()=>'fill-test'

 it('closes with TP fill and removes position',()=>{
  const pos=samplePos({tp:105})
  const ledger=ledgerWith(pos)
  const next=applyAutoCloses(ledger,{[MINT]:106},id)
  expect(next.positions).toHaveLength(0)
  expect(next.fills[0]?.action).toBe('TP')
  expect(next.fills[0]?.price).toBe(106)
 })
 it('closes with SL fill',()=>{
  const pos=samplePos({margin:20,sl:98})
  const next=applyAutoCloses(
   ledgerWith(pos),
   {[MINT]:97},
   id
  )
  expect(next.fills[0]?.action).toBe('SL')
 })
 it('liquidates before TP when underwater',()=>{
  const pos=samplePos({
   side:'LONG',
   entry:100,
   margin:0.05,
   qty:20,
   leverage:20
  })
  const mark=80
  const next=applyAutoCloses(ledgerWith(pos),{[MINT]:mark},id)
  expect(next.fills[0]?.action).toBe('LIQUIDATE')
  expect(next.positions).toHaveLength(0)
 })
 it('skips when no mark',()=>{
  const ledger=ledgerWith(samplePos({tp:101}))
  const next=applyAutoCloses(ledger,{},id)
  expect(next).toBe(ledger)
  expect(next.fills).toHaveLength(0)
 })
})

describe('closePositionAtMark',()=>{
 it('records LIQUIDATE pnl as -margin',()=>{
  const pos=samplePos({margin:2})
  const {fill}=closePositionAtMark(
   ledgerWith(pos),
   pos,
   90,
   1,
   'LIQUIDATE',
   ()=>'x'
  )
  expect(fill?.action).toBe('LIQUIDATE')
  expect(fill?.pnl).toBe(-2)
  expect(fill?.fee).toBe(0)
 })
})