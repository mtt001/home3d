// Demand loads (avatar) bypass the idle queue. Procedural dogs are available immediately.
const fast=new URLSearchParams(globalThis.location?.search).get('stream')!=='0';
let pending=0,chip;
export function idle(fn){
  if(globalThis.requestIdleCallback)requestIdleCallback(fn,{timeout:1500});
  else setTimeout(fn,80);
}
let compile;
export function installStream(renderer,camera,scene){
  if(!fast)return;
  if(navigator.serviceWorker?.register)navigator.serviceWorker.register(new URL('./asset_sw.js',import.meta.url),{updateViaCache:'none'}).catch(()=>{});
  compile=root=>idle(()=>{
    if(!root.parent||renderer.xr?.isPresenting)return;
    try{renderer.compileAsync?.(root,camera,scene)?.catch(()=>{});}catch{}
  });
}
export function warm(root){compile?.(root);}
export async function loadCharacter(url,defer=false){
  if(fast&&defer)await new Promise(resolve=>requestAnimationFrame(()=>idle(resolve)));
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
      return await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(opt.href);
    }catch{/* Older browsers and incomplete deploys use the original. */}
    return await new GLTFLoader().loadAsync(url);
  }finally{
    if(chip){pending--;chip.hidden=pending===0;chip.textContent='角色載入中 '+pending;}
  }
}
