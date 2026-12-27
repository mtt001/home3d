// The two real outfit meshes supply the shapes. While an item is off the body,
// only its rigid copy is drawn. All positions follow the journey playhead.
// Wall hooks stay put when furniture is moved or hidden. During a transfer
// the drawn mesh approaches the live outfit mesh.
const clamp=t=>Math.max(0,Math.min(1,t)),smooth=t=>{t=clamp(t);return t*t*(3-2*t);};
const names=['pack','cap'],acts={packOn:'pack',capOn:'cap',capOff:'cap',packOff:'pack'};
// The west face of the real 4C wall is x=945.2. The tips clear the leash rail.
export const GEAR_HOOKS={pack:[928,158,455],cap:[928,174,550]};
function phase(segments,s,name){
  const act=segments[s.segment]?.gear;
  if(acts[act]===name){
    const on=act.endsWith('On'),u=smooth((s.t-.30)/.40);
    return {u:on?u:1-u,worn:on?s.t>=.70:s.t<=.30,act};
  }
  const on=segments.findIndex(v=>v.gear===name+'On'),off=segments.findIndex(v=>v.gear===name+'Off');
  const worn=on>=0&&off>=0&&s.segment>on&&s.segment<off;
  return {u:+worn,worn};
}
export function gearState(segments,s){
  return Object.fromEntries(names.map(n=>[n,phase(segments,s,n).worn]));
}
export function createJourneyGear({T,party,avatar,cx=0,cy=0}){
  const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),Q=()=>new T.Quaternion();
  const items={},v=V(),center=V(),local=V(),rootQ=Q(),invQ=Q(),box=new T.Box3();
  const facing=Q().setFromAxisAngle(V(0,1,0),Math.PI/2);
  function turnFromHook(out,from,to,t){
    // Keep the same quaternion hemisphere throughout the transfer. The
    // shortest arc can switch sides as the head turns under the cap.
    const sign=to.dot(facing)<0?-1:1,d=Math.max(-.99999,Math.min(.99999,from.dot(to)*sign));
    const angle=Math.acos(d),a=Math.sin((1-t)*angle)/Math.sin(angle),b=sign*Math.sin(t*angle)/Math.sin(angle);
    return out.set(from.x*a+to.x*b,from.y*a+to.y*b,from.z*a+to.z*b,from.w*a+to.w*b).normalize();
  }
  let hooks=null;
  const at=a=>V(a[0]-cx,a[1],a[2]-cy);
  function mountHooks(){
    if(hooks)return;
    hooks=new T.Group();hooks.name='journey-gear-hooks';party.add(hooks);
    const metal=new T.MeshStandardMaterial({color:0x765d44,roughness:.55,metalness:.25});
    function beam(a,b,width){
      const from=at(a),to=at(b),delta=to.clone().sub(from);
      const m=new T.Mesh(new T.BoxGeometry(width,delta.length(),width),metal);
      m.position.copy(from).lerp(to,.5);
      m.quaternion.setFromUnitVectors(V(0,1,0),delta.normalize());
      m.castShadow=m.receiveShadow=true;hooks.add(m);
    }
    for(const [x,y,z] of Object.values(GEAR_HOOKS)){
      beam([945,y-4,z],[943,y-4,z],5);
      // Set the stem back toward the wall so the grasp clears the tip.
      beam([943,y-4,z],[x+8,y-3,z],1.5);
      beam([x+8,y-3,z],[x,y,z],1.5);
    }
  }
  function sample(item){
    const {source,live}=item;
    avatar.root.getWorldQuaternion(rootQ);invQ.copy(rootQ).invert();
    box.makeEmpty();
    for(let i=0;i<live.length/3;i++){
      source.getVertexPosition(i,v).applyMatrix4(source.matrixWorld);
      box.expandByPoint(v);v.toArray(live,3*i);
    }
    box.getCenter(center);
    for(let i=0;i<live.length;i+=3){
      local.fromArray(live,i).sub(center).applyQuaternion(invQ).toArray(live,i);
    }
  }
  function build(name){
    if(items[name])return items[name];
    const source=avatar.root.getObjectByName('hike-'+name);
    if(!source)return null;
    avatar.root.updateMatrixWorld(true);
    const geo=source.geometry.clone(),pos=geo.attributes.position;
    const item={source,live:new Float32Array(pos.count*3),base:new Float32Array(pos.count*3),
      p:V(),q:Q(),grip:V(),index:0,geo,resting:true};
    sample(item);item.base.set(item.live);
    if(name==='cap'){
      const sourceQ=source.getWorldQuaternion(Q());
      item.capBasis=rootQ.clone().invert().multiply(sourceQ).invert();
      item.capTarget=Q();
    }
    box.getSize(local);
    const size=local.clone();
    const wanted=name==='pack'?V(0,size.y/2,0):V(size.x/2,0,0);
    let nearest=Infinity;
    for(let i=0;i<pos.count;i++){
      v.fromArray(item.base,3*i);
      const d=v.distanceToSquared(wanted);
      if(d<nearest){nearest=d;item.index=i;}
      pos.setXYZ(i,v.x,v.y,v.z);
    }
    // Choose a bearing vertex on the actual rotated mesh.
    item.restQ=Q().setFromAxisAngle(V(0,1,0),Math.PI/2);
    if(name==='cap'){
      // Map the cap's crown toward the room and its brim down. The base
      // vertices were sampled in root space, so undo that basis first.
      const basis=new T.Matrix4().makeBasis(V(0,0,1),V(-1,0,0),V(0,-1,0));
      item.restQ.setFromRotationMatrix(basis).multiply(item.capBasis);
    }
    const anchor=V(),baseQ=item.restQ.clone(),rot=Q();let score=-Infinity;
    // Tilt the hanging pack toward the room until its body clears the wall.
    for(let angle=0;angle<=75;angle+=5){
      item.restQ.copy(baseQ).premultiply(rot.setFromAxisAngle(V(0,0,1),-angle*Math.PI/180));
      score=-Infinity;
      for(let i=0;i<pos.count;i++){
        v.fromArray(item.base,3*i).applyQuaternion(item.restQ);
        const rank=name==='pack'?v.y+.15*v.x:v.y+.8*v.x-.1*Math.abs(v.z);
        if(rank>score){score=rank;anchor.copy(v);item.anchorIndex=i;}
      }
      let maxX=-Infinity;
      for(let i=0;i<pos.count;i++)maxX=Math.max(maxX,v.fromArray(item.base,3*i).applyQuaternion(item.restQ).x);
      if(GEAR_HOOKS[name][0]+maxX-anchor.x<=942)break;
      if(name==='cap')break;
    }
    item.restP=at(GEAR_HOOKS[name]).sub(anchor);
    if(name==='pack'){
      // Leave the bearing point to the hook. Grasp the adjacent part of
      // the handle from the room side.
      const gripAt=anchor.clone();gripAt.x-=8;
      let best=Infinity;
      for(let i=0;i<pos.count;i++){
        const d=v.fromArray(item.base,3*i).applyQuaternion(item.restQ).distanceToSquared(gripAt);
        if(d<best){best=d;item.index=i;}
      }
    }
    geo.deleteAttribute('skinIndex');geo.deleteAttribute('skinWeight');
    geo.computeVertexNormals();geo.computeBoundingSphere();
    const mesh=new T.Mesh(geo,source.material);
    mesh.name='held-'+name;mesh.castShadow=mesh.receiveShadow=true;mesh.raycast=()=>{};
    party.add(mesh);item.mesh=mesh;return items[name]=item;
  }
  function place(name,item,u){
    const pos=item.geo.attributes.position,origin=item.restP;
    if(u>0){
      // The caller has updated the rig. Sample its actual deformed vertices,
      // then express them in the same centred frame as the resting item.
      sample(item);
      item.p.copy(origin).lerp(center,u);
      // The hand carries the pack around the shoulder, clear of the chest.
      const arc=Math.sin(Math.PI*u);
      local.set(name==='pack'?70:0,name==='pack'?32:12,name==='pack'?55*u:0).applyQuaternion(rootQ);
      item.p.addScaledVector(local,arc);
      if(name==='cap'){
        // The cap is rigid. Rotate its original shape with the head instead
        // of blending two differently oriented sets of brim vertices.
        item.source.getWorldQuaternion(item.capTarget).multiply(item.capBasis);
        turnFromHook(item.q,item.restQ,item.capTarget,u);
      }else turnFromHook(item.q,item.restQ,rootQ,u);
      for(let i=0;i<pos.count;i++){
        const j=3*i;
        pos.setXYZ(i,
          item.base[j]+(name==='cap'?0:(item.live[j]-item.base[j])*u),
          item.base[j+1]+(name==='cap'?0:(item.live[j+1]-item.base[j+1])*u),
          item.base[j+2]+(name==='cap'?0:(item.live[j+2]-item.base[j+2])*u));
      }
      pos.needsUpdate=true;item.geo.computeBoundingSphere();item.resting=false;
    }else{
      item.p.copy(origin);item.q.copy(item.restQ);
      // Restore the resting shape after a transfer.
      if(!item.resting){
        pos.array.set(item.base);pos.needsUpdate=true;
        item.geo.computeBoundingSphere();item.resting=true;
      }
    }
    // Contact on the side of the cap or the pack's top handle.
    const i=item.index;
    item.grip.fromBufferAttribute(pos,i).applyQuaternion(item.q).add(item.p);
  }
  return {
    pose(segments,s,owner){
      const act=segments[s.segment]?.gear;
      const next=segments[s.segment+1]?.gear;
      const preparing=!act&&next;
      const name=acts[act??(preparing?next:null)],item=name&&items[name];
      if(!item)return null;
      const u=preparing?(next.endsWith('On')?0:1):phase(segments,s,name).u;
      place(name,item,u);
      // Reach before the act starts so the hand meets the stationary
      // handle before the equipment moves.
      const weight=preparing?.7*smooth(s.t):(.7+.3*smooth(s.t/.22))*(1-smooth((s.t-.76)/.24));
      return weight>.001?{bend:0,reaches:[{side:name==='pack'?'R':'L',target:item.grip.clone(),weight,style:'grip'}]}:null;
    },
    render(segments,s,owner){
      // Do not create hanging gear before the real outfit has loaded.
      for(const name of names){
        const item=build(name);if(!item)continue;
        mountHooks();
        const {u,worn}=phase(segments,s,name);
        if(!worn)place(name,item,u);
        item.source.visible=worn;item.mesh.visible=!worn;
        if(!worn){item.mesh.position.copy(item.p);item.mesh.quaternion.copy(item.q);}
      }
      if(hooks)hooks.visible=true;
    },
    hide(){if(hooks)hooks.visible=false;for(const item of Object.values(items))item.mesh.visible=false;},
    // Read-only geometry for contact probes.
    item:name=>items[name]
  };
}
