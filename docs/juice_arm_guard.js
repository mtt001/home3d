// Clear the fitted sleeve after the final palm fit. Loaded only for juice.
export function juiceArmGuard(T,root,arms){
 const v=()=>new T.Vector3(),S=v(),E=v(),W=v(),axis=v(),el=v();
 const q=new T.Quaternion(),palm=new T.Quaternion(),inv=new T.Quaternion();
 const frame=new T.Matrix4(),scale=v(),history={};
 let torso=null;root.traverse(b=>{if(b.isBone&&/^torso$/i.test(b.name))torso=b;});
 // Sample the actual upper-arm and sleeve skin for juice. A bone centreline
 // misses the wide cuff and the fabric below the armhole.
 let skin;
 function samples(){
  if(skin)return skin;
  skin={L:[],R:[]};
  root.traverse(m=>{
   if(!m.isSkinnedMesh)return;
   const si=m.geometry.attributes.skinIndex,sw=m.geometry.attributes.skinWeight;
   if(!si||!sw)return;
   for(let i=0;i<si.count;i+=3){
    let j=0;for(let k=1;k<4;k++)if(sw.getComponent(i,k)>sw.getComponent(i,j))j=k;
    const name=m.skeleton.bones[si.getComponent(i,j)]?.name||'';
    if(!/upperarm|shirt-swing|shirt-lift|sleeve/i.test(name))continue;
    const side=/(?:l$|-l(?:-|$))/i.test(name)?'L':/(?:r$|-r(?:-|$))/i.test(name)?'R':null;
    if(side)skin[side].push([m,i,new T.Vector3(),new T.Vector3()]);
   }
  });
  return skin;
 }
 return (side,pose,limit)=>{
  const s=arms.sides[side],now=pose.t+(pose.stow??0);
  if(!torso||!pose.anchor||!(pose.weight>0))return;
  s.arm.getWorldPosition(S);s.fore.getWorldPosition(E);s.palm.getWorldPosition(W);
  axis.copy(W).sub(S).normalize();
  torso.getWorldScale(scale);frame.copy(torso.matrixWorld).invert();
  const local=(out,world)=>out.copy(world).applyMatrix4(frame).multiply(scale);
  {
   root.updateMatrixWorld(true);
   const verts=samples()[side],rot=new T.Quaternion(),sample=v(),localV=v();
   // A sleeve vertex can also be weighted to the torso. Only rotate the
   // contribution of bones below the upper arm when evaluating a swivel.
   const transforms=new Map(),base=v(),part=v();
   for(const [m,i,point,moving] of verts){
    m.getVertexPosition(i,point).applyMatrix4(m.matrixWorld);
    let maps=transforms.get(m);
    if(!maps){
     maps=m.skeleton.bones.map((b,j)=>{
      let p=b;while(p&&p!==s.arm)p=p.parent;
      if(!p)return null;
      return new T.Matrix4().multiplyMatrices(m.matrixWorld,m.bindMatrixInverse)
       .multiply(b.matrixWorld).multiply(m.skeleton.boneInverses[j]).multiply(m.bindMatrix);
     });
     transforms.set(m,maps);
    }
    const si=m.geometry.attributes.skinIndex,sw=m.geometry.attributes.skinWeight;
    base.fromBufferAttribute(m.geometry.attributes.position,i);moving.set(0,0,0);
    for(let j=0;j<4;j++){
     const w=sw.getComponent(i,j),mat=maps[si.getComponent(i,j)];
     if(w&&mat)moving.addScaledVector(part.copy(base).applyMatrix4(mat).sub(S),w);
    }
   }
   // Prefer a swivel that stays near the previous elbow. This avoids
   // switching between equally clear solutions on consecutive frames.
   const h=history[side]??={},dt=h.t==null?Infinity:Math.abs(now-h.t);
   const previous=h.p&&dt>1e-6&&dt<.12?root.localToWorld(h.p.clone()):null;
   const candidate=v(),prior=v(),radial=v(),cross=v();
   const score=angle=>{
    rot.setFromAxisAngle(axis,angle);
    let total=0;
    for(const [, ,point,moving] of verts){
     sample.copy(moving).applyQuaternion(rot).sub(moving).add(point);
     local(localV,sample);
     if(localV.y>10||localV.y< -32)continue;
     const d=Math.hypot(localV.x/19.7,(localV.z-1.3)/18.7);
     if(d<1)total+=(1-d)**2*1000;
    }
    el.copy(E).sub(S).applyAxisAngle(axis,angle).add(S);
    if(limit?.cost)for(let j=0;j<=10;j++){
     const u=j/10,r=5.8-2.3*u;
     total+=limit.cost(sample.copy(S).lerp(el,u),pose,r);
     total+=limit.cost(sample.copy(el).lerp(W,u),pose,r);
    }
    const smooth=Math.min(1,Math.max(0,(pose.t-18)/.5),Math.max(0,(21-pose.t)/.5));
    const rate=100-70*smooth*smooth*(3-2*smooth);
    const excess=previous?Math.max(0,candidate.copy(E).sub(S).applyAxisAngle(axis,angle).add(S).distanceTo(previous)-rate*dt):0;
    return total+angle*angle*.08+100000*excess*excess;
   };
   let angle=0,low=score(0);
   for(let n=-12;n<=12;n++){const a=n*.25,k=score(a);if(k<low){low=k;angle=a;}}
   if(previous){
    radial.copy(E).sub(S);radial.addScaledVector(axis,-radial.dot(axis)).normalize();
    prior.copy(previous).sub(S);prior.addScaledVector(axis,-prior.dot(axis)).normalize();
    const a=Math.atan2(axis.dot(cross.copy(radial).cross(prior)),radial.dot(prior)),k=score(a);
    if(k<low){low=k;angle=a;}
   }
   const center=angle;
   for(let n=-8;n<=8;n++){const a=center+n*.0125,k=score(a);if(k<low){low=k;angle=a;}}
   const start=Math.min(1,Math.max(0,pose.t/.25));
   const end=Math.min(1,Math.max(0,(52-pose.t)/.4));
   angle*=start*start*(3-2*start)*end*end*(3-2*end);
   // Restore the palm orientation after swivelling around the wrist axis.
   if(Math.abs(angle)>1e-4){
    s.palm.getWorldQuaternion(palm);
    arms.turn(s.arm,q.setFromAxisAngle(axis,angle));
    s.palm.getWorldQuaternion(inv).invert();
    arms.turn(s.palm,q.copy(palm).multiply(inv));
   }
   s.fore.getWorldPosition(el);
   h.p??=v();root.worldToLocal(h.p.copy(el));h.t=now;
   return;
  }
 };
}
