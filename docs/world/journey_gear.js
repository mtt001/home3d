// The two real outfit meshes supply the shapes. While an item is off the body,
// only its rigid copy is drawn. All positions follow the journey playhead.
// Wall hooks stay put when furniture is moved or hidden. During a transfer
// the drawn mesh approaches the live outfit mesh.
const clamp=t=>Math.max(0,Math.min(1,t)),smooth=t=>{t=clamp(t);return t*t*(3-2*t);};
const names=['pack','cap'],acts={packOn:'pack',capOn:'cap',capOff:'cap',packOff:'pack'};
// The west face of the real 4C wall is x=945.2. The tips clear the leash rail.
export const GEAR_HOOKS={pack:[923,158,455],cap:[928,174,550]};
function phase(segments,s,name){
  const act=segments[s.segment]?.gear;
  if(acts[act]===name){
    const on=act.endsWith('On'),edge=name==='pack'?.20:.30;
    const u=smooth((s.t-edge)/(1-2*edge));
    return {u:on?u:1-u,worn:on?s.t>=1-edge:s.t<=edge,act};
  }
  const on=segments.findIndex(v=>v.gear===name+'On'),off=segments.findIndex(v=>v.gear===name+'Off');
  // A walk that starts outdoors has no dressing sequence.
  if(on<0&&off<0&&!segments.some(v=>v.gear))return {u:1,worn:true};
  const worn=on>=0&&off>=0&&s.segment>on&&s.segment<off;
  return {u:+worn,worn};
}
export function gearState(segments,s){
  return Object.fromEntries(names.map(n=>[n,phase(segments,s,n).worn]));
}
export function createJourneyGear({T,party,avatar,cx=0,cy=0}){
  const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),Q=()=>new T.Quaternion();
  const items={},v=V(),center=V(),local=V(),rootQ=Q(),invQ=Q(),box=new T.Box3();
  const control1=V(),control2=V(),right=V(),back=V();
  const fingers=V(),face=V(),bx=V(),bz=V(),basis=new T.Matrix4(),handQ=Q(),neutralQ=Q(),neutral=V();
  const pivot=V(),spin=Q(),rootInv=Q(),tilt=Q(),axisZ=V(0,0,1);
  // The sculpted hand's fingertip lies at 0.28 in palm space.
  const fingertip=V(0,.28,-.005);
  const torsoBox=new T.Box3(),rootPos=V(),torsoCenter=V(),torsoSize=V(),sv=V(),iq=Q(),itemInv=Q();
  const restDelta=V(),wornDelta=V(),delta=V(),temp=V();
  const gripTri=new T.Triangle(),gripA=V(),gripB=V(),gripC=V();
  let torsoPart=null,cloth=null;
  function pushOutside(out,p,rx,ry,rz){
    const d=Math.sqrt(Math.sqrt((p.x/rx)**4+(p.y/ry)**4+(p.z/rz)**4));
    out.set(0,0,0);
    // Bound the correction near the centre of the volume.
    if(d>1e-5&&d<1)out.copy(p).multiplyScalar(Math.min(4,1/d-1));
    return out;
  }
  function clearStraps(item,u){
    if(u<=0||u>=1)return;
    cloth??=avatar.root.getObjectByName('outfit-baked');
    torsoPart??=cloth?.userData.parts.find(p=>p.name==='outfit-smooth-shirt-torso');
    if(!torsoPart)return;
    avatar.root.getWorldPosition(rootPos);iq.copy(rootQ).invert();
    torsoBox.makeEmpty();
    for(let i=torsoPart.vertexStart;i<torsoPart.vertexStart+torsoPart.vertexCount;i+=8){
      cloth.getVertexPosition(i,sv).applyMatrix4(cloth.matrixWorld).sub(rootPos).applyQuaternion(iq);
      torsoBox.expandByPoint(sv);
    }
    torsoBox.getCenter(torsoCenter);torsoBox.getSize(torsoSize);
    const rx=torsoSize.x*.62+1,ry=torsoSize.y*.62+1,rz=torsoSize.z*.62+1;
    itemInv.copy(item.q).invert();
    const pos=item.geo.attributes.position;
    // Bend the flexible loops around a rounded torso volume. Subtract the
    // endpoint corrections so the real hook and worn attachments stay fixed.
    for(const s of item.source.geometry.userData.straps??[]){
      if(s.steps===12){
        // Swing each loop around the shoulder while keeping its length.
        const direction=-Math.sign(item.base[3*s.start]);
        for(let i=s.start;i<s.start+4*(s.steps+1);i++){
          const along=Math.floor((i-s.start)/4)/s.steps;
          const rot=spin.setFromAxisAngle(face.set(0,1,0),direction*(1.08+.04*Math.min(1,4*Math.sin(Math.PI*along)))*Math.PI*Math.pow(Math.max(0,Math.sin(Math.PI*u)),.75));
          sv.fromArray(item.base,3*i).lerp(temp.fromArray(item.live,3*i),u).applyQuaternion(rot);
          pos.setXYZ(i,sv.x,sv.y,sv.z);
        }
        continue;
      }
      for(let i=s.start;i<s.start+4*(s.steps+1);i++){
        sv.fromBufferAttribute(pos,i).applyQuaternion(item.q).add(item.p)
          .sub(rootPos).applyQuaternion(iq).sub(torsoCenter);
        pushOutside(delta,sv,rx,ry,rz);
        temp.fromArray(item.base,3*i).applyQuaternion(item.restQ).add(item.restP)
          .sub(rootPos).applyQuaternion(iq).sub(torsoCenter);
        pushOutside(restDelta,temp,rx,ry,rz);
        temp.fromArray(item.live,3*i).applyQuaternion(rootQ).add(center)
          .sub(rootPos).applyQuaternion(iq).sub(torsoCenter);
        pushOutside(wornDelta,temp,rx,ry,rz);
        sv.add(delta).addScaledVector(restDelta,-((1-u)**8)).addScaledVector(wornDelta,-(u**8))
          .add(torsoCenter).applyQuaternion(rootQ).add(rootPos).sub(item.p).applyQuaternion(itemInv);
        pos.setXYZ(i,sv.x,sv.y,sv.z);
      }

    }
  }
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
    // Set the cap's cloth anchor above the fitted hair volume.
    if(name==='cap')source.position.y=.08;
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
    item.restQ=Q().setFromAxisAngle(V(0,1,0),name==='pack'?-Math.PI/2:Math.PI/2);
    if(name==='cap'){
      // Map the cap's crown toward the room and its brim down. The base
      // vertices were sampled in root space, so undo that basis first.
      const basis=new T.Matrix4().makeBasis(V(0,0,1),V(-1,0,0),V(0,-1,0));
      item.restQ.setFromRotationMatrix(basis).multiply(item.capBasis)
        .premultiply(Q().setFromAxisAngle(V(0,0,1),-Math.PI/5));
    }
    const anchor=V();let score=-Infinity;
    // The pack hangs vertically, with its back toward the wall.
    for(let i=0;i<pos.count;i++){
      v.fromArray(item.base,3*i).applyQuaternion(item.restQ);
      const rank=name==='pack'?v.y+.6*v.x:v.y+.8*v.x-.1*Math.abs(v.z);
      if(rank>score){score=rank;anchor.copy(v);item.anchorIndex=i;}
    }
    item.restP=at(GEAR_HOOKS[name]).sub(anchor);
    // Keep the back clear of the wall while the handle bears on the hook.
    if(name==='pack'){
      let far=-Infinity;
      for(let i=0;i<pos.count;i++)far=Math.max(far,v.fromArray(item.base,3*i).applyQuaternion(item.restQ).x);
      item.restP.x=Math.min(item.restP.x,945.2-cx-far);
      // Both shoulder loops lie over the peg while the pack hangs.
      // Move the bearing arc of each loop, tapering into the hanging webbing.
      const hook=at(GEAR_HOOKS.pack),inverse=item.restQ.clone().invert();
      const ring=V(),offset=V();
      for(const strap of item.source.geometry.userData.straps??[]){
        if(strap.steps!==26)continue;
        let nearest=Infinity,peak=0;
        for(let step=0;step<=strap.steps;step++)for(let j=0;j<4;j++){
          ring.fromArray(item.base,3*(strap.start+4*step+j)).applyQuaternion(item.restQ).add(item.restP);
          const d=ring.distanceToSquared(hook);
          if(d<nearest){nearest=d;peak=step;offset.copy(hook).sub(ring);}
        }
        if(nearest<=1)continue;
        item.restOffsets??=new Float32Array(item.base.length);
        offset.applyQuaternion(inverse);
        for(let step=1;step<strap.steps;step++){
          const weight=1-smooth(Math.abs(step-peak)/7);
          for(let j=0;j<4;j++){
            const i=strap.start+4*step+j;
            v.copy(offset).multiplyScalar(weight).toArray(item.restOffsets,3*i);
          }
        }
      }
    }
    if(name==='pack'){
      // Leave the bearing point to the hook. Grasp the adjacent part of
      // the handle from the room side.
      const gripAt=anchor.clone();gripAt.x-=7;gripAt.z+=5;
      let best=Infinity;
      for(let i=0;i<pos.count;i++){
        const d=v.fromArray(item.base,3*i).applyQuaternion(item.restQ).distanceToSquared(gripAt);
        if(d<best){best=d;item.index=i;}
      }
      // The worn grip is on the same point of the handle as before the
      // hanging pack was turned. Keep that point for the approach from his back.
      const wornQ=Q(),oldAnchor=V(),oldBase=Q().setFromAxisAngle(V(0,1,0),Math.PI/2),turn=Q();
      for(let angle=0;angle<=75;angle+=5){
        wornQ.copy(oldBase).premultiply(turn.setFromAxisAngle(V(0,0,1),-angle*Math.PI/180));
        let rank=-Infinity,far=-Infinity;
        for(let i=0;i<pos.count;i++){
          v.fromArray(item.base,3*i).applyQuaternion(wornQ);far=Math.max(far,v.x);
          if(v.y+.15*v.x>rank){rank=v.y+.15*v.x;oldAnchor.copy(v);}
        }
        if(928+far-oldAnchor.x<=942)break;
      }
      oldAnchor.x-=7;oldAnchor.z+=5;best=Infinity;
      for(let i=0;i<pos.count;i++){
        const d=v.fromArray(item.base,3*i).applyQuaternion(wornQ).distanceToSquared(oldAnchor);
        if(d<best){best=d;item.wornIndex=i;}
      }
      // Follow the handle surface as the grasp moves to its worn position.
      // A straight line between the two vertices can pass through the handle.
      const tri=new T.Triangle(),p0=V(),p1=V(),p2=V(),near=V(),goal=V();
      const ix=geo.index;
      item.gripFaces=[];
      for(let n=0;n<=32;n++){
        goal.fromArray(item.base,3*item.index).lerp(p0.fromArray(item.base,3*item.wornIndex),n/32);
        let d=Infinity,faceIndex=0;
        for(let k=0;k<ix.count;k+=3){
          const a=ix.getX(k),b=ix.getX(k+1),c=ix.getX(k+2);
          tri.set(p0.fromArray(item.base,3*a),p1.fromArray(item.base,3*b),p2.fromArray(item.base,3*c)).closestPointToPoint(goal,near);
          const distance=near.distanceToSquared(goal);
          if(distance<d){d=distance;faceIndex=k;}
        }
        item.gripFaces.push([ix.getX(faceIndex),ix.getX(faceIndex+1),ix.getX(faceIndex+2)]);
      }
    }
    if(item.restOffsets)for(let i=0;i<pos.count;i++){
      const j=3*i;
      pos.setXYZ(i,item.base[j]+item.restOffsets[j],item.base[j+1]+item.restOffsets[j+1],item.base[j+2]+item.restOffsets[j+2]);
    }
    geo.deleteAttribute('skinIndex');geo.deleteAttribute('skinWeight');
    geo.computeVertexNormals();geo.computeBoundingSphere();
    const mesh=new T.Mesh(geo,source.material);
    mesh.name='held-'+name;mesh.castShadow=mesh.receiveShadow=true;mesh.raycast=()=>{};
    party.add(mesh);item.mesh=mesh;return items[name]=item;
  }
  function place(name,item,u,owner,act){
    const pos=item.geo.attributes.position,origin=item.restP;
    if(u>0){
      // The caller has updated the rig. Sample its actual deformed vertices,
      // then express them in the same centred frame as the resting item.
      sample(item);
      if(name==='pack'){
        // The hand carries the pack around the shoulder, clear of the chest.
        // Carry the upright pack outside the right shoulder. The two controls
        // keep its body clear of the chest until it is behind the shoulder.
        right.set(1,0,0).applyQuaternion(rootQ);
        back.set(0,0,1).applyQuaternion(rootQ);
        control1.set(owner.x,origin.y,owner.z).addScaledVector(right,30).addScaledVector(back,-45);
        control2.set(owner.x,center.y,owner.z).addScaledVector(right,65).addScaledVector(back,5);
        const t=1-u;
        item.p.copy(origin).multiplyScalar(t*t*t)
          .addScaledVector(control1,3*t*t*u).addScaledVector(control2,3*t*u*u)
          .addScaledVector(center,u*u*u);
        // Near the worn attachment, leave room for the pack shell while
        // the shoulder and its skinning settle into their final positions.
        if(act==='packOff'){
          item.p.y+=185*u**8*(1-u);
          item.p.addScaledVector(back,30*u**8*(1-u));
        }
      }else{
        item.p.copy(origin).lerp(center,u);
        local.set(0,12,0).applyQuaternion(rootQ);
        item.p.addScaledVector(local,Math.sin(Math.PI*u));
      }
      if(name==='cap'){
        // The cap is rigid. Rotate its original shape with the head instead
        // of blending two differently oriented sets of brim vertices.
        item.source.getWorldQuaternion(item.capTarget).multiply(item.capBasis);
        turnFromHook(item.q,item.restQ,item.capTarget,u);
      }else item.q.copy(item.restQ).slerp(rootQ,smooth(u/.5));
      for(let i=0;i<pos.count;i++){
        const j=3*i;
        pos.setXYZ(i,
          item.base[j]+(name==='cap'?0:(item.live[j]-item.base[j])*u),
          item.base[j+1]+(name==='cap'?0:(item.live[j+1]-item.base[j+1])*u),
          item.base[j+2]+(name==='cap'?0:(item.live[j+2]-item.base[j+2])*u));
      }
      if(name==='pack'){
        // Swing the bottom away from the forearm while the fingers retain
        // the same handle point. The tilt vanishes at both attachments.
        pivot.fromBufferAttribute(pos,item.index).applyQuaternion(item.q).add(item.p);
        rootInv.copy(rootQ).invert();
        tilt.setFromAxisAngle(axisZ,14*Math.PI/180*Math.sin(Math.PI*u));
        spin.copy(rootQ).multiply(tilt).multiply(rootInv);
        item.q.premultiply(spin);
        local.fromBufferAttribute(pos,item.index).applyQuaternion(item.q);
        item.p.copy(pivot).sub(local);
        clearStraps(item,u);
      }
      if(item.restOffsets)for(let i=0;i<pos.count;i++){
        const j=3*i,w=1-u;
        pos.setXYZ(i,pos.getX(i)+w*item.restOffsets[j],pos.getY(i)+w*item.restOffsets[j+1],pos.getZ(i)+w*item.restOffsets[j+2]);
      }
      pos.needsUpdate=true;item.geo.computeBoundingSphere();item.resting=false;
    }else{
      item.p.copy(origin);item.q.copy(item.restQ);
      // Restore the resting shape after a transfer.
      if(!item.resting){
        pos.array.set(item.base);
        if(item.restOffsets)for(let i=0;i<pos.count;i++){
          const j=3*i;
          pos.setXYZ(i,item.base[j]+item.restOffsets[j],item.base[j+1]+item.restOffsets[j+1],item.base[j+2]+item.restOffsets[j+2]);
        }
        pos.needsUpdate=true;
        item.geo.computeBoundingSphere();item.resting=true;
      }
    }
    // Contact on the side of the cap or the pack's top handle.
    const i=item.index;
    item.grip.fromBufferAttribute(pos,i).applyQuaternion(item.q).add(item.p);
    if(name==='pack'&&u>.8){
      const t=smooth((u-.8)/.2),ids=item.gripFaces[Math.round(t*32)];
      local.fromBufferAttribute(pos,item.index).lerp(gripA.fromBufferAttribute(pos,item.wornIndex),t);
      gripTri.set(gripA.fromBufferAttribute(pos,ids[0]),gripB.fromBufferAttribute(pos,ids[1]),gripC.fromBufferAttribute(pos,ids[2]))
        .closestPointToPoint(local,item.grip);
      item.grip.applyQuaternion(item.q).add(item.p);
    }
  }
  return {
    home(){
      for(const name of names){
        const item=build(name);if(!item)continue;
        place(name,item,0,null,null);
        item.source.visible=false;item.mesh.visible=true;
        item.mesh.position.copy(item.p);item.mesh.quaternion.copy(item.q);
      }
      if(Object.keys(items).length)mountHooks();
      if(hooks)hooks.visible=true;
    },
    pose(segments,s,owner,snap=false){
      const act=segments[s.segment]?.gear;
      const next=segments[s.segment+1]?.gear;
      const preparing=!act&&next;
      const name=acts[act??(preparing?next:null)],item=name&&items[name];
      if(!item)return null;
      const u=preparing?(next.endsWith('On')?0:1):phase(segments,s,name).u;
      place(name,item,u,owner,act);
      // Reach before the act starts so the hand meets the stationary
      // handle before the equipment moves.
      // Release only after the item has reached its worn or hooked state.
      const weight=preparing?.7*smooth(s.t):(.7+.3*smooth(s.t/.22))*(1-smooth((s.t-.70)/.30));
      // Fingers meet the edge. Aim the palm face at the thin surface, with
      // the elbow below and in front of the hand.
      if(name==='cap'){
        face.copy(item.p).sub(item.grip).normalize();
        fingers.set(0,1,0).addScaledVector(face,-face.y).normalize();
      }else{
        face.set(0,-1,0);
        fingers.set(Math.sin(owner.yaw),0,-Math.cos(owner.yaw));
      }
      bz.copy(face).negate();bx.crossVectors(fingers,bz).normalize();
      handQ.setFromRotationMatrix(basis.makeBasis(bx,fingers,bz));
      const release=act==='packOff'?1-smooth(u/.2):0;
      const side=name==='pack'?.3+1.2*release-1.3*(act==='packOff'?Math.sin(Math.PI*u):0):-.3;
      const forward=act==='packOff'?.8+Math.sin(Math.PI*u):.8;
      const elbow=V(Math.sin(owner.yaw)*forward+Math.cos(owner.yaw)*side,-1,
        -Math.cos(owner.yaw)*forward+Math.sin(owner.yaw)*side);
      if(snap){
        // A scrub has no preceding hand pose. Fit the full arm to a target
        // blended from a fixed relaxed position, including during release.
        const sign=name==='pack'?1:-1,rx=Math.cos(owner.yaw),rz=Math.sin(owner.yaw);
        neutral.set(owner.x+sign*22*rx,82,owner.z+sign*22*rz);
        fingers.set(0,-1,0);face.set(-sign*rx,0,-sign*rz);
        bz.copy(face).negate();bx.crossVectors(fingers,bz).normalize();
        neutralQ.setFromRotationMatrix(basis.makeBasis(bx,fingers,bz));
        neutralQ.slerp(handQ,weight);neutral.lerp(item.grip,weight);
        const active={side:name==='pack'?'R':'L',target:neutral.clone(),
          weight:1,style:'pinch',hand:neutralQ.clone(),contact:fingertip,
          bend:elbow,bendWeight:1,grip:weight,shoulderFollow:false};
        const other=-sign;
        neutral.set(owner.x+other*22*rx,82,owner.z+other*22*rz);
        face.set(-other*rx,0,-other*rz);bz.copy(face).negate();
        bx.crossVectors(fingers.set(0,-1,0),bz).normalize();
        neutralQ.setFromRotationMatrix(basis.makeBasis(bx,fingers,bz));
        return {bend:0,reaches:[active,{side:name==='pack'?'L':'R',target:neutral.clone(),
          weight:1,style:'pinch',hand:neutralQ.clone(),contact:fingertip,grip:0,shoulderFollow:false}]};
      }
      return weight>.001?{bend:0,reaches:[{side:name==='pack'?'R':'L',target:item.grip.clone(),
        weight,style:'pinch',hand:handQ.clone(),contact:fingertip,bend:elbow,bendWeight:1}]}:null;
    },
    render(segments,s,owner){
      // Do not create hanging gear before the real outfit has loaded.
      for(const name of names){
        const item=build(name);if(!item)continue;
        mountHooks();
        const {u,worn,act}=phase(segments,s,name);
        if(!worn)place(name,item,u,owner,act);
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
