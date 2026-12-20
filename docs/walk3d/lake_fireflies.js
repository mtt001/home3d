// Small asynchronous groups above the lily beds. Local height is measured
// from the water surface, independent of the floating leaves.
export function fireflyPose(p,t,bed,i){
  const phase=i*2.39996+bed.delay;
  const a=phase+.52*Math.sin(t*.76+phase)+t*(i%2 ? .23 : -.19);
  const r=(.31+.078*Math.sin(phase+t*.89))*bed.scale;
  p.x=bed.x+r*Math.cos(a);
  p.z=bed.z+r*Math.sin(a);
  p.y=.133+.047*Math.sin(t*1.24+phase)+.016*Math.sin(t*3.1+i);
  const pulse=.5+.5*Math.sin(t*(2.32+.17*i)+phase*2);
  p.light=.055+.945*pulse**2;
  return p;
}

// Intersect the ray to the mirrored insect with the horizontal lake plane.
export function glintPoint(out,p,eye,level){
  const f=p.y/(p.y+Math.max(.001,eye.y-level));
  out.x=p.x+(eye.x-p.x)*f;
  out.z=p.z+(eye.z-p.z)*f;
  return out;
}

export function lakeFireflies(T,beds){
  const swarm=[];
  for(const bed of beds)for(let i=0;i<6;i++)swarm.push({bed,i});
  const steps=12,dirs=[],index=[],geometry=new T.BufferGeometry();
  for(let i=0;i<steps;i++)dirs.push([Math.cos(i*Math.PI*2/steps),Math.sin(i*Math.PI*2/steps)]);
  // Four concentric rings of light plus three short, broken glints.
  const stride=steps*4+3*5;
  for(let start=0;start<stride*swarm.length;start+=stride){
    for(let j=0;j<3;j++)for(let i=0;i<steps;i++){
      const a=start+j*steps+i,b=start+j*steps+(i+1)%steps;
      index.push(a,b,a+steps,b,b+steps,a+steps);
    }
    for(let j=0;j<3;j++){
      const k=start+4*steps+5*j;
      index.push(k,k+1,k+2,k,k+2,k+3,k,k+3,k+4,k,k+4,k+1);
    }
  }
  const n=stride*swarm.length;
  const xyz=new T.BufferAttribute(new Float32Array(n*3),3).setUsage(T.DynamicDrawUsage);
  const rgba=new T.BufferAttribute(new Float32Array(n*4),4).setUsage(T.DynamicDrawUsage);
  geometry.setIndex(index);geometry.setAttribute('position',xyz);geometry.setAttribute('color',rgba);
  const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({vertexColors:true,transparent:true,
    blending:T.AdditiveBlending,side:T.DoubleSide,depthWrite:false,opacity:0}));
  mesh.material.forceSinglePass=true;mesh.name='Firefly lanterns';mesh.visible=false;mesh.frustumCulled=false;
  const right=new T.Vector3(),up=new T.Vector3(),spark={};
  const radii=[0,.004,.012,.036],strength=[1,.94,.21,0];
  let clock=0;
  return {mesh,update(age,dt,active){
    const mat=mesh.material;
    mat.opacity+=(Number(active)-mat.opacity)*-Math.expm1(-dt*3);
    mesh.visible=mat.opacity>.003;
    clock=age;
  },frame(camera,level,bob){
    if(!mesh.visible)return;
    right.set(1,0,0).applyQuaternion(camera.quaternion);
    up.set(0,1,0).applyQuaternion(camera.quaternion);
    const eye=camera.position;
    let k=0;
    for(const p of swarm){
      fireflyPose(p,clock,p.bed,p.i);
      const dx=eye.x-p.x,dz=eye.z-p.z,dist=Math.hypot(dx,dz)||1;
      if(dist>=8)continue;
      const u=dx/dist,v=dz/dist;
      const light=p.light*Math.min(1,Math.max(0,(8-dist)/3));
      for(let j=0;j<4;j++){
        const r=radii[j]*(.7+.5*p.light);
        for(const d of dirs){
          const x=d[0]*r,y=d[1]*r;
          xyz.setXYZ(k,p.x+x*right.x+y*up.x,p.y-bob+x*right.y+y*up.y,p.z+x*right.z+y*up.z);
          rgba.setXYZW(k++,1,j<2?1:.77,j<2 ? .48 : .055,light*strength[j]);
        }
      }
      glintPoint(spark,p,eye,level);
      for(let j=-1;j<=1;j++){
        const ripple=Math.sin(clock*5+p.i+j*1.9);
        const a=.016*j,b=.006*ripple,w=(j ? .013 : .022)*(1+.25*ripple);
        const x=spark.x+a*u+b*v,z=spark.z+a*v-b*u,h=.009-bob;
        xyz.setXYZ(k,x,h,z);
        xyz.setXYZ(k+1,x+w*v,h,z-w*u);xyz.setXYZ(k+2,x+.006*u,h,z+.006*v);
        xyz.setXYZ(k+3,x-w*v,h,z+w*u);xyz.setXYZ(k+4,x-.006*u,h,z-.006*v);
        rgba.setXYZW(k++,1,.88,.19,light*(j ? .34 : .71));
        for(let m=0;m<4;m++)rgba.setXYZW(k++,1,.73,.06,0);
      }
    }
    geometry.setDrawRange(0,k/stride*(steps*6+12)*3);
    if(k)xyz.needsUpdate=rgba.needsUpdate=true;
  }};
}
