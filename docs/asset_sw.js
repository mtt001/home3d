// 離線也能開: one complete copy of the site per build (docs/build.json, written when Pages publishes).
// - Online, a visit always asks for the live build first: the saved copy is used only when it IS that build.
// - A known page uses its copy. If the edge stays stale, the page uses the network alone.
// - A copy counts only once every file is in and the build did not change meanwhile. Anything going wrong
//   here falls back to the plain network.
const SHELL='home3d-shell-',PINS='home3d-pins',OLD='home3d-models-';
const scope=self.registration.scope;
const THREE_URL='https://unpkg.com/three@0.160.0/';
const at=path=>new URL(path,scope).href;
const HOME=at('./'),BUILD=at('build.json'),DONE=at('__complete__'),PIN_KEY=at('__pins__');
/** The one key a file is kept under: queries (?core=1, ?build=, ?retry=) name the same file of one build. */
function keyOf(href){
  const url=new URL(href);url.search='';url.hash='';
  return url.href===at('index.html')?HOME:url.href;
}
const offline=`<!doctype html><html lang="zh-Hant"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>3D Home・離線</title><style>
body{background:#eff5f3;color:#143943;font:17px/1.6 system-ui;display:grid;place-items:center;min-height:90vh;margin:0}
main{max-width:26rem;margin:24px;background:white;border-radius:24px;padding:28px}
button{font:inherit;color:white;background:#08645d;border:0;border-radius:14px;min-height:48px;padding:8px 24px}
</style><main><strong>3D Home・離線</strong><h1>等待網路連線</h1>
<p>這台裝置還沒有存好離線版本。連線恢復後會自動重試。</p>
<button onclick="location.reload()">重新連線</button></main>
<script>addEventListener('online',()=>location.reload(),{once:true})</script></html>`;
const offlinePage=()=>new Response(offline,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});

// --- which build each open page belongs to (kept in a cache too: the worker is stopped between events)
let pins;
async function readPins(){
  if(!pins)pins=(async()=>{
    try{const hit=await (await caches.open(PINS)).match(PIN_KEY);if(hit)return await hit.json();}catch{}
    return {};
  })();
  return pins;
}
async function savePins(){
  try{await (await caches.open(PINS)).put(PIN_KEY,new Response(JSON.stringify(await readPins())));}catch{}
}
async function pin(id,sha,builtAt,modified){
  if(!id||!sha)return;
  const all=await readPins(),previous=all[id];
  all[id]={sha,at:Date.now(),builtAt:builtAt||(previous?.sha===sha?previous.builtAt:0)||0,modified:modified||(previous?.sha===sha?previous.modified:0)||0};
  await savePins();
}

// --- the live build
const stampOf=response=>Date.parse(response.headers.get('last-modified')||'')||0;
const farApart=(a,b)=>!!(a&&b&&Math.abs(a-b)>20000);
const buildOf=async response=>{
  try{
    const data=await response.json(),sha=String(data.sha||'');
    if(!/^[a-f0-9]{40}$/i.test(sha))return null;
    const stamp=Date.parse(data.built_at||'');
    return {sha,builtAt:Number.isFinite(stamp)?stamp:0,modified:stampOf(response)};
  }catch{return null;}
};
/** null means the build could not be read. */
function ask(){
  return fetch(BUILD+'?sw='+Date.now(),{cache:'no-store'}).then(r=>r.ok?buildOf(r):null,()=>null);
}
const within=(promise,ms)=>new Promise(resolve=>{
  const timer=setTimeout(()=>resolve(null),ms);
  const done=value=>{clearTimeout(timer);resolve(value);};
  promise.then(done,()=>done(null));
});

// --- saved copies
// A stopped worker can leave a cache without its completion marker. Remove it on wake.
const started=(async()=>{
  try{
    for(const name of await caches.keys()){
      if(!name.startsWith(SHELL))continue;
      const cache=await caches.open(name);
      if(!await cache.match(DONE))await caches.delete(name);
    }
  }catch{}
})();
async function complete(sha){
  try{
    if(!sha||!(await caches.keys()).includes(SHELL+sha))return null;
    const cache=await caches.open(SHELL+sha),done=await cache.match(DONE);
    return done?{sha,cache,at:(await done.json()).at}:null;
  }catch{return null;}
}
async function newest(){
  let best=null;
  try{
    for(const name of await caches.keys())if(name.startsWith(SHELL)){
      const copy=await complete(name.slice(SHELL.length));
      if(copy&&(!best||copy.at>best.at))best=copy;
    }
  }catch{}
  return best;
}
async function saved(copy,href){
  try{return await copy?.cache.match(keyOf(href))||null;}catch{return null;}
}
/** Keeps the newest copy and at most one that an open page still uses. */
async function prune(keep){
  const all=await readPins();
  let open=[];
  try{open=(await self.clients.matchAll({type:'all',includeUncontrolled:true})).map(c=>c.id);}catch{}
  for(const id of Object.keys(all))if(!open.includes(id)&&Date.now()-all[id].at>60000)delete all[id];
  await savePins();
  const used=Object.values(all).reverse().filter(p=>p.sha!==keep&&p.sha!=='?').sort((a,b)=>b.at-a.at)[0]?.sha;
  for(const name of await caches.keys())
    if(name.startsWith(OLD)||name.startsWith(SHELL)&&name!==SHELL+keep&&name!==SHELL+used)await caches.delete(name);
}

// --- making a copy: follow the page's own references, so no file list has to be kept by hand
const LITERAL=/(["'`])([^"'`\s<>(){}$*]*[\w-]\.(?:m?js|json|css|webmanifest|png|svg|jpg|webp|bin|glb|mp3))(\?[^"'`\s${}]*)?\1/g;
const IMPORTS=/(?:\bfrom|\bimport)\s*\(?\s*(["'])(three(?:\/addons\/[^"'\s]+)?|\.\.?\/[^"'\s]+)\1/g;
/** The files a page or script names. `from` is its URL. */
function references(text,from,packed){
  const found=new Set();
  const add=spec=>{
    if(spec==='three')return found.add(THREE_URL+'build/three.module.js');
    if(spec.startsWith('three/addons/'))return found.add(THREE_URL+'examples/jsm/'+spec.slice(13));
    if(/^https?:/.test(spec)){if(spec.startsWith(THREE_URL))found.add(spec);return;}
    if(/\.(test\.mjs|md|html)$/.test(spec)||spec.startsWith('references/')||spec.endsWith('build.json'))return;
    let url;
    if(/^\.\.?\//.test(spec))url=new URL(spec,from).href;
    else if(!spec.includes('/')&&/\.(bin|mp3|webp)$/.test(spec))url=at('assets/'+spec);
    else url=at(spec);
    // The page loads the small form of a model (asset_stream.js), not the file named in the code.
    if(url.endsWith('.glb')&&!url.endsWith('.opt.glb')){
      const small=url.slice(0,-4)+'.opt.glb',pack=packed[small.slice(at('assets/').length)];
      url=pack?at('assets/'+pack):small;
    }
    if(url.startsWith(scope)||url.startsWith(THREE_URL))found.add(url);
  };
  // In the library only imports count: its comments name files that do not exist ('textures/texture.png'),
  // and unpkg answers those without CORS, which looks like a broken line and would drop the whole copy.
  if(!from.startsWith(THREE_URL))for(const m of text.matchAll(LITERAL))add(m[2]);
  for(const m of text.matchAll(IMPORTS))add(m[2]);
  return found;
}
async function fill(cache,modified){
  const get=async url=>{
    const response=await fetch(url,{cache:'no-cache'});
    const stamp=Date.parse(response.headers.get('last-modified')||'');
    // Pages caches each file separately. An edge can still serve the previous deployment.
    if(url.startsWith(scope)&&Number.isFinite(modified)&&Number.isFinite(stamp)&&Math.abs(stamp-modified)>20000)
      throw Error('offline copy: stale edge '+url);
    return response;
  };
  const packed={};
  const table=await get(at('packed_models.js'));
  if(table.ok)for(const m of (await table.text()).matchAll(/"([^"]+\.opt\.glb)":\s*"([^"]+\.bin)"/g))packed[m[1]]=m[2];
  const needed=new Set([HOME,at('model.json'),at('floor4_units.json'),THREE_URL+'build/three.module.js']);
  const queue=[...needed],seen=new Set(queue);
  let failed;
  async function one(url){
    const response=await get(url);
    if(response.status===404&&!needed.has(url))return;   // a name in a comment, or built from parts
    const html=response.headers.get('content-type')?.includes('text/html');
    if(response.status!==200||html&&url!==HOME)throw Error('offline copy: '+response.status+' '+url);
    if(url===HOME||/\.m?js$/.test(url)){
      for(const next of references(await response.clone().text(),url,packed)){
        const key=keyOf(next);
        if(!seen.has(key)){seen.add(key);queue.push(key);}
      }
    }
    await cache.put(url,response);
  }
  // Four at a time, so the page being looked at keeps its share of the line.
  let busy=0;
  await new Promise(resolve=>{
    const next=()=>{
      if(!busy&&(failed||!queue.length))return resolve();
      while(!failed&&busy<4&&queue.length){
        busy++;
        one(queue.shift()).catch(error=>{failed??=error;}).finally(()=>{busy--;next();});
      }
    };
    next();
  });
  if(failed)throw failed;
}
async function install(){
  await started;
  let build;
  try{build=await fetch(BUILD+'?sw='+Date.now(),{cache:'no-store'});}catch{return false;}
  const modifiedHeader=build.headers.get('last-modified'),modified=Date.parse(modifiedHeader||'');
  const info=build.ok?await buildOf(build):null,sha=info?.sha;
  if(!sha)return false;
  if(await complete(sha)){await prune(sha);return true;}   // closed pages leave the list
  const name=SHELL+sha;
  for(let attempt=0;attempt<2;attempt++){
    try{
      await caches.delete(name);
      const cache=await caches.open(name);
      await fill(cache,modified);
      // The build changed while we were reading: these files may be of two versions.
      if((await ask())?.sha!==sha)break;
      await cache.put(BUILD,new Response(await (await fetch(BUILD+'?sw='+Date.now(),{cache:'no-store'})).text(),
        {headers:{'Content-Type':'application/json',...(modifiedHeader?{'Last-Modified':modifiedHeader}:{})}}));
      if((await (await cache.match(BUILD)).json()).sha!==sha)break;
      await cache.put(DONE,new Response(JSON.stringify({at:Date.now()})));
      await prune(sha);
      return true;
    }catch(error){
      console.warn(error);
      if(error?.name!=='QuotaExceededError')break;
      // No room for two: drop the older copy and try once more.
      try{for(const other of await caches.keys())if(other.startsWith(SHELL)||other.startsWith(OLD))await caches.delete(other);}catch{}
    }
  }
  try{await caches.delete(name);}catch{}
  return false;
}
let installing;
const keep=()=>installing??=install().catch(()=>false).finally(()=>{installing=undefined;});

// --- answering
const pending=new Map(),uncertain=new Set();
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function unknown(id){
  if(!id)return;
  uncertain.add(id);
  await pin(id,'?');
}
// Retry a stale edge without withholding its answer forever. Only retry after a successful response.
async function retryEdge(request,response,modified){
  // Asking again helps only against an older file; a newer one will not turn old.
  for(let n=0;n<3&&farApart(modified,stampOf(response))&&stampOf(response)<modified;n++){
    await pause(750);
    try{
      const next=await within(fetch(request,{cache:'no-cache'}),250);
      if(next?.ok)response=next;
    }catch{}
  }
  return response;
}
async function page(event){
  const request=event.request;
  const spare=await newest();
  let info;
  const question=ask().then(value=>{info=value;return value;});
  if(spare){
    await within(question,2500);
    if(info){
      const copy=await complete(info.sha),hit=await saved(copy,HOME);
      if(hit){await pin(event.resultingClientId,info.sha,info.builtAt,info.modified);return hit;}
    }
  }
  try{
    const asked=fetch(request,{cache:'no-cache'});
    let response=spare?await within(asked,2500):await asked;
    if(response&&(!spare||response.status<500)){
      if(farApart(info?.modified,stampOf(response))){
        // A saved copy can open immediately. Without one, let the edge catch up.
        if(spare)throw Error('stale edge');
        response=await retryEdge(request,response,info.modified);
      }
      const id=event.resultingClientId;
      if(farApart(info?.modified,stampOf(response))){
        await unknown(id);
      }else if(info){
        await pin(id,info.sha,info.builtAt,info.modified);
      }else{
        await pin(id,'?');
        // The navigation never waits for the build answer. Pin only if its timestamp agrees.
        const settle=question.then(async build=>{
          if(!build||uncertain.has(id)||!build.modified||!stampOf(response)||farApart(build.modified,stampOf(response)))return;
          if((await readPins())[id]?.sha==='?')await pin(id,build.sha,build.builtAt,build.modified);
        }).finally(()=>pending.delete(id));
        pending.set(id,settle);
        event.waitUntil?.(settle);
      }
      return response;
    }
  }catch{}
  if(!spare)return offlinePage();
  const hit=await saved(spare,HOME);
  if(!hit)return offlinePage();
  const build=await buildOf(await spare.cache.match(BUILD));
  await pin(event.resultingClientId,spare.sha,build?.builtAt,build?.modified);
  return hit;
}
async function file(event){
  await started;
  const request=event.request,id=event.clientId;
  let entry,copy;
  try{
    entry=(await readPins())[id];
    if(entry?.sha&&event.resultingClientId)
      await pin(event.resultingClientId,entry.sha,entry.builtAt,entry.modified);
    copy=entry?.sha!=='?'?await complete(entry?.sha):null;
  }catch{}
  if(entry?.sha==='?'&&!pending.has(id))uncertain.add(id);   // pending: its build is about to be known
  const hit=await saved(copy,request.url);
  if(hit)return hit;
  const library=request.url.startsWith(THREE_URL);
  let response;
  try{response=await (library?fetch(request):fetch(request,{cache:'no-cache'}));}
  catch(error){
    const spare=entry?null:await saved(await newest(),request.url);
    if(spare)return spare;
    throw error;
  }
  if(!library&&entry&&entry.sha!=='?'&&farApart(entry.modified,stampOf(response))){
    response=await retryEdge(request,response,entry.modified);
    if(!copy&&farApart(entry.modified,stampOf(response)))await unknown(id);
  }
  // No response is refused merely because another edge reports a different build.
  return response;
}
self.addEventListener('install',()=>self.skipWaiting?.());
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('message',event=>{
  if(event.data?.type!=='home3d-keep')return;
  event.waitUntil((async()=>{
    await started;
    const id=event.source?.id,sha=event.data.sha;
    // A page explicitly marked unknown must never authorize a saved copy.
    if(pending.has(id))await within(pending.get(id),2500);
    const entry=(await readPins())[id];
    if(entry?.sha==='?'||uncertain.has(id)||entry&&entry.sha!==sha)return;
    // The first visit can precede worker registration.
    if(id&&!entry)await pin(id,sha,Date.parse(event.data.built_at||'')||0);
    await keep();
  })());
});
self.addEventListener('fetch',event=>{
  const request=event.request,url=new URL(request.url);
  if(request.method!=='GET'||request.headers.has('range')||request.cache==='reload')return;
  if(request.mode==='navigate'){
    if(keyOf(request.url)===HOME)event.respondWith(page(event));
    return;
  }
  // build.json with a query asks what is live now (the ⟳ button): the network alone may answer.
  if(!(url.href.startsWith(scope)||url.href.startsWith(THREE_URL))||keyOf(url.href)===BUILD&&url.search)return;
  event.respondWith(file(event));
});
