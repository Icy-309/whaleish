import {dexDataChartUrl} from './launchChart'

export default function DexDataChart({
 mint,
 created,
 symbol
}:{
 mint:string
 created:number
 symbol:string
}){
 const src=dexDataChartUrl(mint,created,'price')

 return <form className="launch-chart-only" onSubmit={e=>e.preventDefault()}>
  <iframe
   key={src}
   className="chart-embed"
   src={src}
   title={symbol+' chart'}
   loading="eager"
   referrerPolicy="no-referrer"
  />
 </form>
}