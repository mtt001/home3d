// Drawn-bone measurements shared by the household motion regressions.
export function drawnFeet(T, avatar, feet) {
  const mesh=avatar.root.getObjectByName('outfit-baked');
  const soles=feet.map((foot,i)=>{
    const part=mesh.userData.parts.find(p=>p.name==='outfit-sneaker-sole-'+['l','r'][i]);
    const inverse=mesh.skeleton.boneInverses[mesh.skeleton.bones.indexOf(foot)];
    return Array.from({length:part.vertexCount},(_,j)=>new T.Vector3()
      .fromBufferAttribute(mesh.geometry.attributes.position,part.vertexStart+j)
      .applyMatrix4(mesh.bindMatrix).applyMatrix4(inverse));
  });
  const sample=()=>{
    return feet.map((foot,i)=>{
      foot.updateWorldMatrix(true,false);
      const e=foot.matrixWorld.elements;let y=Infinity;
      for(const v of soles[i])y=Math.min(y,e[1]*v.x+e[5]*v.y+e[9]*v.z+e[13]);
      return y;
    });
  };
  sample.point=(i,j)=>{
    feet[i].updateWorldMatrix(true,false);
    return soles[i][j].clone().applyMatrix4(feet[i].matrixWorld);
  };
  sample.contact=i=>{
    feet[i].updateWorldMatrix(true,false);
    const m=feet[i].matrixWorld.elements;
    let y=Infinity,index=0;
    for(let j=0;j<soles[i].length;j++){
      const v=soles[i][j],h=m[1]*v.x+m[5]*v.y+m[9]*v.z+m[13];
      if(h<y){y=h;index=j;}
    }
    return {index,point:sample.point(i,index)};
  };
  return sample;
}
export function bedKneeDepth(T, bone, bed) {
  const c=Math.cos(bed.angle||0),s=Math.sin(bed.angle||0);
  return ()=>{
    const p=bone.getWorldPosition(new T.Vector3()),dx=p.x-bed.x,dz=p.z-bed.y;
    const u=Math.abs(dx*c+dz*s)-bed.w/2,v=Math.abs(-dx*s+dz*c)-bed.d/2;
    const h=Math.max((bed.elev||0)-p.y,p.y-((bed.elev||0)+bed.h));
    return -(Math.hypot(Math.max(u,0),Math.max(v,0),Math.max(h,0))+Math.min(0,Math.max(u,v,h)));
  };
}
