// Home navigations are network-only. The worker itself carries a tiny offline shell.
// Never cache a running app shell across deployments.
const offline=`<!doctype html><html lang="zh-Hant"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>3D Home ／ 離線</title><style>
body{background:#eff5f3;color:#143943;font:17px/1.6 system-ui;display:grid;place-items:center;min-height:90vh;margin:0}
main{max-width:26rem;margin:24px;background:white;border-radius:24px;padding:28px}
button{font:inherit;color:white;background:#08645d;border:0;border-radius:14px;min-height:48px;padding:8px 24px}
</style><main><strong>3D Home　／　離線</strong><h1>等待網路連線</h1>
<p>開啟 3D 場景需要網路。連線恢復後會自動重試。</p>
<button onclick="location.reload()">重新連線</button></main>
<script>addEventListener('online',()=>location.reload(),{once:true})</script></html>`;
const prefix='home3d-models-';
// Deferred scene modules are cached only after use. Prefer the network so a new release wins.
const sceneCache='home3d-deferred-scenes-v1';
const deferredScenes=['new_year_show.js'].map(path=>new URL(path,self.registration.scope).href);
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
  const request=event.request,url=new URL(request.url),sha=url.searchParams.get('build');
  if(request.method==='GET'&&deferredScenes.includes(url.href)){
    event.respondWith((async()=>{
      let cache;
      try{cache=await caches.open(sceneCache);}catch{}
      try{
        const response=await fetch(request);
        if(cache&&response.ok&&!response.headers.get('content-type')?.includes('text/html')){
          try{await cache.put(request,response.clone());}catch{}
        }
        return response;
      }catch(error){
        const saved=await cache?.match(request);
        if(saved)return saved;
        throw error;
      }
    })());
    return;
  }
  if(request.method==='GET'&&request.mode==='navigate'&&
      ['./','index.html'].some(path=>new URL(path,self.registration.scope).href===url.origin+url.pathname)){
    event.respondWith(fetch(request).catch(()=>new Response(offline,{headers:{
      'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'
    }})));
    return;
  }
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
