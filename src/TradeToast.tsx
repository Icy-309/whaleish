import {useEffect,useState} from 'react'

type Toast={
 id:number
 kind:'ok'|'err'
 text:string
}

type ToastInput=Omit<Toast,'id'>
const listeners=new Set<(toast:ToastInput)=>void>()

function publish(toast:ToastInput){
 for(const listen of listeners){
  listen(toast)
 }
}

export function showTradeToast(
 kind:'ok'|'err',
 text:string
){
 publish({kind,text})
}

export function TradeToastHost(){
 const [toasts,setToasts]=useState<Toast[]>([])

 useEffect(()=>{
  function push(toast:ToastInput){
   const id=Date.now()+Math.random()
   setToasts(old=>[...old,{...toast,id}])
   window.setTimeout(()=>{
    setToasts(old=>old.filter(item=>item.id!==id))
   },2800)
  }
  listeners.add(push)
  return ()=>{listeners.delete(push)}
 },[])

 if(!toasts.length)return null

 return <div className="trade-toasts" aria-live="polite">
  {toasts.map(toast=>
   <div
    key={toast.id}
    className={'trade-toast '+toast.kind}
   >
    {toast.text}
   </div>
  )}
 </div>
}
