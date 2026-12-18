// iPad Pro 13" performance acceptance (HOME3D-PERF-20261217).
//
// Two halves in one file:
//  * In the page: runPerfAcceptance() drives the real home page through fixed
//    scenarios and samples renderer.info, frame intervals, render() CPU time,
//    JS heap and long tasks. Serve the REPO ROOT (so /tools/ is reachable), open
//    http://127.0.0.1:<port>/docs/?device=ipad13&stats=1 at 1376x1032 and run in
//    the page's own JS world (a <script type="module"> works from any tool):
//      const m=await import('/tools/perf_acceptance.mjs');await m.runPerfAcceptance();
//    The result is left on globalThis.__perfAcceptance and in
//    <script type="application/json" id="perfAcceptanceResult">.
//  * In node: formats a saved result as JSON + Markdown and checks the budgets.
//      node tools/perf_acceptance.mjs report <result.json> --out <dir> [--label before] [--compare <other.json>]
//    Exit code 1 when a scenario is over budget.
//
// Frame timing on this Mac is only a proxy for the iPad; draw calls, triangles
// and textures carry over directly.

export const PERF_BUDGETS={
  // draw calls per scenario (renderer.info.render.calls, p95 over the sample)
  calls:{'home-bird':350,'world-far':450,'tower':450,'lobby-4f':300,'outdoor-1':350,'outdoor-2':350,'outdoor-3':350,'dog-play':350},
  frameP95Ms:20,            // rAF interval p95 (60 Hz display: 16.7 ms)
  renderP95Ms:8,            // CPU time inside renderer.render(), p95
  longTaskMs:200,           // no single main-thread task longer than this while a scenario is sampled
};

export const SCENARIOS=['home-bird','world-far','tower','lobby-4f','outdoor-1','outdoor-2','outdoor-3','dog-play'];

const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const pct=(a,p)=>{if(!a.length)return null;const s=[...a].sort((x,y)=>x-y);return s[Math.min(s.length-1,Math.floor(p*(s.length-1)+.5))];};
const round=(v,d=1)=>v==null?null:Math.round(v*10**d)/10**d;

async function until(test,{timeout=60000,every=250}={}){
  const t0=performance.now();
  while(performance.now()-t0<timeout){try{if(await test())return true;}catch{}await sleep(every);}
  return false;
}
const click=sel=>{const el=typeof sel==='string'?document.querySelector(sel):sel;if(!el)throw Error('missing '+sel);el.click();return el;};
const byText=(text,root=document)=>[...root.querySelectorAll('button')].find(b=>b.textContent.trim().includes(text)&&b.offsetParent!==null);

export function instrument(renderer){
  if(renderer.__perfProbe)return renderer.__perfProbe;
  const probe={frames:[],renders:[],longTasks:[],allLongTasks:[],recording:false};
  const render=renderer.render.bind(renderer);
  renderer.render=(scene,camera)=>{
    const t0=performance.now();render(scene,camera);const t1=performance.now();
    if(probe.recording){const i=renderer.info.render;probe.renders.push({ms:t1-t0,calls:i.calls,triangles:i.triangles,at:t1});}
  };
  try{
    new PerformanceObserver(list=>{for(const e of list.getEntries()){probe.allLongTasks.push({at:e.startTime,ms:e.duration});if(probe.recording)probe.longTasks.push(e.duration);}})
      .observe({type:'longtask'});
  }catch{}
  return renderer.__perfProbe=probe;
}

export async function sample(renderer,{frames=180,maxMs=8000}={}){
  const probe=instrument(renderer);
  probe.renders=[];probe.longTasks=[];probe.recording=true;
  const stamps=[];const t0=performance.now();
  await new Promise(done=>{
    const step=t=>{stamps.push(t);if(stamps.length>frames||performance.now()-t0>maxMs)done();else requestAnimationFrame(step);};
    requestAnimationFrame(step);
  });
  probe.recording=false;
  const intervals=stamps.slice(1).map((t,i)=>t-stamps[i]);
  const r=probe.renders,mem=renderer.info.memory;
  return {
    frames:intervals.length,
    calls:{p50:pct(r.map(x=>x.calls),.5),p95:pct(r.map(x=>x.calls),.95),max:Math.max(0,...r.map(x=>x.calls))},
    triangles:{p50:pct(r.map(x=>x.triangles),.5),max:Math.max(0,...r.map(x=>x.triangles))},
    textures:mem.textures,geometries:mem.geometries,programs:renderer.info.programs?.length??null,
    frameMs:{p50:round(pct(intervals,.5),2),p95:round(pct(intervals,.95),2),max:round(Math.max(0,...intervals),2)},
    renderMs:{p50:round(pct(r.map(x=>x.ms),.5),2),p95:round(pct(r.map(x=>x.ms),.95),2)},
    heapMB:performance.memory?round(performance.memory.usedJSHeapSize/1048576,1):null,
    longTasks:{count:probe.longTasks.length,maxMs:round(Math.max(0,...probe.longTasks),0)},
  };
}

// One frame's draw calls grouped by the owning scene branch: the top-level child
// (or the outdoor world layer, or the open-plan child index) and the reason a
// mesh is drawn on its own (material type, texture, transparency, instancing).
export async function drawBreakdown(renderer,scene,top=15){
  const orig=renderer.renderBufferDirect,counts=new Map();
  const open=scene.children.find(o=>o.userData?.setJourneyEntry),tileLayer=new Map();
  const w=globalThis.__home3dWorld?.();
  if(w)for(const [id,layer] of w.layers)for(const obj of layer.loaded.values())tileLayer.set(obj,id);
  renderer.renderBufferDirect=function(camera,sc,g,m,o){
    const chain=[];for(let p=o;p&&p!==scene;p=p.parent)chain.unshift(p);
    const root=chain[0];let where=root?.name||root?.type||'?';
    if(root===open)where='home open-plan #'+open.children.indexOf(chain[1])+(chain[1]?.name?' '+chain[1].name:'');
    else if(root?.name==='Outdoor world')where='world '+(tileLayer.get(chain[1])??chain[1]?.name??'');
    const kind=(o.isInstancedMesh?'instanced ':'')+m.type.replace(/^Mesh|Material$/g,'')+(m.map?'+map':'')+(m.transparent?'+transparent':'')+(m.vertexColors?'+vc':'');
    const key=where+' | '+kind;counts.set(key,(counts.get(key)||0)+1);
    return orig.apply(this,arguments);
  };
  try{await new Promise(r=>requestAnimationFrame(r));}finally{renderer.renderBufferDirect=orig;}
  return [...counts].sort((a,b)=>b[1]-a[1]).slice(0,top).map(([k,n])=>({n,k}));
}

// Wait until the outdoor world finished warming and its streaming backlog stopped growing.
export async function worldSettled(getWorld,{timeout=90000,quietMs=2500}={}){
  let last='',since=performance.now();
  return until(()=>{
    const w=getWorld();if(!w)return false;
    const key=JSON.stringify(Object.values(w.stats()).map(s=>s.tiles+'/'+s.calls));
    if(key!==last){last=key;since=performance.now();return false;}
    return performance.now()-since>=quietMs;
  },{timeout,every:250});
}

export async function runPerfAcceptance({only=SCENARIOS,frames=180,log=(...a)=>console.log('[perf]',...a)}={}){
  const renderer=globalThis.__home3dRenderer,getWorld=globalThis.__home3dWorld,view=globalThis.__view;
  if(!renderer||!view)throw Error('open the page with ?stats=1 (needs __home3dRenderer and __view)');
  instrument(renderer);
  const {camera,controls}=view;
  // The page places its default bird-view camera a moment after the globals appear: wait for it.
  await until(()=>camera.position.distanceTo(controls.target)>200,{timeout:30000});
  let home=null;
  const restoreCamera=()=>{camera.position.copy(home.pos);controls.target.copy(home.target);controls.update();};
  const result={page:location.href,userAgent:navigator.userAgent,viewport:[innerWidth,innerHeight],dpr:devicePixelRatio,
    pixelRatio:renderer.getPixelRatio(),startedAt:new Date().toISOString(),budgets:PERF_BUDGETS,scenarios:{},notes:[]};
  const want=id=>only.includes(id);
  const benv=document.getElementById('benv');
  if(benv?.getAttribute('aria-pressed')!=='true'){click(benv);}
  log('waiting for the outdoor world');
  if(!await worldSettled(getWorld))result.notes.push('world did not settle within 90 s');
  home={pos:camera.position.clone(),target:controls.target.clone()};
  result.homeCamera={pos:home.pos.toArray().map(v=>round(v,0)),target:home.target.toArray().map(v=>round(v,0))};
  async function measure(id,extra={}){
    await sleep(1200);
    const s=await sample(renderer,{frames});
    s.breakdown=await drawBreakdown(renderer,globalThis.__home3dScene);
    // A hidden or background tab runs rAF slowly: its frame numbers say nothing about the device.
    if(!(s.frames>=10)||!(s.frameMs.p50<=20)||document.visibilityState!=='visible'){s.throttled=true;result.notes.push(id+': tab looked throttled (frame p50 '+s.frameMs.p50+' ms) - frame timing invalid, re-run with the tab in front');}
    result.scenarios[id]={...s,...extra};
    log(id,s.calls.p95,'calls',s.frameMs.p95,'ms p95');
  }

  if(want('home-bird')){restoreCamera();await measure('home-bird');}
  if(want('world-far')){
    const dir=camera.position.clone().sub(controls.target).normalize();
    const max=controls.maxDistance;controls.maxDistance=Math.max(max,35000);
    camera.position.copy(controls.target).addScaledVector(dir,30000);controls.update();
    await worldSettled(getWorld,{timeout:60000});
    await measure('world-far',{distanceCm:30000});
    controls.maxDistance=max;restoreCamera();await worldSettled(getWorld,{timeout:30000});
  }
  if(want('tower')){
    click('#btower');
    await until(()=>document.body.classList.contains('tower-mode'),{timeout:30000});
    await sleep(1500);await measure('tower');
    click('#binterior');
    await until(()=>!document.body.classList.contains('tower-mode'),{timeout:10000});
    restoreCamera();
  }
  const walk=['lobby-4f','outdoor-1','outdoor-2','outdoor-3'].filter(want);
  if(walk.length){
    const toggle=document.getElementById('hikeToggle');
    if(toggle.getAttribute('aria-expanded')!=='true')click(toggle);
    const bar=document.querySelector('.journey-bar');
    await until(()=>bar&&bar.querySelector('select').options.length>0,{timeout:30000});
    const t0=performance.now();
    click(bar.querySelector('button'));
    await until(()=>document.body.classList.contains('journey-active'),{timeout:120000});
    result.journeyStartMs=round(performance.now()-t0,0);
    // The walk timeline (0..1000) sits in .journey-track; the page has other range inputs (wall height).
    const slider=document.querySelector('.journey-track input[type=range]')??[...document.querySelectorAll('input[type=range]')].find(s=>s.max==='1000');
    if(!slider)throw Error('walk timeline slider not found');
    const pause=document.querySelector('[data-play]');
    await sleep(1000);
    if(pause&&pause.textContent.includes('暫停'))click(pause);
    // Stage ticks carry the segment labels: the first outdoor-looking tick splits indoor from outdoor.
    const ticks=[...document.querySelectorAll('.journey-ticks i')].map(i=>({at:parseFloat(i.style.left)/100,label:i.title}));
    result.journeyTicks=ticks;
    // Labels today: 玄關扣牽繩 → 走到大門 (4F landing, lift, 1F lobby) → 出大門 … 回程 → 按電梯按鈕 → 開家門.
    const at=(re,fallback)=>ticks.find(t=>re.test(t.label))?.at??fallback;
    const leash=at(/玄關/,.001),gate=at(/走到大門/,.009),out=at(/出大門/,.016),back=at(/回程/,.98);
    const lobby=leash+(gate-leash)*.3;   // 4F landing between the leash and the lift
    const seek=async f=>{slider.value=String(Math.round(f*1000));slider.dispatchEvent(new Event('input',{bubbles:true}));
      await sleep(600);await worldSettled(getWorld,{timeout:30000,quietMs:1500});};
    const points={'lobby-4f':lobby,'outdoor-1':out+(back-out)*.2,'outdoor-2':out+(back-out)*.5,'outdoor-3':out+(back-out)*.8};
    for(const id of walk){await seek(points[id]);await measure(id,{at:round(points[id],3)});}
    click(document.querySelector('[data-stop]'));
    await until(()=>!document.body.classList.contains('journey-active'),{timeout:15000});
    restoreCamera();
  }
  if(want('dog-play')){
    restoreCamera();
    let toggle=null;await until(()=>(toggle=byText('陪狗玩')),{timeout:15000});
    if(toggle){click(toggle);await sleep(300);const fetch=document.querySelector('[data-play=fetch]');if(fetch)click(fetch);}
    else result.notes.push('陪狗玩 button not visible');
    await measure('dog-play');
    const stop=document.querySelector('[data-play=stop]');if(stop&&stop.offsetParent)click(stop);
  }
  const probe=instrument(renderer);
  result.longTasksWholeRun={count:probe.allLongTasks.length,maxMs:round(Math.max(0,...probe.allLongTasks.map(t=>t.ms)),0),
    over200:probe.allLongTasks.filter(t=>t.ms>200).map(t=>({at:round(t.at,0),ms:round(t.ms,0)}))};
  result.finishedAt=new Date().toISOString();
  result.verdict=checkBudgets(result);
  globalThis.__perfAcceptance=result;
  let el=document.getElementById('perfAcceptanceResult');
  if(!el){el=document.createElement('script');el.type='application/json';el.id='perfAcceptanceResult';document.body.append(el);}
  el.textContent=JSON.stringify(result);
  return result;
}

export function checkBudgets(result,budgets=result.budgets??PERF_BUDGETS){
  const fails=[];
  for(const [id,s] of Object.entries(result.scenarios??{})){
    const cap=budgets.calls[id];
    if(cap!=null&&s.calls.p95>cap)fails.push(`${id}: ${s.calls.p95} draw calls > ${cap}`);
    if(s.frameMs.p95>budgets.frameP95Ms)fails.push(`${id}: frame p95 ${s.frameMs.p95} ms > ${budgets.frameP95Ms}`);
    if(s.renderMs.p95>budgets.renderP95Ms)fails.push(`${id}: render p95 ${s.renderMs.p95} ms > ${budgets.renderP95Ms}`);
    if(s.longTasks.maxMs>budgets.longTaskMs)fails.push(`${id}: long task ${s.longTasks.maxMs} ms > ${budgets.longTaskMs}`);
  }
  return {pass:!fails.length,fails};
}

export function markdownTable(result,compare=null){
  const head='| 場景 | draw calls p95 | 三角形 | 紋理 | 幾何 | JS heap MB | frame p50/p95 ms | render p95 ms | 最長 task ms | 預算 calls |';
  const rows=[head,'|'+'---|'.repeat(10)];
  for(const id of SCENARIOS){
    const s=result.scenarios?.[id];if(!s)continue;
    const c=compare?.scenarios?.[id],d=(v,o)=>o==null?String(v):`${o} → ${v}`;
    rows.push(`| ${id} | ${d(s.calls.p95,c?.calls.p95)} | ${d(s.triangles.p50,c?.triangles.p50)} | ${s.textures} | ${s.geometries} | ${s.heapMB??'—'} | ${s.frameMs.p50}/${s.frameMs.p95} | ${d(s.renderMs.p95,c?.renderMs.p95)} | ${d(s.longTasks.maxMs,c?.longTasks.maxMs)} | ${(result.budgets??PERF_BUDGETS).calls[id]??'—'} |`);
  }
  return rows.join('\n');
}

const isNode=typeof process!=='undefined'&&process.versions?.node&&typeof document==='undefined';
if(isNode&&import.meta.url===(await import('node:url')).pathToFileURL(process.argv[1]??'').href){
  const fs=await import('node:fs'),path=await import('node:path');
  const [cmd,file,...rest]=process.argv.slice(2);
  const opt=k=>{const i=rest.indexOf(k);return i>=0?rest[i+1]:null;};
  if(cmd!=='report'||!file){console.error('usage: node tools/perf_acceptance.mjs report <result.json> --out <dir> [--label name] [--compare other.json]');process.exit(2);}
  const result=JSON.parse(fs.readFileSync(file,'utf8'));
  const compare=opt('--compare')?JSON.parse(fs.readFileSync(opt('--compare'),'utf8')):null;
  const label=opt('--label')??'run',out=opt('--out')??path.dirname(file);
  fs.mkdirSync(out,{recursive:true});
  const verdict=checkBudgets(result);
  fs.writeFileSync(path.join(out,`perf-${label}.json`),JSON.stringify({...result,verdict},null,1));
  const md=[`# Home3D 效能驗收 (${label})`,'',`頁面 ${result.page}  viewport ${result.viewport?.join('×')} DPR ${result.dpr}`,
    `時間 ${result.startedAt}`,'',markdownTable(result,compare),'',
    verdict.pass?'**預算：全部通過**':'**預算未過：**\n'+verdict.fails.map(f=>'- '+f).join('\n'),
    ...(result.notes?.length?['','備註：',...result.notes.map(n=>'- '+n)]:[])].join('\n');
  fs.writeFileSync(path.join(out,`perf-${label}.md`),md+'\n');
  console.log(md);
  process.exit(verdict.pass?0:1);
}
