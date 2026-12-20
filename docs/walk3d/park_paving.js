// One seamless 2 m square. Honey-coloured cut stone, staggered joints,
// narrower edge courses and a small amount of mineral grain.
export function stonePattern(ctx){
  let seed=53;
  const rnd=()=>((seed=seed*16807%2147483647)/2147483647);
  const palette=['#bea685','#c6af90','#c4ab8b','#bda280','#cbb494','#c6ad8c'];
  ctx.fillStyle='#88765f';ctx.fillRect(0,0,512,512);
  function stone(x,y,w,h,edge){
    ctx.fillStyle=edge?'#b9a48a':'#e0ceb1';ctx.fillRect(x+1,y+1,w-2,h-2);
    ctx.fillStyle=edge?'#89745c':'#a08a6d';ctx.fillRect(x+2,y+2,w-3,h-3);
    ctx.fillStyle=edge?['#a58f72','#a28d72','#998569'][Math.floor(rnd()*3)]:palette[Math.floor(rnd()*6)];
    ctx.fillRect(x+2,y+2,w-5,h-5);
  }
  for(let row=0;row<8;row++){
    for(let col=0;col<4+(row%2);col++){
      const x=Math.max(0,col*112-(row%2)*56);
      stone(32+x,row*64,Math.min(448-x,row%2&&col===0?56:112),64,false);
    }
  }
  for(const x of [0,480])for(let i=0;i<4;i++)stone(x,i*128,32,128,true);
  for(let i=0;i<13500;i++){
    ctx.fillStyle=i%2?'rgba(255,251,218,.18)':'rgba(79,52,37,.13)';
    ctx.fillRect(Math.floor(512*rnd()),Math.floor(512*rnd()),1+Math.floor(2*rnd()),1);
  }
}

// Use the existing footway knots and width. Shared cross sections join the
// two edges through bends without overlapping tiles or a break in the UVs.
export function pavingStrip(T,road,index,ground){
  const points=road.p.slice(Math.max(0,index-2),index+5);
  const positions=[],uv=[],indices=[],half=road.w/2;
  let distance=0;
  function normal(a,b){
    const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
    return [-dz/len,dx/len,len];
  }
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],n=normal(a,b);
    const end=i+1<points.length?normal(b,points[i+1]):n;
    const m=half/(1+n[0]*end[0]+n[1]*end[1]);
    const prev=i>1?normal(points[i-2],a):n;
    const k=half/(1+n[0]*prev[0]+n[1]*prev[1]);
    const steps=Math.ceil(n[2]/.6);
    for(let j=i===1?0:1;j<=steps;j++){
      const t=j/steps;
      const dx=(1-t)*k*(n[0]+prev[0])+t*m*(n[0]+end[0]);
      const dz=(1-t)*k*(n[1]+prev[1])+t*m*(n[1]+end[1]);
      const base=positions.length/3;
      for(const side of [-1,1]){
        const x=a[0]+(b[0]-a[0])*t+side*dx,z=a[1]+(b[1]-a[1])*t+side*dz;
        positions.push(x,ground(x,z)+.074,z);
        uv.push((side+1)/2,(distance+t*n[2])/road.w);
      }
      if(base)indices.push(base-2,base-1,base,base,base-1,base+1);
    }
    distance+=n[2];
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);geo.computeVertexNormals();
  return geo;
}

export function parkPaving(T,roads,meadow,ground){
  const matches=([x,z])=>Math.hypot(x-meadow.x,z-meadow.z)<.05;
  const road=roads.find(r=>r.k==='footway'&&!r.br&&r.p.some(matches));
  if(!road||!globalThis.document)return null;
  const index=road.p.findIndex(matches);
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=512;
  const ctx=canvas.getContext('2d');
  if(!ctx)return null;
  stonePattern(ctx);
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;map.wrapT=T.RepeatWrapping;
  const mesh=new T.Mesh(pavingStrip(T,road,index,ground),new T.MeshLambertMaterial({map,transparent:true,opacity:0,depthWrite:false}));
  mesh.renderOrder=-1; // lay the stone down before transparent contact shadows
  mesh.name='Lakeside paving';
  mesh.userData.rain=wetStone(T,mesh.material);
  mesh.userData.poolAt=uv=>poolDepth(uv,mesh.userData.rain.wet);
  return mesh;
}

// Coordinates follow the mapped strip, including bends. Keep the shallow
// pools independent of the periodic drop field to avoid rows of identical marks.
export function wetStone(T,material){
  const state=new T.Vector3();
  material.customProgramCacheKey=()=>'walk-lakeside-rain-1';
  material.onBeforeCompile=shader=>{
    const marker='#include <opaque_fragment>';
    if(!shader.fragmentShader.includes(marker))return;
    shader.uniforms.stoneRain={value:state};
    shader.fragmentShader=`uniform vec3 stoneRain;
    float rainRing(vec2 delta,float age,float pixel){
      float radius=age*(.21-.045*age);
      float d=length(delta)-radius;
      float width=max(.004,pixel);
      float rim=1.-smoothstep(0.,width,abs(d));
      float echo=1.-smoothstep(0.,width,abs(d+.025));
      return (rim+.45*echo)*smoothstep(0.,.09,age)*(1.-age)*(1.-smoothstep(.005,.018,pixel));
    }
    `+shader.fragmentShader.replace(marker,`
    float wetStoneAmount=stoneRain.y;
    if(wetStoneAmount>.001){
      vec2 pathM=vMapUv*2.;
      float lane=step(1.,pathM.x);
      float station=pathM.y*.76+lane*.48;
      float cell=floor(station)+lane*17.;
      float seed=fract(cell*.618034+.21);
      vec2 q=vec2(pathM.x-lane-.5-(seed-.5)*.23,(fract(station)-.5)/.76);
      // Overlap long and short undulations across the strip. A shallow
      // crown leaves more standing water along the edges of the path.
      vec2 w=pathM;
      float relief=${reliefGLSL};
      float fill=smoothstep(.08,.94,wetStoneAmount);
      float basin=relief+.37*abs(w.x-1.)-.38;
      float film=smoothstep(-.11,.13,basin+fill-1.)*smoothstep(0.,.09,min(w.x,2.-w.x));
      float slope=1.-abs(dot(normal,normalize(vViewPosition)));
      float pixel=length(fwidth(pathM));
      vec3 cloud=mix(vec3(.34,.48,.56),vec3(.053,.095,.17),stoneRain.z);
      vec3 damp=outgoingLight*vec3(.56,.62,.68);
      damp+=cloud*(.04+.24*slope*slope);
      float t=stoneRain.x;
      float rings=rainRing(q-vec2(.063,-.085),fract(t*1.33+seed),pixel)
        +rainRing(q+vec2(.071,.13),fract(t*1.07+seed*3.),pixel);
      vec3 pool=mix(damp,cloud,.23+.34*slope);
      pool+=vec3(.37,.46,.51)*rings*(1.-stoneRain.z*.57);
      outgoingLight=mix(outgoingLight,mix(damp,pool,film),wetStoneAmount);
    }
    `+marker);
  };
  function update(dt,wet,dusk){
    if(wet>.001)state.x+=dt;
    state.y=update.wet=wet;state.z=dusk;
  }
  update.wet=0;return update;
}

// Share the surface harmonics with the CPU contact test. UVs are in
// two-metre units and remain continuous across the strip's bends.
const waves=[[.29,4.9,3.4],[.23,9.1,-2.7],[.17,6.2,-8.9],[.085,17.3,15.2],
  [.048,33,-25],[.027,50,59]];
const cosine=i=>i===1||i===4;
const reliefGLSL=waves.map(([a,x,y],i)=>
  `${a}*${cosine(i)?'cos':'sin'}(dot(w,vec2(${x.toFixed(1)},${y.toFixed(1)})))`).join('+');
function smooth(lo,hi,v){
  const t=Math.min(1,Math.max(0,(v-lo)/(hi-lo)));
  return t*t*(3-2*t);
}
export function poolDepth(uv,wet){
  const x=uv.x*2,y=uv.y*2;
  let basin=.37*Math.abs(x-1)-.38;
  for(const [i,[a,u,v]] of waves.entries())basin+=a*(cosine(i)?Math.cos:Math.sin)(u*x+v*y);
  return smooth(-.11,.13,basin+smooth(.08,.94,wet)-1)*smooth(0,.09,Math.min(x,2-x))*wet;
}
