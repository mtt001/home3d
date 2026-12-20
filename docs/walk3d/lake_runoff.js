// Local times in seconds. Each path follows one radial edge of the pad
// mesh, then continues beyond the rim to a fixed impact on the lake.
const clamp=t=>Math.max(0,Math.min(1,t));
const smooth=t=>{const u=clamp(t);return u*u*(3-2*u);};
export function runoffPose(out,t,path){
  const {mid,edge}=path,slide=clamp((t-.41)/.64),fall=clamp((t-1.05)/.096);
  const f=.48+.52*slide*slide+.18*fall;
  out.x=mid[0]+(edge[0]-mid[0])*f;
  out.z=mid[2]+(edge[2]-mid[2])*f;
  const leaf=mid[1]+(edge[1]-mid[1])*Math.min(1,f);
  out.y=leaf*(1-fall*fall)+.29*(1-clamp(t/.24)**2);
  out.splash=clamp((t-.24)/.31);
  out.roll=smooth((t-.24)/.21);
  out.ring=clamp((t-1.146)/1.02);
  return out;
}

export function padRunoff(T,paths){
  const steps=20,dirs=[];
  for(let i=0;i<steps;i++){
    const a=i*2*Math.PI/steps;
    dirs.push([Math.cos(a),Math.sin(a)]);
  }
  // Per sector: three bead triangles, two crown triangles, two ring
  // triangles and a pair for an occasional detached spray droplet.
  const capacity=paths.length*steps*9*3,geo=new T.BufferGeometry();
  const xyz=new T.BufferAttribute(new Float32Array(capacity*3),3).setUsage(T.DynamicDrawUsage);
  const rgba=new T.BufferAttribute(new Float32Array(capacity*4),4).setUsage(T.DynamicDrawUsage);
  geo.setAttribute('position',xyz);geo.setAttribute('color',rgba);
  const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({side:T.DoubleSide,transparent:true,
    vertexColors:true,depthWrite:false,opacity:0}));
  mesh.material.forceSinglePass=true;mesh.name='Lily rain and runoff';mesh.visible=false;
  mesh.frustumCulled=false;
  const p={},palette=[0x2d716a,0x6ac7bf,0xc3faff,0xffffff].map(c=>new T.Color(c));
  let count=0;
  function point(i,r,y,color,alpha){
    const d=dirs[i%steps],c=palette[color];
    xyz.setXYZ(count,p.x+d[0]*r,y,p.z+d[1]*r);
    rgba.setXYZW(count++,c.r,c.g,c.b,alpha);
  }
  function band(i,r,y,s,h,color,alpha,next=h){
    point(i,r,y,color,alpha);point(i+1,r,y,color,alpha);point(i,s,h,color,alpha);
    point(i+1,r,y,color,alpha);point(i+1,s,next,color,alpha);point(i,s,h,color,alpha);
  }
  return {mesh,update(age,dt,night,rain,bob){
    const mat=mesh.material;
    mat.opacity+=((rain?(night ? .45 : 1):0)-mat.opacity)*-Math.expm1(-dt*4);
    mesh.visible=mat.opacity>.003;
    if(!mesh.visible)return;
    count=0;
    for(const path of paths){
      const t=(age+path.offset)%2.4;
      runoffPose(p,t,path);
      const impact=4*p.splash*(1-p.splash);
      const size=(.007+.012*p.roll+.009*impact)*(1-smooth((t-1.11)/.06));
      const h=size*(1.95-1.13*p.roll-.6*impact);
      const alpha=smooth(t/.07);
      for(let i=0;i<steps;i++){
        if(size>0){
          band(i,size,p.y+.001,size*.71,p.y+h*.7,i<10?0:1,.87*alpha);
          const color=i>=5&&i<=8?3:2;
          point(i,size*.71,p.y+h*.7,color,alpha);
          point(i+1,size*.71,p.y+h*.7,color,alpha);
          point(i,0,p.y+h,color,alpha);
        }
        if(impact>0){
          const r=.012+.038*p.splash;
          const top=p.y+.004+impact*(i%2 ? .023 : .039);
          band(i,r*.68,p.y+.003,r,top,2,.58*impact,p.y+.004+impact*(i%2 ? .039 : .023));
          if(i%4===0){
            const y=p.y+.004+.062*impact;
            band(i,r*1.22,y,r*1.22+.003,y+.006,3,impact);
          }
        }
        if(p.ring>0&&p.ring<1){
          const r=.012+.135*p.ring,y=.009-bob;
          band(i,r,y,r+.004,y,2,.82*smooth(p.ring/.07)*(1-p.ring)**2);
        }
      }
    }
    geo.setDrawRange(0,count);xyz.needsUpdate=rgba.needsUpdate=true;
  }};
}
