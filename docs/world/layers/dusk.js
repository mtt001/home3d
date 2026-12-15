// Shared dusk state for the outdoor layers. The sky layer drives DUSK from the
// journey period reader; buildings, street lamps and the sky only read it.
// DUSK is a uniform-compatible object so it can be shared by every material
// without extra draw calls or per-tile updates.
export const DUSK={value:0};
export const FADE_SECONDS=1;

// Dusk and night count as lit evenings; morning and daylight do not.
export const duskTarget=period=>period==='dusk'||period==='night'?1:0;

// Linear approach to the target in about one second (smoothstep applied by
// readers where they need an eased curve).
export function stepDusk(dt,target,state=DUSK){
  const step=Math.max(0,Math.min(.25,dt||0))/FADE_SECONDS;
  state.value=state.value<target?Math.min(target,state.value+step):Math.max(target,state.value-step);
  return state.value;
}
export const resetDusk=()=>{DUSK.value=0;};
export const eased=v=>v*v*(3-2*v);

// Deterministic integer hash in [0,1).
export function hash01(a,b=0,c=0,d=0){
  let h=Math.imul(a|0,374761393)^Math.imul(b|0,668265263)^Math.imul(c|0,2246822519)^Math.imul(d|0,3266489917);
  h=Math.imul(h^(h>>>15),2246822519);h=Math.imul(h^(h>>>13),3266489917);h^=h>>>16;
  return (h>>>0)/4294967296;
}

// Lamp heads register their world-space (metre) positions here. The sky layer
// owns the only glow Points and light-pool InstancedMesh that draw them.
const registries=new WeakMap();
export function lampRegistry(context){
  let r=registries.get(context);
  if(!r){r={version:0,sources:new Map()};registries.set(context,r);}
  return r;
}
// items: [{head:[x,y,z], ground:[x,y,z], radius}]. Returns an unregister function.
export function registerLamps(context,items){
  const r=lampRegistry(context),key=Symbol('lamps');
  r.sources.set(key,items);r.version++;
  return ()=>{if(r.sources.delete(key))r.version++;};
}

const CAPACITY=640;
const GLOW_VERTEX=`uniform float uSize,uHeight,uPx; uniform float uNear;
varying float vFar;
void main(){
  vec4 mv=modelViewMatrix*vec4(position,1.0);
  float depth=max(-mv.z,0.5);
  float scale=length(modelViewMatrix[0].xyz);
  float px=uSize*scale*projectionMatrix[1][1]*uHeight*0.5/depth;
  gl_PointSize=clamp(px,9.0*uPx,100.0*uPx);
  vFar=1.0-0.45*smoothstep(uNear,uNear*3.2,depth/scale);
  gl_Position=projectionMatrix*mv;
}`;
const GLOW_FRAGMENT=`uniform float uDusk; varying float vFar;
void main(){
  float d=length(gl_PointCoord-0.5)*2.0;
  float core=smoothstep(0.34,0.0,d), halo=pow(max(1.0-d,0.0),2.4);
  float a=(halo*1.0+core*1.0)*uDusk*vFar;
  vec3 c=mix(vec3(1.0,0.66,0.30),vec3(1.0,0.93,0.74),core);
  gl_FragColor=vec4(c,a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const POOL_VERTEX=`varying vec2 vUv;
void main(){
  vUv=uv;
  gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.0);
}`;
const POOL_FRAGMENT=`uniform float uDusk; varying vec2 vUv;
void main(){
  float d=length(vUv-0.5)*2.0;
  float a=pow(max(1.0-d,0.0),2.0)*0.34*uDusk;
  gl_FragColor=vec4(vec3(1.0,0.68,0.34),a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// One Points draw (glow at each lamp head) plus one InstancedMesh draw (soft
// ground pool). Both are hidden entirely while the dusk fade is at zero.
export function createLampGlow(T,context){
  const group=new T.Group(),reg=lampRegistry(context);
  const pos=new Float32Array(CAPACITY*3);
  const geometry=new T.BufferGeometry();
  const attribute=new T.BufferAttribute(pos,3);attribute.setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('position',attribute);geometry.setDrawRange(0,0);
  const glowMaterial=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{uSize:{value:2.1},uHeight:{value:1000},uPx:{value:1},uNear:{value:60},uDusk:DUSK},
    vertexShader:GLOW_VERTEX,fragmentShader:GLOW_FRAGMENT
  });
  const points=new T.Points(geometry,glowMaterial);
  points.frustumCulled=false;points.renderOrder=20;
  const size=new T.Vector2();
  points.onBeforeRender=renderer=>{
    renderer.getDrawingBufferSize(size);
    glowMaterial.uniforms.uHeight.value=size.y;
    glowMaterial.uniforms.uPx.value=renderer.getPixelRatio();
  };
  const disc=new T.CircleGeometry(1,24).rotateX(-Math.PI/2);
  const poolMaterial=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3,
    uniforms:{uDusk:DUSK},vertexShader:POOL_VERTEX,fragmentShader:POOL_FRAGMENT
  });
  const pool=new T.InstancedMesh(disc,poolMaterial,CAPACITY);
  pool.count=0;pool.frustumCulled=false;pool.renderOrder=10;
  group.add(pool,points);group.visible=pool.visible=points.visible=false;group.userData.duskGlow=true;
  pool.userData.duskGlow=points.userData.duskGlow=true;
  let seen=-1;
  const m=new T.Matrix4();
  function sync(){
    seen=reg.version;let n=0;
    for(const items of reg.sources.values())for(const lamp of items){
      if(n>=CAPACITY)break;
      pos[n*3]=lamp.head[0];pos[n*3+1]=lamp.head[1];pos[n*3+2]=lamp.head[2];
      const r=lamp.radius??3.6;
      m.makeScale(r,1,r).setPosition(lamp.ground[0],lamp.ground[1]+.05,lamp.ground[2]);
      pool.setMatrixAt(n,m);n++;
    }
    geometry.setDrawRange(0,n);pool.count=n;
    attribute.needsUpdate=true;pool.instanceMatrix.needsUpdate=true;
  }
  return {group,update(){
    group.visible=pool.visible=points.visible=DUSK.value>.004;
    if(group.visible&&seen!==reg.version)sync();
  },dispose(){
    geometry.dispose();glowMaterial.dispose();disc.dispose();poolMaterial.dispose();pool.dispose();
  }};
}

// A few hundred pinpoints in the upper dome, one Points draw. The caller adds
// it to the sky mesh so it follows the camera and is covered by the ridges.
export function createStars(T){
  const n=170,pos=new Float32Array(n*3),seed=new Float32Array(n);
  for(let i=0;i<n;i++){
    const az=hash01(i,1)*Math.PI*2,y=.28+.72*Math.pow(hash01(i,2),.8);
    const r=Math.sqrt(1-y*y)*1000;
    pos[i*3]=Math.cos(az)*r;pos[i*3+1]=y*1000;pos[i*3+2]=Math.sin(az)*r;
    seed[i]=hash01(i,3);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(pos,3));
  g.setAttribute('seed',new T.BufferAttribute(seed,1));
  const material=new T.ShaderMaterial({
    // Not transparent: stay in the opaque pass so the ridges and clouds, which
    // draw after the sky, cover the stars instead of being drawn over by them.
    transparent:false,depthWrite:false,depthTest:false,blending:T.AdditiveBlending,
    uniforms:{uDusk:DUSK,uPx:{value:1}},
    vertexShader:`attribute float seed; uniform float uPx; varying float vA;
      void main(){
        vA=0.35+0.65*seed;
        gl_PointSize=(1.6+1.6*seed)*uPx;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
      }`,
    fragmentShader:`uniform float uDusk; varying float vA;
      void main(){
        float d=length(gl_PointCoord-0.5)*2.0;
        float a=smoothstep(1.0,0.2,d)*vA*smoothstep(0.35,1.0,uDusk)*0.9;
        gl_FragColor=vec4(vec3(1.0,0.96,0.88),a);
        #include <colorspace_fragment>
      }`
  });
  const stars=new T.Points(g,material);
  stars.frustumCulled=false;stars.renderOrder=-10000;
  stars.onBeforeRender=renderer=>{material.uniforms.uPx.value=renderer.getPixelRatio();};
  stars.visible=false;
  return {stars,update(){stars.visible=DUSK.value>.35;},dispose(){g.dispose();material.dispose();}};
}
