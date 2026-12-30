// The pour-over is a single sequence. All positions are in the counter's frame.
// A prop stays on its surface until the hand has reached it and returns along
// the same path before the hand withdraws.
import { kitchenSink,setBrewServed,setBrewOnPlate,GRINDER_X,GRINDER_Z } from './kitchen_static.js';
import { shaftGrip } from './life_tool_grip.js';
import { BREW_STOW as STOW } from './life_brew_schedule.js';
const clamp=x=>Math.max(0,Math.min(1,x));
const ease=x=>{x=clamp(x);return x*x*(3-2*x)};
const span=(t,a,b,r=.8)=>ease((t-a)/r)*ease((b-t)/r);
const beakerReach=t=>ease((t-33.2)/.8)*ease((44-t)/2);
const lerp=(a,b,u)=>a.map((v,i)=>v+(b[i]-v)*u);
const track=(t,keys)=>{
 if(t<=keys[0][0])return keys[0][1].slice();
 for(let i=1;i<keys.length;i++)if(t<=keys[i][0]){
  const [a,p]=keys[i-1],[b,q]=keys[i];return lerp(p,q,ease((t-a)/(b-a)));
 }
 return keys.at(-1)[1].slice();
};
export const BREW_LENGTH=44;
// The lid lies on the worktop between these clock times; it is on the jar again at LID_HOME.
const LID_DOWN=2.85,LID_UP=10.75,LID_HOME=11.9;
// The right hand takes the lid off, the left puts it back.
const lidOff=t=>ease(t/1.2)*ease((3.9-t)/1.05),lidBack=t=>ease((t-10.2)/.5)*ease((12.55-t)/.55);
const doseReach=t=>ease((t-12.35)/.55)*ease((20.8-t)/1.5);
const switchPress=t=>ease((t-8.2)/1.8)*ease((12.1-t)/1.1);
// Positions are pivots at the base, except for the bean jar and dose cup,
// whose pivots are at their centres. The final values are pitch and yaw.
export function brewPlan(t){
 const clock=Math.min(BREW_LENGTH,Math.max(0,t));
 t=Math.max(0,clock-3);
 const jar=track(t,[
  [0,[5.6,5,-14,0,0]],[1,[5.6,5,-14,0,0]],[2,[5.6,25,-14,0,0]],
  [2.9,[GRINDER_X+1.2,40,GRINDER_Z,0,0]],[3.7,[GRINDER_X-3.3,39,GRINDER_Z,-2.05,0]],
  [4.8,[GRINDER_X-3.3,39,GRINDER_Z,-2.05,0]],[5.6,[GRINDER_X+1.2,40,GRINDER_Z,0,0]],
  [6.3,[5.6,25,-14,0,0]],[7.2,[5.6,5,-14,0,0]]
 ]);
 const dose=track(t,[
  // The cup waits under the outlet while the left hand puts the lid back. It
  // still reaches the filter on the same beat. It stands clear of the fingers'
  // way behind it.
  [0,[GRINDER_X,6.1,GRINDER_Z-5,0,0]],[9.95,[GRINDER_X,6.1,GRINDER_Z-5,0,0]],
  [10.4,[GRINDER_X,6.1,GRINDER_Z-9.5,0,0]],[10.9,[GRINDER_X-2,20,GRINDER_Z-10,0,0]],
  [11.8,[-9.8,37.5,-3,1.75,0]],[13.5,[-9.8,37.5,-3,1.75,0]],
  [14.6,[GRINDER_X-2,20,GRINDER_Z-10,0,0]],[15.3,[GRINDER_X,6.1,GRINDER_Z-9.5,0,0]],[15.9,[GRINDER_X,6.1,GRINDER_Z-5,0,0]]
 ]);
 const cone=track(t,[
  [0,[-12,14,-3,0,0]],[27,[-12,14,-3,0,0]],
  [28,[-12,27,-3,0,0]],[29,[0,16,-22,0,0]],
  [30,[0,.6,-22,0,0]]
 ]);
 const beaker=track(t,[
  [0,[-12,2.2,-3,0,0]],[31,[-12,2.2,-3,0,0]],
  [32.1,[-12,16,-5,0,0]],[33.4,[-12,17,-9.5,0,0]],
  [34.3,[-12,16,-9.5,.95,0]],[35.7,[-12,16,-9.5,.95,0]],
  [36.6,[-12,17,-9.5,0,0]],[38,[-12,16,-5,0,0]],[39,[-12,2.2,-3,0,0]]
 ]);
 // The right hand takes it off before the left comes for the jar. The left puts it
 // back as soon as the jar is down: it is beside it, and no arm has to reach across.
 const lid=track(clock,[[0,[5.6,10.5,-14,0,0]],[1.15,[5.6,10.5,-14,0,0]],
  [1.5,[5.6,19,-14,0,0]],[2.05,[0,27,-22,0,0]],[LID_DOWN,[1,1,-19,0,0]],
  [LID_UP,[1,1,-19,0,0]],[11.15,[3,19,-18,0,0]],
  [11.5,[5.6,19,-14,0,0]],[LID_HOME,[5.6,10.5,-14,0,0]]]);
 beaker[4]=Math.PI;
 return {t,clock,lid,jar,dose,cone,beaker,grind:span(t,7.2,9.1,.25),
  beans:span(t,3.45,4.75,.2),grounds:span(t,12.1,13.5,.2),
  bloom:span(t,19.3,20.4,.35),pour:span(t,20.7,25.6,.5),
  level: .12*ease((t-19.3)/1.1)+.88*ease((t-20.7)/4.9),
  served:ease((t-34.4)/1.3)};
}
// Swivel the elbow about the shoulder-wrist line until the arm is clear of the
// shirt, its back plane and the fridge beside the worktop. The hand stays put.
export function armGuard(T,root,arms){
 const fitted=!!root.getObjectByName('real-forearms');
 const last={},prevElbow={},v=()=>new T.Vector3(),S=v(),E=v(),W=v(),axis=v(),p=v(),el=v(),a=v();
 const q=new T.Quaternion(),palm=new T.Quaternion(),inv=new T.Quaternion(),finger=v();
 let torso=null;root.traverse(b=>{if(b.isBone&&/^torso$/i.test(b.name))torso=b;});
 const frame=new T.Matrix4(),scale=v();
 const samples=[0,.2,.4,.6,.8,1];
 return (side,pose,limit,ox=0,oz=0)=>{
  const s=arms.sides[side],anchor=pose.anchor,now=pose.t+(pose.stow??0);
  if(!torso||!anchor||!(pose.weight>0))return;
  s.arm.getWorldPosition(S);s.fore.getWorldPosition(E);s.palm.getWorldPosition(W);
  axis.copy(W).sub(S).normalize();
  torso.getWorldScale(scale);frame.copy(torso.matrixWorld).invert();
  // Torso frame in cm: +z is the chest, -z the back.
  const local=(out,world)=>out.copy(world).applyMatrix4(frame).multiply(scale);
  const c=Math.cos(anchor.angle||0),n=Math.sin(anchor.angle||0);
  const over=(x,lim)=>x>lim?x-lim:0;
  // Keep a wrist that is near its limit from being pushed further.
  s.palm.getWorldQuaternion(palm);
  finger.set(0,1,0).applyQuaternion(palm);
  const bend=from=>p.copy(W).sub(from).normalize().angleTo(finger)*180/Math.PI;
  // Live avatar coordinates are centred on the flat. The counter and fridge
  // anchors are in plan coordinates. Express both in the same frame as the arm.
  const fridgeCost=(p,r)=>{
   const f=pose.fridgeAnchor;if(!f)return 0;
   const c=Math.cos(f.angle),s=Math.sin(f.angle),x=p.x+ox-f.x,z=p.z+oz-f.y;
   const d=Math.max(0,Math.min(f.w/2+r-Math.abs(x*c-z*s),
    f.d/2+r-Math.abs(x*s+z*c),p.y+r,f.h+r-p.y));
   return d*d*3000;
  };
  const filterClearance=pose.id==='brew'?Math.max(span(pose.t,12,17,1),span(pose.t,26,37,1)):0;
  // The returning right forearm sweeps past the shirt as the beaker
  // comes home. Give it room without changing the wrist target.
  const returning=fitted&&pose.id==='brew'&&side==='R'?span(pose.t,42.7,44,.35):0;
  const cost=angle=>{
   el.copy(E).sub(S).applyAxisAngle(axis,angle).add(S);
   let sum=0;
   for(const u of samples){
    p.copy(W).sub(el).multiplyScalar(u).add(el);
    const r=4.8-2.3*u;
    if(pose.id==='juice'){sum+=limit?.cost?.(p,pose,r)||0;sum+=limit?.cost?.(a.copy(S).lerp(el,u),pose,5)||0;}
    const dx=p.x+ox-anchor.x,dz=p.z+oz-anchor.y;
    // The fridge starts 19 cm to the side of the worktop's centre.
    if(dx*n+dz*c>-45){const inFridge=over(dx*c-dz*n,14.5-r);sum+=inFridge*inFridge*16;}
    if(pose.fridgeAnchor){
     sum+=fridgeCost(p,r);
     sum+=fridgeCost(a.copy(S).lerp(el,u),5);
    }
    local(a,p);
    if(a.y<-32||a.y>36||u>.85)continue;
    // Give the elbow more room beside the shirt while the filter is set down.
    const d=Math.hypot(a.x/(18+r+2*filterClearance+returning),(a.z-1.3)/(19+r));
    if(d<1)sum+=((1-d)*16)**2*(3+30*filterClearance+8*returning);
   }
   const back=over(-local(a,el).z,0);sum+=back*back*16;
   // When lifting the filter, let the elbow descend under the wrist.
   if(pose.id==='brew'){
    const out=over(Math.abs(local(a,el).x),27);
    sum+=out*out*80*span(pose.t,30,33.8,.75);
   }
   if(W.y<S.y-8){const high=over(el.y,pose.id==='juice'?Math.min(S.y-14,W.y-2):S.y-14);sum+=high*high*(pose.id==='juice'?300:side==='R'&&pose.t<27?60:19);}
   const strain=over(bend(el.copy(E).sub(S).applyAxisAngle(axis,angle).add(S)),55);
   return sum+strain*strain*.1+1.2*angle*angle;
  };
  // Stay on the side of the swivel already taken while he stops.
  // Preserve the swivel on exit.
  const was=pose.weight<1&&pose.t>.7&&last[side]&&Math.abs(now-last[side].t)<.12?last[side].a:null,stay=x=>was===null?0:30*(x-was)**2;
  let best=0,low=cost(0)+stay(0);
  for(let i=-20;i<=20;i++){const k=cost(i*.07)+stay(i*.07);if(k<low){low=k;best=i*.07;}}
  const h=last[side]??={},dt=h.t==null?Infinity:Math.abs(now-h.t);
  const faded=Math.abs(pose.weight-(h.w??pose.weight));
  if(dt<.12&&Math.abs(pose.weight-h.w)<.25){const step=pose.id==='juice'?.10:pose.weight<1&&pose.t>.7?.45:.24;best=h.a+Math.max(-step,Math.min(step,best-h.a));}
  h.t=now;h.w=pose.weight;h.a=best;
  let angle=best*Math.min(1,3*pose.weight);
  // The elbow never travels faster than 144 cm/s, at any frame rate. While he
  // stops the pose clock can stand still: then the fade sets the pace.
  const moved=x=>root.worldToLocal(a.copy(E).sub(S).applyAxisAngle(axis,x).add(S)).distanceTo(prevElbow[side]);
  const cap=dt>0?(pose.stow!=null?80:pose.id==='brew'?90:144)*dt:pose.weight<1&&pose.t>.7?Math.max(1,Math.min(2,120*faded)):Infinity;
  if(dt<.12&&prevElbow[side]&&moved(angle)>cap){
   if(pose.id==='brush'||pose.id==='brew'){
    // Find the nearest point on the elbow's swivel circle, then move toward
    // the preferred angle only as far as the frame's travel permits.
    const from=E.clone().sub(S).projectOnPlane(axis);
    const to=root.localToWorld(prevElbow[side].clone()).sub(S).projectOnPlane(axis);
    let closest=Math.atan2(axis.dot(from.clone().cross(to)),from.dot(to));
    closest+=2*Math.PI*Math.round((angle-closest)/(2*Math.PI));
    const desired=angle;
    let lo=0,hi=1;
    if(moved(closest)>cap)angle=closest;
    else{
     for(let i=0;i<12;i++){
      const mid=(lo+hi)/2;
      if(moved(closest+(desired-closest)*mid)<=cap)lo=mid;
      else hi=mid;
     }
     angle=closest+(desired-closest)*lo;
    }
   }else{
    let pick=angle,least=Infinity;
    for(let i=-30;i<=30;i++){
     const x=angle+i*.05,m=moved(x),k=Math.max(0,m-cap)*100+Math.abs(x-angle);
     if(k<least){least=k;pick=x;}
    }
    angle=pick;
   }
   if(pose.id==='juice'&&limit&&moved(angle)>Math.min(2.8,cap))angle=limit(S,E,axis,root.localToWorld(prevElbow[side].clone()),angle,Math.min(2.8,cap),moved);
   h.a=angle;
  }
  root.worldToLocal((prevElbow[side]??=v()).copy(E).sub(S).applyAxisAngle(axis,angle).add(S));
  if(Math.abs(angle)<1e-4)return;
  arms.turn(s.arm,q.setFromAxisAngle(axis,angle));
  s.palm.getWorldQuaternion(inv).invert();
  arms.turn(s.palm,q.copy(palm).multiply(inv));
 };
}
const templates=new WeakMap();
function models(T,coffeeCorner){
 if(templates.has(T))return templates.get(T);
 const corner=coffeeCorner(T,60,false);
 const sink=kitchenSink(T,72,60,82,false);
 const part=(source,name,pivot)=>{
  const outer=new T.Group(),inner=source.getObjectByName(name).clone(true);
  inner.visible=true;inner.position.sub(new T.Vector3(...pivot));outer.add(inner);return outer;
 };
 const m={
  jar:part(corner,'brew-beans',[6,5,-14]),
  lid:part(corner,'brew-lid',[6,10.5,-14]),
  dose:part(corner,'brew-dose',[GRINDER_X,6.1,GRINDER_Z-4]),
  cone:part(corner,'brew-cone',[-12,14,-3]),
  beaker:part(corner,'brew-beaker',[-12,2.2,-3]),
  kettle:part(sink,'kitchen-parked-kettle',[28,82,-12])
 };
 // The handle faces the right hand. The prop frame remains centred on the glass.
 const glass=m.beaker.children[0];
 glass.rotation.y=Math.PI;
 glass.position.set(-12,2.2,-3).multiplyScalar(-1).applyAxisAngle(new T.Vector3(0,1,0),Math.PI);
 templates.set(T,m);return m;
}
export function createBrew(T,{base,left,right,mesh,cup,root},{coffeeCorner}){
 const templatesForBrew=models(T,coffeeCorner), props={};
 for(const [key,model] of Object.entries(templatesForBrew)){
  props[key]=model.clone(true);props[key].name='life-brew-'+key;base.add(props[key]);
 }
 // Contents move with the vessel. The beaker fill stays above its glass base.
 const handle=new T.Object3D();handle.name='life-kettle-handle';handle.position.set(-7,5,0);props.kettle.add(handle);
 props.kettle.name='life-kettle';
 const grounds=cup(props.dose,0x50301b,0,0,0,1.85,1);
 const liquid=cup(props.beaker,0x442414,0,.45,0,3.75,1);
 const served=cup(base,0x442414,0,0,0,3.8,1);
 const wet=cup(props.cone,0x51301b,0,7,0,3.9,1);
 const beans=Array.from({length:9},()=>mesh(base,new T.IcosahedronGeometry(.65,0),0x69442a,0,0,0));
 const dust=Array.from({length:7},()=>mesh(base,new T.IcosahedronGeometry(.36,0),0x53311a,0,0,0));
 const stream=mesh(base,new T.CylinderGeometry(.3,.3,1,8),0xd2e6e5,0,0,0);
 const grip=root&&shaftGrip(T),leftGrip=root&&shaftGrip(T,false,0);
 if(grip){grip.frame.weight=1;grip.frame.close=1;}
 if(leftGrip){leftGrip.frame.weight=1;leftGrip.frame.close=1;}
 const axis=new T.Vector3(0,1,0),v=new T.Vector3(),q=new T.Quaternion();
 const neutral=[[-22,16,88],[22,16,88]];
 let counterYaw=0;
 const world=(pose,p,anchor=pose.anchor,height=pose.height)=>{
  const a=anchor.angle||0,c=Math.cos(a),s=Math.sin(a);
  const dx=anchor.x+p[0]*c+p[2]*s-pose.end.x;
  const dy=anchor.y-p[0]*s+p[2]*c-pose.end.y;
  const y=counterYaw;
  return new T.Vector3(dx*Math.cos(y)+dy*Math.sin(y),height+p[1],-dx*Math.sin(y)+dy*Math.cos(y));
 };
 const localFromSink=(pose,p)=>{
  const a=pose.kettleAnchor||pose.anchor,b=pose.anchor,aa=a.angle||0,ba=b.angle||0;
  const x=a.x+p[0]*Math.cos(aa)+p[2]*Math.sin(aa)-b.x;
  const z=a.y-p[0]*Math.sin(aa)+p[2]*Math.cos(aa)-b.y;
  return [x*Math.cos(ba)-z*Math.sin(ba),p[1]+(a.h??pose.height)-pose.height,x*Math.sin(ba)+z*Math.cos(ba)];
 };
 const place=(pose,obj,p)=>{
  obj.position.copy(world(pose,p));
  obj.quaternion.setFromAxisAngle(axis,(pose.anchor.angle||0)+counterYaw);
  if(obj===props.kettle)obj.quaternion.multiply(q.setFromAxisAngle(v.set(1,0,0),p[3]||0));
  else if(obj===props.beaker)obj.quaternion.multiply(q.setFromAxisAngle(v.set(1,0,0),-p[3]));
  else obj.quaternion.multiply(q.setFromAxisAngle(v.set(0,0,1),p[3]||0));
  obj.quaternion.multiply(q.setFromAxisAngle(axis,p[4]||0));
 };
 const point=(obj,p)=>v.set(...p).applyQuaternion(obj.quaternion).add(obj.position).clone();
 const aim=(p)=>[p.x,-p.z,p.y];
 const spanLine=(obj,a,b)=>{
  const d=b.clone().sub(a),len=d.length();obj.position.copy(a).addScaledVector(d,.5);
  obj.scale.y=Math.max(.01,len);obj.quaternion.setFromUnitVectors(axis,d.normalize());
 };
 let current=null,coneGrip=0,offK=0,backK=0,letLeft=1,letRight=1,lidTurn=false;
 const holds=[];
 // The dose cup stands upright in his left hand: the fingers close round its wall,
 // the thumb over them. Its centre in the palm's frame, and the finger bends that
 // leave room for it, blended from the fist that carries the jar.
 const DOSE_HOLD=new T.Vector3(1.05,7.77,-3.03),DOSE_PADS=[-.33,-.66,-.2,.3],DOSE_MIDS=[.197,.192,-.026,-.07],DOSE_OPPOSE=.823,DOSE_WRAP=1.4,DOSE_ROLL=.3;
 // The cup crosses the palm at a slant, so the fingers reach a little down to it
 // and the wrist stays within its range at the grinder outlet.
 const DOSE_AXIS=new T.Quaternion().setFromUnitVectors(new T.Vector3(.92,-.37,-.16).normalize(),new T.Vector3(1,0,0));
 const DOSE_UP=new T.Vector3(1,0,0).applyQuaternion(DOSE_AXIS.clone().invert());
 const held=new T.Vector3(),heldUp=new T.Vector3(),heldQ=new T.Quaternion(),baseQ=new T.Quaternion();
 // While he carries and tips the cup it goes where his hand went: where the
 // wrist stops short of the pour, the cup does not slide out of his fingers.
 const inHand=(p,pose)=>{
  const k=(pose.stow==null?1:1-ease((pose.stow-2)/.6))*ease((p.clock-12.9)/.1)*ease((19.1-p.clock)/.1),palm=palms[0];
  if(!palm||k<=0)return;
  const cup=props.dose;
  palm.updateWorldMatrix(true,false);palm.getWorldQuaternion(heldQ);
  base.updateWorldMatrix(true,false);
  cup.position.lerp(base.worldToLocal(palm.getWorldPosition(held).add(heldUp.copy(DOSE_HOLD).applyQuaternion(heldQ))),k);
  heldUp.copy(DOSE_UP).applyQuaternion(heldQ).applyQuaternion(base.getWorldQuaternion(baseQ).invert());
  held.set(0,1,0).applyQuaternion(cup.quaternion);
  cup.quaternion.premultiply(heldQ.setFromUnitVectors(held,heldUp).slerp(baseQ.identity(),1-k));
 };
 const fist=leftGrip&&{pads:[...leftGrip.frame.pads],mids:[...leftGrip.frame.mids],oppose:leftGrip.frame.oppose,wrap:leftGrip.frame.wrap,roll:leftGrip.frame.roll};
 const shape=w=>{
  const f=leftGrip.frame;
  for(let i=0;i<4;i++){f.pads[i]=fist.pads[i]+(DOSE_PADS[i]-fist.pads[i])*w;f.mids[i]=fist.mids[i]+(DOSE_MIDS[i]-fist.mids[i])*w;
   }
  f.oppose=fist.oppose+(DOSE_OPPOSE-fist.oppose)*w;
  f.wrap=fist.wrap+(DOSE_WRAP-fist.wrap)*w;f.roll=fist.roll+(DOSE_ROLL-fist.roll)*w;
 };
 const across=new T.Vector3(),ahead=new T.Vector3(),flat=new T.Vector3(),basis=new T.Matrix4();
 const handGoals=[new T.Quaternion(),new T.Quaternion()],nextGoal=new T.Quaternion(),active=[0,0],turnQ=new T.Quaternion(),swing=new T.Quaternion();
 const idleHands=[new T.Quaternion(),new T.Quaternion()];
 const palms=[root?.getObjectByName('PalmL'),root?.getObjectByName('PalmR')];
 function prepare(t,points,_arms,_weight,pose){
  if(!pose?.anchor||!pose.end)return;
  // While he turns, the prop group may still be rotating with him. Undo
  // its actual heading so resting vessels stay on their supports.
  base.updateWorldMatrix(true,false);
  const frame=base.matrixWorld.elements;
  counterYaw=Math.atan2(frame[2],frame[0]);
  const p=brewPlan(t),rest=localFromSink(pose,[28,0,-12]);
  // Told to stop, he lets go of the switch and of the lid already on its jar. With
  // the lid on the worktop he first sets down what the left hand holds, then the
  // right hand goes to the lid and carries it back.
  const early=pose.stow!=null&&p.clock<44,s=pose.stow??0;
  const fetch=early&&p.clock>=LID_DOWN&&p.clock<=LID_UP;
  lidTurn=p.clock>10||fetch&&s>.6;
  letRight=early?1-ease(s/1.5):1;
  letLeft=fetch?1-ease((s-1)/.45):1;
  // Approach the lid only as he faces the counter. Otherwise a hand can
  // reach behind his shoulder when switching directly from another task.
  const facing=ease(Math.cos(counterYaw-pose.yaw));
  offK=lidOff(p.clock)*(fetch?1-ease(s/1.1):1)*facing;
  backK=lidBack(p.clock)*(early&&p.clock>=LID_HOME?1-ease(s/.6):1);
  if(fetch)backK=Math.max(backK*(1-ease(s/.6)),ease((s-.6)/.8)*ease((2.6-s)/.6));
  const restYaw=(pose.kettleAnchor?.angle||0)-(pose.anchor.angle||0);
  const raised=[rest[0],rest[1]+18,rest[2]];
  const transfer=[rest[0],rest[1]+27,rest[2]];
  const lift=track(p.t,[[0,[...rest,0,restYaw]],[15.1,[...rest,0,restYaw]],
   [16.2,[...raised,0,restYaw]],[17.6,[...transfer,0,-Math.PI/2]],
   [18.8,[-12,27,-15,0,-Math.PI/2]],[25.8,[-12,27,-15,0,-Math.PI/2]],
   [27,[...transfer,0,-Math.PI/2]],[28.4,[...raised,0,restYaw]],
   [29.5,[...rest,0,restYaw]]]);
  const pouring=Math.max(p.bloom,p.pour);
  lift[3]=.95*pouring;
  // Tip is in front of the vessel while the handle stays on the owner's side.
  const z=lift[3],tipZ=10*Math.cos(z)+11*Math.sin(z),tipY=11*Math.cos(z)-10*Math.sin(z);
  const r=1*p.pour;
  lift[0]+=r*Math.cos(p.t*3.1)*pouring;
  lift[1]+=(30-tipY-27)*pouring;
  lift[2]+=(-3-tipZ+15+r*Math.sin(p.t*3.1))*pouring;
  if(pose.stow!=null&&p.clock<44){
   // Stopped early: the hands keep hold and set everything back, then let go (owner_life STOW).
   const w=1-ease(pose.stow/STOW);
   const initial=brewPlan(0),arc=Math.sin(Math.PI*w);
   for(const [a,b,kind] of [[p.jar,initial.jar,'jar'],[p.lid,initial.lid,'lid'],
    [p.dose,initial.dose,'dose'],[p.cone,initial.cone,'cone'],
    [p.beaker,initial.beaker,'beaker'],[lift,[...rest,0,restYaw],'kettle']]){
    if(kind==='cone'&&p.clock>=33)continue;
    // A lid lying on the worktop moves only once the hand has reached it,
    // and after the jar stands in its place again.
    if(kind==='lid'&&fetch){
     // Up first, then across: it clears the jar's rim.
     const take=ease((s-1.4)/.8),across=ease((take-.15)/.85);
     for(let i=0;i<5;i++)a[i]+=(b[i]-a[i])*(i===1?take:across);
     a[1]+=14*Math.sin(Math.PI*take);
     continue;
    }
    // The jar is down early when the lid has still to go on it.
    const soon=fetch&&(kind==='jar'||kind==='dose');
    const v=soon?1-ease(s):w,bow=soon?Math.sin(Math.PI*v):arc;
    const u=kind==='beaker'?w-.22*arc:kind==='cone'?w+.22*arc:v;
    for(let i=0;i<5;i++)a[i]=b[i]+(a[i]-b[i])*u;
    const travel=Math.min(1,Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])/20);
    if(kind==='jar'){a[0]+=6*bow*travel;a[1]+=7*bow*travel;}
    if(kind==='lid')a[1]+=14.3*arc*travel;
    if(kind==='cone'){a[1]+=18*arc*travel;}
    if(kind==='kettle'){a[0]-=18*arc*travel;a[1]+=8*arc*travel;}
   }
  }
  place(pose,props.jar,p.jar);place(pose,props.lid,p.lid);place(pose,props.dose,p.dose);
  place(pose,props.cone,p.cone);place(pose,props.beaker,p.beaker);place(pose,props.kettle,lift);
  const neutralAim=neutral.map(x=>x.slice());
  neutralAim[1]=lerp(neutralAim[1],[23,31,100],span(p.clock,3.95,18.4,.75)*(1-span(p.clock,13.5,16.85,.6)));
  neutralAim[0]=lerp(neutralAim[0],[-27,11,87],ease((p.clock-33.5)/1.7));
  neutralAim[1]=lerp(neutralAim[1],[28,13,88],ease((p.clock-31)/1.5));
  // While it waits for the kettle the right hand stays forward, clear of his side
  // and just above the worktop.
  neutralAim[1][1]+=16*span(p.clock,11,17,1.2);
  neutralAim[1][2]+=6*span(p.clock,11,17,1.2);
  // Wait on the near side of the kettle until reaching for the handle.
  neutralAim[1][1]-=6.35*span(p.clock,13.25,17.3,.75);
  // Withdraw the free hand in front of the plate after setting down the filter.
  holds.length=0;active.fill(0);current={p,pose};
  const hand=(side,obj,offset,k)=>{
   const dest=aim(point(obj,offset));neutralAim[side]=lerp(neutralAim[side],dest,k);
  };
  const wrapped=(side,obj,centre,k)=>{
   if(k<=0)return;
   const c=point(obj,centre);
   // Approach the nearest outer face along the line from one fixed point beside
   // the worktop, so a grip does not change with the place his body stands.
   const shoulder=world(pose,[-23.75+(side?-18:18),139-pose.height,-53+(side?1.35:-1.35)]);
   const dir=c.clone().sub(shoulder).normalize();
   const radial=dir.clone();radial.y=0;radial.normalize();
   const radius=obj===props.jar?3.8:obj===props.cone?0:obj===props.lid?3:obj===props.kettle?2.55:obj===props.beaker?2:0;
   const gap=obj===props.cone?0:obj===props.jar?.85:obj===props.kettle||obj===props.beaker?-1.2:
    1.8;
   const reach=obj===props.cone?6.8:9.3;
   let wrist=c.clone().addScaledVector(radial,-radius-gap).addScaledVector(dir,-reach);
   if(obj===props.cone||obj===props.lid){
    wrist=point(obj,obj===props.cone?[5.5,4.5,-8]:[-2.5,7.8,0]);
    dir.copy(c).sub(wrist);
    if(obj===props.cone)dir.set(0,-.2,1).normalize().applyQuaternion(obj.quaternion);
    if(obj===props.cone)wrist.y+=14*ease((p.clock-32.65)/.55);
    dir.normalize();
   }
   if(obj===props.dose){
    // The thumb side is up the cup, the fingers reach ahead round it, and the
    // hand tips with the cup, so the cup never moves in it.
    across.set(0,1,0).applyQuaternion(obj.quaternion);
    // At the grinder he comes in from a side, so the fingers pass beside it.
    ahead.copy(radial).applyAxisAngle(axis,.4*Math.max(1-ease((p.clock-13.2)/.9),ease((p.clock-17.6)/.9))).applyQuaternion(swing.setFromUnitVectors(axis,across));
    ahead.addScaledVector(across,-ahead.dot(across)).normalize();
    turnQ.setFromRotationMatrix(basis.makeBasis(across,ahead,flat.crossVectors(across,ahead))).multiply(DOSE_AXIS);
    wrist.copy(c).sub(flat.copy(DOSE_HOLD).applyQuaternion(turnQ));
    // It comes to the cup, and leaves it, by the open side of the fingers.
    if(p.clock<13||p.clock>18.9)wrist.addScaledVector(flat.set(0,0,1).applyQuaternion(turnQ),p.clock<13?3*(1-ease((k-.8)/.2)):8*ease((p.clock-19.15)/.3));
    dir.copy(ahead);
   }
   if(obj===props.kettle)wrist.add(new T.Vector3(-1.2+1.25*span(p.clock,18.7,23.5,.8),0,0).applyQuaternion(obj.quaternion));
   if(obj===props.beaker){
    // The fingers move further out as the beaker tips.
    const tipped=Math.min(1,p.beaker[3]/.95);
    wrist=point(obj,[8.4+4*tipped,8,8+3.8*tipped]);
    dir.copy(c).sub(wrist).normalize();
   }
   const reachK=obj===props.cone?Math.min(1,k/.85):k;
   if(obj===props.lid||obj===props.cone){
    const via=aim(world(pose,obj===props.lid?[3,28,-20]:[4,32,-18]));
    const dest=aim(wrist);
    neutralAim[side]=lerp(neutralAim[side],dest,reachK);
    // Leaving the lid on its jar he does not swing back over the way he came:
    // the elbow only comes down.
    const gone=obj===props.lid&&!side&&(early&&fetch?s>2:p.clock>LID_HOME);
    if(!gone)for(let j=0;j<3;j++)neutralAim[side][j]+=(via[j]-(neutral[side][j]+dest[j])*.5)*(obj===props.lid?2:4)*reachK*(1-reachK);
    if(obj===props.lid)neutralAim[side][2]+=(gone?3.5:5)*4*k*(1-k);
   }else if(obj===props.dose){
    // Over the cup first, then down round it: coming from the side, the
    // fingers would pass through its wall.
    const over=Math.min(1,k/.72);
    neutralAim[side]=lerp(neutralAim[side],aim(wrist),over);
    neutralAim[side][2]+=(p.clock>18.9?24:8)*over*(p.clock>18.9?ease((p.clock-19.15)/.3):1-ease((k-.72)/.26))+(p.clock<13?6.8*4*over*(1-over):0);
   }else{
    neutralAim[side]=lerp(neutralAim[side],aim(wrist),k);
   const lift=obj===props.beaker?8+16*ease((p.clock-41.8)/.4)*(1-ease((p.clock-42.4)/.8)):13;
   neutralAim[side][2]+=lift*4*k*(1-k);
   if(obj===props.beaker)neutralAim[side][0]-=20*ease((p.clock-41.7)/.4)*4*k*(1-k);
   if(obj===props.beaker)neutralAim[side][0]-=12*(1-ease((p.clock-33.8)/.3))*4*k*(1-k);
   }
   const handQ=nextGoal;
   base.getWorldQuaternion(handQ).multiply(turnQ.setFromAxisAngle(axis,Math.PI))
    .multiply((side?grip:leftGrip).hand);
   const finger=new T.Vector3(0,1,0).applyQuaternion(handQ);
   const worldDir=dir.clone().applyQuaternion(base.getWorldQuaternion(turnQ));
   handQ.premultiply(swing.setFromUnitVectors(finger,worldDir));
   if(obj===props.dose)base.getWorldQuaternion(handQ).multiply(turnQ.setFromRotationMatrix(basis).multiply(DOSE_AXIS));
   if(obj===props.cone)handQ.premultiply(swing.setFromAxisAngle(worldDir,-Math.PI/2));
   if(active[side]>0)handGoals[side].slerp(handQ,k/(k+active[side]));
   else handGoals[side].copy(handQ);
   active[side]=Math.max(active[side],k);
  };
  wrapped(0,props.jar,[0,0,0],span(p.t,0,8.2,.9)*letLeft);
  wrapped(0,props.lid,[0,0,0],backK);
  wrapped(0,props.dose,[0,0,0],doseReach(p.clock)*letLeft);

  // Approach from the side of the filter. After setting it down, lift
  // clear of the worktop before withdrawing the fingers.
  coneGrip=0;
  if(p.clock>26.8&&p.clock<35.2){
   const idle=neutralAim[0];
   wrapped(0,props.cone,[0,0,-5.2],1);
   const enter=ease((p.clock-26.8)/1.4),take=ease((p.clock-28.2)/1.4);
   const up=ease((p.clock-32.8)/.7),out=ease((p.clock-33.5)/1.7);
   const via=aim(world(pose,[-5.8,36,-28]));
   const wrist=aim(point(props.cone,[9,5.7+10*up,-10.8-4*up]));
   let route=lerp(idle,via,enter);
   const front=aim(point(props.cone,[6.7,5.7,-24]));
   const align=ease((p.clock-28.2)/.7),advance=ease((p.clock-28.9)/.7);
   route=lerp(route,front,align);
   route=lerp(route,wrist,advance);
   neutralAim[0]=lerp(route,idle,out);
   coneGrip=enter*(1-out);
  }
  wrapped(1,props.kettle,[-7,5,0],span(p.t,14.3,30.2,.7));
  wrapped(1,props.beaker,[7.4,5.8,0],beakerReach(p.clock));
  wrapped(1,props.lid,[0,0,0],offK);

  const switchReach=switchPress(p.clock)*letRight;
  neutralAim[1]=lerp(neutralAim[1],aim(world(pose,[9.5,26.5,12])),switchReach);
  // Approach over the front of the grinder, then withdraw clear of its case.
  // The way back is lower, so the elbow does not dip into his side.
  const press=switchPress(p.clock),arc=4*press*(1-press)*letRight;
  neutralAim[1][2]+=(p.clock>11?8:18)*arc;
  neutralAim[1][1]+=15*arc;
  if(switchReach>active[1]){
   // Wrap the switch with the existing grip frame, keeping the palm beside it.
   base.getWorldQuaternion(handGoals[1]).multiply(grip.hand);
   active[1]=switchReach;
  }
  if(pose.weight<1){
   for(let i=0;i<2;i++){
    const palm=_arms.sides[i?'R':'L'].palm;
    const at=root.worldToLocal(palm.getWorldPosition(new T.Vector3()));
    const idle=[at.x,-at.z,at.y+root.position.y];
    // As he turns into the station, release the walking swing gradually.
    const relax=ease(p.clock/.24)*(1-pose.weight)**3;
    idle[1]-=6*relax;
    idle[2]+=4*relax;
    neutralAim[i]=lerp(idle,neutralAim[i],pose.weight);
    const liftFade=1-ease((p.clock-42.5)/1.5);
    // Off the things he has just put down, before the hand goes to his side.
    const liftHeight=pose.stow!=null&&p.clock>.65?10:p.clock>.65?8-1.5*span(p.clock,12,14.5,.5):6;
    neutralAim[i][2]+=(!i&&fetch?0:!i&&early&&p.clock>12.4&&p.clock<15?24:liftHeight)*Math.sin(Math.PI*pose.weight)*liftFade;
    if(i===1)neutralAim[i][2]+=3*span(p.clock,40.8,42.2,.4)*Math.sin(Math.PI*pose.weight);
   }
  }
  points[0]=neutralAim[0];points[1]=neutralAim[1];
 }
 const update=()=>{
  if(!current)return;
  const {p,pose}=current;
  inHand(p,pose);
  const fill=ease((p.t-7.3)/1.6)*(1-ease((p.t-12.2)/1.2));
  grounds.visible=fill>.01;grounds.scale.y=Math.max(.01,fill*2.8);
  grounds.position.y=-2.35+fill*1.4;
  const wetLevel=ease((p.t-12.2)/1.3);
  wet.visible=wetLevel>.01;wet.position.y=6.5;wet.scale.y=Math.max(.01,wetLevel*1.2);
  liquid.visible=p.level>.005;liquid.scale.y=Math.max(.01,8.5*p.level*(1-.7*p.served));
  liquid.position.y=.45+liquid.scale.y/2;
  setBrewOnPlate(p.clock>=33);
  if(p.served>0)setBrewServed(p.served);
  served.visible=p.served>.005;served.scale.y=Math.max(.01,7*p.served);
  served.position.copy(world(pose,[-12,.5+3.5*p.served,-20]));
  for(const [arr,on,from,to] of [
   [beans,p.beans,point(props.jar,[0,5,0]),world(pose,[GRINDER_X,31.5,GRINDER_Z])],
   [dust,p.grounds,point(props.dose,[0,2.8,0]),world(pose,[-12,23,-3])]
  ])arr.forEach((m,i)=>{
   m.visible=on>.1&&pose.stow==null;const k=(p.t*2.4+i/arr.length)%1;
   m.position.copy(from).lerp(to,k);m.position.x+=.4*Math.sin(i*4);
  });
  const wetPour=Math.max(p.bloom,p.pour);
  stream.visible=wetPour>.1&&pose.weight>=.99&&pose.stow==null;
  if(stream.visible){
   const tip=point(props.kettle,[10,11,0]),end=world(pose,[-12,24.7,-3]);
   const radius=1.0*p.pour;end.x+=radius*Math.cos(p.t*3.1);end.z+=radius*Math.sin(p.t*3.1);
   spanLine(stream,tip,end);
  }else if(pose.weight>=.99&&pose.stow==null&&p.t>34.4&&p.t<35.7){
   stream.visible=true;spanLine(stream,point(props.beaker,[0,11,4]),world(pose,[-12,9,-20]));
  }
 };
 update.prepare=prepare;
 const turns=[null,null];
 // Which way round the forearm each hand turns onto the dose cup and the kettle.
 // The shortest way lies close to half a turn, where the sleeve would wind up and
 // then snap back, so the direction is fixed: [way, forearm line in the pose frame].
 // The lid's turn keeps the palm from rolling up as the hand leaves or takes it.
 const WIND={dose:[1,new T.Vector3(.6,-.3,-.74)],kettle:[-1,new T.Vector3(-.7,-.2,-.69)],lid:[1,new T.Vector3(-.7,-.2,-.69)]};
 const frameQ=new T.Quaternion(),delta=new T.Quaternion(),roll=new T.Quaternion(),line=new T.Vector3();
 const turnOnto=(out,goal,[way,along],k)=>{
  line.copy(along).normalize().applyQuaternion(base.getWorldQuaternion(frameQ));
  delta.copy(out).invert().premultiply(goal);
  let angle=2*Math.atan2(delta.x*line.x+delta.y*line.y+delta.z*line.z,delta.w);
  angle=Math.atan2(Math.sin(angle),Math.cos(angle));
  if(angle*way<0)angle+=way*2*Math.PI;
  // What is left of the turn swings the hand; it takes the short way.
  delta.multiply(roll.setFromAxisAngle(line,-angle));
  if(delta.w<0)delta.set(-delta.x,-delta.y,-delta.z,-delta.w);
  delta.slerp(roll.identity(),1-k);
  out.premultiply(roll.setFromAxisAngle(line,angle*k)).premultiply(delta);
 };
 const turnGrip=(g,obj,side,k,t,wind,turn=k)=>{
  if(active[side]>0){
   g.frame.hands[side].copy(handGoals[side]);
   base.getWorldQuaternion(idleHands[side]).multiply(g.hand);
   if(wind)turnOnto(idleHands[side],g.frame.hands[side],wind,turn);
   else idleHands[side].slerp(g.frame.hands[side],turn);
   g.frame.hands[side].copy(idleHands[side]);
  }
  else base.getWorldQuaternion(g.frame.hands[side]).multiply(g.hand);
  g.frame.weight=k;g.frame.close=k;
  return g.frame;
 };
 if(leftGrip)update.panGrip=t=>{
  const u=t-3;

  const jar=span(u,0,8.2,.9)*letLeft,dose=doseReach(t)*letLeft;
  shape(t>18.5&&t<20.8?1:t<=18.5&&dose>0?dose/(dose+Math.max(jar,backK)):0);
  if(u>=0&&t<=18.5){
   const k=1-(1-jar)*(1-backK)*(1-dose);
   // His hand has turned to the cup's side before it comes down round it.
   const onCup=dose>Math.max(jar,backK);
   return turnGrip(leftGrip,props.jar,0,k,t,onCup?WIND.dose:lidTurn?WIND.lid:undefined,onCup?Math.min(1,k/.72):k);
  }
  // It turns away from the cup only as it lifts off it.
  if(t>18.5&&t<20.8)return turnGrip(leftGrip,props.dose,0,doseReach(t)*letLeft,t,WIND.dose,Math.min(1,doseReach(t)*letLeft/.72));
  if(t>26.8&&t<35.2)return turnGrip(leftGrip,props.cone,0,coneGrip,t);
  return turnGrip(leftGrip,null,0,0,t);
 };
 if(grip)update.spatulaGrip=t=>{
  const u=t-3;
  const switchGrip=span(t,8.8,12.1,1.1)*letRight;
  if(switchGrip>offK)return turnGrip(grip,null,1,switchGrip,t);
  if(offK>0)return turnGrip(grip,props.lid,1,offK,t);
  if(u>=14.3&&u<=30.2)return turnGrip(grip,props.kettle,1,span(u,14.3,30.2,.7),t,WIND.kettle);
  if(u>=30.2&&u<=41)return turnGrip(grip,props.beaker,1,beakerReach(t),t);
  return turnGrip(grip,null,1,0,t);
 };
 return update;
}
