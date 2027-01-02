import type {MarketRow} from './MarketBoard'

export type FuturesMarket={
 mint:string
 symbol:string
 name:string
 pair:string
 kind:'futures'|'meme'
 image?:string
}

/** Min DexScreener pool liquidity (USD) to accept a mark for paper perps. */
export const FUTURES_MIN_PAIR_LIQ_USD=25_000

export const FUTURES_MARKETS:FuturesMarket[]=[
 {
  mint:'So11111111111111111111111111111111111111112',
  symbol:'SOL',
  name:'Solana',
  pair:'SOL-PERP',
  kind:'futures'
 },
 {
  mint:'3NZ9JMVBmGAqocybic2c7LQCJScmgsAZ6vQqTDzcqmJh',
  symbol:'BTC',
  name:'Bitcoin',
  pair:'BTC-PERP',
  kind:'futures'
 },
 {
  mint:'7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs',
  symbol:'ETH',
  name:'Ether',
  pair:'ETH-PERP',
  kind:'futures'
 },
 {
  mint:'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
  symbol:'JUP',
  name:'Jupiter',
  pair:'JUP-PERP',
  kind:'futures'
 },
 {
  mint:'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
  symbol:'BONK',
  name:'Bonk',
  pair:'BONK-PERP',
  kind:'futures'
 },
 {
  mint:'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm',
  symbol:'WIF',
  name:'dogwifhat',
  pair:'WIF-PERP',
  kind:'futures'
 },
 {
  mint:'4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R',
  symbol:'RAY',
  name:'Raydium',
  pair:'RAY-PERP',
  kind:'futures'
 },
 {
  mint:'orcaEKTdK7LKz57vaAYr9QeNsVEPfiu6QeMU1kektZE',
  symbol:'ORCA',
  name:'Orca',
  pair:'ORCA-PERP',
  kind:'futures'
 },
 {
  mint:'HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3',
  symbol:'PYTH',
  name:'Pyth Network',
  pair:'PYTH-PERP',
  kind:'futures'
 },
 {
  mint:'7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr',
  symbol:'POPCAT',
  name:'Popcat',
  pair:'POPCAT-PERP',
  kind:'futures'
 },
 {
  mint:'jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL',
  symbol:'JTO',
  name:'Jito',
  pair:'JTO-PERP',
  kind:'futures'
 },
 {
  mint:'6p6xgHyF7AeE6TZkSmFsko444wqoP15icUSqi2jfGiPN',
  symbol:'TRUMP',
  name:'OFFICIAL TRUMP',
  pair:'TRUMP-PERP',
  kind:'futures'
 }
]

export const FUTURES_MINTS=FUTURES_MARKETS.map(m=>m.mint)

export function futuresRow(market:FuturesMarket):MarketRow{
 return {
  mint:market.mint,
  name:market.name,
  symbol:market.symbol,
  created:0,
  cap:null,
  fdv:null,
  price:null,
  volume:null,
  liquidity:null,
  stage:null,
  pending:false,
  image:market.image
 }
}

export function futuresRows(){
 return FUTURES_MARKETS.map(futuresRow)
}

export function futuresByMint(mint:string){
 return FUTURES_MARKETS.find(m=>m.mint===mint)||null
}

export function pairLabel(row:MarketRow){
 return pairLabelForMint(row.mint,row.symbol)
}

export function pairLabelForMint(mint:string,symbol:string){
 return futuresByMint(mint)?.pair||symbol+'-PERP'
}

/** Map a spot search hit to the canonical futures market when symbols match (e.g. BTC → BTC-PERP). */
export function futuresForSearch(row:MarketRow){
 const direct=futuresByMint(row.mint)
 if(direct){
  const base=futuresRow(direct)
  return {...base,...row,symbol:direct.symbol,name:direct.name,mint:direct.mint}
 }
 const sym=row.symbol?.trim().toLowerCase()
 if(!sym)return row
 const match=FUTURES_MARKETS.find(
  m=>m.symbol.toLowerCase()===sym
 )
 if(!match)return row
 const base=futuresRow(match)
 return {...base,...row,mint:match.mint,symbol:match.symbol,name:match.name}
}
