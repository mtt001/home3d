import {trashBeat, TRASH_LID_ANGLE} from './life_bin.js';
export {trashBin, trashBeat, TRASH_LID_ANGLE} from './life_bin.js';

const clamp = x => Math.max(0, Math.min(1, x));
const ease = x => { const t=clamp(x); return t*t*(3-2*t); };
const ramp = (t,a,b) => ease((t-a)/(b-a));

// The neck is the origin. The soft sides hang below the hand.
export function trashRig(T,k) {
  const {root,arms,v,part,local,planned,palm,reach,turnBody,spine,head,wrapR,wrapL}=k;
  const q=()=>new T.Quaternion(), up=v(0,1,0), a=v(), b=v(), c=v();
  const gripQ=q(), rootQ=q(), orient=q();
  function bag(parent,name) {
    const g=new T.Group();g.name=name;parent.add(g);
    const profile=[[0,-29],[6,-28.8],[10,-26],[11.5,-20],[10.5,-11],[6,-6],[2,-3],[1.7,0]];
    part(g,new T.LatheGeometry(profile.map(([x,y])=>new T.Vector2(x,y)),20),0x40474a);
    part(g,new T.TorusGeometry(2,0.65,8,14),0x535b5d,0,-1,0).rotation.x=Math.PI/2;
    part(g,new T.ConeGeometry(2.5,4,10),0x464e51,0,1,0);
    return g;
  }
  function build(group) {
    const full=bag(group,'trash-bag');
    const liner=new T.Group();liner.name='trash-liner';group.add(liner);
    part(liner,new T.CylinderGeometry(11.7,8,23,24,1,true),0x779895,0,-11.5,0,{side:T.DoubleSide});
    const lip=part(liner,new T.TorusGeometry(11.65,.42,6,24),0xa7c1ba);
    lip.rotation.x=Math.PI/2;
    return {group,full,liner};
  }
  const offset=v(0,5,-2.2), limits={flexion:74.5,extension:69.5,side:29.5};
  function hand(side,point,w,close,curl=2.5,rot=side==='R'?wrapR:wrapL) {
    if(w<=0)return null;
    reach(side,b.copy(point).sub(a.copy(offset).applyQuaternion(rot)),rot,w,
      {relax:.45,tuck:.2*w,palmWeight:w*w,wristLimits:limits});
    arms.grip(side,close*w,curl);
    const p=arms.sides[side].palm;
    return p?root.worldToLocal(p.getWorldPosition(c).add(a.copy(offset).applyQuaternion(p.getWorldQuaternion(q())))):null;
  }
  // The tied neck sits in the curled fingers, beyond the heel of the palm.
  const neckInHand=v(-2,4,-5.9), lidInHand=v(-5.75,1.25,5);
  // Turn the palm down to gather, then roll the fist as the arm drops.
  const carryQ=wrapR.clone().multiply(q().setFromAxisAngle(v(0,0,1),-1.45));
  const pinchL=wrapL.clone().multiply(q().setFromAxisAngle(v(0,0,1),1.45));
  function gripNeck(point,w,lid=false,carryTurn=0) {
    const rot=lid?wrapR:carryQ.clone().multiply(q().setFromAxisAngle(up,1.25*carryTurn));
    const fit=lid?lidInHand:neckInHand;
    const actual=hand('R',point.clone().sub(a.copy(fit).applyQuaternion(rot)),w,.82,lid?2.5:2.65,rot);
    if(!actual)return null;
    const p=arms.sides.R.palm;
    return actual.add(a.copy(fit).applyQuaternion(p.getWorldQuaternion(q()))
      .applyQuaternion(root.getWorldQuaternion(q()).invert()));
  }
  // Compensate the curled fingertips as the handle rotates around its hinge.
  function lidGrip(pose,spot,angle,w) {
    const k=Math.sin(angle)**4;
    const mid=Math.sin(Math.PI*Math.abs(angle)/TRASH_LID_ANGLE);
    const shift=v(6*k+2*mid-.5*k**4,7*k+2.5*mid+2.5-.5*k**4, 2*k).applyAxisAngle(v(1,0,0),angle);
    const edge=planned(pose,{x:spot.x,y:spot.y-12+21*Math.cos(angle)+Math.sin(angle)-.4*Math.sin(angle)},
      44+1.4*Math.cos(angle)-21*Math.sin(angle));
    edge.add(shift);
    gripNeck(edge,w,true);
  }
  // The clock holds at each walking leg. Keep joining through those frames,
  // independent of the per-frame reset of the avatar's resting pose.
  let seen=null, trip=null, joined=0;
  function draw(prop,pose,weight) {
    const beat=trashBeat(pose), {leg,stow}=beat;
    const t=leg===0?beat.t*(1-ease(stow)):beat.t;
    const u=leg===2?beat.u*(1-ease(stow)):beat.u;
    const binSpot=pose.stops[0].spot, door=pose.stops[1].spot;
    const time=beat.t+(pose.stow??0);
    if(trip!==pose.stops||time<seen||time>seen+3)joined=time>.05&&weight>.1?0:1;
    else joined=Math.min(1,joined+(time-seen||1/60)/1.2);
    trip=pose.stops;seen=time;
    const w=weight*ease(joined), lift=ramp(t,5.9,8), out=ramp(t,7.1,8), neckHeight=39.5+14.5*ramp(t,2.1,3.5);
    const dep=leg===1?ramp(u,.65,2.4):leg>1?1:0;
    const neck=prop.full.position;
    planned(pose,binSpot,neckHeight,neck);
    neck.y+=32*ramp(t,5.9,7.1);
    neck.lerp(local(v(),21,7,55),out);
    neck.x+=26*Math.sin(Math.PI*out);neck.z-=7*Math.sin(Math.PI*out);
    neck.lerp(planned(pose,door,29),dep);
    neck.x+=8*Math.sin(Math.PI*dep);
    const walkDistance=Math.hypot(root.position.x+(pose.origin?.x??0)-binSpot.x,
      root.position.z+(pose.origin?.y??0)-binSpot.y);
    const swing=leg===1?Math.sin(walkDistance*.105)*ramp(walkDistance,55,95)*(1-ramp(u,.1,.65))*(1-ramp(stow,0,.3)):0;
    neck.z+=2.2*swing;
    if(leg===1)neck.x+=2*ramp(stow,0,.05)*(1-ramp(stow,.25,.5))*(1-dep);   // clear of the knee as it is set down
    const worldQ=root.getWorldQuaternion(rootQ).invert();
    prop.full.quaternion.copy(worldQ);
    const narrow=1-.42*out;
    prop.full.scale.set(narrow,1,narrow);
    if(leg===0)prop.full.quaternion.multiply(gripQ.setFromAxisAngle(up,ramp(t,3.5,5.9)*Math.PI*2));
    if(leg<=1){
      // A slight outward hang clears the knee. The pendulum follows the stride.
      const k=ramp(out,.2,.75)*(1-dep)*(leg===1?1-ramp(stow,.11,.68):1);
      const clearance=.12*(1-ramp(walkDistance,50,75));
      prop.full.quaternion.premultiply(gripQ.setFromAxisAngle(v(0,0,1),(.40+clearance)*k));
      prop.full.quaternion.premultiply(gripQ.setFromAxisAngle(v(1,0,0),.09*swing*(1-dep)));
    }
    const dist=Math.hypot(root.position.x+(pose.origin?.x??0)-door.x,
      root.position.z+(pose.origin?.y??0)-door.y);
    prop.full.visible=w>.001&&(leg<2||dist<150);
    prop.liner.visible=false;
    let bend=0;
    if(leg===0){
      const lidHand=ramp(t,.08,.65)*(1-ramp(t,1.7,2.1));
      const gather=ramp(t,2.1,3.2);
      const twist=ramp(t,3.5,5.9)*Math.PI*2;
      bend=Math.max(ramp(t,.05,.7)*(1-ramp(t,1.4,2.35)),ramp(t,1.35,3.1)*(1-lift));
      turnBody(spine,v(1,0,0),-.65*bend*w);
      arms.stoop?.(24*bend*w,null,0,true);
      turnBody(head,v(1,0,0),-.12*bend*w);
      if(lidHand>0){
        const angle=-TRASH_LID_ANGLE*beat.open;
        lidGrip(pose,binSpot,angle,lidHand*w);
      }
      if(gather>0){
        const n=planned(pose,binSpot,neckHeight);
        n.y+=32*ramp(t,5.9,7.1);n.lerp(local(v(),21,7,55),out);
        n.x+=26*Math.sin(Math.PI*out);n.z-=7*Math.sin(Math.PI*out);
        const side=v(.15*Math.cos(twist),0,.15*Math.sin(twist)).multiplyScalar(1-lift);
        const fit=ramp(t,2.1,3.5)*(1-ramp(t,5.65,7));
        // Midpoints of the posed thumb and index pads, in palm centimetres.
        const r=v(-3,8.32,-5.86), l=v(3,8.32,-5.86);
        const right=n.clone().add(side).addScaledVector(r.sub(offset).sub(neckInHand).applyQuaternion(carryQ),-fit);
        const actual=gripNeck(right,gather*w,false,out);
        hand('L',n.clone().sub(side).sub(l.sub(offset).applyQuaternion(pinchL)),gather*(1-ramp(t,5.7,6.4))*w,.82,2.65,pinchL);
        if(actual)neck.lerp(actual,out*gather*w);
      }
    } else if(leg===1){
      const db=ramp(u,.1,1.7)*(1-ramp(u,2.45,3));
      arms.stoop?.(24*db*w,null,0,true);
      turnBody(spine,v(1,0,0),-.62*db*w);
      turnBody(spine,v(0,0,1),.04*ramp(walkDistance,55,95)*(1-db)*(1-ramp(stow,0,.3))*w);
      const hw=(1-ramp(u,2.45,3))*w;
      // During a stop the bag is lowered beside the shoe before the hand opens.
      const lower=ramp(stow,.11,.68);
      if(stow>0&&dep<.98){
        // Let the final stride land before solving a planted squat.
        neck.lerp(local(v(),25,35,29),lower);
        arms.stoop?.(44*lower*(1-db)*w,null,0,true);
        turnBody(spine,v(1,0,0),-.72*lower*(1-db)*w);
      }
      const actual=gripNeck(neck.clone(),hw*(1-ramp(stow,.73,1)),false,(1-dep)*(1-lower));
      if(actual&&dep<1)neck.lerp(actual,hw*(1-dep)*(1-ramp(stow,.62,.68)));
    } else if(leg===2){
      const work=ramp(u,0,.85)*(1-ramp(u,2.9,3.25));
      const closeBend=ramp(u,3.25,3.7)*(1-ramp(u,4.65,5));
      bend=Math.max(work*(.55+.45*ramp(u,.35,3.1)),closeBend);
      arms.stoop?.(22*bend*w,null,0,true);
      turnBody(spine,v(1,0,0),-.62*bend*w);
      const line=ramp(u,.35,3.1), point=planned(pose,binSpot,44);
      point.lerp(local(v(),-12,6,86),1-line);
      const liner=prop.liner;
      liner.position.copy(point);liner.quaternion.copy(worldQ);
      const size=(.15+.85*line)*ramp(u,0,.2);
      liner.scale.set(size,Math.max(.08,line),size);
      liner.visible=u>0&&u<3.1&&w>.001;
      if(work>0){
        const side=v(9*size,0,0);
        point.z+=7*size;
        point.y+=12*ramp(line,.48,.95);
        hand('R',point.clone().add(side),work*w,.35);
        hand('L',point.clone().sub(side),work*w,.35);
      }
      const close=ramp(u,3.25,3.7)*(1-ramp(u,4.7,5));
      if(close>0){
        const angle=-TRASH_LID_ANGLE*beat.open;
        lidGrip(pose,binSpot,angle,close*w);
      }
    }
  }
  return [build,draw];
}
