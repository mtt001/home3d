// The pour-over is a single sequence. All positions are in the counter's frame.
// A prop stays on its surface until the hand has reached it and returns along
// the same path before the hand withdraws.
import { kitchenSink,setBrewServed } from './kitchen_static.js';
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
export const BREW_LENGTH=44;
// Positions are pivots at the base, except for the bean jar and dose cup,
// whose pivots are at their centres. The final values are pitch and yaw.
export function brewPlan(t){
 const clock=Math.min(BREW_LENGTH,Math.max(0,t));
 t=Math.max(0,clock-3);
 const jar=track(t,[
  [0,[2,5,11,0,0]],[1,[2,5,11,0,0]],[2,[2,20,7,0,0]],
  [2.9,[7,40,3,0,0]],[3.7,[8.5,39,3,-2.05,0]],
  [4.8,[8.5,39,3,-2.05,0]],[5.6,[7,40,3,0,0]],
  [6.3,[2,20,7,0,0]],[7.2,[2,5,11,0,0]]
 ]);
 const dose=track(t,[
  [0,[13,4.5,-1,0,0]],[11.2,[13,4.5,-1,0,0]],
  [11.9,[13,4.5,-6.5,0,0]],[12.8,[11,20,-7,0,0]],
  [14.0,[-9.8,34,-3,2.1,0]],[15.7,[-9.8,34,-3,2.1,0]],
  [16.8,[11,20,-7,0,0]],[17.5,[13,4.5,-6.5,0,0]],[18.1,[13,4.5,-1,0,0]]
 ]);
 const cone=track(t,[
  [0,[-12,14,-3,0,0]],[27,[-12,14,-3,0,0]],
  [28,[-12,27,-3,0,0]],[29,[-12,16,12,0,0]],
  [30,[-12,.6,12,0,0]],[38.7,[-12,.6,12,0,0]],
  [39.7,[-12,30,10,0,0]],[41.1,[-12,14,-3,0,0]]
 ]);
 const beaker=track(t,[
  [0,[-12,2.2,-3,0,0]],[31,[-12,2.2,-3,0,0]],
  [32.1,[-12,16,-5,0,0]],[33.4,[-12,17,-9.5,0,0]],
  [34.3,[-12,16,-9.5,.95,0]],[35.7,[-12,16,-9.5,.95,0]],
  [36.6,[-12,17,-9.5,0,0]],[38,[-12,16,-5,0,0]],[39,[-12,2.2,-3,0,0]]
 ]);
 const lid=track(clock,[[0,[2,10.5,11,0,0]],[.8,[2,10.5,11,0,0]],
  [1.4,[2,19,11,0,0]],[2.4,[15,20,-10,0,0]],[3.2,[9,1,-17,0,0]],
  [10.4,[9,1,-17,0,0]],[11.2,[4,20,-10,0,0]],
  [12.3,[2,19,11,0,0]],[13.1,[2,10.5,11,0,0]]]);
 return {t,clock,lid,jar,dose,cone,beaker,grind:span(t,7.2,9.1,.25),
  beans:span(t,3.45,4.75,.2),grounds:span(t,14.3,15.7,.2),
  bloom:span(t,19.3,20.4,.35),pour:span(t,20.7,25.6,.5),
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
  jar:part(corner,'brew-beans',[2,5,11]),
  lid:part(corner,'brew-lid',[2,10.5,11]),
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
 const neutral=[[-18,16,100],[18,16,100]];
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
 let current=null;
 const holds=[];
 const handGoals=[new T.Quaternion(),new T.Quaternion()],active=[0,0],turnQ=new T.Quaternion(),swing=new T.Quaternion();
 const palms=[root?.getObjectByName('PalmL'),root?.getObjectByName('PalmR')];
 function prepare(t,points,_arms,_weight,pose){
  if(!pose?.anchor||!pose.end)return;
  const p=brewPlan(t),rest=[4,0,-10];
  const lift=track(p.t,[[0,[...rest,0,-Math.PI/2]],[15.1,[...rest,0,-Math.PI/2]],
   [16.2,[4,18,-10,0,-Math.PI/2]],[18.8,[-12,27,-15,0,-Math.PI/2]],
   [25.8,[-12,27,-15,0,-Math.PI/2]],[27.3,[4,18,-10,0,-Math.PI/2]],
   [28.3,[...rest,0,-Math.PI/2]]]);
  const pouring=Math.max(p.bloom,p.pour);
  lift[3]=.95*pouring;
  // Tip is in front of the vessel while the handle stays on the owner's side.
  const z=lift[3],tipZ=10*Math.cos(z)+11*Math.sin(z),tipY=11*Math.cos(z)-10*Math.sin(z);
  const r=1*p.pour;
  lift[0]+=r*Math.cos(p.t*3.1)*pouring;
  lift[1]+=(30-tipY-27)*pouring;
  lift[2]+=(-3-tipZ+15+r*Math.sin(p.t*3.1))*pouring;
  if(pose.weight<1){
   const w=pose.weight,initial=brewPlan(0);
   for(const [a,b] of [[p.jar,initial.jar],[p.lid,initial.lid],[p.dose,initial.dose],
    [p.cone,initial.cone],[p.beaker,initial.beaker],[lift,[...rest,0,-Math.PI/2]]])
    for(let i=0;i<5;i++)a[i]=b[i]+(a[i]-b[i])*w;
  }
  place(pose,props.jar,p.jar);place(pose,props.lid,p.lid);place(pose,props.dose,p.dose);
  place(pose,props.cone,p.cone);place(pose,props.beaker,p.beaker);place(pose,props.kettle,lift);
  const neutralAim=neutral.map(x=>x.slice());holds.length=0;active.fill(0);current={p,pose};
  const hand=(side,obj,offset,k)=>{
   const dest=aim(point(obj,offset));neutralAim[side]=lerp(neutralAim[side],dest,k);
  };
  const wrapped=(side,obj,centre,k,fit=1,hold=0)=>{
   if(k<=0)return;
   const c=point(obj,centre);
   // Approach the nearest outer face along the shoulder-to-prop direction.
   const shoulder=root.localToWorld(new T.Vector3(side?18:-18,139-root.position.y,0));
   base.worldToLocal(shoulder);
   const dir=c.clone().sub(shoulder).normalize();
   const radial=dir.clone();radial.y=0;radial.normalize();
   const radius=obj===props.jar?2.8:obj===props.dose?2.2:obj===props.cone?5.4:obj===props.lid?3:obj===props.kettle?2.4:obj===props.beaker?2:0;
   const wrist=c.clone().addScaledVector(radial,-radius-1.8).addScaledVector(dir,-9.3);
   neutralAim[side]=lerp(neutralAim[side],aim(wrist),k);
   neutralAim[side][2]+=22*4*k*(1-k);
   const handQ=handGoals[side];
   base.getWorldQuaternion(handQ).multiply(turnQ.setFromAxisAngle(axis,Math.PI))
    .multiply((side?grip:leftGrip).hand);
   const finger=new T.Vector3(0,1,0).applyQuaternion(handQ);
   const worldDir=dir.clone().applyQuaternion(base.getWorldQuaternion(turnQ));
   handQ.premultiply(swing.setFromUnitVectors(finger,worldDir));
   active[side]=k;
  };
  wrapped(0,props.jar,[0,0,0],span(p.t,0,7.9,.9),1.15,span(p.clock,3.6,10.4,.4));
  wrapped(0,props.dose,[0,0,0],span(p.t,10.4,18.2,.8),.75,span(p.clock,13.8,20.9,.4));

  wrapped(0,props.cone,[5.2,0,0],span(p.t,26.2,32.2,2),.35,span(p.clock,29.7,33.3,.3));
  wrapped(1,props.kettle,[-7,5,0],span(p.t,14.7,29,.8),.75);
  wrapped(1,props.beaker,[7.4,5.8,0],span(p.t,30.3,40,.8),.43,span(p.clock,33.7,42.3,.3));
  // A free right hand operates the grinder while the dose is collected.
  const lidReach=Math.max(span(p.clock,0,3.7,.8),span(p.clock,10.2,13.6,.8));
  const lidHold=Math.max(span(p.clock,.6,2.95,.2),span(p.clock,12.65,15.55,.2));
  wrapped(0,props.lid,[0,0,0],lidReach,.55,lidHold);

  const switchReach=span(p.t,5.5,11.2,2.3);
  neutralAim[1]=lerp(neutralAim[1],aim(world(pose,[15,26,0])),switchReach);
  points[0]=neutralAim[0];points[1]=neutralAim[1];
 }
 const update=()=>{
  if(!current)return;
  const {p,pose}=current;
  const fill=ease((p.t-7.3)/1.6)*(1-ease((p.t-14.4)/1.2));
  grounds.visible=fill>.01;grounds.scale.y=Math.max(.01,fill*2.8);
  grounds.position.y=-2.35+fill*1.4;
  const wetLevel=ease((p.t-14.4)/1.3);
  wet.visible=wetLevel>.01;wet.position.y=6.5;wet.scale.y=Math.max(.01,wetLevel*1.2);
  liquid.visible=p.level>.005;liquid.scale.y=Math.max(.01,8.5*p.level*(1-.7*p.served));
  liquid.position.y=.45+liquid.scale.y/2;
  if(p.served>0)setBrewServed(p.served);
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
   const radius=1.0*p.pour;end.x+=radius*Math.cos(p.t*3.1);end.z+=radius*Math.sin(p.t*3.1);
   spanLine(stream,tip,end);
  }else if(p.t>34.4&&p.t<35.7){
   stream.visible=true;spanLine(stream,point(props.beaker,[0,11,-4]),world(pose,[-12,9,-20]));
  }
 };
 update.prepare=prepare;
 const turns=[null,null];
 const turnGrip=(g,obj,side,k,t)=>{
  if(active[side]>0)g.frame.hands[side].copy(handGoals[side]);
  else base.getWorldQuaternion(g.frame.hands[side]).multiply(g.hand);
  g.frame.weight=k;g.frame.close=k;
  return g.frame;
 };
 if(leftGrip)update.panGrip=t=>{
  const u=t-3;
  if(t<=3.7||t>=10.2&&t<=13.6)return turnGrip(leftGrip,props.lid,0,Math.max(span(t,0,3.7,.8),span(t,10.2,13.6,.8)),t);
  if(u>=0&&u<=7.9)return turnGrip(leftGrip,props.jar,0,span(u,0,7.9,.9),t);
  if(u>=10.4&&u<=18.2)return turnGrip(leftGrip,props.dose,0,span(u,10.4,18.2,.8),t);
  if(u>=26.2&&u<=32.2)return turnGrip(leftGrip,props.cone,0,span(u,26.2,32.2,2),t);
  return turnGrip(leftGrip,null,0,0,t);
 };
 if(grip)update.spatulaGrip=t=>{
  const u=t-3;
  
  if(u>=14.7&&u<=29)return turnGrip(grip,props.kettle,1,span(u,14.7,29,.8),t);
  if(u>=30.3&&u<=40)return turnGrip(grip,props.beaker,1,span(u,30.3,40,.8),t);
  return turnGrip(grip,null,1,0,t);
 };
 return update;
}
