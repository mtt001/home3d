// A circuit around the outside of a flower, returning to its first pad.
// The flight, wing amplitude and bank all ease to rest before the next lap.
export function skimmerPose(out,age,bed){
  const t=age%10,phase=Math.max(0,Math.min(1,(t-2)/8));
  const arc=2*Math.PI*phase*phase*(3-2*phase);
  const lift=Math.sin(phase*Math.PI)**2;
  const a=bed.angle+arc;
  const r=.245*bed.scale+lift*(.19+.085*Math.sin(arc*2));
  out.x=bed.x+r*Math.cos(a);
  out.z=bed.z+r*Math.sin(a);
  out.y=.039+lift*(.215+.04*Math.sin(arc*3)+.011*Math.sin(age*8));
  out.yaw=-a+.32*lift*Math.sin(2*arc);
  out.bank=.23*lift*Math.sin(arc);
  out.flap=.12+.045*Math.sin(2*age)+Math.min(1,lift*6)*.46*Math.sin(2*Math.PI*9*age);
  return out;
}

// A single translucent batch includes the projected silhouettes. The shadow
// lies below the pad, so it disappears naturally as the feet touch down.
export function dragonflies(T,beds){
  if(!beds.length)return null;
  const vertices=[],colors=[],tint=new T.Color(),pose={};
  function tri(a,b,c,color,alpha=1,wing=0){
    tint.setHex(color);
    for(const p of [a,b,c]){
      vertices.push({x:p[0],y:p[1],z:p[2],wing});
      colors.push(tint.r,tint.g,tint.b,alpha);
    }
  }
  for(const bed of beds){
    bed.start=vertices.length;
    const blue=bed.blue?0x15cfc7:0xff6a31,dark=bed.blue?0x133e5c:0x852c23;
    for(const s of [-1,1]){
      for(const j of [-1,1]){
        const root=[s*.004,0,j*.007],tip=[s*.091,0,j*.033];
        const front=[s*.068,.002,j*.036],back=[s*.059,0,j*.009];
        tri(root,front,tip,0xb3f4ff,.72,j);
        tri(root,tip,back,0xe0ffff,.54,j);
        tri(root,front,[s*.068,.002,j*.033],0x315564,.88,j);
        tri(front,tip,[s*.076,0,j*.028],dark,.94,j);
        tri(root,back,[s*.06,0,j*.012],0x518d9c,.76,j);
        tri([0,-.002,j*.005],[s*.015,-.021,j*.014],[s*.004,-.003,j*.005],0x192f38);
      }
      tri([0,0,.014],[s*.01,.003,.024],[s*.011,.008,.013],0x102937);
      tri([0,.008,.013],[s*.01,.003,.024],[s*.011,.008,.013],0x54ede1);
    }
    // Tapered, banded abdomen and thorax with a bright dorsal stripe.
    const sections=[[-.081,.001],[-.075,.004],[-.055,.003],[-.05,.004],
      [-.034,.004],[-.029,.004],[-.012,.005],[-.007,.009],[.011,.01],[.019,.004]];
    for(let i=1;i<sections.length;i++){
      const [z,r]=sections[i-1],[w,h]=sections[i];
      for(const s of [-1,1]){
        const a=[0,r,z],b=[s*r,0,z],c=[0,h,w],d=[s*h,0,w];
        const color=i%2?dark:blue;
        tri(a,b,c,color);tri(c,b,d,color);
        tri(b,d,[0,-h,w],dark);tri(b,[0,-h,w],[0,-r,z],dark);
      }
    }
    bed.end=vertices.length;
  }
  const n=vertices.length,geo=new T.BufferGeometry();
  const position=new T.BufferAttribute(new Float32Array(n*6),3).setUsage(T.DynamicDrawUsage);
  const rgba=new T.BufferAttribute(new Float32Array(n*8),4);
  for(let i=0;i<n;i++)rgba.setXYZW(i,.005,.019,.024,colors[i*4+3]*.32);
  rgba.array.set(colors,n*4);
  geo.setAttribute('position',position);geo.setAttribute('color',rgba);
  const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,transparent:true,
    depthWrite:false,side:T.DoubleSide,opacity:0}));
  mesh.name='Lily skimmers';mesh.frustumCulled=false;mesh.material.forceSinglePass=true;
  mesh.visible=false;
  return {mesh,update(age,dt,night,rain){
    const mat=mesh.material;
    mat.opacity+=((night||rain?0:1)-mat.opacity)*-Math.expm1(-dt*3);
    mesh.visible=mat.opacity>.003;
    if(!mesh.visible)return;
    for(const bed of beds){
      const p=skimmerPose(pose,age+bed.delay,bed);
      const c=Math.cos(p.yaw),s=Math.sin(p.yaw);
      const left=p.flap-p.bank,right=p.flap+p.bank;
      const lc=Math.cos(left),ls=Math.sin(left),rc=Math.cos(right),rs=Math.sin(right);
      for(let i=bed.start;i<bed.end;i++){
        const v=vertices[i];
        const x=v.wing?v.x*(v.x<0?lc:rc):v.x;
        const y=v.y+(v.wing?Math.abs(v.x)*(v.x<0?ls:rs):0);
        const wx=p.x+c*x+s*v.z,wz=p.z-s*x+c*v.z;
        position.setXYZ(i,wx+.23*p.y,.011,wz+.12*p.y);
        position.setXYZ(i+n,wx,p.y+y,wz);
      }
    }
    position.needsUpdate=true;
  }};
}
