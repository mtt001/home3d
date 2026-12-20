// Only immutable build-qualified models. Never intercept HTML, modules or build.json.
const prefix='home3d-models-';
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
  const request=event.request,url=new URL(request.url),sha=url.searchParams.get('build');
  if(request.method!=='GET'||request.headers.has('range')||!/^([a-f0-9]{40})$/i.test(sha)||
     !url.href.startsWith(new URL('assets/',self.registration.scope).href)||!(url.pathname.endsWith('.opt.glb')||/\/packed\/[0-9a-f]{16}\.bin$/.test(url.pathname)))return;
  event.respondWith((async()=>{
    let cache;
    try{
      cache=await caches.open(prefix+sha);
      const hit=await cache.match(request);
      if(hit)return hit;
    }catch{}
    const response=await fetch(request);
    if(cache&&response.status===200&&!response.headers.get('content-type')?.includes('text/html')){
      try{
        await cache.put(request,response.clone());
        for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==prefix+sha)await caches.delete(key);
      }catch{/* quota or private browsing */}
    }
    return response;
  })());
});
