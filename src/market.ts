import type {UTCTimestamp} from 'lightweight-charts'

const bases=new Map<number,number>()

export function marketTime(){
 return Math.floor(Date.now()/5000)*5000
}

export function marketBase(id:number){
 const cached=bases.get(id)
 if(cached!==undefined)return cached

 let price=0.0001+id*0.000015

 for(let i=0;i<900;i++){
  price*=1+Math.sin(i*1.91+id)*0.025+
   Math.cos(i*0.31)*0.018
 }

 bases.set(id,price)
 return price
}

export function marketPrice(id:number,now=marketTime()){
 const tick=Math.floor(now/5000)

 const movement=
  Math.sin(tick/37+id*1.7)*0.045+
  Math.sin(tick/11+id*2.3)*0.025+
  Math.sin(tick*1.9+id)*0.005

 return marketBase(id)*(1+movement)
}

export function marketBar(
 id:number,
 frame:number,
 now=marketTime()
){
 const span=frame*60
 const start=Math.floor(now/1000/span)*span
 const finish=Math.floor(now/5000)*5

 const open=marketPrice(id,(start-5)*1000)
 let high=open
 let low=open
 let close=open
 let value=0

 for(let t=start;t<=finish;t+=5){
  close=marketPrice(id,t*1000)
  high=Math.max(high,close)
  low=Math.min(low,close)
  value+=5+Math.abs(Math.sin(t/5*1.7+id))*45
 }

 return {
  time:start as UTCTimestamp,
  open,high,low,close,value
 }
}

export function marketHistory(
 id:number,
 frame:number,
 now=marketTime()
){
 const span=frame*60000
 const current=Math.floor(now/span)*span
 const count=Math.ceil(900/frame)

 return Array.from({length:count},(_,i)=>{
  const start=current-(count-1-i)*span
  const end=i===count-1?now:start+span-1
  return marketBar(id,frame,end)
 })
}
