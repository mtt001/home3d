// Limit the drawn wrist displacement, including changes in its parent frame.
export function createWristContinuity(root) {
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
  // Parent motion can move the shoulder farther than the wrist limit even
  // when the old local rotations are retained. Reach back to the limited
  // world-space wrist using the two arm segments.
  function correctWrist(palm,limit){
    const suffix=palm.bone.name.slice(-1).toLowerCase();
    const upper=named['upperarm'+suffix],lower=named['lowerarm'+suffix];
    if(!upper||!lower)return;
    const upperBefore=upper.quaternion.clone(),lowerBefore=lower.quaternion.clone();
    const wasClear=!crossesTorso();
    const V=()=>root.position.clone(),Q=()=>root.quaternion.clone();
    const shoulder=V(),elbow=V(),hand=V(),target=V(),dir=V(),pole=V(),aim=V();
    upper.getWorldPosition(shoulder);lower.getWorldPosition(elbow);palm.bone.getWorldPosition(hand);
    target.subVectors(hand,palm.last);
    if(target.length()<=limit)return;
    target.setLength(limit).add(palm.last);
    const a=shoulder.distanceTo(elbow),b=elbow.distanceTo(hand);
    dir.subVectors(target,shoulder);
    const distance=Math.max(Math.abs(a-b)+.001,Math.min(a+b-.001,dir.length()));
    if(!a||!b||!dir.length())return;
    dir.normalize();
    pole.subVectors(elbow,shoulder);
    pole.addScaledVector(dir,-pole.dot(dir));
    if(pole.lengthSq()<1e-8)return;
    pole.normalize();
    const along=(a*a-b*b+distance*distance)/(2*distance);
    aim.copy(shoulder).addScaledVector(dir,along)
      .addScaledVector(pole,Math.sqrt(Math.max(0,a*a-along*along)));
    function rotate(bone,from,to){
      if(!from.lengthSq()||!to.lengthSq())return;
      const delta=Q().setFromUnitVectors(from.normalize(),to.normalize());
      const world=bone.getWorldQuaternion(Q());
      const parent=bone.parent?bone.parent.getWorldQuaternion(Q()).invert():Q().identity();
      bone.quaternion.copy(parent.multiply(delta).multiply(world));
      bone.updateWorldMatrix(true,true);
    }
    rotate(upper,elbow.clone().sub(shoulder),aim.clone().sub(shoulder));
    lower.getWorldPosition(elbow);palm.bone.getWorldPosition(hand);
    rotate(lower,hand.clone().sub(elbow),target.clone().sub(elbow));
    if(wasClear&&crossesTorso()){
      upper.quaternion.copy(upperBefore);lower.quaternion.copy(lowerBefore);
      upper.updateWorldMatrix(true,true);
    }
  }
  return (dt)=>{
    for(const h of bones)h.goal.copy(h.bone.quaternion);
    // 420 cm/s: 7 cm in a 60 fps frame, and as fast when the iPad draws 30.
    const limit=Math.max(7,420*Math.min(dt||0,.1));
    const distance=()=>{
      let max=0;
      for(const p of palms){p.bone.getWorldPosition(p.point);max=Math.max(max,p.point.distanceTo(p.last));}
      return max;
    };
    const limited=distance()>limit;
    if(limited){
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
      if(distance()>limit){
        for(const p of palms)correctWrist(p,limit);
      }
    }
    for(const h of bones)h.previous.copy(h.bone.quaternion);
    for(const p of palms)p.bone.getWorldPosition(p.last);
    root.updateMatrixWorld(true);
    return limited;
  };
}
