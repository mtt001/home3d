// Plan coordinates in cm. Keep the normal-view actor on the same nav mesh as FPV.
export function advanceOwner(p,path,dt,focus){
  const q=path[0]||focus;
  if(!q)return 0;
  const dx=q.x-p.x,dy=q.y-p.y,d=Math.hypot(dx,dy);
  if(d<.01){path.shift();return 0;}
  const a=Math.atan2(dx,-dy)-p.yaw;
  p.yaw+=Math.atan2(Math.sin(a),Math.cos(a))*(1-Math.exp(-10*dt));
  if(!path.length)return 0;
  const step=Math.min(d,106*dt);
  p.x+=dx*step/d;p.y+=dy*step/d;
  if(step>=d)path.shift();
  return step;
}

// Overlay the dog's current world-space contact on the animated skeleton. Restore
// the underlying clip before the next mixer step, including when play is cancelled.
export function createPlayPose(T,root,parts){
  const V=(...args)=>new T.Vector3(...args),saved=new Map();
  const position=b=>b.getWorldPosition(V());
  const palm=parts.palmR,arm=parts.armR,fore=parts.foreR;
  const body=parts.thighR.parent;
  let restBody;
  function restore(){
    if(restBody){body.position.copy(restBody);restBody=null;}
    for(const [b,q] of saved)b.quaternion.copy(q);
    saved.clear();
  }
  function rotate(b,q,weight=1){
    const parent=b.parent.getWorldQuaternion(new T.Quaternion());
    const local=parent.clone().invert().multiply(q).multiply(parent).multiply(b.quaternion);
    saved.set(b,b.quaternion.clone());b.quaternion.slerp(local,weight);
  }
  function aim(b,end,target,weight){
    const at=position(b);
    rotate(b,new T.Quaternion().setFromUnitVectors(position(end).sub(at).normalize(),target.clone().sub(at).normalize()),weight);
  }
  function apply(play){
    if(!play||!arm||!fore||!palm)return;
    const {phase,age,target}=play;
    const right=V(1,0,0).applyQuaternion(root.quaternion);
    const pitch=(bone,a)=>rotate(bone,new T.Quaternion().setFromAxisAngle(right,a));
    const bend=play.bend;
    if(bend){
      // This GLB has independent foot controls. Lower Body by the ankle
      // displacement from the two bent legs, leaving both shoes planted.
      restBody=body.position.clone();
      const correction=V();
      for(const side of ['L','R']){
        const shin=parts['shin'+side],foot=position(parts['foot'+side]);
        const ankle=shin.worldToLocal(foot.clone());
        pitch(parts['thigh'+side],.88*bend);
        pitch(parts['shin'+side],-1.79*bend);
        correction.addScaledVector(foot.sub(shin.localToWorld(ankle)),.5);
      }
      body.position.copy(body.parent.worldToLocal(position(body).add(correction)));
      pitch(parts.abdomen,-.74*bend);
      pitch(parts.torso,-.18*bend);
    }
    // Underarm throw, beckon or reach to the actual dog head.
    const local=V(24,109+12*Math.sin(age*9),-40);
    if(phase==='ready'||phase==='throw'){
      const t=phase==='ready'?Math.max(0,(age-.48)/.47):1;
      local.set(23,84+39*t,22-76*t);
    }
    const goal=root.localToWorld(local);
    if(target&&bend)goal.lerp(target,bend);
    const shoulder=position(arm),elbow=position(fore),hand=position(palm);
    const a=shoulder.distanceTo(elbow),b=elbow.distanceTo(hand);
    const dir=goal.clone().sub(shoulder),dist=Math.min(a+b-.1,Math.max(Math.abs(a-b)+.1,dir.length()));
    dir.normalize();
    const along=(a*a+dist*dist-b*b)/(2*dist);
    const pole=right.clone().multiplyScalar(.6);pole.y=-1;
    pole.addScaledVector(dir,-pole.dot(dir)).normalize();
    const joint=shoulder.addScaledVector(dir,along).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-along*along)));
    aim(arm,fore,joint,play.weight);
    aim(fore,palm,goal,play.weight);
  }
  return {restore,apply,palm};
}
