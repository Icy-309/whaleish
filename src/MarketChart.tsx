import {marketTime} from './market'
import {chartBar as marketBar,chartHistory as marketHistory,chartFrames,chartLabel} from './chartFrames'
import {useEffect,useRef,useState} from 'react'
import {
 createChart,
 CandlestickSeries,
 HistogramSeries,
 ColorType,
 type UTCTimestamp
} from 'lightweight-charts'

type Bar = ReturnType<typeof marketBar>

function normalizeBars(bars: Bar[]): Bar[] {
 const byTime = new Map<number, Bar>()
 for (const b of bars) {
  if (!b || typeof b.time !== 'number' || Number.isNaN(b.close)) continue
  const t = Math.floor(b.time)
  byTime.set(t, { ...b, time: t as UTCTimestamp })
 }
 return Array.from(byTime.values()).sort((a, b) => Number(a.time) - Number(b.time))
}

function buildHistoryWithFallback(id: number, frame: number, now: number): Bar[] {
 const direct = normalizeBars(marketHistory(id, frame, now))
 if (direct.length >= 2 || frame === 1) return direct

 // Fallback: aggregate 1-minute simulated bars into `frame` minutes
 const oneMin = normalizeBars(marketHistory(id, 1, now))
 const bucketSec = Math.max(1, Math.round(frame * 60))
 const buckets = new Map<number, Bar>()

 for (const b of oneMin) {
  const bucketTime = Math.floor(Number(b.time) / bucketSec) * bucketSec
  const existing = buckets.get(bucketTime)
  if (!existing) {
   buckets.set(bucketTime, {
    ...b,
    time: bucketTime as UTCTimestamp
   })
  } else {
   existing.high = Math.max(existing.high, b.high)
   existing.low = Math.min(existing.low, b.low)
   existing.close = b.close
   existing.value = (existing.value ?? 0) + (b.value ?? 0)
  }
 }

 return Array.from(buckets.values()).sort((a, b) => Number(a.time) - Number(b.time))
}

export default function MarketChart({id}:{id:number}){
 const host=useRef<HTMLDivElement>(null)
 const [frame,setFrame]=useState(1)

 useEffect(()=>{
  if(!host.current)return

  const chart=createChart(host.current,{
   autoSize:true,
   layout:{
    background:{type:ColorType.Solid,color:'#12151c'},
    textColor:'#9299aa',
    fontFamily:'Nunito, sans-serif'
   },
   grid:{
    vertLines:{color:'#20242e'},
    horzLines:{color:'#20242e'}
   },
   rightPriceScale:{borderColor:'#262b36'},
   timeScale:{
    borderColor:'#262b36',
    timeVisible:true,
    secondsVisible:frame<1
   },
   crosshair:{mode:0}
  })

  const candles=chart.addSeries(CandlestickSeries,{
   upColor:'#16c784',
   downColor:'#f6465d',
   borderVisible:false,
   wickUpColor:'#16c784',
   wickDownColor:'#f6465d',
   priceFormat:{
    type:'price',
    precision:8,
    minMove:0.00000001
   }
  })

  const volume=chart.addSeries(HistogramSeries,{
   priceFormat:{type:'volume'},
   priceScaleId:'volume',lastValueVisible:false,priceLineVisible:false
  })

  chart.priceScale('volume').applyOptions({
   scaleMargins:{top:0.82,bottom:0}
  })

  chart.priceScale('right').applyOptions({
   scaleMargins:{top:0.08,bottom:0.22}
  })

  let lastTick=marketTime()
  const data=buildHistoryWithFallback(id,frame,lastTick)
  if(data.length===0){
   chart.remove()
   return
  }

  const volumeBar=(d:Bar)=>({
   time:d.time,
   value:d.value,
   color:d.close>=d.open?'#16c78466':'#f6465d66'
  })

  candles.setData(data)
  volume.setData(data.map(volumeBar))

  let lastTime:UTCTimestamp=data[data.length-1].time

  chart.timeScale().setVisibleLogicalRange({
   from:Math.max(0,data.length-70),
   to:data.length+3
  })

  function update(){
   const now=marketTime()
   if(now===lastTick)return
   lastTick=now

   const next=marketBar(id,frame,now)
   if(!next||typeof next.time!=='number')return

   if(next.time-lastTime>frame*60){
    const history=buildHistoryWithFallback(id,frame,now)
    if(history.length>0){
     candles.setData(history)
     volume.setData(history.map(volumeBar))
     lastTime=history[history.length-1].time
    }
   }else if(next.time>=lastTime){
    if(next.time>lastTime){
     const previous=marketBar(
      id,frame,(lastTime+frame*60)*1000-1
     )
     if(previous&&previous.time===lastTime){
      candles.update(previous)
      volume.update(volumeBar(previous))
     }
    }

    candles.update(next)
    volume.update(volumeBar(next))
    lastTime=next.time
   }
  }

  const timer=window.setInterval(update,1000)

  document.addEventListener('visibilitychange',update)

  return ()=>{
   window.clearInterval(timer)
   document.removeEventListener('visibilitychange',update)
   chart.remove()
  }

 },[id,frame])

 return <div className="market-chart">
  <div className="chart-toolbar">
   {chartFrames.map(n=>
    <button key={n}
     className={frame===n?'chosen':''}
     onClick={()=>setFrame(n)}>
     {chartLabel(n)}
    </button>
   )}
   <small>Simulated data</small>
  </div>
  <div className="chart-host" ref={host}/>
  <a className="chart-credit"
   href="https://www.tradingview.com/"
   target="_blank" rel="noreferrer">
   Charts by TradingView
  </a>
 </div>
}
