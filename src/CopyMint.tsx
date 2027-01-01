import {useState} from 'react'
import {CopyIcon} from './assets/icons'

export default function CopyMint({mint}:{mint:string}){
 const [copied,setCopied]=useState(false)

 async function copy(){
  try{
   await navigator.clipboard.writeText(mint)
   setCopied(true)
   window.setTimeout(()=>setCopied(false),1200)
  }catch{
   window.prompt('Copy contract address',mint)
  }
 }

 return <span
  className={'copy-mint'+(copied?' copied':'')}
  role="button"
  tabIndex={0}
  aria-label={copied?'Copied':'Copy contract address'}
  title={copied?'Copied':'Copy CA'}
  onClick={e=>{
   e.preventDefault()
   e.stopPropagation()
   void copy()
  }}
  onKeyDown={e=>{
   if(e.key==='Enter'||e.key===' '){
    e.preventDefault()
    e.stopPropagation()
    void copy()
   }
  }}
  onPointerDown={e=>e.stopPropagation()}
 >
  {copied?'✓':<CopyIcon size={12}/>}
 </span>
}
