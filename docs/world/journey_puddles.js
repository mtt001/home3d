import * as duskLights from './layers/dusk.js';

// Puddle decals for the rain: one InstancedMesh, one shared shader material, no lights. Puddles sit on a
// deterministic 5 m world grid around the walker, so the same puddles come back when you return. A puddle only
// shows where it lies on the surface (anything higher, e.g. a tiled pavement, hides it through the depth test).
// The shader darkens the ground and mirrors the warm glow of the nearest lamps (positions fed each frame).
const CAPACITY=140,CELL=5,REACH=40,LAMPS=4;
const VERTEX=`varying vec2 vUv; varying vec3 vPos;
void main(){
  vUv=uv;
  vec4 w=modelMatrix*instanceMatrix*vec4(position,1.0);
  vPos=w.xyz;
  gl_Position=projectionMatrix*viewMatrix*w;
}`;
const FRAGMENT=`uniform float uWet,uDusk; uniform vec4 uLamp[${LAMPS}]; varying vec2 vUv; varying vec3 vPos;
void main(){
  float d=length(vUv-0.5)*2.0;
  float edge=smoothstep(1.0,0.5,d);
  float g=0.0;
  for(int i=0;i<${LAMPS};i++){
    vec2 q=vPos.xz-uLamp[i].xz;
    g+=uLamp[i].w/(1.0+dot(q,q)/160000.0);
  }
  g=clamp(g,0.0,1.4)*uDusk;
  vec3 c=mix(vec3(0.03,0.04,0.06),vec3(1.0,0.72,0.42),clamp(g*0.7,0.0,0.9));
  float a=edge*(0.42+0.3*g)*clamp(uWet,0.0,1.0);
  gl_FragColor=vec4(c,a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
export function createPuddles({THREE:T,root,context,cx,cy,lights}){
  const disc=new T.CircleGeometry(1,16).rotateX(-Math.PI/2);
  const uLamp=Array.from({length:LAMPS},()=>new T.Vector4());
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-4,
    uniforms:{uWet:duskLights.WET??{value:0},uDusk:duskLights.DUSK??{value:0},uLamp:{value:uLamp}},
    vertexShader:VERTEX,fragmentShader:FRAGMENT
  });
  const mesh=new T.InstancedMesh(disc,material,CAPACITY);
  mesh.count=0;mesh.frustumCulled=false;mesh.renderOrder=9;mesh.visible=false;root.add(mesh);
  const m=new T.Matrix4();
  let lx=Infinity,lz=Infinity;
  function rebuild(wx,wz){
    lx=wx;lz=wz;let n=0;
    const i0=Math.floor((wx-REACH)/CELL),i1=Math.floor((wx+REACH)/CELL),j0=Math.floor((wz-REACH)/CELL),j1=Math.floor((wz+REACH)/CELL);
    for(let i=i0;i<=i1&&n<CAPACITY;i++)for(let j=j0;j<=j1&&n<CAPACITY;j++){
      if(duskLights.hash01(i,j,71)>.34)continue;
      const x=(i+.15+.7*duskLights.hash01(i,j,72))*CELL,z=(j+.15+.7*duskLights.hash01(i,j,73))*CELL;
      if(Math.hypot(x-wx,z-wz)>REACH)continue;
      const y=context.ground(x,z)+.13,s=context.transform.worldToScene(x,y,z,cx,cy);
      // Slightly oval, turned at random; radius 0.6 to 1.9 m, in centimetres.
      const r=60+130*duskLights.hash01(i,j,74),k=.55+.45*duskLights.hash01(i,j,75),yaw=duskLights.hash01(i,j,76)*Math.PI;
      m.makeRotationY(yaw).scale({x:r,y:1,z:r*k}).setPosition(s[0],s[1],s[2]);
      mesh.setMatrixAt(n++,m);
    }
    mesh.count=n;mesh.instanceMatrix.needsUpdate=true;
  }
  return {
    mesh,
    // wx,wz: walker in world metres. wet: 0..1.
    update(wx,wz,wet){
      mesh.visible=wet>.01;
      if(!mesh.visible)return;
      if(Math.hypot(wx-lx,wz-lz)>CELL)rebuild(wx,wz);
      for(let i=0;i<LAMPS;i++){
        const l=lights[i];
        if(l&&l.intensity>0)uLamp[i].set(l.position.x,l.position.y,l.position.z,1);else uLamp[i].set(0,0,0,0);
      }
    },
    dispose(){root.remove(mesh);disc.dispose();material.dispose();mesh.dispose();}
  };
}
