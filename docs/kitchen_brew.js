// The pour-over is a single sequence. All positions are in the counter's frame.
// A prop stays on its surface until the hand has reached it and returns along
// the same path before the hand withdraws.
import { kitchenSink } from './kitchen_static.js';
import { shaftGrip } from './life_tool_grip.js';
const clamp=x=>Math.max(0,Math.min(1,x));
const ease=x=>{x=clamp(x);return x*x*(3-2*x)};
const span=(t,a,b,r=.8)=>ease((t-a)/r)*ease((b-t)/r);
const lerp=(a,b,u)=>a.map((v,i)=>v+(b[i]-v)*u);
const track=(t,keys)=>{
 if(t<=keys[0][0])return keys[0][1].slice();
 for(let i=1;i<keys.length;i++)if(t<=keys[i][0]){
  const [a,p]=keys[i-1],[b,q]=keys[i];return lerp(p,q,ease((t-a)/(b-a)));
 }
 return keys.at(-1)[1].slice();
};
export const BREW_LENGTH=40;
// Positions are pivots at the base, except for the bean jar and dose cup,
// whose pivots are at their centres. The final values are pitch and yaw.
export function brewPlan(t){
 t=Math.min(BREW_LENGTH,Math.max(0,t));
 const jar=track(t,[
  [0,[9,5,21,0,0]],[1,[9,5,21,0,0]],[2.2,[9,18,20,0,0]],
  [3.3,[9,35,4,-2.05,0]],[4.8,[9,35,4,-2.05,0]],
  [6,[9,18,20,0,0]],[7,[9,5,21,0,0]]
 ]);
 const dose=track(t,[
  [0,[13,4.5,-1,0,0]],[9,[13,4.5,-1,0,0]],[10.2,[11,18,-1,0,0]],
  [12,[ -12,27,-3,2.1,0]],[13.5,[-12,27,-3,2.1,0]],
  [14.5,[11,18,-1,0,0]],[15.3,[13,4.5,-1,0,0]]
 ]);
 const cone=track(t,[
  [0,[-12,14,-3,0,0]],[27,[-12,14,-3,0,0]],
  [28,[-12,27,-3,0,0]],[29,[-12,16,12,0,0]],
  [30,[-12,.6,12,0,0]]
 ]);
 const beaker=track(t,[
  [0,[-12,2.2,-3,0,0]],[31,[-12,2.2,-3,0,0]],
  [32.1,[-12,16,-5,0,0]],[33.4,[-12,17,-16,0,0]],
  [34.3,[-12,16,-17,.95,0]],[35.7,[-12,16,-17,.95,0]],
  [36.6,[-12,17,-16,0,0]],[38,[-12,16,-5,0,0]],[39,[-12,2.2,-3,0,0]]
 ]);
 return {t,jar,dose,cone,beaker,grind:span(t,7.2,9.1,.25),
  beans:span(t,3.45,4.75,.2),grounds:span(t,12.1,13.5,.2),
  bloom:span(t,17.8,19.4,.3),pour:span(t,20,25.6,.4),
  level: .12*ease((t-18)/1.4)+.88*ease((t-20)/5.6),
  served:ease((t-34.4)/1.3)};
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
  jar:part(corner,'brew-beans',[9,5,21]),
  dose:part(corner,'brew-dose',[13,4.5,-1]),
  cone:part(corner,'brew-cone',[-12,14,-3]),
  beaker:part(corner,'brew-beaker',[-12,2.2,-3]),
  kettle:part(sink,'kitchen-parked-kettle',[28,82,-12])
 };
 templates.set(T,m);return m;
}
export function createBrew(T,{base,left,right,mesh,cup,root},{coffeeCorner}){
 const templatesForBrew=models(T,coffeeCorner), props={};
 for(const [key,model] of Object.entries(templatesForBrew)){
  props[key]=model.clone(true);props[key].name='life-brew-'+key;base.add(props[key]);
 }
 // Contents move with the vessel. The beaker fill stays above its glass base.
 const grounds=cup(props.dose,0x50301b,0,0,0,1.85,1);
 const liquid=cup(props.beaker,0x442414,0,.45,0,3.75,1);
 const served=cup(base,0x442414,0,0,0,3.8,1);
 const wet=cup(props.cone,0x51301b,0,7,0,3.9,1);
 const beans=Array.from({length:9},()=>mesh(base,new T.IcosahedronGeometry(.65,0),0x69442a,0,0,0));
 const dust=Array.from({length:7},()=>mesh(base,new T.IcosahedronGeometry(.36,0),0x53311a,0,0,0));
 const stream=mesh(base,new T.CylinderGeometry(.3,.3,1,8),0xd2e6e5,0,0,0);
 const grip=root&&shaftGrip(T);
 const axis=new T.Vector3(0,1,0),v=new T.Vector3(),q=new T.Quaternion(),e=new T.Euler(0,0,0,'YXZ');
 const neutral=[[-17,20,93],[16,21,101]];
 const world=(pose,p,anchor=pose.anchor,height=pose.height)=>{
  const a=anchor.angle||0,c=Math.cos(a),s=Math.sin(a);
  const dx=anchor.x+p[0]*c+p[2]*s-pose.end.x;
  const dy=anchor.y-p[0]*s+p[2]*c-pose.end.y;
  const y=pose.yaw;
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
  obj.quaternion.setFromAxisAngle(axis,(pose.anchor.angle||0)+pose.yaw);
  if(obj===props.beaker)obj.quaternion.multiply(q.setFromAxisAngle(v.set(1,0,0),-p[3]));
  else obj.quaternion.multiply(q.setFromAxisAngle(v.set(0,0,1),p[3]||0));
  obj.quaternion.multiply(q.setFromAxisAngle(axis,p[4]||0));
 };
 const point=(obj,p)=>v.set(...p).applyQuaternion(obj.quaternion).add(obj.position).clone();
 const aim=(p)=>[p.x,-p.z,p.y];
 const spanLine=(obj,a,b)=>{
  const d=b.clone().sub(a),len=d.length();obj.position.copy(a).addScaledVector(d,.5);
  obj.scale.y=Math.max(.01,len);obj.quaternion.setFromUnitVectors(axis,d.normalize());
 };
 function prepare(t,points,_arms,_weight,pose){
  if(!pose?.anchor||!pose.end)return;
  const p=brewPlan(t),rest=localFromSink(pose,[28,0,-12]);
  // The kettle is lifted from the sink's dry strip. Turn the spout toward
  // the filter while clear of the counter, then trace circles at the rim.
  const lift=track(p.t,[[0,[...rest,0,0]],[15.5,[...rest,0,0]],
   [16.6,[rest[0],rest[1]+15,rest[2],0,0]],
   [17.7,[-2,22,-3,0,Math.PI]],
   [25.8,[-2,22,-3,0,Math.PI]],
   [26.1,[-2,22,-3,0,Math.PI]],[27.4,[rest[0],rest[1]+15,rest[2],0,0]],
   [28.3,[...rest,0,0]]]);
  const pouring=span(p.t,17.7,25.8,.65);
  if(pouring){
   lift[3]=-.95*pouring;
   // Rotated tip = Rz(pitch) Ry(pi) * (10,11,0).
   const z=lift[3],tipX=-10*Math.cos(z)-11*Math.sin(z),tipY=-10*Math.sin(z)+11*Math.cos(z);
   const r=2.25*p.pour;
   lift[0]=(-12+r*Math.cos(p.t*3.1))-tipX;
   lift[1]=33-tipY;
   lift[2]=(-3+r*Math.sin(p.t*3.1));
  }
  place(pose,props.jar,p.jar);place(pose,props.dose,p.dose);
  place(pose,props.cone,p.cone);place(pose,props.beaker,p.beaker);place(pose,props.kettle,lift);
  const neutralAim=neutral.map(x=>x.slice());
  const hand=(side,obj,offset,k)=>{
   const dest=aim(point(obj,offset));neutralAim[side]=lerp(neutralAim[side],dest,k);
  };
  hand(0,props.jar,[0,0,-1.8],span(p.t,0,7.9,.9));
  hand(0,props.dose,[0,0,-1.8],span(p.t,8.2,16,.8));
  hand(0,props.cone,[4.5,0,-1],span(p.t,26.2,30.8,.8));
  // Match the wrist to the handle, including the offset from wrist to grip.
  const handle=point(props.kettle,[-7,5,0]);
  const offset=new T.Vector3(-2.93,0,-6.53).applyAxisAngle(axis,-1).applyQuaternion(props.kettle.quaternion);
  neutralAim[1]=lerp(neutralAim[1],aim(handle.sub(offset)),span(p.t,14.7,29,.8));
  hand(1,props.beaker,[5,5,0],span(p.t,30.3,40,.8));
  // A free right hand operates the grinder while the dose is collected.
  const switchReach=span(p.t,7,9.3,.45);
  neutralAim[1]=lerp(neutralAim[1],aim(world(pose,[15,26,0])),switchReach);
  points[0]=neutralAim[0];points[1]=neutralAim[1];
  const fill=ease((p.t-7.3)/1.6)*(1-ease((p.t-12.2)/1.2));
  grounds.visible=fill>.01;grounds.scale.y=Math.max(.01,fill*2.8);
  grounds.position.y=-2.35+fill*1.4;
  const wetLevel=ease((p.t-12.2)/1.3);
  wet.visible=wetLevel>.01;wet.position.y=6.5;wet.scale.y=Math.max(.01,wetLevel*1.2);
  liquid.visible=p.level>.005;liquid.scale.y=Math.max(.01,8.5*p.level);
  liquid.position.y=.45+8.5*p.level/2;
  served.visible=p.served>.005;served.scale.y=Math.max(.01,7*p.served);
  served.position.copy(world(pose,[-12,.5+3.5*p.served,-20]));
  for(const [arr,on,from,to] of [
   [beans,p.beans,point(props.jar,[0,5,0]),world(pose,[13,31.5,3])],
   [dust,p.grounds,point(props.dose,[0,2.8,0]),world(pose,[-12,23,-3])]
  ])arr.forEach((m,i)=>{
   m.visible=on>.1;const k=(p.t*2.4+i/arr.length)%1;
   m.position.copy(from).lerp(to,k);m.position.x+=.4*Math.sin(i*4);
  });
  const wetPour=Math.max(p.bloom,p.pour);
  stream.visible=wetPour>.1;
  if(stream.visible){
   const tip=point(props.kettle,[10,11,0]),end=world(pose,[-12,24.7,-3]);
   const radius=2.25*p.pour;end.x+=radius*Math.cos(p.t*3.1);end.z+=radius*Math.sin(p.t*3.1);
   spanLine(stream,tip,end);
  }else if(p.t>34.4&&p.t<35.7){
   stream.visible=true;spanLine(stream,point(props.beaker,[0,11,-4]),world(pose,[-12,9,-20]));
  }
 }
 const update=()=>{};
 update.prepare=prepare;
 // The kettle grip follows the handle's turn during the pouring stage.
 if(grip)update.spatulaGrip=(t,pose)=>{
  if(pose?.id!=='brew'||t<14.7||t>29)return;
  base.getWorldQuaternion(grip.frame.hands[1]);
  grip.frame.hands[1].multiply(props.kettle.quaternion)
   .multiply(q.setFromAxisAngle(axis,-1)).multiply(grip.hand);
  return grip.frame;
 };
 return update;
}
