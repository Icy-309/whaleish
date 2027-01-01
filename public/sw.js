const CACHE='insta-paper-v4'

self.addEventListener('install',event=>{
 event.waitUntil(
  caches.open(CACHE).then(cache=>cache.addAll(['/','/whaleish-logo.jpg','/og-image.jpg','/instapaper.svg','/manifest.webmanifest']))
 )
 self.skipWaiting()
})

self.addEventListener('activate',event=>{
 event.waitUntil(
  caches.keys().then(keys=>Promise.all(
   keys.filter(k=>k!==CACHE).map(k=>caches.delete(k))
  ))
 )
 self.clients.claim()
})

self.addEventListener('fetch',event=>{
 const req=event.request
 if(req.method!=='GET')return
 const url=new URL(req.url)
 if(url.origin!==location.origin)return

 event.respondWith(
  fetch(req).then(res=>{
   const copy=res.clone()
   caches.open(CACHE).then(cache=>cache.put(req,copy)).catch(()=>{})
   return res
  }).catch(()=>caches.match(req).then(hit=>hit||caches.match('/')))
 )
})
