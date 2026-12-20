// The streamed sculpt replaces the procedural head asynchronously. Compose
// with its own ear and jaw animation only while the dog is handling the ball.
const expressions=new WeakMap();
export function prepareBite(head,amount){
  if(!head?.userData.flex)return;
  let state=expressions.get(head);
  if(!amount){
    if(state){
      if(head.userData.flex===state.apply)head.userData.flex=state.flex;
      expressions.delete(head);
    }
    return;
  }
  if(!state){
    state={flex:head.userData.flex};
    state.apply=(ear,yawn)=>state.flex(ear,Math.max(yawn,state.open));
    head.userData.flex=state.apply;
    expressions.set(head,state);
  }
  state.open=amount*1.65;
}

// The outdoor rig shares one baked mesh for eyes, ears and muzzle. Animate
// only the jaw ranges, always relative to their resting coordinates in cm.
export function jawBinding(head,pant=false){
  const mesh=head.children.find(m=>m.userData.mergedRanges?.['lower-jaw']);
  if(!mesh)return ()=>{};
  const {position,normal}=mesh.geometry.attributes;
  const parts=[];
  for(const name of ['lower-jaw','rough-coat-beard','visible-pink-tongue','open-mouth']){
    const range=mesh.userData.mergedRanges[name];
    if(!range)continue;
    const [start,end]=range;
    parts.push({start,end,cavity:name==='open-mouth',tongue:name==='visible-pink-tongue',
      rest:position.array.slice(start*3,end*3),norm:normal.array.slice(start*3,end*3)});
  }
  let last=0;
  return amount=>{
    if(amount===last)return;
    last=amount;
    for(const {start,end,cavity,tongue,rest,norm} of parts){
      const angle=-amount*(cavity ? .42 : .86),c=Math.cos(angle),s=Math.sin(angle);
      for(let i=start,j=0;i<end;i++,j+=3){
        const x=(rest[j]-3.6)*(1+amount*(tongue ? (pant ? .62 : -.16) : .27)),y=(rest[j+1]+1)*(cavity?1+amount*1.5:1);
        position.setXY(i,3.6+x*c-y*s,-1+x*s+y*c);
        normal.setXY(i,norm[j]*c-norm[j+1]*s,norm[j]*s+norm[j+1]*c);
      }
    }
    position.needsUpdate=normal.needsUpdate=true;
  };
}

export function fetchBite(T){
  const bindings=new WeakMap(),target=new T.Vector3(),offset=new T.Vector3();
  let previous;
  return (dog,beat,ball)=>{
    const head=dog?.getObjectByName('head');
    if(previous&&previous!==head)bindings.get(previous)(0);
    previous=head;
    if(!head)return;
    if(!bindings.has(head))bindings.set(head,jawBinding(head));
    bindings.get(head)(beat.jaw);
    // The gaze follows the rebound, then rises before the pivot.
    if(beat.watch)head.rotation.z+=(-.42-head.rotation.z)*beat.watch;
    if(!beat.dip)return;
    // Called after the rig writes its fresh pose. Solve in body space so the
    // grip coincides with the stationary ball before the dog starts turning.
    const w=beat.dip;
    head.rotation.x*=1-w;head.rotation.y*=1-w;
    head.rotation.z+=(-.79-head.parent.rotation.z-head.rotation.z)*w;
    head.parent.worldToLocal(target.copy(ball));
    offset.set(14,-4.2,0).multiply(head.scale).applyQuaternion(head.quaternion);
    target.sub(offset);
    // Do not stretch the neck if a seek or dropped frames leave the dog behind.
    target.x=Math.min(22,Math.max(12,target.x));
    target.y=Math.min(29,Math.max(17,target.y));
    target.z=Math.min(3,Math.max(-3,target.z));
    head.position.lerp(target,w);
  };
}
