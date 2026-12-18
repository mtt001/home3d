// Street / night / walk perf re-check (HOME3D-PERF-RECHECK). In the page (?device=ipad13&stats=1, serve the repo root):
//   const m=await import('/tools/perf_recheck.mjs');await m.runRecheck();   // result on globalThis.__recheck
import {instrument,sample,worldSettled,drawBreakdown} from './perf_acceptance.mjs';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const until=async(f,t=60000)=>{const t0=performance.now();while(performance.now()-t0<t){try{if(await f())return true;}catch{}await sleep(250);}return false;};
export const SCENES=[
  {id:'bird-4f',walk:false},
  {id:'frontage-day',at:.04,mode:'first',period:'morning',weather:'sunny'},
  {id:'frontage-night',at:.04,mode:'first',period:'night',weather:'sunny'},
  {id:'frontage-rain',at:.04,mode:'first',period:'morning',weather:'rain'},
  {id:'lane326-uphill',at:.09,mode:'first',period:'morning',weather:'sunny'},
  {id:'route1-10',at:.10,mode:'follow',period:'morning',weather:'sunny'},
  {id:'route1-50',at:.50,mode:'follow',period:'morning',weather:'sunny'},
  {id:'route1-90',at:.90,mode:'follow',period:'morning',weather:'sunny'},
  {id:'night-rain-30',at:.30,mode:'follow',period:'night',weather:'rain'},
];
const setSel=value=>{const s=[...document.querySelectorAll('select')].find(x=>[...x.options].some(o=>o.value===value));if(s&&s.value!==value){s.value=value;s.dispatchEvent(new Event('change',{bubbles:true}));}};
export async function runRecheck({only=null,frames=120,hold=0}={}){
  const renderer=globalThis.__home3dRenderer,getWorld=globalThis.__home3dWorld,view=globalThis.__view;
  instrument(renderer);
  await until(()=>view.camera.position.distanceTo(view.controls.target)>200,30000);
  const benv=document.getElementById('benv');if(benv.getAttribute('aria-pressed')!=='true')benv.click();
  await worldSettled(getWorld);
  const res={page:location.href,viewport:[innerWidth,innerHeight],pixelRatio:renderer.getPixelRatio(),at:new Date().toISOString(),scenes:{}};
  const list=SCENES.filter(s=>!only||only.includes(s.id));
  const measure=async s=>{
    await sleep(1200);const r=await sample(renderer,{frames});r.breakdown=await drawBreakdown(renderer,globalThis.__home3dScene,12);
    r.programs=renderer.info.programs?.length;
    // Vsync hides GPU cost on a fast Mac, so also time 30 back-to-back renders to gl.finish() (ms per frame, lower is cheaper).
    const gl=renderer.getContext(),t0=performance.now();
    for(let i=0;i<30;i++)renderer.render(globalThis.__home3dScene,view.camera);
    gl.finish();r.throughputMs=Math.round((performance.now()-t0)/30*100)/100;
    res.scenes[s.id]=r;
  };
  for(const s of list.filter(s=>s.walk===false))await measure(s);
  const walks=list.filter(s=>s.walk!==false);
  if(walks.length){
    const t=document.getElementById('hikeToggle');if(t.getAttribute('aria-expanded')!=='true')t.click();
    const bar=document.querySelector('.journey-bar');await until(()=>bar.querySelector('select').options.length>0,30000);
    bar.querySelector('button').click();await until(()=>document.body.classList.contains('journey-active'),120000);
    const slider=document.querySelector('.journey-track input[type=range]');await sleep(1000);
    const pause=document.querySelector('[data-play]');if(pause&&pause.textContent.includes('暫停'))pause.click();
    for(const s of walks){
      setSel(s.mode);setSel(s.period);setSel(s.weather);
      slider.value=String(Math.round(s.at*1000));slider.dispatchEvent(new Event('input',{bubbles:true}));
      await sleep(800);await worldSettled(getWorld,{timeout:40000,quietMs:1500});
      await measure(s);
      if(hold)await sleep(hold);   // leave the scene up so a screenshot can be taken
    }
    document.querySelector('[data-stop]')?.click();
  }
  return globalThis.__recheck=res;
}
export const table=r=>Object.entries(r.scenes).map(([id,s])=>`| ${id} | ${s.calls.p50} | ${s.triangles.p50} | ${s.programs} | ${s.textures} | ${s.geometries} | ${s.heapMB} | ${s.frameMs.p50}/${s.frameMs.p95} | ${s.renderMs.p50} | ${s.throughputMs} |`).join('\n');
// Leave one scene on screen (for a screenshot): starts the walk if needed, pauses it, applies mode/period/weather, seeks.
export async function showScene(id){
  const s=SCENES.find(x=>x.id===id),getWorld=globalThis.__home3dWorld;
  if(!document.body.classList.contains('journey-active')){
    const t=document.getElementById('hikeToggle');if(t.getAttribute('aria-expanded')!=='true')t.click();
    const bar=document.querySelector('.journey-bar');await until(()=>bar.querySelector('select').options.length>0,30000);
    bar.querySelector('button').click();await until(()=>document.body.classList.contains('journey-active'),120000);await sleep(1000);
    const pause=document.querySelector('[data-play]');if(pause&&pause.textContent.includes('暫停'))pause.click();
  }
  const slider=document.querySelector('.journey-track input[type=range]');
  setSel(s.mode);setSel(s.period);setSel(s.weather);
  slider.value=String(Math.round(s.at*1000));slider.dispatchEvent(new Event('input',{bubbles:true}));
  await sleep(800);await worldSettled(getWorld,{timeout:40000,quietMs:1500});await sleep(1500);return id;
}
