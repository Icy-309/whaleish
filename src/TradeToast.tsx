import {useEffect,useState} from 'react'

type Toast={
 id:number
 kind:'ok'|'err'
 text:string
}

let push:(toast:Omit<Toast,'id'>)=>void=()=>{}

export function showTradeToast(
 kind:'ok'|'err',
 text:string
){
 push({kind,text})
}

export function TradeToastHost(){
 const [toasts,setToasts]=useState<Toast[]>([])

 useEffect(()=>{
  push=toast=>{
   const id=Date.now()+Math.random()
   setToasts(old=>[...old,{...toast,id}])
   window.setTimeout(()=>{
    setToasts(old=>old.filter(item=>item.id!==id))
   },2800)
  }

  return ()=>{
   push=()=>{}
  }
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
