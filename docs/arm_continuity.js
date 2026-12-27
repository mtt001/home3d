// Limit the drawn wrist displacement, including changes in its parent frame.
export function createArmContinuity(root) {
  const bones=[],palms=[];
  root.traverse(b=>{
    if(!b.isBone||!/^(upperarm|lowerarm|palm)[.]?[lr]$/i.test(b.name))return;
    bones.push({bone:b,previous:b.quaternion.clone(),goal:b.quaternion.clone()});
    if(/^palm/i.test(b.name)){
      const point=b.position.clone();b.getWorldPosition(point);
      palms.push({bone:b,last:point,point:point.clone()});
    }
  });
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
    }
    for(const h of bones)h.previous.copy(h.bone.quaternion);
    for(const p of palms)p.bone.getWorldPosition(p.last);
    root.updateMatrixWorld(true);
  };
}
