import {useEffect,useState} from 'react'

type Pool={
 id:string
 attributes:{
  name:string
  pool_created_at?:string
  base_token_price_usd:string|null
  market_cap_usd:string|null
  fdv_usd?:string|null
  reserve_in_usd:string|null
  volume_usd?:{h24:string}
 }
 relationships?:{
  base_token?:{data:{id:string}}
 }
}

type Token={
 id:string
 attributes:{
  name:string
  symbol:string
  image_url?:string
 }
}

const API='https://api.geckoterminal.com/api/v2'

function usd(value?:string|null){
 if(value==null)return '—'
 const n=Number(value)
 if(!Number.isFinite(n))return '—'
 return '$'+n.toLocaleString('en-US',{
  maximumSignificantDigits:5
 })
}

export default function LiveMarket({query}:{
 query:string
}){
 const [pools,setPools]=useState<Pool[]>([])
 const [tokens,setTokens]=useState<Token[]>([])
 const [status,setStatus]=useState('Loading')
 const [updated,setUpdated]=useState(0)

 useEffect(()=>{
  let active=true
  let timer:number
  const controller=new AbortController()

  async function load(){
   try{
    const response=await fetch(
     API+'/networks/solana/new_pools?include=base_token',
     {signal:controller.signal}
    )

    if(!response.ok){
     throw new Error('HTTP '+response.status)
    }

    const result=await response.json()

    if(active){
     setPools(()=>{
      const incoming:Pool[]=Array.isArray(result.data)
       ?result.data:[]
      return Array.from(
       new Map(incoming.map(p=>[p.id,p])).values()
      ).sort((a,b)=>
       (Date.parse(b.attributes.pool_created_at||'')||0)-
       (Date.parse(a.attributes.pool_created_at||'')||0)
      )
     })
     setTokens(Array.isArray(result.included)
      ?result.included:[])
     setUpdated(Date.now())
     setStatus('Connected')
    }
   }catch{
    if(active)setStatus('Reconnecting')
   }

   if(active){
    timer=window.setTimeout(load,60000)
   }
  }

  load()

  return ()=>{
   active=false
   controller.abort()
   window.clearTimeout(timer)
  }
 },[])


 function compactUsd(v?:string|null){
  if(v==null||!Number.isFinite(Number(v)))return '—'
  return '$'+Intl.NumberFormat('en-US',{
   notation:'compact',
   maximumFractionDigits:2
  }).format(Number(v))
 }

 function age(date?:string){
  if(!date)return '—'
  const n=Math.max(0,Math.floor((Date.now()-Date.parse(date))/1000))
  if(!Number.isFinite(n))return '—'
  if(n<60)return n+'s'
  if(n<3600)return Math.floor(n/60)+'m'
  if(n<86400)return Math.floor(n/3600)+'h'
  return Math.floor(n/86400)+'d'
 }

 return <section className="panel ip-market">
  <div className="ip-market-head">
   <h3>New Solana pools</h3>
   <span className={status==='Connected'?'ip-connected':'muted'}>
    ● {status}
   </span>
  </div>

  <div className="ip-feed-note">
   Market data · Read-only
   {updated>0&&' · '+new Date(updated).toLocaleTimeString()}
  </div>

  {pools.map(pool=>{
   const a=pool.attributes
   const t=tokens.find(x=>
    x.id===pool.relationships?.base_token?.data.id
   )
   const symbol=t?.attributes.symbol||a.name
   const name=t?.attributes.name||a.name

   if(!(symbol+' '+name).toLowerCase()
    .includes(query.toLowerCase()))return null

   return <article className="ip-token" key={pool.id}>

    <div className="ip-token-image">
     <span>{symbol.slice(0,2).toUpperCase()}</span>

     {t?.attributes.image_url?.startsWith('https://')&&
      <img src={t.attributes.image_url}
       alt="" loading="lazy"
       onError={e=>{e.currentTarget.hidden=true}}/>
     }
    </div>

    <div className="ip-token-info">
     <div className="ip-token-name">
      <strong>{symbol}</strong>
      <span>{name}</span>
     </div>

     <div className="ip-token-age">
      {age(a.pool_created_at)}
     </div>

     <small>{usd(a.base_token_price_usd)}</small>
    </div>

    <div className="ip-token-stats">
     <div>
      <small>{a.market_cap_usd!=null?'MC':'FDV'}</small>
      <strong>{compactUsd(a.market_cap_usd??a.fdv_usd)}</strong>
     </div>

     <div>
      <small>V 24h</small>
      <b>{compactUsd(a.volume_usd?.h24)}</b>
     </div>
    </div>

   </article>
  })}
 </section>

}
