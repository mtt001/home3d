// Limit the drawn wrist displacement, including changes in its parent frame.
export function createArmContinuity(root) {
  const bones=[],palms=[],named={};
  root.traverse(b=>{
    if(b.isBone)named[b.name.toLowerCase()]=b;
    if(!b.isBone||!/^(upperarm|lowerarm|palm)[.]?[lr]$/i.test(b.name))return;
    bones.push({bone:b,previous:b.quaternion.clone(),goal:b.quaternion.clone()});
    if(/^palm/i.test(b.name)){
      const point=b.position.clone();b.getWorldPosition(point);
      palms.push({bone:b,last:point,point:point.clone()});
    }
  });
  // Interpolating two valid IK solutions can swing an elbow through the
  // chest. Test the drawn segments against a conservative torso volume.
  const V=()=>root.position.clone(),hip=V(),axis=V(),side=V(),front=V(),p=V(),q=V(),v=V();
  function crossesTorso(){
    const h=named.hips,n=named.neck,l=named.upperarml,r=named.upperarmr;
    if(!h||!n||!l||!r)return false;
    h.getWorldPosition(hip);n.getWorldPosition(axis).sub(hip);
    const height=axis.length();if(height<1)return false;
    axis.normalize();
    r.getWorldPosition(side);l.getWorldPosition(q);side.sub(q);
    side.addScaledVector(axis,-side.dot(axis)).normalize();
    front.crossVectors(axis,side).normalize();
    for(const suffix of ['l','r']){
      const joints=[named['upperarm'+suffix],named['lowerarm'+suffix],named['palm'+suffix]];
      if(joints.some(b=>!b))continue;
      for(let segment=0;segment<2;segment++){
        joints[segment].getWorldPosition(p);joints[segment+1].getWorldPosition(q);
        for(let j=segment?0:2;j<=4;j++){
          v.copy(p).lerp(q,j/4).sub(hip);
          const t=v.dot(axis)/height;
          if(t<.18||t>.90)continue;
          const x=v.dot(side)/15,z=v.dot(front)/9;
          if(x*x+z*z<1)return true;
        }
      }
    }
    return false;
  }
  return (dt,walking=false)=>{
    for(const h of bones)h.goal.copy(h.bone.quaternion);
    const limit=walking?Math.max(7,150*Math.min(dt,.1)):7;
    const distance=()=>{
      let max=0;
      for(const p of palms){p.bone.getWorldPosition(p.point);max=Math.max(max,p.point.distanceTo(p.last));}
      return max;
    };
    if(distance()>limit){
      let lo=0,hi=1;
      for(let i=0;i<8;i++){
        const k=(lo+hi)/2;
        for(const h of bones)h.bone.quaternion.copy(h.previous).slerp(h.goal,k);
        if(distance()<=limit)lo=k;else hi=k;
      }
      for(const h of bones)h.bone.quaternion.copy(h.previous).slerp(h.goal,lo);
      if(crossesTorso()){
        // Prefer a clear pose even when that requires releasing the speed
        // limit. Never keep an interpolated elbow inside his chest.
        let clear=false;
        for(let i=1;i<=8;i++){
          const k=lo+(1-lo)*i/8;
          for(const h of bones)h.bone.quaternion.copy(h.previous).slerp(h.goal,k);
          if(!crossesTorso()){clear=true;break;}
        }
        if(!clear){
          for(const h of bones)h.bone.quaternion.copy(h.previous);
          if(crossesTorso())for(const h of bones)h.bone.quaternion.copy(h.goal);
        }
      }
    }
    for(const h of bones)h.previous.copy(h.bone.quaternion);
    for(const p of palms)p.bone.getWorldPosition(p.last);
    root.updateMatrixWorld(true);
  };
}
