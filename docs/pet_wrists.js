// Keep a stroking wrist continuous in the avatar frame while the head moves.
export function createPetWrists(T,root){
  const wrists=[new T.Vector3(),new T.Vector3()],hands=[new T.Quaternion(),new T.Quaternion()];
  let ready=false;
  const local=[new T.Vector3(),new T.Vector3()],rot=[new T.Quaternion(),new T.Quaternion()];
  const hand=new T.Quaternion(),parent=new T.Quaternion(),goal=new T.Vector3();
  const options={hand};
  function reset(){ready=false;}
  function update(play,arms,dt){
    if(play?.phase!=='pet'||!play.normal||!arms||!(dt>0)){reset();return;}
    root.updateMatrixWorld(true);
    for(let i=0;i<2;i++){
      const side=i?'R':'L',limb=arms.sides[side],p=local[i],q=rot[i];
      root.worldToLocal(limb.palm.getWorldPosition(p));
      const previous=wrists[i],distance=ready?p.distanceTo(previous):0;
      if(distance>118*dt){
        p.lerpVectors(previous,p,118*dt/distance);
        limb.palm.getWorldQuaternion(hand);
        arms.reachTo(root.localToWorld(goal.copy(p)),side,options);
        root.worldToLocal(limb.palm.getWorldPosition(p));
      }
      // Save after solving, so the next frame cannot run ahead of the hand.
      wrists[i].copy(p);
      limb.palm.getWorldQuaternion(q);
      const last=hands[i],limit=24*Math.PI/180*dt*60,angle=last.angleTo(q);
      if(ready&&angle>limit){
        hand.copy(q);
        q.copy(last).slerp(hand,limit/angle);
        limb.palm.parent.getWorldQuaternion(parent).invert();
        limb.palm.quaternion.copy(parent.multiply(q));
      }
      limb.palm.getWorldQuaternion(hands[i]);
    }
    ready=true;root.updateMatrixWorld(true);
  }
  return {update,reset};
}
