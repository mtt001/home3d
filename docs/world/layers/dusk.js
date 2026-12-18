// Shared dusk state for the outdoor layers. The sky layer drives DUSK from the
// journey period reader; buildings, street lamps and the sky only read it.
// DUSK is a uniform-compatible object so it can be shared by every material
// without extra draw calls or per-tile updates.
export const DUSK={value:0};
export const FADE_SECONDS=1;
// Rain wetness 0..1 (written by the journey lighting). Lamp halos, ground pools and headlight pools swell in the wet.
export const WET={value:0};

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
// Current sky colours (linear RGB arrays, uniform-compatible) written by the
// sky layer each frame and read by the lake for its sky reflection.
export const SKY_TINT={top:{value:[.35,.6,.83]},horizon:{value:[.8,.89,.94]}};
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

const CAPACITY=900;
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
const GLOW_FRAGMENT=`uniform float uDusk,uWet; varying float vFar;
void main(){
  float d=length(gl_PointCoord-0.5)*2.0;
  float core=smoothstep(0.34,0.0,d), halo=pow(max(1.0-d,0.0),2.4);
  float a=(halo*(1.0+0.7*uWet)+core*1.0)*uDusk*vFar;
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
const POOL_FRAGMENT=`uniform float uDusk,uWet; varying vec2 vUv;
void main(){
  float d=length(vUv-0.5)*2.0;
  float a=pow(max(1.0-d,0.0),1.7)*(0.46+0.34*uWet)*uDusk;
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
    uniforms:{uSize:{value:2.1},uHeight:{value:1000},uPx:{value:1},uNear:{value:60},uDusk:DUSK,uWet:WET},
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
    uniforms:{uDusk:DUSK,uWet:WET},vertexShader:POOL_VERTEX,fragmentShader:POOL_FRAGMENT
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

// Drive a mesh's material from the shared DUSK fade at render time (no extra
// draw calls, no per-layer update hook). fn receives the eased fade 0..1 and
// runs once at build time too, so a layer built during the evening starts lit.
export function duskDrive(mesh,fn){
  const prev=mesh.onBeforeRender;
  mesh.onBeforeRender=function(...args){fn(eased(DUSK.value));prev?.apply(this,args);};
  fn(eased(DUSK.value));
  return mesh;
}
// Emissive ramp on an existing lamp material: `from` in the morning, `to` at dusk.
export function duskEmissive(mesh,material,from,to,extra){
  return duskDrive(mesh,e=>{
    material.emissiveIntensity=from*(1-e)+to*e;
    extra?.(e);
  });
}
// Dusk-driven emissive on the material itself (shader uniform, no onBeforeRender), so it survives static
// batching that re-parents or merges meshes and still adds no draw call. `from`/`to` scale the emissive colour.
export function duskMaterialEmissive(material,from,to){
  const prior=material.onBeforeCompile;
  material.onBeforeCompile=function(shader,...rest){
    prior?.call(this,shader,...rest);
    shader.uniforms.uDuskE=DUSK;shader.uniforms.uEmFrom={value:from};shader.uniforms.uEmTo={value:to};
    shader.fragmentShader='uniform float uDuskE,uEmFrom,uEmTo;\n'+shader.fragmentShader.replace(
      'vec3 totalEmissiveRadiance = emissive;','vec3 totalEmissiveRadiance = emissive*mix(uEmFrom,uEmTo,uDuskE*uDuskE*(3.0-2.0*uDuskE));');
  };
  material.customProgramCacheKey=()=>'dusk-em-'+from+'-'+to;
  material.needsUpdate=true;
  return material;
}
// Lamp registry entry from plan centimetres (layers whose group sits at
// planToWorld(0,0) with altitude-grade as base). Heights are plan cm.
export function planLamp(transform,x,y,z,groundY,radius=2){
  const [wx,wz]=transform.planToWorld(x,z),base=transform.altitude-transform.gradeCm/100;
  return {head:[wx,base+y*.01,wz],ground:[wx,base+groundY*.01,wz],radius};
}

// Headlights and tail lights for instanced vehicles: one Points draw (four
// pinpoints per car) plus one InstancedMesh draw (a faint pool on the road
// ahead). Both stay hidden while the dusk fade is at zero.
const VEHICLE_VERTEX=`attribute vec3 aColor; attribute float aSize; uniform float uHeight,uPx; varying vec3 vColor;
void main(){
  vColor=aColor;
  vec4 mv=modelViewMatrix*vec4(position,1.0);
  float depth=max(-mv.z,0.5);
  float px=aSize*projectionMatrix[1][1]*uHeight*0.5/depth;
  gl_PointSize=clamp(px,6.0*uPx,90.0*uPx);
  gl_Position=projectionMatrix*mv;
}`;
const VEHICLE_FRAGMENT=`uniform float uDusk; varying vec3 vColor;
void main(){
  float d=length(gl_PointCoord-0.5)*2.0;
  float a=(pow(max(1.0-d,0.0),2.2)+smoothstep(0.3,0.0,d))*uDusk;
  gl_FragColor=vec4(vColor,a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const BEAM_FRAGMENT=`uniform float uDusk,uWet; varying vec2 vUv;
void main(){
  float d=length(vUv-0.5)*2.0;
  float a=pow(max(1.0-d,0.0),1.4)*(0.42+0.3*uWet)*uDusk;
  gl_FragColor=vec4(vec3(1.0,0.9,0.62),a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
export function createVehicleLights(T,capacity){
  const n=capacity*4,pos=new Float32Array(n*3).fill(0),col=new Float32Array(n*3),size=new Float32Array(n);
  const geometry=new T.BufferGeometry(),position=new T.BufferAttribute(pos,3);
  position.setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('position',position);
  geometry.setAttribute('aColor',new T.BufferAttribute(col,3));
  geometry.setAttribute('aSize',new T.BufferAttribute(size,1));
  const material=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{uHeight:{value:1000},uPx:{value:1},uDusk:DUSK},vertexShader:VEHICLE_VERTEX,fragmentShader:VEHICLE_FRAGMENT});
  const points=new T.Points(geometry,material);
  points.frustumCulled=false;points.renderOrder=21;points.visible=false;
  const view=new T.Vector2();
  points.onBeforeRender=renderer=>{
    renderer.getDrawingBufferSize(view);
    material.uniforms.uHeight.value=view.y;material.uniforms.uPx.value=renderer.getPixelRatio();
  };
  const disc=new T.CircleGeometry(1,24).rotateX(-Math.PI/2);
  const beamMaterial=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3,
    uniforms:{uDusk:DUSK,uWet:WET},vertexShader:POOL_VERTEX,fragmentShader:BEAM_FRAGMENT});
  const pool=new T.InstancedMesh(disc,beamMaterial,capacity);
  pool.frustumCulled=false;pool.renderOrder=11;pool.visible=false;
  const m=new T.Object3D(),head=[1,.93,.72],tail=[1,.1,.06];
  const group=new T.Group();group.add(pool,points);group.visible=false;
  const api={group,points,pool,
    // x,y,z: car origin; yaw: heading about +Y (local +Z forward); front/back:
    // light distances along the car; half: lateral spacing; reach/wid: beam pool.
    place(i,{x,y,z,yaw,front,back,half,reach,wid,ly=.7,pitch=0}){
      const s=Math.sin(yaw),c=Math.cos(yaw);
      const sp=Math.sin(pitch),cp=Math.cos(pitch);
      for(let k=0;k<4;k++){
        const lx=(k%2?half:-half),lz=k<2?front:-back,j=i*4+k;
        const along=lz*cp+ly*sp;
        pos[j*3]=x+lx*c+along*s;pos[j*3+1]=y+ly*cp-lz*sp;pos[j*3+2]=z-lx*s+along*c;
        const rgb=k<2?head:tail;col.set(rgb,j*3);size[j]=k<2?1.25:.8;
      }
      const mid=front+reach*.5;
      m.position.set(x+s*mid*cp,y+.08-mid*sp,z+c*mid*cp);
      m.rotation.set(pitch,yaw,0,'YXZ');m.scale.set(wid,1,reach*.5);m.updateMatrix();pool.setMatrixAt(i,m.matrix);
    },
    hide(i){
      for(let k=0;k<4;k++)pos[(i*4+k)*3+1]=-1e4;
      m.position.set(0,-1e4,0);m.rotation.set(0,0,0);m.scale.set(0,0,0);m.updateMatrix();pool.setMatrixAt(i,m.matrix);
    },
    commit(){
      position.needsUpdate=true;geometry.attributes.aColor.needsUpdate=true;geometry.attributes.aSize.needsUpdate=true;
      pool.instanceMatrix.needsUpdate=true;
    },
    // True while the lights are visible, i.e. while positions are worth updating.
    update(){group.visible=pool.visible=points.visible=DUSK.value>.004;return group.visible;},
    dispose(){geometry.dispose();material.dispose();disc.dispose();beamMaterial.dispose();pool.dispose();}
  };
  return api;
}
