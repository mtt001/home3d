// Link new shader programs off the main thread (KHR_parallel_shader_compile)
// before the first draw that needs them. While they link, the caller draws
// nothing, so the canvas keeps its previous frame and input stays responsive.
export const MAX_HOLD_MS=10000;      // before anything is on screen; the boot note covers it
export const MAX_FREEZE_MS=1500;     // later a still picture soon looks like a crash
export const REST_MS=5000;           // after a freeze ran out, draw freely for a while
const MAX_STATES=8;
export const SLICE_MS=10;             // building shader text blocks: a walk's 110 programs at once took over 100 ms
export const BATCH=8;               // out-of-view meshes linked per frame; all at once took 100-200 ms

export function createCompileGate(T,renderer,{now=()=>performance.now(),onHold=()=>{}}={}){
  const supported=renderer.extensions.has('KHR_parallel_shader_compile');
  // Any non-null target compiles the linear-output variant used by the indoor post pass.
  const linear=supported?new T.WebGLRenderTarget(1,1):null;
  const states=new Map(),waiting=new Set(),meshes=[],fresh=[],unseen=[];
  const frustum=new T.Frustum(),matrix=new T.Matrix4();
  let lights='',since=null,held=false,drawn=false,restUntil=-Infinity;
  const collect=o=>{
    if(o.isLight)lights+=o.type+(o.castShadow?'*':'')+',';
    else if(o.material)meshes.push(o);
  };
  const version=m=>Array.isArray(m)?m.reduce((n,x)=>n+x.version,0):m.version;
  let batch=fresh;
  const proxy={traverse:visit=>batch.forEach(visit),traverseVisible(){}};
  function hold(value){if(held!==value){held=value;onHold(value);}drawn||=!value;return !value;}

  return function ready(scene,camera,offscreen=false){
    if(!supported)return true;
    lights='';meshes.length=fresh.length=unseen.length=0;
    scene.traverseVisible(collect);
    // Each of these selects another program for every material.
    const key=[offscreen,renderer.shadowMap.enabled,!!scene.fog,!!scene.environment,lights].join('|');
    let seen=states.get(key);
    if(!seen){
      if(states.size>=MAX_STATES)states.delete(states.keys().next().value);
      states.set(key,seen=new WeakMap());
    }
    // Only what this camera can draw holds the frame back. The rest is linked
    // afterwards in the same background queue, ready before the view turns.
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    for(const o of meshes){
      const last=seen.get(o);
      if(last&&last.material===o.material&&last.version===version(o.material))continue;
      (!o.frustumCulled||frustum.intersectsObject(o)?fresh:unseen).push(o);
    }
    function link(list){
      const target=renderer.getRenderTarget();
      try{
        renderer.setRenderTarget(offscreen?linear:null);
        batch=list;renderer.compile(proxy,camera,scene);
      }finally{renderer.setRenderTarget(target);}
      // compile() bumps the version of transparent double-sided materials.
      for(const o of list)seen.set(o,{material:o.material,version:version(o.material)});
    }
    let left=0;
    if(fresh.length){
      const programs=renderer.info.programs,before=new Set(programs);
      // Once there is a picture, a large batch is spread over frames: the page keeps answering meanwhile.
      const start=now(),whole=!drawn||start<restUntil||since!==null&&start-since>=MAX_FREEZE_MS;
      if(whole)link(fresh);
      else for(let i=0;i<fresh.length;i+=BATCH){
        link(fresh.slice(i,i+BATCH));
        if(now()-start>=SLICE_MS){left=Math.max(0,fresh.length-i-BATCH);break;}
      }
      for(const program of programs)if(!before.has(program))waiting.add(program);
    }
    for(const program of waiting)if(program.isReady())waiting.delete(program);
    if(!waiting.size&&!left){
      since=null;
      if(unseen.length)link(unseen.length>BATCH?unseen.slice(0,BATCH):unseen);
      return hold(false);
    }
    since??=now();
    // A lost context or a stream of new tiles must not freeze the view.
    const time=now();
    if(time>=restUntil&&time-since<(drawn?MAX_FREEZE_MS:MAX_HOLD_MS))return hold(true);
    if(time>=restUntil)restUntil=time+REST_MS;
    waiting.clear();since=null;return hold(false);
  };
}
