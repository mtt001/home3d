// The sit animation is evaluated on level ground. Once the curb tilt is
// known, aim the muzzle at the owner's leaning eye, preserving head tilt.
export function curbReply(T,dog){
  const head=dog.getObjectByName('head');
  const eye=new T.Vector3(),forward=new T.Vector3(),point=new T.Vector3();
  const world=new T.Quaternion(),parent=new T.Quaternion(),delta=new T.Quaternion();
  const correction=new T.Quaternion(),identity=new T.Quaternion();
  const last=new T.Quaternion();
  let active=false;
  return (owner,dir,weight,dt,snap)=>{
    if(!head)return;
    if(snap){correction.identity();active=false;return;}
    if(!weight&&!active)return;
    if(!active)head.getWorldQuaternion(last);
    if(weight){
      head.getWorldPosition(point);
      eye.copy(owner).addScaledVector(dir,.42);
      eye.y+=1.63;
      eye.sub(point).normalize();
      head.getWorldQuaternion(world);
      forward.set(1,0,0).applyQuaternion(world);
      delta.setFromUnitVectors(forward,eye);
      head.parent.getWorldQuaternion(parent);
      delta.multiply(parent).premultiply(parent.invert());
      const amount=Math.min(.96,1.47/Math.max(.001,identity.angleTo(delta)));
      delta.slerp(identity,1-weight*amount);
    }else delta.identity();
    correction.slerp(delta,1-Math.exp(-dt*12));
    active=identity.angleTo(correction)>.0001;
    if(active)head.quaternion.premultiply(correction);
    // The shared idle sniff can begin on the very frame the sit ends.
    // Bound the combined neck and body rotation through that handoff.
    head.getWorldQuaternion(world);
    const angle=last.angleTo(world),limit=4.6*dt;
    if(angle>limit){
      world.slerp(last,1-limit/angle);
      head.parent.getWorldQuaternion(parent);
      head.quaternion.copy(parent.invert()).multiply(world);
      active=true;
    }
    last.copy(world);
  };
}
