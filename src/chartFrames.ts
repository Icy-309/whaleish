import {
    marketPrice,
    marketTime,
    marketBar
   } from './market'
   
   import type {UTCTimestamp} from 'lightweight-charts'
   
   export const chartFrames=[
    1,5,15,60,240,720,1440
   ]
   
   export function chartLabel(n:number){
    if(n<1)return Math.round(n*60)+'s'
    if(n<60)return n+'m'
    if(n<1440)return n/60+'h'
    return n/1440+'d'
   }
   
   export function chartBar(
    id:number,
    frame:number,
    now=marketTime()
   ){
    if(frame===1)return marketBar(id,frame,now)
   
    const span=frame*60
    const start=Math.floor(now/1000/span)*span
    const finish=Math.floor(now/5000)*5
    const step=Math.max(5,Math.ceil(span/600)*5)
   
    const open=marketPrice(id,(start-5)*1000)
    const close=marketPrice(id,finish*1000)
   
    let high=Math.max(open,close)
    let low=Math.min(open,close)
    let value=0
   
    for(let t=start;t<=finish;t+=step){
     const p=marketPrice(id,t*1000)
     high=Math.max(high,p)
     low=Math.min(low,p)
     value+=10+Math.abs(Math.sin(t))*90
    }
   
    return {
     time:start as UTCTimestamp,
     open,high,low,close,value
    }
   }
   
   export function chartHistory(
    id:number,
    frame:number,
    now=marketTime()
   ){
    const span=frame*60000
    const current=Math.floor(now/span)*span
   
    return Array.from({length:240},(_,i)=>{
     const start=current-(239-i)*span
     const end=i===239?now:start+span-1
   
     return chartBar(id,frame,end)
    })
   }
   