// Home scene coordinates are centimetres. Outdoor coordinates are metres east,
// up and south of model.worldOrigin. Anchor the tower to the mapped footprint.
export const HOME_FOOTPRINT = '480862188';
export const TOWER_CENTER = [10.21, 7.55]; // shared plan metres, tower outline
import {WET} from './layers/dusk.js';
import {retryAsync} from './fetch_retry.js';
import {readWorldPreference,writeWorldPreference} from './home_overview.js';
import {terrainPriority,warmStages,planRoads} from './world_loading.js';
import {gridHeight} from '../walk3d/terrain_minimap.js';

// Stream indexes omit OSM IDs. This fingerprint identifies the footprint from
// world.json (building:480862188) across index reordering.
export function homeFootprint(data) {
  const entry=data.buildings.find(b=>b.p?.[0]?.[0]===-4.8 && b.p?.[0]?.[1]===5.8);
  if(!entry)throw Error('Home footprint missing from stream index');
  return entry.p;
}

export function createTransform(footprint, grid, gradeCm) {
  if (!footprint?.length) throw Error('Missing home footprint');
  const xs=footprint.map(p=>p[0]), zs=footprint.map(p=>p[1]);
  const anchor=[(Math.min(...xs)+Math.max(...xs))/2,(Math.min(...zs)+Math.max(...zs))/2];
  if(!grid || !Number.isFinite(gradeCm))throw Error('Missing terrain or floor grade');
  const altitude=gridHeight(grid,...anchor);
  return {
    anchor, altitude, gradeCm,
    planToWorld: (x,z)=>[anchor[0]+x/100-TOWER_CENTER[0],anchor[1]+z/100-TOWER_CENTER[1]],
    worldToPlan: (x,z)=>[(x-anchor[0]+TOWER_CENTER[0])*100,(z-anchor[1]+TOWER_CENTER[1])*100],
    sceneToWorld: (x,y,z,cx,cy)=>[anchor[0]+(x+cx)/100-TOWER_CENTER[0],altitude+(y-gradeCm)/100,anchor[1]+(z+cy)/100-TOWER_CENTER[1]],
    worldToScene: (x,y,z,cx,cy)=>[(x-anchor[0]+TOWER_CENTER[0])*100-cx,(y-altitude)*100+gradeCm,(z-anchor[1]+TOWER_CENTER[1])*100-cy],
  };
}

export const STREAM_BUDGET_MS=6;
export const SLOW_FRAME_S=.1;
export function distanceToRegion(x,z,[l,t,r,b]) {
  return Math.hypot(Math.max(l-x,0,x-r),Math.max(t-z,0,z-b));
}

export class World {
  constructor({root, context, disposeObject}) {
    this.root=root; this.context=context; this.disposeObject=disposeObject;
    this.layers=new Map(); this.active=false; this.hidden=new Set();
    this.detailRevision=0;
  }
  // Streaming can finish while the view is stationary. Only changes to
  // sources of the two nearby instance batches invalidate their selection.
  detailChanged(id){
    if(id==='trees'||id==='lanes'||id==='traffic'||id==='home-gate')this.detailRevision++;
  }
  // Hide whole layers without unloading them (e.g. ground-level detail while the walk is inside the
  // upper-floor lift core, where no window shows it). Tiles built while hidden start hidden.
  setHiddenLayers(ids=[]) {
    const next=new Set(ids);
    for(const [id,layer] of this.layers){
      const hide=next.has(id);
      if(hide!==this.hidden.has(id)){
        for(const obj of layer.loaded.values())obj.visible=!hide;
        this.detailChanged(id);
      }
    }
    this.hidden=next;
  }
  addLayer(layer) {
    if(this.layers.has(layer.id))throw Error('Duplicate layer '+layer.id);
    if(typeof layer.build!=='function'||typeof layer.dispose!=='function')throw Error('Invalid layer');
    this.layers.set(layer.id,{...layer, loaded:new Map()});
    return this;
  }
  setEnabled(enabled) {
    this.active=enabled; this.root.visible=enabled;
    if(!enabled)for(const layer of this.layers.values())this.clear(layer);
  }
  clear(layer) {
    for(const [key,obj] of layer.loaded) {
      this.root.remove(obj); layer.dispose(obj,this.context); layer.loaded.delete(key);this.detailChanged(layer.id);
    }
  }
  // core:true skips layers marked lazy, so the first view is ready sooner;
  // a later update without it fills them in.
  update(x,z,{budgetMs=Infinity,now=()=>performance.now(),core=false,only=null}={}) {
    if(!this.active)return true;
    const start=now();let built=false;
    const work=[];let total=0,ready=0;
    for(const layer of this.layers.values()){
      if(this.reduced&&layer.optionalQuality)continue;
      if(core&&layer.lazy)continue;
      if(only!==null&&layer.id!==only)continue;
      const regions=typeof layer.region==='function'?layer.region(this.context):layer.region;
      const entries=Array.isArray(regions)&&typeof regions[0]==='number'?[{key:'all',bounds:regions}]:regions;
      const wanted=new Set(),missing=[];
      for(const tile of entries){
        const d=distanceToRegion(x,z,tile.bounds);
        if(d<(layer.minDist??0)||d>(layer.maxDist??Infinity))continue;
        wanted.add(tile.key);
        total++;
        if(!layer.loaded.has(tile.key))missing.push({tile,d});
        else ready++;
      }
      for(const [key,obj] of layer.loaded)if(!wanted.has(key)){
        this.root.remove(obj);layer.dispose(obj,this.context);layer.loaded.delete(key);this.detailChanged(layer.id);
      }
      if(layer.id==='terrain'&&this.context.homeOverview)
        missing.sort((a,b)=>terrainPriority(a.tile.bounds,this.context.transform.anchor)-terrainPriority(b.tile.bounds,this.context.transform.anchor));
      else missing.sort((a,b)=>a.d-b.d);// nearest tiles first
      work.push({layer,missing:missing.map(m=>m.tile)});
    }
    this.progress=total?ready/total:1;
    for(const {layer,missing} of work){
      for(const tile of missing){
        // Always build at least one missing tile per frame.
        if(budgetMs!==Infinity&&built&&now()-start>=budgetMs)return false;
        const obj=layer.build(this.context,tile);
        built=true;
        if(obj){if(this.hidden.has(layer.id))obj.visible=false;this.root.add(obj);layer.loaded.set(tile.key,obj);this.detailChanged(layer.id);}
        ready++;this.progress=total?ready/total:1;
      }
    }
    return true;
  }
  // Tiles of the given layers wanted at (x,z) but not built yet (the walk preloads the outdoor layers with this).
  pending(x,z,ids) {
    if(!this.active)return 0;
    let missing=0;
    for(const id of ids){
      const layer=this.layers.get(id);
      if(!layer||(this.reduced&&layer.optionalQuality))continue;
      const regions=typeof layer.region==='function'?layer.region(this.context):layer.region;
      const entries=Array.isArray(regions)&&typeof regions[0]==='number'?[{key:'all',bounds:regions}]:regions;
      for(const tile of entries){
        const d=distanceToRegion(x,z,tile.bounds);
        if(d>=(layer.minDist??0)&&d<=(layer.maxDist??Infinity)&&!layer.loaded.has(tile.key))missing++;
      }
    }
    return missing;
  }
  setReduced(value){
    this.reduced=value;
    if(value)for(const layer of this.layers.values())if(layer.optionalQuality)this.clear(layer);
  }
  animate(dt) {
    if(!this.active)return;
    const state=this.context.mobility??=( {time:0} );
    state.time+=Math.max(0,Math.min(.1,dt));
    for(const layer of this.layers.values())if(layer.animated)
      for(const obj of layer.loaded.values())obj.userData?.animate?.(dt,state);
  }
  stats() {
    const result={};
    for(const [id,layer] of this.layers){
      let calls=0,triangles=0;
      for(const obj of layer.loaded.values())obj.traverse?.(mesh=>{
        if(!mesh.isMesh||!mesh.visible)return;
        calls++; const g=mesh.geometry;
        triangles+=(g.index?g.index.count:g.attributes.position.count)/3*(mesh.isInstancedMesh?mesh.count:1);
      });
      result[id]={tiles:layer.loaded.size,calls,triangles:Math.round(triangles)};
    }
    return result;
  }
}

export function disposeGeometry(obj) {
  obj.traverse(mesh=>{if(mesh.isMesh)mesh.geometry.dispose();});
}

export async function installWorld({THREE,scene,camera,controls,renderer,model,cx,cy,setHomeDetail=()=>{},onEnabledChange=()=>{},isTowerMode=()=>false,isDoorGlass=()=>false}) {
  const button=document.createElement('button');
  button.type='button'; button.textContent='大環境'; button.setAttribute('aria-pressed','false');
  const towerButton=document.getElementById('btower');
  button.id='benv'; button.className=towerButton.className;
  button.style.cssText='width:72px;font-size:13px;white-space:nowrap';
  towerButton.after(button);
  const statsEnabled=new URLSearchParams(location.search).get('stats')==='1';
  if(statsEnabled){globalThis.__home3dRenderer=renderer;globalThis.__home3dScene=scene;globalThis.__home3dWorld=()=>world;}   // ?stats=1 only: renderer.info for performance audits
  const overlay=statsEnabled?document.createElement('pre'):null;
  if(overlay){
    overlay.style.cssText='position:absolute;left:8px;top:8px;z-index:5;pointer-events:none;background:#17232ddd;color:white;padding:8px;border-radius:6px;font:12px monospace';
    overlay.hidden=true; document.getElementById('stage').append(overlay);
  }
  let parking=null,leaves=null;
  let world=null, pending=null, enabled=false, saved=null, raf=0, last=0, frames=0, fps=0, mobilitySignals=null;
  let streamX=Infinity,streamZ=Infinity,warming=false,backlog=false,frameBudget=STREAM_BUDGET_MS,preferenceTouched=false,homeOverview=false;
  const root=new THREE.Group(); root.name='Outdoor world'; root.visible=false; scene.add(root);
  const loading=document.createElement('small');
  loading.setAttribute('role','status');
  loading.style.cssText='position:absolute;right:10px;bottom:10px;z-index:6;background:#17232dcc;color:white;padding:5px 9px;border-radius:6px;pointer-events:none';
  loading.hidden=true;document.getElementById('stage').append(loading);
  // Light progress pill (styled in ui_polish.css): a moving bar while the code and base data load, then a filling bar.
  function loadingProgress(fraction,preparing=false,stage=null){
    const pct=Math.floor(Math.max(0,Math.min(1,fraction))*100),text=preparing?'大環境準備中…':stage?'大環境 '+stage.done+'/'+stage.total+' 圖層排程':'大環境載入中 '+pct+'%';
    if(loading.textContent===text&&loading.style.getPropertyValue('--p')===pct+'%')return;
    loading.textContent=text;loading.dataset.phase=preparing?'prepare':'load';loading.style.setProperty('--p',pct+'%');
  }
  async function prepare(){
    // Fetch every layer module in parallel with the stream index; on a phone
    // each sequential import used to cost a full network round trip.
    const modules=Promise.all(['./layers/buildings.js','./layers/water.js','./layers/trees.js',
      './layers/home_shell.js','./layers/lobby.js','./layers/landing.js','./layers/courtyard.js','./layers/gate.js',
      './layers/park.js','./layers/landmarks.js','./layers/streetscape.js','../walk3d/streetscape.js',
      './layers/traffic.js','./layers/pedestrians.js','./layers/sky.js','./layers/shopfront.js',
      './layers/lobby_guard.js'].map(path=>import(path)));
    modules.catch(()=>{});
    const [{loadStreamWorld},{terrainLayer,createTerrainContext},{roadsLayer}]=await Promise.all([
      import('../walk3d/world-stream-loader.js'),import('./layers/terrain.js'),import('./layers/roads.js')]);
    const url=new URL('../walk3d/stream250/base.json',import.meta.url).href;
    const {world:data,loadTile}=await loadStreamWorld({baseUrl:url,worldUrl:new URL('../walk3d/world.json',import.meta.url).href});
    // One task each for the index parse, the terrain grid and the context: together they stalled the walk's first frames.
    const nextTask=()=>new Promise(r=>setTimeout(r));
    await nextTask();
    const footprint=homeFootprint(data);
    const transform=createTransform(footprint,data.grid,model.buildingCore.lobby.grade);
    // The root maps metre geometry into the existing centimetre scene.
    root.scale.setScalar(100);
    const origin=transform.worldToScene(0,0,0,cx,cy);
    root.position.set(origin[0],origin[1],origin[2]);
    const [{buildingsLayer},{waterLayer,waterTerrainGrid},{treesLayer},{homeShellLayer},{lobbyLayer},{landingLayer},
      {courtyardLayer},{gateLayer},{parkLayer},{landmarksLayer},{streetscapeLayer},{streetscape},{trafficLayer},
      {pedestriansLayer},{skyLayer},{shopfrontLayer},{lobbyGuardLayer}]=await modules;
    const grid=waterTerrainGrid(data);
    await nextTask();
    const context=createTerrainContext(THREE,{...data,grid},transform);
    if(responsive){
      if(enabled)loading.textContent='大環境 道路分區';
      await planRoads(context);
    }
    if(responsive)context.attachQueue=[];
    context.loadTile=loadTile;context.homeOverview=homeOverview;
    context.mobilitySignals=mobilitySignals;
    // lazy layers are detail that is not needed for the first view; they are
    // built after the loading label clears, as a streaming backlog.
    const lazy=layer=>({...layer,lazy:true});
    world=new World({root,context});
    context.leafFactory=(await import('./layers/leaf_edges.js')).nearLeaves;
    context.parkingFactory=(await import('./layers/near_vehicles.js')).closeParking;
    world.addLayer(skyLayer({scene,camera,cx,cy})).addLayer(terrainLayer()).addLayer(roadsLayer())
      .addLayer(buildingsLayer()).addLayer(waterLayer()).addLayer(treesLayer())
      .addLayer(homeShellLayer({isTowerMode})).addLayer(shopfrontLayer()).addLayer(lobbyLayer({scene,cx,cy,isTowerMode})).addLayer(lobbyGuardLayer({camera,cx,cy}))
      .addLayer(landingLayer({model,isTowerMode,isDoorGlass})).addLayer(courtyardLayer()).addLayer(gateLayer()).addLayer(streetscapeLayer(context,streetscape))
      .addLayer(lazy((await import('./layers/lanes.js')).lanesLayer()))
      .addLayer(lazy(parkLayer())).addLayer(lazy(landmarksLayer(context))).addLayer(lazy(trafficLayer())).addLayer(lazy(pedestriansLayer()));
  }
  const pos=new THREE.Vector3();
  let step=null,quietUntil=0;
  const responsive=new URLSearchParams(location.search).get('stream')!=='0';
  function yieldToInput(){quietUntil=performance.now()+120;}
  if(responsive)for(const type of ['wheel','pointerdown','keydown','resize','touchmove'])
    globalThis.addEventListener?.(type,yieldToInput,{passive:true,capture:true});
  // WEATHER mirrors its local rain state to the existing garden selector.
  const streetRain=document.getElementById('weatherRain');
  function tick(now){
    try{advance(now);}
    catch(error){
      // A failed optional layer must never strand the last progress label.
      console.error('Outdoor stream stopped',error);
      loading.hidden=true;button.title='大環境載入失敗，請再試一次';
      setEnabled(false).catch(e=>console.warn('Outdoor cleanup',e));
    }
  }
  function advance(now){
    if(!enabled||!world)return;
    const dt=tick.previous?Math.min(.1,(now-tick.previous)/1000):0;
    tick.previous=now;
    // Other camera presets may change these limits.
    controls.maxDistance=Math.max(controls.maxDistance,35000);
    if(camera.far<150000){camera.far=150000;camera.updateProjectionMatrix();}
    camera.getWorldPosition(pos);
    const [x,,z]=world.context.transform.sceneToWorld(pos.x,pos.y,pos.z,cx,cy);
    // One per-frame build budget for warming and streaming: STREAM_BUDGET_MS
    // keeps 60 fps; when frames are already slow (a phone drawing the 2D map
    // on top, a throttled tab) spend more per frame so loading does not
    // stretch over hundreds of slow frames.
    frameBudget=dt>.04?Math.min(40,dt*500):STREAM_BUDGET_MS;
    const interactive=responsive&&!world.context.journeyActive;
    const defer=interactive&&performance.now()<quietUntil;
    // Below ~10 fps (a throttled tab, a very slow device) a 4 ms slice leaves the
    // load stuck near 1 % for minutes; the longer frameBudget adds little delay there.
    if(interactive&&dt<SLOW_FRAME_S)frameBudget=Math.min(frameBudget,4);
    // Network completions can queue dozens of mesh builders in one microtask.
    // Drain one slice instead of combining it with another layer build.
    const queue=world.context.attachQueue;
    const consumed=warming||queue?.length;
    if(!defer&&queue?.length){
      const end=performance.now()+frameBudget;
      do{queue.shift()();}while(queue.length&&performance.now()<end);
      if(!warming&&!world.context.journeyActive){
        loading.hidden=false;
        loading.textContent='大環境 待建分區 '+queue.length;
        if(!queue.length)loading.hidden=true;
      }
    }else if(warming&&!defer){
      if(interactive){
        step??=warmStages(world,x,z);
        const stage=step(frameBudget);
        warming=!stage.complete;
        const count=stage.done+(warming&&stage.fraction<1?stage.fraction:0);
        loadingProgress(count/Math.max(1,stage.total),false,stage);
      }else{
        warming=!world.update(x,z,{budgetMs:frameBudget,core:true});
        loadingProgress(world.progress??0);
      }
      // Lazy detail layers then fill in as a streaming backlog, label hidden.
      if(!warming){loading.hidden=true;streamX=x;streamZ=z;backlog=true;}
    }
    // A streaming backlog (lazy layers after warming, a seek or a big zoom) keeps building a few ms per frame.
    else if(!defer&&!warming&&backlog&&!world.context.journeyActive&&now-last<200)refreshArea(x,z);   // the walk refreshes every frame itself
    if(now-last>=200||!last){
      if(!consumed&&!warming&&!defer)refreshArea(x,z,true);
      const [px,pz]=world.context.transform.worldToPlan(x,z);
      const near=distanceToRegion(px/100,pz/100,[-1,-13.5,25.5,17.5])<40;
      const shell=world.layers.get('home-shell')?.loaded.get('home');
      shell?.userData.setDetail();
      setHomeDetail(near || !shell);
      if(overlay){
        const rows=Object.entries(world.stats()).map(([id,s])=>id+' '+s.calls+' calls / '+s.triangles+' tris ('+s.tiles+' tiles)');
        overlay.textContent=Math.round(fps)+' fps\n'+renderer.info.render.calls+' total calls\n'+rows.join('\n');
      }
      last=now;
    }
    // Journey lighting owns the shared wetness while WALK is active.
    if(!world.context.journeyActive&&streetRain){
      const wet=Number(streetRain.value==='rain');
      WET.value+=(wet-WET.value)*(1-Math.exp(-dt*2));
    }
    if(world.context.journeyOutdoor&&!parking)parking=world.context.parkingFactory(THREE,world);
    if(parking){
      leaves??=world.context.leafFactory(THREE,world);
      camera.getWorldDirection(pos);parking.tick(x,z,pos.x,pos.z);leaves.tick(x,z,pos.x,pos.z);
    }
    world.animate(dt);
    frames++;
    if(!tick.sample)tick.sample=now;
    if(now-tick.sample>=1000){fps=frames*1000/(now-tick.sample);frames=0;tick.sample=now;}
    raf=requestAnimationFrame(tick);
  }
  async function setEnabled(value){
    enabled=value; button.setAttribute('aria-pressed',String(value));
    if(!value){
      loading.hidden=true;
      leaves?.dispose();leaves=null;
      parking?.dispose();parking=null;
      warming=false;cancelAnimationFrame(raf); world?.setEnabled(false); root.visible=false; setHomeDetail(true);
      streamX=Infinity;streamZ=Infinity;backlog=false;
      onEnabledChange(false);
      tick.previous=0;
      if(saved){controls.maxDistance=saved.max;camera.far=saved.far;camera.updateProjectionMatrix();saved=null;}
      if(overlay)overlay.hidden=true;
      return;
    }
    if(!saved)saved={max:controls.maxDistance,far:camera.far};
    loadingProgress(0,true);loading.hidden=false;
    try{
      if(!pending)pending=retryAsync(prepare).catch(error=>{pending=null;throw error;});
      await pending;
      if(!enabled)return;
      world.setEnabled(true);step=null;warming=true;loadingProgress(0,true);
      onEnabledChange(true);
      if(overlay)overlay.hidden=false;
      last=0;frames=0;tick.sample=0;cancelAnimationFrame(raf);raf=requestAnimationFrame(tick);
    }catch(error){
      console.error('Outdoor world unavailable',error);
      if(enabled){await setEnabled(false);button.title='大環境載入失敗，請再試一次';}
    }
  }
  button.onclick=()=>{
    preferenceTouched=true;const next=!enabled;
    writeWorldPreference(next);setEnabled(next);
  };
  // The first indoor frame is painted before any world requests begin.
  function startDefault(){
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      const start=()=>{if(!preferenceTouched&&!enabled&&readWorldPreference())setEnabled(true);};
      if(globalThis.requestIdleCallback)requestIdleCallback(start,{timeout:1500});
      else setTimeout(start,0);
    }));
  }
  function setOverview(value){
    homeOverview=!!value;
    if(world)world.context.homeOverview=homeOverview;
  }
  function setMobilitySignals(points){
    mobilitySignals=points;
    if(world)world.context.mobilitySignals=points;
  }
  // A seek can move the camera beyond the currently streamed area in one frame. Missing tiles are
  // built within a per-frame budget (at least one tile per call) instead of all at once, so a seek
  // or a zoom-out streams in over the next frames rather than freezing the page.
  function refreshArea(x,z,force=false){
    if(!enabled||!world)return;
    if(force||backlog||Math.hypot(x-streamX,z-streamZ)>90){
      backlog=!world.update(x,z,{budgetMs:frameBudget});streamX=x;streamZ=z;
    }
  }
  // The walk's outdoor preload: build missing tiles around (x,z) with its own budget (Infinity = all now).
  function preloadArea(x,z,budgetMs){
    if(!enabled||!world)return;
    backlog=!world.update(x,z,{budgetMs});streamX=x;streamZ=z;
  }
  async function preloadJourney(options){
    if(!world||!enabled)throw Error('World unavailable');
    const {preloadStreamTiles}=await import('./layers/stream.js');
    return preloadStreamTiles(world.context,world.context.data.stream.tiles.map(t=>t.key),options);
  }
  return {setEnabled,startDefault,setOverview,setMobilitySignals,preloadJourney,preloadArea,refreshArea,get world(){return world;}};
}
