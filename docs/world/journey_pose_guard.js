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
        else if(rotation.angleTo(p.lastQ)>220*Math.PI/180/60*pace-.0001)ok=false;
      }
    }
    return ok;
  }
  const head=probes.find(p=>p.node.name.toLowerCase()==='head');
  const parentQ=new T.Quaternion(),limitedQ=new T.Quaternion();
  function limitRouteHead(seconds){
    if(!head || !valid || !(seconds>0))return;
    root.updateWorldMatrix(true,false);
    world.copy(root.matrixWorld);
    for(const entry of head.path){
      const n=entry.node;
      if(n.matrixAutoUpdate)entry.m.compose(n.position,n.quaternion,n.scale);else entry.m.copy(n.matrix);
      world.multiply(entry.m);
    }
    world.decompose(v,rotation,scale);
    const max=220*Math.PI/180*seconds;
    if(head.lastQ.angleTo(rotation)<=max)return;
    limitedQ.copy(head.lastQ).rotateTowards(rotation,max);
    parentQ.copy(head.node.quaternion).invert().premultiply(rotation).invert();
    head.node.quaternion.copy(parentQ).multiply(limitedQ);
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
  return {
    snap:snapGaze,
    get pending(){return pending;},
    reset(){valid=false;pending=false;},
    observe(){save();valid=true;pending=false;},
    // Only the gear steps at home (`home`) are limited. On the route the journey owns where he is:
    // holding him back there would leave him behind the dogs and the camera.
    step(time,continuous=true,correct=null,home=true,seconds=1/60){
      pace=Math.max(1,seconds*60);
      if(!home){if(correct)correct();if(continuous)limitRouteHead(seconds);save();valid=true;pending=false;return;}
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
