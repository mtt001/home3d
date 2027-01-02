// The bin lives on the kitchen floor. The tied bag follows his right hand on
// the walk to the entry. All dimensions and plan coordinates are centimetres.
import { TRASH_BIN as bin } from './fpv_nav.js';

export const TRASH_LID_ANGLE=1.47;
const clamp = x => Math.max(0, Math.min(1, x));
const ease = x => { const t=clamp(x); return t*t*(3-2*t); };
const ramp = (t,a,b) => ease((t-a)/(b-a));

export function trashBeat(pose) {
  const t=pose?.t??0, leg=pose?.leg??0;
  const stop=pose?.stops?.[leg], u=Math.max(0,t-(stop?.at??0));
  // On a walk the activity clock is held at the beginning of the next stop.
  const stow=pose?.stow==null?0:clamp(pose.stow/6);
  const lidTime=leg===0?t*(1-ease(stow)):t;
  const open=ramp(lidTime,.65,1.9)*(1-ramp(lidTime,14.7,15.8))*(1-ramp(stow,.65,1));
  return {t,leg,u,stow,open,
    gather:ramp(t,2.1,3.5), tie:ramp(t,3.5,5.9), lift:ramp(t,5.9,8),
    deposit:leg===1?ramp(u,.65,2.4):leg>1?1:0,
    line:leg===2?ramp(u,.35,3.1):0};
}

// Persistent kitchen fixture. The moving lid pivots at its rear edge.
export function trashBin(T, scene, cx, cy) {
  const group=new T.Group(); group.name='kitchen-bin';
  group.position.set(bin.x-cx,0,bin.y-cy); scene.add(group);
  const part=(parent,geo,color,x=0,y=0,z=0,extra={})=>{
    const m=new T.Mesh(geo,new T.MeshStandardMaterial({color,roughness:.78,...extra}));
    m.position.set(x,y,z); parent.add(m); return m;
  };
  part(group,new T.CylinderGeometry(13,10.5,42,24,1,true),0x747e81,0,21,0,{side:T.DoubleSide});
  part(group,new T.CylinderGeometry(10.5,10.5,1,24),0x525c60,0,.5,0);
  part(group,new T.CylinderGeometry(12.4,11.8,5,24,1,true),0x41494b,0,42,0,{side:T.DoubleSide});
  const rim=part(group,new T.TorusGeometry(12.5,.7,8,24),0x545f62,0,44,0);
  rim.rotation.x=Math.PI/2;
  const liner=part(group,new T.CylinderGeometry(11.7,8,23,24,1,true),0x779895,0,32.5,0,{side:T.DoubleSide});
  const fold=part(group,new T.TorusGeometry(11.65,.42,6,24),0xa7c1ba,0,44,0);
  fold.rotation.x=Math.PI/2;
  const hinge=new T.Group(); group.add(hinge); hinge.position.set(0,44,-12);
  part(hinge,new T.CylinderGeometry(13,13,.9,24),0x899296,0,0,12);
  part(hinge,new T.BoxGeometry(3,1.2,1.8),0x657073,0,.6,21);
  part(hinge,new T.BoxGeometry(7,.8,2.4),0x657073,0,1,21);
  return pose => {
    const beat=pose?.id==='trash'?trashBeat(pose):null;
    hinge.rotation.x=beat?-TRASH_LID_ANGLE*beat.open:0;
    fold.visible=liner.visible=!beat||beat.t<8||beat.leg===2&&beat.u>=3.1||beat.stow>.65;
  };
}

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
  function draw(prop,pose,weight) {
    const beat=trashBeat(pose), {leg,stow}=beat;
    const t=leg===0?beat.t*(1-ease(stow)):beat.t;
    const u=leg===2?beat.u*(1-ease(stow)):beat.u;
    const binSpot=pose.stops[0].spot, door=pose.stops[1].spot;
    const w=weight, lift=ramp(t,5.9,8), out=ramp(t,7.1,8), neckHeight=39.5+14.5*ramp(t,2.1,3.5);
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
    const worldQ=root.getWorldQuaternion(rootQ).invert();
    prop.full.quaternion.copy(worldQ);
    const narrow=1-.42*out;
    prop.full.scale.set(narrow,1,narrow);
    if(leg===0)prop.full.quaternion.multiply(gripQ.setFromAxisAngle(up,ramp(t,3.5,5.9)*Math.PI*2));
    if(leg<=1){
      // A slight outward hang clears the knee. The pendulum follows the stride.
      const k=ramp(out,.2,.75)*(1-dep);
      prop.full.quaternion.premultiply(gripQ.setFromAxisAngle(v(0,0,1),.40*k));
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
      if(stow>0&&dep<.98){
        // Let the final stride land before solving a planted squat.
        const lower=ramp(stow,.11,.73);
        neck.lerp(local(v(),46,18,29),lower);
        arms.stoop?.(24*lower*w,null,0,true);
        turnBody(spine,v(1,0,0),-.62*lower*w);
      }
      const actual=gripNeck(neck.clone(),hw*(1-ramp(stow,.73,1)),false,1-dep);
      if(actual&&dep<1)neck.lerp(actual,hw*(1-dep)*(1-ramp(stow,.73,1)));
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
