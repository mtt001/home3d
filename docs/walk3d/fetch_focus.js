import {clampTo,makeGaze,stepGaze,expressive} from '../motion_polish.js';

function smooth(t){
  const x=clampTo(t,0,1);
  return x*x*(3-2*x);
}

// Follow the staggered sits. Blend the two headings rather than aiming
// midway between the dogs, where the horizontal bearing is undefined.
export function curbLook(clock,start,mask){
  if(!mask||!Number.isFinite(start)||clock>=4.16)return null;
  const elapsed=clock-start;
  const weight=smooth((elapsed-.42)/.55)*(1-smooth((clock-3.52)/.64));
  if(!weight)return null;
  const mix=mask===3?smooth((elapsed-1.49)/.72):mask===2?1:0;
  return {mix,weight};
}

// Sample after the dog and ball have been posed, in the metre scene. The
// arm solver has already finished, so this cannot steer the palm or leash.
export function fetchFocus(T,head,neck){
  const springs=makeGaze(),target=new T.Vector3(),ballPoint=new T.Vector3();
  const eye=new T.Vector3(),forward=new T.Vector3(),q=new T.Quaternion();
  const savedHead=new T.Quaternion(),savedNeck=new T.Quaternion();
  const rotation=new T.Quaternion(),axis=new T.Vector3(),up=new T.Vector3(0,1,0);
  let applied=false;
  function restore(){
    if(!applied)return;
    head.quaternion.copy(savedHead);
    neck.quaternion.copy(savedNeck);
    applied=false;
  }
  function turn(bone,yaw,pitch){
    bone.parent.getWorldQuaternion(q);
    rotation.setFromAxisAngle(up,yaw);
    axis.set(1,0,0).applyAxisAngle(up,bearing+yaw);
    rotation.premultiply(qPitch.setFromAxisAngle(axis,pitch));
    rotation.multiply(q).premultiply(q.invert());
    bone.quaternion.premultiply(rotation);
    bone.updateWorldMatrix(false,false);
  }
  const qPitch=new T.Quaternion();
  let bearing=0;
  return {restore,update(beat,dogs,ball,dt,curb){
    const dog=beat&&dogs?.[beat.round];
    let yaw=0,pitch=0;
    head.getWorldQuaternion(q);
    forward.set(0,0,1).applyQuaternion(q);
    bearing=Math.atan2(forward.x,forward.z);
    if(curb&&expressive&&!beat){
      head.getWorldPosition(eye);eye.y+=.066;
      for(let k=0;k<2;k++){
        const w=curb.weight*(k?curb.mix:1-curb.mix);
        const pet=dogs[k];
        if(!w||!pet?.visible)continue;
        (pet.getObjectByName('head')||pet).getWorldPosition(target).sub(eye);
        const delta=Math.atan2(target.x,target.z)-bearing;
        yaw+=w*clampTo(Math.atan2(Math.sin(delta),Math.cos(delta)),-.81,.81);
        pitch+=w*clampTo(Math.atan2(-target.y,Math.hypot(target.x,target.z)),0,.66);
      }
    }else if(dog?.visible){
      const muzzle=dog.getObjectByName('head');
      (muzzle||dog).getWorldPosition(target);
      if(!muzzle)target.y+=.3;
      // Pick up the ball with the eyes before the swing. Hand attention
      // back to the dog as it reaches the ball and carries it home.
      if(ball?.visible){
        const w=smooth((beat.t-.93)/.31)*(1-smooth((beat.t-3.29)/.6));
        target.lerp(ball.getWorldPosition(ballPoint),w);
      }
      head.getWorldPosition(eye);eye.y+=.066;
      target.sub(eye);
      const delta=Math.atan2(target.x,target.z)-bearing;
      const weight=smooth(beat.t/.44)*(1-smooth((beat.t-7.42)/.58));
      yaw=weight*clampTo(Math.atan2(Math.sin(delta),Math.cos(delta)),-.85,.85);
      const down=Math.atan2(-target.y,Math.hypot(target.x,target.z));
      pitch=weight*clampTo(down+Math.asin(clampTo(forward.y,-1,1)),-.42,.68);
    }
    stepGaze(springs,yaw,pitch,Math.min(dt,.1));
    const {head:h,neck:n,headP:hp,neckP:np}=springs;
    if(!beat&&Math.abs(h.x)+Math.abs(n.x)+Math.abs(hp.x)+Math.abs(np.x)<.0001)return;
    savedHead.copy(head.quaternion);savedNeck.copy(neck.quaternion);applied=true;
    turn(neck,n.x,np.x);
    bearing+=n.x;
    turn(head,h.x,hp.x);
    head.updateWorldMatrix(false,true);
  }};
}
