import {afterFirstPicture} from './later.js';
// Demand loads (avatar) bypass the idle queue. Procedural dogs are available immediately.
const fast=new URLSearchParams(globalThis.location?.search).get('stream')!=='0';
let pending=0,chip;
export function idle(fn){
  if(globalThis.requestIdleCallback)requestIdleCallback(fn,{timeout:1500});
  else setTimeout(fn,80);
}
// Serialize expensive parses, but allow simultaneous transfers and immediate demand loads.
export function decodeQueue(schedule){
  let tail=Promise.resolve();
  return task=>{
    const result=tail.then(()=>new Promise(schedule)).then(task);
    tail=result.catch(()=>{});
    return result;
  };
}
const enqueue=decodeQueue(idle);
let painted;
async function livingFirst(){
  // Calls can originate in buildAll(), well before setAnimationLoop.
  if(!painted)painted=new Promise(resolve=>{
    const deadline=performance.now()+3500;
    const wait=()=>!globalThis.homePlan||document.documentElement.dataset.home3dReady||performance.now()>deadline
      ? requestAnimationFrame(()=>requestAnimationFrame(()=>idle(resolve)))
      : requestAnimationFrame(wait);
    wait();
  });
  await painted;
}
// A data file that fails for a moment (network, 5xx, 429) is asked for twice more; a 404 is final.
export async function retrying(task,wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))){
  for(let n=0;;n++)try{return await task();}catch(error){
    const status=error?.response?.status??error?.status;   // three.js loaders keep the response
    if(n>1||status>=300&&status<500&&status!==429||/Abort|Timeout/.test(error?.name))throw error;
    await wait(n?1800:600);
  }
}
/** `init` is made anew for each try, so a time limit is per try. A body that drops midway retries too. */
export const fetchData=(url,read,init,wait)=>retrying(async()=>{
  const response=await fetch(url,init?.());
  if(!response.ok)throw Object.assign(Error(response.status+' '+url),{status:response.status});
  return read(response);
},wait);
export async function unpack(response){
  if(!response.ok||!response.body)throw Error('Packed transfer unavailable');
  return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
/** Registers the worker and, once the picture is up, has it save this build for opening without a network. */
export function keepOffline({workers=globalThis.navigator?.serviceWorker,drawn=afterFirstPicture,
  build=()=>fetch('build.json',{cache:'no-store'}).then(r=>r.json())}={}){
  if(!workers?.register)return;
  // Read now: after the picture a newer build may be live, and this page is not of that one.
  const opened=Promise.resolve().then(build).catch(()=>null);
  return workers.register(new URL('./asset_sw.js',import.meta.url),{updateViaCache:'none'}).then(async()=>{
    const [registration]=await Promise.all([workers.ready,drawn()]);
    const {sha,built_at}=await opened||{};
    registration.active?.postMessage({type:'home3d-keep',sha,...(built_at?{built_at}:{})});
  }).catch(()=>{});
}
let compile;
export function installStream(renderer,camera,scene){
  if(!fast)return;
  keepOffline();
  compile=root=>idle(()=>{
    if(!root.parent||renderer.xr?.isPresenting)return;
    try{renderer.compileAsync?.(root,camera,scene)?.catch(()=>{});}catch{}
  });
}
export function warm(root){compile?.(root);}
export async function loadCharacter(url,defer=false){
  if(fast&&defer)await livingFirst();
  if(fast&&globalThis.document?.body?.append){
    if(!chip){
      chip=document.createElement('output');chip.setAttribute('data-asset-load','');
      chip.style.cssText='position:fixed;bottom:5rem;right:1rem;background:#173247df;color:white;padding:4px 10px;border-radius:16px;font:12px system-ui;pointer-events:none;z-index:50';
      document.body.append(chip);
    }
    chip.hidden=false;
    chip.textContent='角色載入中 '+(++pending);
  }
  try{
    const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
    if(fast)try{
      const {MeshoptDecoder}=await import('three/addons/libs/meshopt_decoder.module.js');
      const opt=new URL(url);
      opt.pathname=opt.pathname.replace(/\.glb$/,'.opt.glb');
      if(globalThis.homeAssetSHA)opt.searchParams.set('build',globalThis.homeAssetSHA);
      const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
      if(globalThis.DecompressionStream)try{
        const {packed}=await import('./packed_models.js');
        const root=new URL('./assets/',import.meta.url);
        const path=packed[opt.href.split('?')[0].slice(root.href.length)];
        if(path&&opt.href.startsWith(root.href)){
          const file=new URL(path,root);
          file.search=opt.search;
          const bytes=await fetchData(file,unpack,()=>({priority:defer?'low':'auto'}));
          const parse=()=>loader.parseAsync(bytes,root.href);
          return await (defer?enqueue(parse):parse());
        }
      }catch{/* Fall back to the normal Meshopt file on partial deploy or decode failure. */}
      const load=()=>loader.loadAsync(opt.href);
      return await retrying(()=>defer?enqueue(load):load());
    }catch{/* Older browsers and incomplete deploys use the original. */}
    return await retrying(()=>new GLTFLoader().loadAsync(url));
  }finally{
    if(chip){pending--;chip.hidden=pending===0;chip.textContent='角色載入中 '+pending;}
  }
}
