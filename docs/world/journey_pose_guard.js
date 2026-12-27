// A change of activity can replace the rig's whole pose in one update. Limit the
// displayed skeleton's travel at home, including the first and last frame of a reach.
export function createJourneyPoseGuard(T,root){
  const nodes=[],probes=[],v=new T.Vector3();
  root.traverse(n=>{
    if(n===root||n.isBone)nodes.push(n);
    if(n.isBone&&/^(head|hips|palm[lr]|foot[lr])$/i.test(n.name)){
      const name=n.name.toLowerCase();
      probes.push({node:n,limit:name.startsWith('palm')?6:name.startsWith('foot')?8:6,last:new T.Vector3()});
    }
  });
  const snapshot=()=>nodes.map(n=>({p:n.position.clone(),q:n.quaternion.clone(),s:n.scale.clone()}));
  const arms=nodes.filter(n=>/^(shoulder|upperarm|lowerarm|palm)[lr]$/i.test(n.name));
  let previous=null,lastTime=null;
  const target=nodes.map(n=>({p:n.position.clone(),q:n.quaternion.clone(),s:n.scale.clone()}));
  function save(){previous=snapshot();for(const p of probes)p.last.setFromMatrixPosition(p.node.matrixWorld);}
  function fits(){
    root.updateMatrixWorld(true);
    return root.quaternion.angleTo(previous[0].q)<=Math.PI/30-.0001 && probes.every(p=>v.setFromMatrixPosition(p.node.matrixWorld).distanceTo(p.last)<=p.limit-.01);
  }
  function blend(k){
    for(let i=0;i<nodes.length;i++){
      const n=nodes[i],a=previous[i],b=target[i];
      // The journey owns the root position. Only the pose is interpolated.
      if(n!==root)n.position.copy(a.p).lerp(b.p,k);
      n.quaternion.copy(a.q).slerp(b.q,k);n.scale.copy(a.s).lerp(b.s,k);
    }
  }
  return {
    reset(){previous=null;lastTime=null;},
    step(time,continuous=true,correct=null){
      root.updateMatrixWorld(true);
      if(!previous||!continuous||lastTime===null||Math.abs(time-lastTime)>.4){
        save();lastTime=time;return;
      }
      lastTime=time;
      if(!fits()){
        for(let i=0;i<nodes.length;i++){
          const n=nodes[i],b=target[i];b.p.copy(n.position);b.q.copy(n.quaternion);b.s.copy(n.scale);
        }
        let lo=0,hi=1;
        for(let k=0;k<9;k++){const mid=(lo+hi)/2;blend(mid);if(fits())lo=mid;else hi=mid;}
        blend(lo);root.updateMatrixWorld(true);
      }
      // A carried object is fixed in world space. Refit its hand after limiting
      // the body, then admit only the part of that correction that fits this frame.
      if(correct){
        const before=arms.map(n=>n.quaternion.clone());
        correct();root.updateMatrixWorld(true);
        if(!fits()){
          const after=arms.map(n=>n.quaternion.clone());
          let lo=0,hi=1;
          for(let k=0;k<9;k++){
            const mid=(lo+hi)/2;
            arms.forEach((n,i)=>n.quaternion.copy(before[i]).slerp(after[i],mid));
            if(fits())lo=mid;else hi=mid;
          }
          arms.forEach((n,i)=>n.quaternion.copy(before[i]).slerp(after[i],lo));
          root.updateMatrixWorld(true);
        }
      }
      save();
    }
  };
}
