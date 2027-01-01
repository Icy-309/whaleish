import {useEffect,useState} from 'react'
import {Search} from 'lucide-react'
import type {MarketRow} from './MarketBoard'

const isMint=(s:string)=>
 /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s)

function num(v:unknown){
 if(v==null||v==='')return null
 const n=Number(v)
 return Number.isFinite(n)&&n>=0?n:null
}

async function json(
 url:string,
 signal:AbortSignal,
 options:RequestInit={}
){
 const r=await fetch(url,{
  ...options,
  signal:AbortSignal.any([
   signal,
   AbortSignal.timeout(8000)
  ])
 })

 if(!r.ok)throw Error(String(r.status))
 return r.json()
}

async function lookup(
 query:string,
 signal:AbortSignal
):Promise<MarketRow[]>{

 const exact=isMint(query)

 const url=exact?
  'https://api.dexscreener.com/tokens/v1/solana/'+query:
  'https://api.dexscreener.com/latest/dex/search?q='+
   encodeURIComponent(query)

 let data:any=null

 try{
  data=await json(url,signal)
 }catch(e){
  if(!exact)throw e
 }

 const pairs=Array.isArray(data)?
  data:Array.isArray(data?.pairs)?data.pairs:[]

 const found=new Map<string,MarketRow>()

 const ordered=pairs
 .filter((p:any)=>
  p.chainId==='solana'&&
  p.baseToken?.address&&
  p.pairAddress&&
  (!exact||p.baseToken.address===query)
 )
 .sort((a:any,b:any)=>
  (Number(b.liquidity?.usd)||0)-
  (Number(a.liquidity?.usd)||0)
 )

 for(const p of ordered){
  const mint=p.baseToken.address
  if(found.has(mint))continue

  found.set(mint,{
   mint,
   pool:p.pairAddress,
   name:p.baseToken.name||'Unknown token',
   symbol:p.baseToken.symbol||'—',
   image:p.info?.imageUrl,
   created:Number(p.pairCreatedAt)||0,
   cap:num(p.marketCap),
   fdv:num(p.fdv),
   price:num(p.priceUsd),
   volume:num(p.volume?.h24),
   liquidity:num(p.liquidity?.usd),
   stage:null,
   pending:false
  })
 }

 if(found.size||!exact){
  return [...found.values()].slice(0,12)
 }

 // Verify a mint that has not been indexed yet.

 const result=await json(
  'https://api.mainnet-beta.solana.com',
  signal,{
   method:'POST',
   headers:{'Content-Type':'application/json'},
   body:JSON.stringify({
    jsonrpc:'2.0',
    id:1,
    method:'getAccountInfo',
    params:[
     query,
     {
      encoding:'jsonParsed',
      commitment:'confirmed'
     }
    ]
   })
  }
 )

 if(result.error){
  throw Error('RPC unavailable')
 }

 const account=result.result?.value
 const parsed=account?.data?.parsed

 if(parsed?.type!=='mint')return []

 const meta=parsed.info?.extensions
  ?.find((x:any)=>
   x.extension==='tokenMetadata'
  )?.state

 return [{
  mint:query,
  name:meta?.name||'Solana token',
  symbol:meta?.symbol||query.slice(0,6),
  created:0,
  cap:null,
  fdv:null,
  price:null,
  volume:null,
  liquidity:null,
  stage:null,
  pending:true
 }]
}

export default function TokenSearch({
 query,onChange,rows,onOpen
}:{
 query:string
 onChange:(s:string)=>void
 rows:MarketRow[]
 onOpen:(r:MarketRow)=>void
}){
 const q=query.trim()

 const [remote,setRemote]=useState<{
  query:string
  rows:MarketRow[]
  status:string
 }>({
  query:'',
  rows:[],
  status:''
 })

 useEffect(()=>{
  if(q.length<3)return

  const controller=new AbortController()

  const timer=window.setTimeout(async()=>{
   setRemote({
    query:q,
    rows:[],
    status:'Searching Solana...'
   })

   try{
    const rows=await lookup(q,controller.signal)

    if(!controller.signal.aborted){
     setRemote({
      query:q,
      rows,
      status:rows.length?'':'No indexed token found'
     })
    }
   }catch{
    if(!controller.signal.aborted){
     setRemote({
      query:q,
      rows:[],
      status:'Lookup unavailable. Try again.'
     })
    }
   }
  },350)

  return ()=>{
   controller.abort()
   window.clearTimeout(timer)
  }
 },[q])

 const local=rows.filter(r=>
  isMint(q)?r.mint===q:
  (r.symbol+' '+r.name+' '+r.mint)
   .toLowerCase().includes(q.toLowerCase())
 )

 const results=new Map<string,MarketRow>()

 for(const r of local){
  if(!results.has(r.mint)){
   results.set(r.mint,r)
  }
 }

 if(remote.query===q){
  for(const r of remote.rows){
   const old=results.get(r.mint)

   if(!old||!old.pool){
    results.set(r.mint,r)
   }
  }
 }

 const list=[...results.values()].slice(0,12)

 function open(r:MarketRow){
  onOpen(r)
  onChange('')
 }

 return <div className="search global-search">
  <Search size={17}/>

  <input
   placeholder="Search name, ticker or CA..."
   value={query}
   onChange={e=>onChange(e.target.value)}
   onKeyDown={e=>{
    if(e.key==='Escape')onChange('')

    if(e.key==='Enter'&&list[0]){
     open(list[0])
    }
   }}
  />

  {q.length>0&&
   <button className="search-clear"
    onClick={()=>onChange('')}>×</button>
  }

  {q.length>0&&
   <div className="global-results">

    {list.map(r=>
     <button className="global-result"
      key={r.mint}
      onClick={()=>open(r)}>

      <div className="unified-avatar">
       {r.symbol.slice(0,2).toUpperCase()}

       {r.image?.startsWith('https://')&&
        <img src={r.image} alt=""
         referrerPolicy="no-referrer"
         onError={e=>{
          e.currentTarget.hidden=true
         }}/>
       }
      </div>

      <div className="result-info">
       <strong>{r.symbol}</strong>
       <small>{r.name}</small>
       <small>
        {r.mint.slice(0,7)}...
        {r.mint.slice(-6)}
       </small>
      </div>

      <span className="result-network">
       Solana
      </span>

     </button>
    )}

    {!list.length&&
     <div className="search-status">
      {q.length<3?'Enter a name or address':
       remote.query===q?
        remote.status:'Searching Solana...'}
     </div>
    }

   </div>
  }
 </div>
}
