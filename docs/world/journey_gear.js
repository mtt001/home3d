// The two real outfit meshes supply the shapes. While an item is off the body,
// only its rigid copy is drawn. All positions follow the journey playhead.
// Wall hooks stay put when furniture is moved or hidden. During a transfer
// the drawn mesh approaches the live outfit mesh.
const clamp=t=>Math.max(0,Math.min(1,t)),smooth=t=>{t=clamp(t);return t*t*(3-2*t);};
const names=['pack','cap'],acts={packOn:'pack',capOn:'cap',capOff:'cap',packOff:'pack'};
// The west face of the real 4C wall is x=945.2. The tips clear the leash rail.
export const GEAR_HOOKS={pack:[923,158,455],cap:[928,174,550]};
// Ease in and out over a quarter of the way, with an even speed between: a
// long carry then peaks at 1.33 times its mean speed instead of 1.5.
function even(x,r=.25){
  x=Math.max(0,Math.min(1,x));
  const k=1/(1-r);
  return x<r?k*x*x/(2*r):x>1-r?1-k*(1-x)*(1-x)/(2*r):k*(x-r/2);
}
// The handle in his hand goes further for each step of u at some parts of the
// carry than at others. The table gives u at even steps of its way, so that the
// hand never has to rush: about 135 cm in three fifths of the act. He stands a
// little otherwise to take it off, so that way has its own table.
const CARRY_ON=[0,.213,.325,.406,.481,.56,.652,.746,.815,.857,.89,.918,.943,.961,.978,.992,1];
const CARRY_OFF=[0,.128,.217,.291,.361,.431,.505,.587,.68,.771,.856,.931,.96,.976,.987,.995,1];
// How the hand holds the strap going on and coming off: the point in palm space that meets it (within 3 cm of
// the fingertip), the turns of the hand about its own axes (degrees) and how far the thumb closes. And how far
// the hand swings out on its way to and from the hook: up, towards him and to his right (cm).
const GRIP_ON={at:[-.044,.231,.042],turn:[0,-86,0],close:2.4},GRIP_OFF={at:[.006,.293,.059],turn:[25.5,-44,72],close:2.04};
const PATH_ON=[-29.09,25.13,3.21],PATH_OFF=[15,60,0];
// The share of a pack act before the pack leaves and after it arrives; taking it
// off he hangs it a little sooner, so that his hand is down before he walks on.
const PACK_EDGE=.12,PACK_HUNG=.16,PACK_SETTLE=.006;
// How long before the turn to the hook his hand sets out for the pack (s): it is a long way up, and the pack
// may not leave before the hand is there.
const PACK_LEAD=.7;
// The fastest a carried thing makes up for a hand that is not where it was posed (cm/s).
const FOLLOW=200;
function carry(x,table){
  const n=table.length-1,f=even(x,.2)*n,i=Math.min(n-1,Math.floor(f)),t=f-i;
  const a=table[i],b=table[i+1],m=j=>(table[Math.min(n,j+1)]-table[Math.max(0,j-1)])/(j<=0||j>=n?1:2);
  return a+(b-a)*t*t*(3-2*t)+m(i)*t*(1-t)*(1-t)-m(i+1)*t*t*(1-t);
}
// How far through a gear act the things are. An act that begins with a wait (journey_leave.js) holds them
// still for it, while the hand is on its way.
function into(seg,t){return seg?.wait?Math.max(0,(t*seg.duration-seg.wait)/(seg.duration-seg.wait)):t;}
function phase(segments,s,name){
  const act=segments[s.segment]?.gear,t=into(segments[s.segment],s.t);
  if(acts[act]===name){
    const on=act.endsWith('On'),edge=name==='pack'?PACK_EDGE:.30;
    const late=act==='packOff'?PACK_HUNG:edge,hold=name==='pack'?PACK_SETTLE:0,x=(t-edge-(on?0:hold))/(1-edge-late-hold),u=name==='pack'?carry(on?x:1-x,on?CARRY_ON:CARRY_OFF):on?smooth(x):1-smooth(x);
    return {u,worn:on?t>=1-late:t<=edge,act};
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
  const roll=Q(),fingerAxis=V(0,1,0),sideAxis=V(1,0,0),palmAxis=V(0,0,1);
  const pivot=V(),spin=Q(),rootInv=Q(),tilt=Q(),axisZ=V(0,0,1);
  // Where finger and thumb close on a thing, in palm space (the sculpted fingertip
  // lies at 0.28): towards the thumb, which is on the other side of each hand.
  const pinch={R:V(-.065,.265,-.026),L:V(.06,.265,-.025)};
  const packPinch=V(),shown=V(),posed=V();
  // The thing pose() last put a hand on (pack: right, cap: left); render() takes it up once.
  let handR=null,handL=null,carrying=null,ahead=null;
  // The reach of the last steps to the hook. It moves the arm only: journey_pose_guard.js calls it on top of the
  // walk, so that his stride and hips stay the walk's own.
  const lead=()=>avatar.pinHands(ahead);
  function rightPalm(){
    if(!handR)avatar.root.traverse(n=>{if(n.isBone&&/^palmr$/i.test(n.name))handR=n;});
    return handR;
  }
  function leftPalm(){
    if(!handL)avatar.root.traverse(n=>{if(n.isBone&&/^palml$/i.test(n.name))handL=n;});
    return handL;
  }
  const gripTri=new T.Triangle(),gripA=V(),gripB=V(),gripC=V();
  const near=V(),hinge=V(),axis=V(),corner=V(),strapTurn=Q(),clasp=V(),drop=Q();
  function clearStraps(item,u){
    if(u<=0||u>=1)return;
    const pos=item.geo.attributes.position;
    // The padded strip and its thin return form a single loop. Pivot it
    // about the two sewn ends on the bag so neither end drifts or stretches.
    const straps=item.source.geometry.userData.straps;
    const spread=1.72*Math.tanh(3.9*Math.pow(Math.sin(Math.PI*u),.75))*smooth(u/.7);
    for(let side=0;side<2;side++){
      const top=straps[2*side].start,web=straps[2*side+1],last=web.start+4*web.steps;
      hinge.set(0,0,0);axis.set(0,0,0);
      for(let k=0;k<4;k++){
        hinge.addScaledVector(corner.fromBufferAttribute(pos,top+k),.25);
        axis.addScaledVector(corner.fromBufferAttribute(pos,last+k),.25);
      }
      axis.sub(hinge).normalize();if(axis.y<0)axis.negate();
      strapTurn.setFromAxisAngle(axis,-Math.sign(item.base[3*web.start])*spread);
      swing(pos,top,last+4);
      // The chest band is unbuckled during transfer. The buckle, loose
      // tail and clip travel with their side of the harness.
      const band=straps[4].start;
      const split=band+28,end=straps[5].start+4*(straps[5].steps+1);
      const first=side?split:band,stop=side?end:split;
      clasp.fromBufferAttribute(pos,side?band+56:band);
      drop.setFromAxisAngle(axisZ,(side?-1:1)*spread*.8);
      for(let j=first;j<stop;j++){
        corner.fromBufferAttribute(pos,j).sub(clasp).applyQuaternion(drop).add(clasp);
        pos.setXYZ(j,corner.x,corner.y,corner.z);
      }
      swing(pos,first,stop);
      if(side)swing(pos,end,pos.count);
    }
  }
  function swing(pos,start,end){
    for(let i=start;i<end;i++){
      corner.fromBufferAttribute(pos,i).sub(hinge).applyQuaternion(strapTurn).add(hinge);
      pos.setXYZ(i,corner.x,corner.y,corner.z);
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
  function onFace(pos,ids,point,out){
    return gripTri.set(gripA.fromBufferAttribute(pos,ids[0]),gripB.fromBufferAttribute(pos,ids[1]),gripC.fromBufferAttribute(pos,ids[2]))
      .closestPointToPoint(point,out);
  }
  function sample(item){
    const {source,live}=item;
    avatar.root.getWorldQuaternion(rootQ);invQ.copy(rootQ).invert();
    box.makeEmpty();item.mean.set(0,0,0);
    for(let i=0;i<live.length/3;i++){
      source.getVertexPosition(i,v).applyMatrix4(source.matrixWorld);
      box.expandByPoint(v);v.toArray(live,3*i);item.mean.add(v);
    }
    item.mean.multiplyScalar(3/live.length);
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
      p:V(),q:Q(),grip:V(),index:0,geo,resting:true,mean:V(),baseMean:V()};
    sample(item);item.base.set(item.live);
    for(let i=0;i<pos.count;i++)item.baseMean.add(v.fromArray(item.base,3*i));
    item.baseMean.divideScalar(pos.count);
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
    item.drift=V();   // how far off its own way it is shown, with a hand that is late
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
      // Reach over the shoulder to the outer edge at the midpoint of
      // the padded strap. The nearest point to the hanging pack can land
      // halfway down the chest after the fabric is fitted to a new shirt.
      const pad=geo.userData.straps.find(s=>s.steps===26&&item.index>=s.start&&item.index<s.start+4*(s.steps+1));
      item.wornIndex=pad?pad.start+4*(pad.steps/2)+3:item.index;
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
    if(name==='pack'){
      // Separate the held copy at the buckle, underneath its rigid cover.
      const cut=geo.userData.straps[4].start+28,indices=geo.index.array;
      const held=[];
      for(let i=0;i<indices.length;i+=3){
        const a=indices[i],b=indices[i+1],c=indices[i+2];
        if(Math.min(a,b,c)<cut&&Math.max(a,b,c)>=cut)continue;
        held.push(a,b,c);
      }
      geo.setIndex(held);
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
      // The box round a tipped cap is not centred where the cap is. Take the
      // place that lays the rigid copy exactly on the worn one.
      if(name==='cap'){
        item.source.getWorldQuaternion(item.capTarget).multiply(item.capBasis);
        center.copy(item.mean).sub(local.copy(item.baseMean).applyQuaternion(item.capTarget));
      }
      if(name==='pack'){
        // The hand carries the pack around the shoulder, clear of the chest.
        // Carry the upright pack outside the right shoulder. The two controls
        // keep its body clear of the chest until it is behind the shoulder.
        right.set(1,0,0).applyQuaternion(rootQ);
        back.set(0,0,1).applyQuaternion(rootQ);
        control1.set(owner.x,origin.y,owner.z).addScaledVector(right,30).addScaledVector(back,-45);
        control2.set(owner.x,center.y,owner.z).addScaledVector(right,87).addScaledVector(back,5);
        const t=1-u;
        item.p.copy(origin).multiplyScalar(t*t*t)
          .addScaledVector(control1,3*t*t*u).addScaledVector(control2,3*t*u*u)
          .addScaledVector(center,u*u*u);
        // Near the worn attachment, leave room for the pack shell while
        // the shoulder and its skinning settle into their final positions.
        if(act==='packOff'){
          item.p.y+=85*u**5*(1-u);
          item.p.addScaledVector(back,30*u**5*(1-u));
        }
      }else{
        item.p.copy(origin).lerp(center,u);
        local.set(0,12,0).applyQuaternion(rootQ);
        item.p.addScaledVector(local,Math.sin(Math.PI*u));
      }
      if(name==='cap'){
        // The cap is rigid. Rotate its original shape with the head instead
        // of blending two differently oriented sets of brim vertices.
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
      const t=smooth((u-.8)/.2),n=Math.min(31,Math.floor(t*32));
      local.fromBufferAttribute(pos,item.index).lerp(gripA.fromBufferAttribute(pos,item.wornIndex),t);
      // Between two neighbouring faces, so that the grip slides and never hops.
      onFace(pos,item.gripFaces[n],local,near);
      onFace(pos,item.gripFaces[n+1],local,item.grip).lerp(near,1-(t*32-n));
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
      carrying=null;
      if(handR)handR.userData.lead=null;
      const seg=segments[s.segment],act=seg?.gear;
      // Going for the pack he begins to reach on the last steps to its hook, before he turns to it.
      const turn=segments[s.segment+1];
      const early=!act&&!seg?.gearView&&turn?.gearView&&segments[s.segment+2]?.gear==='packOn'
        &&s.t*seg.duration>seg.duration-PACK_LEAD;
      const next=early?'packOn':turn?.gear;
      const preparing=!act&&next;
      const name=acts[act??(preparing?next:null)],item=name&&items[name];
      if(!item)return null;
      const u=preparing?(next.endsWith('On')?0:1):phase(segments,s,name).u;
      place(name,item,u,owner,act);
      // Reach before the act starts so the hand meets the stationary
      // handle before the equipment moves.
      // Release only after the item has reached its worn or hooked state.
      // The hand lets go only when the pack is on him or on the hook, and off the hook it is down again before he
      // walks on.
      const free=act==='packOff'?.84:name==='pack'?1-PACK_EDGE:.70,down=act==='packOff'?.975:1;
      // How far into the way there: the last steps, if the pack is next, and the turn to the hook.
      let ready=s.t;
      if(preparing&&next==='packOn'){
        const whole=PACK_LEAD+(early?turn.duration:seg.duration);
        ready=(early?s.t*seg.duration-(seg.duration-PACK_LEAD):PACK_LEAD+s.t*seg.duration)/whole;
      }
      const weight=preparing?.7*smooth(ready):(.7+.3*smooth(s.t/.22))*(1-smooth((into(seg,s.t)-free)/(down-free)));
      // Fingers meet the edge. Aim the palm face at the thin surface, with
      // the elbow below and in front of the hand.
      if(name==='cap'){
        face.copy(item.p).sub(item.grip).normalize();
        fingers.set(0,1,0).addScaledVector(face,-face.y).normalize();
      }else{
        // Approach the hook from above so the forearm stays above the bag.
        // Coming off, the elbow stays low: the hand comes to the hook a little from below and turned instead,
        // which keeps the forearm clear of the hanging straps.
        const off=act==='packOff';
        const angle=off?-.1*Math.PI/2:(1-smooth(u/.323))*Math.PI/2*.415,forward=Math.cos(angle),down=Math.sin(angle);
        const heading=owner.yaw-(off?1.7*(1-smooth(u/.43)):0);
        face.set(-Math.sin(heading)*down,-forward,Math.cos(heading)*down);
        fingers.set(Math.sin(heading)*forward,-down,-Math.cos(heading)*forward);
      }
      bz.copy(face).negate();bx.crossVectors(fingers,bz).normalize();
      handQ.setFromRotationMatrix(basis.makeBasis(bx,fingers,bz));
      // At the shoulder the thumb wraps around the outer edge of the pad.
      // Roll about the finger line while retaining the same contact point.
      // The point that closes on the strap is not the same going on and off.
      if(name==='pack'){
        const grip=act==='packOn'||preparing&&next==='packOn'?GRIP_ON:GRIP_OFF,k=smooth((u-.72)/.28),[tx,ty,tz]=grip.turn;
        for(const [axis,degrees] of [[sideAxis,tx],[palmAxis,tz],[fingerAxis,ty]])
          handQ.multiply(roll.setFromAxisAngle(axis,degrees*Math.PI/180*k));
        packPinch.fromArray(grip.at).sub(pinch.R).multiplyScalar(k).add(pinch.R);
      }
      // Close the thumb as far as it takes to meet the strap or the brim.
      const closing=name==='pack'?(act==='packOff'?GRIP_OFF:GRIP_ON).close:1.25;
      const release=act==='packOff'?1-smooth(u/.2):0;
      const hookSide=name==='pack'?1-smooth(u/.43):0,off=act==='packOff';
      // At the hook the elbow swings out and up going on, and stays low coming off.
      const side=name==='pack'?.3+1.2*release-1.3*(off?Math.sin(Math.PI*u):0)+(off?-2.5:3.04)*hookSide:-.3;
      const forward=name==='pack'?.8+(off?Math.sin(Math.PI*u):0)+(off?.75:-3.146)*hookSide:.8;
      const elbow=V(Math.sin(owner.yaw)*forward+Math.cos(owner.yaw)*side,-1+(off?-1.1:3.785)*hookSide,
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
          weight:1,style:'pinch',hand:neutralQ.clone(),contact:name==='pack'?packPinch:pinch.L,
          bend:elbow,bendWeight:1,grip:weight*closing,shoulderFollow:false};
        const other=-sign;
        neutral.set(owner.x+other*22*rx,82,owner.z+other*22*rz);
        face.set(-other*rx,0,-other*rz);bz.copy(face).negate();
        bx.crossVectors(fingers.set(0,-1,0),bz).normalize();
        neutralQ.setFromRotationMatrix(basis.makeBasis(bx,fingers,bz));
        return {bend:0,reaches:[active,{side:name==='pack'?'L':'R',target:neutral.clone(),
          weight:1,style:'pinch',hand:neutralQ.clone(),contact:pinch[name==='pack'?'L':'R'],grip:0,shoulderFollow:false}]};
      }
      // Between the rest of his arm and the hung pack the hand goes round the straps, not through them.
      const aim=item.grip.clone();
      if(name==='pack'){
        const bump=4*weight*(1-weight)*(1-smooth(u/.35));
        const [up,towards,aside]=act==='packOff'&&s.t>.5?PATH_OFF:PATH_ON;
        const sin=Math.sin(owner.yaw),cos=Math.cos(owner.yaw);
        aim.x+=(-sin*towards+cos*aside)*bump;aim.y+=up*bump;aim.z+=(cos*towards+sin*aside)*bump;
      }
      carrying=!preparing&&u>0?name:null;
      if(weight<=.001)return null;
      const reaches=[{side:name==='pack'?'R':'L',target:aim,weight,style:'pinch',hand:handQ.clone(),
        contact:name==='pack'?packPinch:pinch.L,bend:elbow,bendWeight:1,grip:closing}];
      if(!early)return {bend:0,reaches};
      if(rightPalm()){ahead=reaches;reaches[0].shoulderFollow=false;handR.userData.lead=lead;}
      return null;
    },
    render(segments,s,owner){
      // Do not create hanging gear before the real outfit has loaded.
      for(const name of names){
        const item=build(name);if(!item)continue;
        mountHooks();
        const {u,worn,act}=phase(segments,s,name);
        if(!worn)place(name,item,u,owner,act);
        item.source.visible=worn;item.mesh.visible=!worn;
        if(!worn){
          item.mesh.position.copy(item.p);item.mesh.quaternion.copy(item.q);
          // The hand he is shown with can be behind the one that was posed (journey_pose_guard.js keeps it to
          // a person's pace): a thing that is off its hook and off him goes with the shown hand.
          // It gets there, and back to its own way, over a few frames: never from one frame to the next.
          const hand=name==='pack'?rightPalm():leftPalm(),point=name==='pack'?packPinch:pinch.L;
          shown.set(0,0,0);
          if(carrying===name&&u>0&&hand?.userData.paced){
            hand.updateWorldMatrix(true,false);
            shown.copy(point).applyMatrix4(hand.matrixWorld)
              .sub(posed.copy(point).applyMatrix4(hand.userData.posed));
          }
          const most=FOLLOW*(hand?.userData.paced?hand.userData.seconds:Infinity);
          shown.sub(item.drift);
          if(shown.lengthSq()>most*most)shown.setLength(most);
          item.mesh.position.add(item.drift.add(shown));
        }else item.drift.set(0,0,0);
      }
      if(handR)handR.userData.paced=false;
      if(handL)handL.userData.paced=false;
      carrying=null;
      if(hooks)hooks.visible=true;
    },
    hide(){if(hooks)hooks.visible=false;for(const item of Object.values(items))item.mesh.visible=false;},
    // Read-only geometry for contact probes.
    item:name=>items[name]
  };
}
