// A guarded quaternion can decompose beyond 90 degrees with X/Z at
// pi. Restore the whole upright heading before posing the next frame.
// Scrubbing starts from the requested clip time, independent of the
// animation frame that happened to be displayed before the seek.
// A posed seek should not retain the previous idle gesture or glance.
// A direct seek has no preceding gaze spring. Start at the requested
// attention target so the cap follows the same head on every scrub.
function snapGaze(g,yaw,pitch){
  const share=Math.max(0,Math.abs(yaw)-.35)*Math.sign(yaw);
  for(const [spring,x] of [[g.head,yaw*.65],[g.neck,yaw*.35],[g.torso,share*.35],
    [g.headP,pitch*.6],[g.neckP,pitch*.4]]){
    spring.x=x;spring.v=0;
  }
}
// Arm travel in his own frame, per second: the fastest a hand goes (cm/s), how fast that is picked up and shed
// (cm/s²), the fastest an elbow swings round the line from shoulder to hand, and a hand turns over (rad/s).
export const ARM_SPEED=148,ARM_EASE=900,ELBOW_SPEED=260,WRIST_SPEED=12;
// The last word on his arms at home: whatever posed them, each hand sets off, travels and stops at a person's pace.
// It keeps its own memory of the arm it showed, so it goes after every correction of the pose.
function createArmPace(T,root){
  const inverse=new T.Matrix4(),v=new T.Vector3(),w=new T.Vector3(),axis=new T.Vector3(),now=new T.Vector3(),was=new T.Vector3();
  const turn=new T.Quaternion(),parent=new T.Quaternion(),palmQ=new T.Quaternion();
  const sides=['l','r'].map(side=>{
    const bones=[];
    root.traverse(n=>{const m=n.isBone&&/^(upperarm|lowerarm|palm)([lr])$/i.exec(n.name);if(m&&m[2].toLowerCase()===side)bones.push(n);});
    const joint=name=>bones.find(n=>n.name.toLowerCase()===name+side);
    return {bones,upper:joint('upperarm'),elbow:joint('lowerarm'),palm:joint('palm'),
      shown:bones.map(()=>new T.Quaternion()),want:bones.map(()=>new T.Quaternion()),
      face:new T.Quaternion(),aim:new T.Quaternion(),hand:new T.Vector3(),arm:new T.Vector3(),last:new T.Vector3(),wantHand:new T.Vector3(),nowHand:new T.Vector3(),speed:0};
  }).filter(a=>a.upper&&a.elbow&&a.palm);
  // `from`: the pace the hands take up again from, after the next pose taken as it is.
  let held=false,from=0;
  // What a hand is holding reads here how far the pace limit moved the hand: where the palm was posed
  // (`posed`, world), that this is a new one (`paced`) and the time since the last (`seconds`, none: Infinity).
  for(const a of sides){a.palm.userData.posed=new T.Matrix4();a.palm.userData.paced=false;}
  // Where a joint is, seen from him.
  function seen(bone,out){
    bone.updateWorldMatrix(true,false);
    return out.setFromMatrixPosition(bone.matrixWorld).applyMatrix4(inverse);
  }
  // As far towards the wanted pose as lets the hand move `most` from where it was last seen, his body's own
  // motion included; against that motion it still gets a third of its way.
  function hand(a,most){
    let lo=0,hi=1;
    for(let k=0;k<8;k++){
      const mid=(lo+hi)/2;
      a.bones.forEach((n,i)=>n.quaternion.copy(a.shown[i]).slerp(a.want[i],mid));
      const own=seen(a.palm,v).distanceTo(a.hand);
      if(own<=most&&(own<=most/3||v.distanceTo(a.last)<=most))lo=mid;else hi=mid;
    }
    a.bones.forEach((n,i)=>n.quaternion.copy(a.shown[i]).slerp(a.want[i],lo));
  }
  // Roll the arm about the line from shoulder to hand: the elbow moves, the hand stays where it is.
  function elbow(a,most){
    if(seen(a.elbow,v).distanceTo(a.arm)<=most)return;
    seen(a.upper,w);seen(a.palm,axis).sub(w).normalize();
    now.copy(v).sub(w);now.addScaledVector(axis,-now.dot(axis));
    was.copy(a.arm).sub(w);was.addScaledVector(axis,-was.dot(axis));
    const radius=now.length();
    if(radius<.5||was.length()<.5)return;
    const angle=Math.atan2(v.crossVectors(now,was).dot(axis),now.dot(was)),spare=Math.abs(angle)-most/radius;
    if(spare<=0)return;
    a.palm.getWorldQuaternion(palmQ);
    // The same turn in the frame the upper arm hangs in.
    root.getWorldQuaternion(turn);axis.applyQuaternion(turn);
    a.upper.parent.getWorldQuaternion(parent).invert();axis.applyQuaternion(parent);
    a.upper.quaternion.premultiply(turn.setFromAxisAngle(axis,Math.sign(angle)*spare));
    a.elbow.updateWorldMatrix(true,false);
    a.palm.quaternion.copy(a.elbow.getWorldQuaternion(parent).invert()).multiply(palmQ);
  }
  // A hand that is still on its way there is already turned as it will be, so that it arrives with finger
  // and thumb in place.
  function facing(bone,out){
    root.getWorldQuaternion(turn).invert();
    return bone.getWorldQuaternion(out).premultiply(turn);
  }
  function wrist(a,most){
    a.face.rotateTowards(a.aim,most);
    root.getWorldQuaternion(turn).multiply(a.face);
    a.palm.quaternion.copy(a.elbow.getWorldQuaternion(parent).invert()).multiply(turn);
  }
  return {
    reset(){held=false;from=0;},
    // After the slider what he holds is already under way, and so may his hand be.
    restart(){held=false;from=ARM_SPEED;},
    step(seconds){
      root.updateWorldMatrix(true,false);inverse.copy(root.matrixWorld).invert();
      for(const a of sides){
        // A reach that begins before the body takes part in it (journey_gear.js) is posed here, arm only.
        const lead=a.palm.userData.lead;
        if(lead){a.palm.userData.lead=null;lead();}
        a.bones.forEach((n,i)=>a.want[i].copy(n.quaternion));
        seen(a.palm,a.nowHand);facing(a.palm,a.aim);
        a.palm.userData.posed.copy(a.palm.matrixWorld);a.palm.userData.paced=true;
        a.palm.userData.seconds=held?seconds:Infinity;
        if(!held)a.speed=from;
        // No time has passed: the arm stays as it was shown.
        else if(!(seconds>0))a.bones.forEach((n,i)=>n.quaternion.copy(a.shown[i]));
        else{
          // Where the arm shown last would put them on his body as it is now:
          // only what the arm itself does is held back, never the step or the stoop.
          a.bones.forEach((n,i)=>n.quaternion.copy(a.shown[i]));
          seen(a.palm,a.hand);seen(a.elbow,a.arm);
          a.bones.forEach((n,i)=>n.quaternion.copy(a.want[i]));
          const far=a.nowHand.distanceTo(a.hand);
          // Slow down for where the pose is going to rest, not for one that is still travelling.
          const going=a.nowHand.distanceTo(a.wantHand)/seconds;
          const top=Math.min(ARM_SPEED,a.speed+ARM_EASE*seconds,going+Math.sqrt(2*ARM_EASE*far));
          if(far>top/3*seconds+.001){hand(a,top*seconds);a.speed=top;}else a.speed=far/seconds;
          elbow(a,ELBOW_SPEED*seconds);
          wrist(a,WRIST_SPEED*seconds);
        }
        a.wantHand.copy(a.nowHand);seen(a.palm,a.last);facing(a.palm,a.face);
        a.bones.forEach((n,i)=>a.shown[i].copy(n.quaternion));
      }
      held=true;
    }
  };
}
// The slider puts him somewhere with no frame before it. The pose that fits there (`body`, already applied) is not
// yet the one the next frame would take: take that one too, before anything is drawn, so that the picture after a
// seek is the final one. `gearPose(fitted)` and `actPose()` are the reaches, `floor` his height. Returns the gear's.
export function settleScrub({avatar,body,gearPose,actPose,play,floor,dt}){
  const stand=()=>{avatar.root.position.y=floor;avatar.root.updateMatrixWorld(true);};
  stand();
  const gear=gearPose(false);
  body.play=gear??actPose()??play;body.dt=dt;body.snap=false;
  avatar.update(body);
  stand();
  return gear&&gearPose(false);
}
// A change of activity can replace the rig's whole pose in one update. Limit
// displayed travel at home without walking the mesh tree during each trial.
export function createJourneyPoseGuard(T,root){
  const nodes=[],probes=[],v=new T.Vector3(),world=new T.Matrix4(),rotation=new T.Quaternion(),scale=new T.Vector3();
  root.traverse(n=>{
    if(n===root||n.isBone)nodes.push(n);
    if(n.isBone&&/^(head|hips|palm[lr]|foot[lr])$/i.test(n.name)){
      const name=n.name.toLowerCase(),path=[];
      for(let p=n;p&&p!==root;p=p.parent)path.unshift({node:p,m:new T.Matrix4()});
      probes.push({node:n,limit:name.startsWith('palm')?6:name.startsWith('foot')?8:6,last:new T.Vector3(),lastQ:new T.Quaternion(),path});
    }
  });
  // The avatar also moves its normalization group to settle the hips. Include
  // those non-bone ancestors in the pose so a blend can limit their travel too.
  const included=new Set(nodes);
  for(const p of probes)for(const e of p.path)if(!included.has(e.node)){
    included.add(e.node);nodes.push(e.node);
  }
  const states=()=>nodes.map(()=>({p:new T.Vector3(),q:new T.Quaternion(),s:new T.Vector3()}));
  const previous=states(),target=states(),arms=nodes.filter(n=>/^(shoulder|upperarm|lowerarm|palm)[lr]$/i.test(n.name));
  const before=arms.map(()=>new T.Quaternion()),after=arms.map(()=>new T.Quaternion());
  // How many 60 fps frames of the story one drawn frame covers: at 30 fps or at 5x he moves further.
  let valid=false,pending=false,pace=1;
  function save(){
    nodes.forEach((n,i)=>{const a=previous[i];a.p.copy(n.position);a.q.copy(n.quaternion);a.s.copy(n.scale);});
    measure(true);
  }
  // Only the ancestors of the measured joints are needed. Meshes and fingers
  // need no world updates during the binary search.
  function measure(saveLast=false){
    root.updateWorldMatrix(true,false);
    let ok=true;
    for(const p of probes){
      world.copy(root.matrixWorld);
      for(const entry of p.path){
        const n=entry.node;
        if(n.matrixAutoUpdate)entry.m.compose(n.position,n.quaternion,n.scale);else entry.m.copy(n.matrix);
        world.multiply(entry.m);
      }
      v.setFromMatrixPosition(world);
      if(saveLast)p.last.copy(v);
      else if(v.distanceToSquared(p.last)>(p.limit*pace-.01)**2)ok=false;
      // A head can turn without its centre moving. Limit its rotation too,
      // so a cap brim cannot jump across the face at the transfer.
      if(p.node.name.toLowerCase()==='head'){
        world.decompose(v,rotation,scale);
        if(saveLast)p.lastQ.copy(rotation);
        else if(rotation.angleTo(p.lastQ)>Math.PI/30*pace-.0001)ok=false;
      }
    }
    return ok;
  }
  function fits(){return root.quaternion.angleTo(previous[0].q)<=Math.PI/30*pace-.0001&&measure();}
  function blend(k){
    nodes.forEach((n,i)=>{
      const a=previous[i],b=target[i];
      // The journey owns the root position. Only the pose is interpolated.
      if(n!==root)n.position.copy(a.p).lerp(b.p,k);
      n.quaternion.copy(a.q).slerp(b.q,k);n.scale.copy(a.s).lerp(b.s,k);
    });
  }
  const armPace=createArmPace(T,root);
  return {
    calm:seconds=>armPace.step(seconds),
    snap:snapGaze,
    get pending(){return pending;},
    reset(){valid=false;pending=false;armPace.restart();},
    observe(){save();valid=true;pending=false;},
    // Only the gear steps at home (`home`) are limited. On the route the journey owns where he is:
    // holding him back there would leave him behind the dogs and the camera.
    step(time,continuous=true,correct=null,home=true,seconds=1/60){
      pace=Math.max(1,seconds*60);
      if(!home){armPace.reset();if(correct)correct();save();valid=true;pending=false;return;}
      if(!valid||!continuous){
        // A scrub starts at the requested pose with its hand already fitted.
        if(correct)correct();
        save();valid=true;pending=false;return;
      }
      pending=false;
      // Some indoor path joins change the floor or root position at once.
      // Limit that translation before testing the joint travel.
      const travel=root.position.distanceTo(previous[0].p);
      if(travel>3.5*pace){
        root.position.lerp(previous[0].p,1-3.5*pace/travel);
        pending=true;
      }
      if(!fits()){
        nodes.forEach((n,i)=>{const b=target[i];b.p.copy(n.position);b.q.copy(n.quaternion);b.s.copy(n.scale);});
        let lo=0,hi=1;
        for(let k=0;k<9;k++){const mid=(lo+hi)/2;blend(mid);if(fits())lo=mid;else hi=mid;}
        blend(lo);pending||=lo<.999;
      }
      // A carried object is fixed in world space for this frame. Refit its hand
      // after limiting the body, then admit only the correction that fits.
      if(correct){
        arms.forEach((n,i)=>before[i].copy(n.quaternion));
        correct();
        if(!fits()){
          arms.forEach((n,i)=>after[i].copy(n.quaternion));
          let lo=0,hi=1;
          for(let k=0;k<9;k++){
            const mid=(lo+hi)/2;
            arms.forEach((n,i)=>n.quaternion.copy(before[i]).slerp(after[i],mid));
            if(fits())lo=mid;else hi=mid;
          }
          arms.forEach((n,i)=>n.quaternion.copy(before[i]).slerp(after[i],lo));
          pending||=lo<.999;
        }
      }
      save();
    }
  };
}
