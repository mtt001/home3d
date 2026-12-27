// The sink frame is shared by the parked appliances and the moving props.
import {kitchenSink} from './kitchen_static.js';
import {vesselGrip} from './life_grip.js';
import {shaftGrip} from './life_tool_grip.js';
import {juiceMotor as motor} from './juice_audio.js';
import {STOW} from './life_brew_schedule.js';
export const JUICE_SECONDS=52;
const clamp=x=>Math.max(0,Math.min(1,x));
const ease=x=>{x=clamp(x);return x*x*(3-2*x)};
const span=(t,a,b,r=1)=>ease((t-a)/r)*ease((b-t)/r);
const mix=(a,b,k)=>a.map((v,i)=>v+(b[i]-v)*k);
function track(t,keys){
 if(t<=keys[0][0])return keys[0][1].slice();
 for(let i=1;i<keys.length;i++)if(t<=keys[i][0]){
  const [a,p]=keys[i-1],[b,q]=keys[i];return mix(p,q,ease((t-a)/(b-a)));
 }
 return keys.at(-1)[1].slice();
}
const B0=[23,0,12,0], H0=[29,40,25.3,0], G0=[-31,0,-8,0], F0=[-24,3,24,0], M0=[27,0,-15,0];
export function juicePlan(t){
 t=Math.max(0,Math.min(JUICE_SECONDS,t));
 const beaker=track(t,[[0,B0],[3,B0],[5,[12,17,5,0]],[8,[0,17,0,0]],[11,[0,1,-2,0]],
  [17,[0,1,-2,0]],[20,[0,1,-2,0]],[25,[0,1,-2,0]],[32,[0,1,-2,0]],
  [37,[0,1,-2,0]],[39,[0,17,0,0]],[42,[-13,25,-8,1.9]],[44,[-13,25,-8,1.9]],
  [47,[0,17,0,0]],[49,B0]]);
 const blender=track(t,[[0,H0],[19.8,H0],[20.8,[29,52,25.3,0]],[22.1,[12,38,8,0]],
  [23.2,[0,26,-2,0]],[29.7,[0,26,-2,0]],[31.2,[0,39,1,0]],[32.7,[0,25,9,0]],
  [34.7,[0,25,9,0]],[36.2,[12,43,15,0]],[37.7,[29,52,25.3,0]],[39.2,H0]]);
 const blend=span(t,23.2,29.9,.5);
 blender[0]+=blend*.85*Math.cos(t*4);blender[2]+=blend*.85*Math.sin(t*4);
 blender[3]=blend*.022*Math.sin(t*23);
 // The fruit bowl and milk jug are lifted only while the corresponding hand is on them.
 const fruit=track(t,[[0,F0],[2,F0],[4,[0,5,9,0]],[5,[0,5,9,0]],[6.5,F0],[7,F0],[8.2,F0],[9,[-6,22,0,-2.15]],
  [11,[-6,22,0,-2.15]],[12.8,[-20,20,16,0]],[14,F0]]);
 const milk=track(t,[[0,M0],[14.5,M0],[15.3,[16,19,-8,0]],[16,[-5,24,-2,-1.8]],
  [17.3,[-5,24,-2,-1.8]],[18.3,[16,19,-8,0]],[19,M0]]);
 const glass=track(t,[[0,G0],[44,G0],[46.8,[-18,49,-20,0]],[47.4,[-18,49,-20,.45]],
  [48.5,[-18,43,-20,0]],[49.4,[-18,49,-20,.45]],[50,[-18,49,-20,.45]],
  [51,[-6,-10,-2,0]],[51.6,[-6,-14,-2,0]]]);
 return {t,beaker,blender,fruit,milk,glass,blend,rinse:span(t,32.2,35.4,.6),
  pieces:ease((t-9.2)/1.7),liquid:ease((t-23.7)/5),milkFill:ease((t-16)/1.4),
  poured:ease((t-42)/2),sipped:.16*ease((t-47)/.6)+.16*ease((t-49.2)/.6)};
}
export function createJuice(T,{base:parent,mesh,cup,box,root,head}){
 const base=new T.Group();parent.add(base);
 const source=kitchenSink(T,72,60,82,false);
 const clone=(name,pivot)=>{
  const inner=source.getObjectByName(name).clone(true),g=new T.Group();
  inner.visible=true;inner.position.set(0,0,0);g.add(inner);base.add(g);g.name='life-'+name;return g;
 };
 const beaker=clone('juice-beaker'),blender=clone('juice-blender');
 const group=name=>{const g=new T.Group();g.name='life-juice-'+name;base.add(g);return g;};
 const fruit=group('fruit-bowl'),milk=group('milk'),glass=group('glass');
 cup(fruit,0x88a6ae,0,-1,0,7,3,6);
 cup(milk,0xe4ddd0,0,6,0,3.3,12,3);
 cup(milk,0x82969c,0,12,0,2.2,1);
 cup(glass,0xb4d0d1,0,5,0,3.1,10,2.6);
 const board=box(base,0xa87645,-24,.75,24,20,1.5,11);
 const apple=mesh(fruit,new T.SphereGeometry(2.5,14,10),0xc43b2d,-2.7,3,0);
 const stem=box(fruit,0x624322,-2.7,5.4,0,.35,1.3,.35);
 const curve=new T.CatmullRomCurve3([[-1,0,0],[1,-1,1],[4,-.6,1.5],[6,1,1]].map(a=>new T.Vector3(...a)));
 const banana=mesh(fruit,new T.TubeGeometry(curve,12,1.15,8,false),0xe7be3e,0,3,-2);
 const knife=group('knife');
 box(knife,0x343537,0,0,0,2,2,8);
 box(knife,0xaab8bf,0,-.25,-8,1,3,10);
 const drink=cup(glass,0xf2d298,0,4,0,2.5,1);
 const mixLiquid=cup(beaker,0xf2d298,0,4,0,2.7,1);
 const bits=Array.from({length:12},(_,i)=>mesh(base,new T.DodecahedronGeometry(1.15,0),i%3?0xf1d47d:0xe98054,0,0,0));
 const stream=mesh(base,new T.CylinderGeometry(.35,.35,1,8),0xf2d298,0,0,0);
 const water=mesh(base,new T.CylinderGeometry(.35,.35,1,8),0x9dccde,0,0,0);
 const axis=new T.Vector3(0,1,0),v=new T.Vector3(),q=new T.Quaternion();
 const grips=[shaftGrip(T,false,0),shaftGrip(T)];
 const sip={hands:[new T.Quaternion(),new T.Quaternion()]};
 vesselGrip(T,sip,[.346,.181,.136,.29],.82,2.3,1.5,1);
 const sipHand=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().set(
   0,0,1,0,-1,0,0,0,0,-1,0,0,0,0,0,1));
 sipHand.premultiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),.4));
 for(const g of grips){g.frame.weight=1;g.frame.close=1;}
 let now=null, state=null;
 const corrections=[new T.Vector3(),new T.Vector3()],lastHeld=[null,null],samples=[[],[]];
 // Sample the fitted hand surface without changing the hand mesh.
 const handSurface=root?.getObjectByName('owner-hands');
 (handSurface??root)?.traverse(m=>{
  if(!m.isSkinnedMesh)return;
  const si=m.geometry.attributes.skinIndex,sw=m.geometry.attributes.skinWeight;
  if(!si||!sw)return;
  const candidates=[[],[]];
  for(let i=0;i<si.count;i++){
   let b=0;for(let j=1;j<4;j++)if(sw.getComponent(i,j)>sw.getComponent(i,b))b=j;
   const name=m.skeleton.bones[si.getComponent(i,b)]?.name||'';
   if(!/palm|wrist|hand|thumb|index|middle|ring|pinky|finger|fseg/i.test(name))continue;
   const side=/(?:l$|-l(?:-|$))/i.test(name)?0:/(?:r$|-r(?:-|$))/i.test(name)?1:-1;
   if(side>=0)candidates[side].push(i);
  }
  candidates.forEach((list,side)=>{
   const stride=Math.max(1,Math.floor(list.length/800));
   for(let j=0;j<list.length;j+=stride)samples[side].push([m,list[j]]);
  });
 });
 const sampleV=new T.Vector3(),sampleP=new T.Vector3(),normal=new T.Vector3(),delta=new T.Vector3();
 const invM=new T.Matrix4(),objQ=new T.Quaternion(),rootInv=new T.Quaternion();
 let rightPalm=null;
 root?.traverse(o=>{if(o.isBone&&o.name.toLowerCase()==='palmr')rightPalm=o;});
 const followQ=new T.Quaternion(),followP=new T.Vector3(),followOffset=new T.Vector3();
 const knifeHome=[-31,3,24,0];
 const point=(obj,p)=>new T.Vector3(...p).applyQuaternion(obj.quaternion).add(obj.position);
 const place=(obj,p)=>{
  obj.position.set(p[0],p[1],p[2]);
  obj.rotation.set(0,0,p[3]||0);
 };
 function prepare(t,points,_arms,_weight,pose){
  if(!pose?.anchor||!pose.end)return;
  const p=juicePlan(t);
  base.position.y=pose.height;
  // A stop lowers carried objects to the counter over the shared stow interval.
  if(pose.stow!=null){
   const k=ease(pose.stow/STOW),arc=Math.sin(Math.PI*k);
   for(const [key,home] of [['beaker',B0],['blender',H0],['fruit',F0],['milk',M0],['glass',G0]]){
    const a=p[key],dest=home;
    if(Math.hypot(a[0]-dest[0],a[1]-dest[1],a[2]-dest[2],a[3]-dest[3])<.001)continue;
    for(let j=0;j<4;j++)a[j]+=(dest[j]-a[j])*k;
    if(key==='blender'){a[1]+=12*arc;a[2]-=6*arc;}
    else a[1]+=8*arc;
   }
  }
  const cut=span(p.t,6.8,9.3,.45);
  const knifePose=track(p.t,[[0,knifeHome],[6.6,knifeHome],[7.1,[-25,10,24,0]],
    [7.5,[-25,7,24,0]],[7.8,[-25,10,24,0]],[8.2,[-25,7,24,0]],
    [8.5,[-25,10,24,0]],[8.9,[-25,7,24,0]],[9.3,knifeHome]]);
  if(pose.stow!=null){
   const k=ease(pose.stow/STOW);
   for(let i=0;i<4;i++)knifePose[i]+=(knifeHome[i]-knifePose[i])*k;
   if(k>0&&k<1)knifePose[1]+=4*Math.sin(Math.PI*k);
  }
  place(knife,knifePose);
  const sipTilt=p.glass[3],rootTilt=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),sipTilt);
  const rootQ=root.getWorldQuaternion(new T.Quaternion());
  const baseQ=rootQ.clone().multiply(new T.Quaternion().setFromAxisAngle(axis,(pose.yaw||0)-(pose.anchor.angle||0)));
  const glassQ=rootQ.clone().multiply(rootTilt);
  if(head){
   const lip=head.localToWorld(new T.Vector3(0,-.0257,.254));
   const offset=new T.Vector3(0,10,3.1).applyQuaternion(glassQ);
   const goal=lip.sub(offset);
   const a=pose.anchor.angle||0,dx=goal.x-pose.anchor.x+(pose.sceneOrigin?.x||0),dz=goal.z-pose.anchor.y+(pose.sceneOrigin?.z||0);
   const mouth=[dx*Math.cos(a)+dz*Math.sin(a),goal.y-pose.height,-dx*Math.sin(a)+dz*Math.cos(a)];
   const lift=ease((p.t-44)/2.8)*ease((52-p.t)/1.8)*(pose.stow==null?1:1-ease(pose.stow/STOW));
   for(let i=0;i<3;i++)p.glass[i]+=(mouth[i]-p.glass[i])*lift;
  }

  for(const [obj,key] of [[beaker,'beaker'],[blender,'blender'],[fruit,'fruit'],[milk,'milk'],[glass,'glass']])place(obj,p[key]);
  glass.quaternion.copy(baseQ).invert().multiply(glassQ);
  const a=pose.anchor.angle||0,c=Math.cos(a),s=Math.sin(a),y=pose.yaw,cy=Math.cos(y),sy=Math.sin(y);
  const toAim=local=>{
   const dx=pose.anchor.x+local.x*c-local.z*s-pose.end.x;
   const dz=pose.anchor.y+local.x*s+local.z*c-pose.end.y;
   return [dx*cy+dz*sy,-(-dx*sy+dz*cy),pose.height+local.y];
  };
  const idle=[[-23,8,87],[23,8,87]];
  // Each hand visits only objects it can reach. Between visits the wrist travels
  // in an arc above the worktop.
  const visits=[
   [[1,50,beaker,[3,7,0]]],
   [[.3,6.6,fruit,[0,1,0]],[6.6,9.3,knife,[0,0,0]],[9.3,14.5,fruit,[0,1,0]],[14.5,19.2,milk,[0,7,0]],[18.8,40.2,blender,[0,0,0]],
    [40.2,52,glass,[2.8,5,0]]]
  ];
  const handQ=[],strength=[],held=[];
  for(let side=0;side<2;side++){
   let aim=idle[side].slice(),strengthK=0,orient=null;
   for(const [start,end,obj,off] of visits[side]){
    const k=obj===glass?ease((t-start)/1.1)*ease((end-t)/.4):span(t,start,end,Math.min(1.1,(end-start)/3));
    if(!k)continue;
    if(obj===glass){
     const dest=toAim(glass.position);
     const wristOffset=new T.Vector3(-7,-5,0).applyQuaternion(rootTilt).negate();
     dest[0]+=wristOffset.x;dest[1]-=wristOffset.z;dest[2]+=wristOffset.y;
     const d=corrections[side];dest[0]+=d.x;dest[1]-=d.z;dest[2]+=d.y;
     aim=mix(aim,dest,k);aim[2]+=10*4*k*(1-k);
     strengthK=k;orient=glassQ.clone().multiply(sipHand);held[side]=obj;
     continue;
    }
    const radius=obj===beaker?3.6:obj===blender?2.35:obj===fruit?7:obj===milk?3.3:obj===glass?3.1:1;
    const azimuth=new T.Quaternion().setFromAxisAngle(axis,a-y);
    const wrap=obj.quaternion.clone().multiply(azimuth);
    const padding=obj===beaker?3.6:obj===blender?2.3:.8;
    const offset=new T.Vector3((side?1:-1)*(radius+padding),0,6).applyQuaternion(wrap);
    const centre=point(obj,off).add(offset),dest=toAim(centre);
    aim=mix(aim,dest,k);aim[2]+=10*4*k*(1-k);
    strengthK=k;
    const rot=new T.Quaternion().setFromAxisAngle(axis,y-a).multiply(wrap).multiply(grips[side].hand);
    root.getWorldQuaternion(q);rot.premultiply(q);
    orient=rot;held[side]=obj;
   }
   if(lastHeld[side]!==held[side]){
    corrections[side].set(0,0,0);lastHeld[side]=held[side];
   }
   if(held[side]===beaker||held[side]===blender){
    const d=corrections[side],k=strengthK;
    aim[0]+=d.x*k;aim[1]-=d.z*k;aim[2]+=d.y*k;
   }
   points[side]=mix(idle[side],aim,pose.weight??1);
   handQ[side]=orient;strength[side]=strengthK*(pose.weight??1);
  }
  p.stopping=pose.stow!=null;
  state={handQ,strength,held};now=p;
 }
 function update(){
  if(!now)return;
  const p=now;
  // Once lifted, carry the glass with the solved palm so the rim follows the grip.
  if(rightPalm&&p.t>44&&p.t<52&&state?.held[1]===glass){
   const k=ease((52-p.t)/.5);
   rightPalm.getWorldQuaternion(followQ).multiply(objQ.copy(sipHand).invert());
   rightPalm.getWorldPosition(followP);
   followOffset.set(7,5,0).applyQuaternion(followQ);
   followP.sub(followOffset);
   base.worldToLocal(followP);
   base.getWorldQuaternion(objQ).invert();
   glass.position.lerp(followP,k);
   glass.quaternion.slerp(objQ.multiply(followQ),k);
  }
  const whole=1-ease((p.t-7.7)/1.3);
  for(const obj of [apple,stem,banana]){obj.visible=whole>.01;obj.scale.setScalar(Math.max(.001,whole));}
  mixLiquid.visible=p.milkFill>0||p.pieces>0;
  const level=(.12*p.pieces+.66*p.milkFill)*(1-.8*p.poured);
  mixLiquid.scale.y=Math.max(.01,10*level);mixLiquid.position.y=.5+5*level;
  mixLiquid.material.color.setHex(0xf5dc99).lerp(new T.Color(0xf2d298),p.liquid);
  bits.forEach((m,i)=>{
   const a=i*2.4,r=1.6,leave=9.35+i*.095,k=ease((p.t-leave)/.65);
   m.visible=p.t>=7.7&&p.liquid<.98;
   const from=point(fruit,[r*Math.cos(a),1+i%3*.35,r*Math.sin(a)]);
   const dest=point(beaker,[r*Math.cos(a+p.t*4*p.blend),1+(i%4)*1.7,r*Math.sin(a+p.t*4*p.blend)]);
   m.position.copy(from).lerp(dest,k);m.position.y+=4*Math.sin(Math.PI*k);
  });
  drink.visible=p.poured>0;drink.scale.y=Math.max(.01,8*p.poured*(1-p.sipped));drink.position.y=.5+drink.scale.y/2;
  const line=(obj,a,b)=>{const d=b.clone().sub(a);obj.position.copy(a).addScaledVector(d,.5);obj.scale.y=d.length();obj.quaternion.setFromUnitVectors(axis,d.normalize());};
  stream.visible=p.milkFill>0&&p.milkFill<1&&p.t>15&&p.t<18;
  if(stream.visible)line(stream,point(milk,[0,12,0]),point(beaker,[0,16,0]));
  if(p.t>41.8&&p.t<44){stream.visible=true;line(stream,point(beaker,[0,16,0]),point(glass,[0,10,0]));}
  motor(p.blend>0&&now&&state&&p.stopping!==true);
  water.visible=p.rinse>.01||span(p.t,3.8,5.3,.25)>.01;
  if(water.visible)line(water,new T.Vector3(0,19.5,9),p.rinse>0?point(blender,[0,-21,0]):point(fruit,[0,4,0]));
 }
 // Keep the fitted pads against the vessel as the arm reaches and turns.
 // Corrections are bounded in centimetres per frame in the owner's frame.
 update.refine=()=>{
  if(!state||!now||now.stopping)return;
  root.updateMatrixWorld(true);
  root.getWorldQuaternion(rootInv).invert();
  for(let side=0;side<2;side++){
   const obj=state.held[side];
   if((obj!==beaker&&obj!==blender&&obj!==glass)||obj===glass&&now.t>44||state.strength[side]<(obj===glass?.2:.8)||!samples[side].length)continue;
   invM.copy(obj.matrixWorld).invert();
   let deepest=0,nearest=Infinity,inside=false;
   const deepN=new T.Vector3(),nearN=new T.Vector3();
   for(const [m,i] of samples[side]){
    m.getVertexPosition(i,sampleV).applyMatrix4(m.matrixWorld);
    sampleP.copy(sampleV).applyMatrix4(invM);
    const r=Math.hypot(sampleP.x,sampleP.z);
    const radius=obj===beaker?3.6:obj===glass?3.1:2.35;
    const lo=obj===blender?-7.25:0,hi=obj===beaker?16.5:obj===glass?10:7.25;
    const radial=r-radius,vertical=Math.max(lo-sampleP.y,sampleP.y-hi);
    const d=Math.max(radial,vertical);
    if(vertical>radial)normal.set(0,sampleP.y>(lo+hi)/2?1:-1,0);
    else normal.set(sampleP.x/Math.max(r,.001),0,sampleP.z/Math.max(r,.001));
    if(d<deepest){deepest=d;deepN.copy(normal);}
    if(Math.abs(d)<nearest){nearest=Math.abs(d);nearN.copy(normal);inside=d<0;}
   }
   delta.set(0,0,0);
   if(deepest<-.05)delta.copy(deepN).multiplyScalar(-deepest+.05);
   else if(nearest>.4&&!inside)delta.copy(nearN).multiplyScalar(-Math.min(2,nearest-.25));
   else continue;
   obj.getWorldQuaternion(objQ);delta.applyQuaternion(objQ).applyQuaternion(rootInv);
   const limit=obj===glass?1.5:6;
   if(delta.length()>limit)delta.setLength(limit);
   corrections[side].add(delta);
   if(corrections[side].length()>12)corrections[side].setLength(12);
  }
 };
 // Rotate the elbow around the shoulder–wrist axis toward its previous position.
 update.limitElbow=(S,E,axis,previous,angle,cap,moved)=>{
  const prior=previous.sub(S),radial=E.clone().sub(S);
  const u=radial.clone().addScaledVector(axis,-radial.dot(axis)).normalize();
  const v=prior.addScaledVector(axis,-prior.dot(axis)).normalize();
  const closest=Math.atan2(axis.dot(u.clone().cross(v)),u.dot(v));
  const diff=Math.atan2(Math.sin(angle-closest),Math.cos(angle-closest));
  let lo=0,hi=1;
  for(let j=0;j<18;j++){const mid=(lo+hi)/2;if(moved(closest+diff*mid)<=cap)lo=mid;else hi=mid;}
  return closest+diff*lo;
 };
 // Keep the forearm clear of the neighboring coffee equipment and dog bowls.
 const coffeeItems=[[-12,-3,4.5,26],[13,2,5,32],[1,21,9,22],[14,-17,7,5],[4,-17,7,5]];
 update.limitElbow.cost=(p,pose,r)=>{
  const c=pose.coffeeAnchor;if(!c)return 0;
  const a=c.angle||0,x=p.x+(pose.sceneOrigin?.x||0)-c.x,z=p.z+(pose.sceneOrigin?.z||0)-c.y;
  if(Math.abs(x)>50||Math.abs(z)>50||p.y>c.h+38)return 0;
  const u=x*Math.cos(a)+z*Math.sin(a),v=-x*Math.sin(a)+z*Math.cos(a),y=p.y-c.h;
  let cost=0;
  for(const [cx,cz,rad,h] of coffeeItems){
   const d=Math.min(rad+r-Math.hypot(u-cx,v-cz),y+r, h+r-y);
   if(d>0)cost+=d*d*2000;
  }
  return cost;
 };
 update.prepare=prepare;
 const grip=side=>{
  const g=grips[side],k=state?.strength[side]||0;
  root.getWorldQuaternion(g.frame.hands[side]).multiply(g.hand);
  if(state?.held[side]===glass){
   root.getWorldQuaternion(sip.hands[side]).multiply(grips[side].hand).slerp(state.handQ[side],k);sip.weight=k;sip.close=k;sip.curl=2.44;return sip;
  }
  if(state?.handQ[side])g.frame.hands[side].slerp(state.handQ[side],k);
  g.frame.weight=k;g.frame.close=k;g.frame.curl=state?.held[side]===beaker?2.1:state?.held[side]===blender?2.2:2.5;return g.frame;
 };
 update.panGrip=()=>grip(0);update.spatulaGrip=()=>grip(1);
 return update;
}
