// Water beads leave the rim of the pad or shoe and fall back to the
// sloping plane of the stone. One reusable draw, no lights or textures.
export function stepSplash(T,scene){
  const bursts=Array.from({length:10},()=>({age:1}));
  const geometry=new T.SphereGeometry(1,7,5),material=new T.MeshBasicMaterial({
    transparent:true,opacity:.71,depthWrite:false,vertexColors:true
  });
  const colors=[],normal=geometry.attributes.normal;
  for(let i=0;i<normal.count;i++){
    const bright=normal.getY(i)>.48;
    colors.push(...(bright?[1,1,1]:[.17,.43,.59]));
  }
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const mesh=new T.InstancedMesh(geometry,material,bursts.length*16);
  mesh.name='Foot splashes';mesh.frustumCulled=false;mesh.visible=false;scene.add(mesh);
  const obj=new T.Object3D();
  let next=0;
  function land(hit,dx,dz,shoe,depth){
    if(depth<.45)return;
    const mark=bursts[next],n=hit.face.normal;
    Object.assign(mark,{x:hit.point.x,y:hit.point.y,z:hit.point.z,
      sx:-n.x/n.y,sz:-n.z/n.y,dx,dz,shoe,depth,age:0,phase:next*1.73});
    next=(next+1)%bursts.length;
  }
  function update(dt,reset){
    let count=0;
    for(const mark of bursts){
      if(mark.age>=.4)continue;
      if(reset){mark.age=1;continue;}
      const t=mark.age+=dt;
      const {x,y,z,dx,dz,shoe,depth,phase,sx,sz}=mark;
      for(let i=0;i<(shoe?16:12);i++){
        const a=i*2.4+phase,s=Math.sin(a),c=Math.cos(a);
        const energy=(.72+.28*Math.cos(i*3.7+phase))*(.6+.4*depth);
        const vy=(shoe?1.52:1.18)*energy,h=t*(vy-4.905*t);
        if(h<=0)continue;
        const along=c*((shoe ? .094:.032)+t*.56*energy);
        const across=s*((shoe ? .054:.031)+t*.85*energy);
        const ox=along*dx+across*dz,oz=along*dz-across*dx;
        const radius=(shoe ? .006:.0045)*Math.min(1,t*50,h*120);
        obj.position.set(x+ox,y+.004+h+sx*ox+sz*oz,z+oz);
        obj.scale.set(radius,radius*(1.3+Math.abs(vy-9.81*t)),radius);
        obj.rotation.set(.44*oz/(t+.04),a,-.44*ox/(t+.04));
        obj.updateMatrix();mesh.setMatrixAt(count++,obj.matrix);
      }
    }
    mesh.count=count;mesh.visible=count>0;
    if(count)mesh.instanceMatrix.needsUpdate=true;
  }
  return {land,update};
}
