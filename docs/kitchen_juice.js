// The sink frame is shared by the parked appliances and the moving props.
import {kitchenSink} from './kitchen_static.js';
import {vesselGrip} from './life_grip.js';
import {shaftGrip} from './life_tool_grip.js';
import {juiceMotor as motor} from './juice_audio.js';
import {STOW,juiceStep,juiceAway} from './life_brew_schedule.js';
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
// Places in cm from the sink's centre (+x past the sink, +z to the wall); y is above the counter.
// The worktop he uses runs from x -97 to -37; the sink opening starts at x -30.
const B0=[-45,0,8,0], H0=[-31,40,25.3,0], G0=[-72,0,-8,0], F0=[-70,3,22,0], M0=[-62,0,15,0];
// Where the beaker stands for the fruit and milk, and for blending.
const FILL=[-42,0,4,0], BLEND=[-42,0,4,0];
const over=(p,x,y,z,roll=0)=>[p[0]+x,p[1]+y,p[2]+z,roll];
export function juicePlan(t){
 t=Math.max(0,Math.min(JUICE_SECONDS,t));
 const beaker=track(t,[[0,B0],[6.8,B0],[8.8,FILL],[19.2,FILL],[22.4,BLEND],[37.8,BLEND],
  [39.2,[-42,17,-4,0]],[42.2,[-41,25,-8,1.9]],[44,[-41,25,-8,1.9]],
  [46.5,over(BLEND,0,17,-8)],[49.2,B0]]);
 const blender=track(t,[[0,H0],[19.8,H0],[20.8,over(H0,0,12,0)],[22.1,[-38,38,10,0]],
  [23.2,over(BLEND,0,26,0)],[29.7,over(BLEND,0,26,0)],[31,over(BLEND,6,39,2)],
  // Rinse with the bell under the spout.
  [32.7,[0,38,5,0]],[34.7,[0,38,5,0]],[36,[-14,46,12,0]],[37.7,over(H0,0,12,0)],[39.2,H0]]);
 const blend=span(t,23.2,29.9,.5);
 beaker[0]+=blend*.65*Math.cos(t*4);beaker[2]+=blend*.65*Math.sin(t*4);
 blender[0]+=blend*.85*Math.cos(t*4);blender[2]+=blend*.85*Math.sin(t*4);
 blender[3]=blend*.022*Math.sin(t*23);
 // The fruit bowl and milk jug are lifted only while the corresponding hand is on them.
 const fruit=track(t,[[0,F0],[2,F0],[3.8,[-4,6,9,0]],[4.8,[-4,6,9,0]],[6.3,F0],[7,F0],[8.2,F0],
  [9,over(FILL,-6,22,0,-2.15)],[11,over(FILL,-6,22,0,-2.15)],[12.8,over(FILL,-20,22,10)],[14,F0]]);
 const milk=track(t,[[0,M0],[14.5,M0],[15.3,over(FILL,-18,21,-4)],[16,over(FILL,-5,23,0,-1.8)],
  [17.3,over(FILL,-5,23,0,-1.8)],[18.3,over(FILL,-18,21,-4)],[19.4,M0]]);
 const glass=track(t,[[0,G0],[39.8,G0],[41.2,[-56,11,-9,0]],[44,[-56,11,-9,0]],
  [46.8,[-50,49,-30,0]],[47.4,[-50,49,-30,.45]],[48.5,[-50,43,-30,0]],[49.4,[-50,49,-30,.45]],
  [50,[-50,49,-30,.45]],[51.4,G0]]);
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
 const board=box(base,0xa87645,-70,.75,22,20,1.5,11);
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
 bits.forEach((m,i)=>{m.name='life-juice-piece-'+i;});
 const stream=mesh(base,new T.CylinderGeometry(.35,.35,1,8),0xf2d298,0,0,0);
 const water=mesh(base,new T.CylinderGeometry(.35,.35,1,8),0x9dccde,0,0,0);
 stream.name='life-juice-stream';water.name='life-juice-water';
 const axis=new T.Vector3(0,1,0),q=new T.Quaternion();
 // Object transforms in the fitted palm frame. The GLB palm is scaled.
 const attachments=new Map();
 const attach=(obj,p,q)=>{const m=new T.Matrix4().compose(new T.Vector3(...p),new T.Quaternion(...q),new T.Vector3().setScalar(.0284311));attachments.set(obj,{m,inv:m.clone().invert()});};
 // Palm +Y follows the forearm, +X follows the beaker's upright axis,
 // and the palm faces inward. Tilting the beaker about its Z axis then
 // rolls the forearm rather than folding the wrist.
 const gripUp=new T.Vector3(1,-.45972,.09924).normalize();
 const gripForward=new T.Vector3(0,1,0).addScaledVector(gripUp,-gripUp.y).normalize();
 const gripOut=new T.Vector3().crossVectors(gripUp,gripForward);
 const beakerGripQ=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(gripOut,gripUp,gripForward));
 const gripOrigin=new T.Vector3(-1,3.35015,-6.15176).addScaledVector(gripUp,-8.25);
 attach(beaker,gripOrigin.multiplyScalar(.0284311).toArray(),beakerGripQ.toArray());
 attach(blender,[-.157882,.021052,-.229195],[.822764,-.469766,.306602,-.091508]);
 const glassQ=[-.495632,.639014,-.362934,-.462907];
 const glassP=new T.Vector3(.156715,.041600,-.132358).add(
  new T.Vector3(-.2,0,0).applyQuaternion(new T.Quaternion(...glassQ)).multiplyScalar(.0284311));
 attach(glass,glassP.toArray(),glassQ);
 const beakerPlanPos=new T.Vector3();
 const blenderFit=attachments.get(blender);
 blenderFit.m.multiply(new T.Matrix4().makeRotationY(-1.5));blenderFit.inv.copy(blenderFit.m).invert();
 const palms=[null,null];
 root.traverse(b=>{if(b.isBone&&/^palm[lr]$/i.test(b.name))palms[b.name.toLowerCase().endsWith('l')?0:1]=b;});
 const thumbTargets=new Map([
  [beaker,new T.Vector3(-5.8,4.4,-3.3).multiplyScalar(.0284311)],
  [blender,new T.Vector3(-.0525415,.189824,-.110872)],
  [glass,new T.Vector3(-.122531,.172138,-.100845)]
 ]);
 const am=new T.Matrix4(),ap=new T.Vector3(),aq=new T.Quaternion(),as=new T.Vector3();
 function fittedTarget(obj){
  obj.updateWorldMatrix(true,false);
  am.copy(obj.matrixWorld).multiply(attachments.get(obj).inv).decompose(ap,aq,as);
  const local=base.worldToLocal(ap.clone());
  return [local,aq.clone()];
 }
 // Told to stop, he has each thing back in its place before the pose ends: the palm lets it go there.
 const letGo=()=>now?.stopping?1-ease(((now.stow??0)/STOW-.5)*2):1;
 function followPalms(){
  for(const [obj,f] of attachments){
   const side=state.held.indexOf(obj);if(side<0||!palms[side])continue;
   const k=ease((state.strength[side]-.85)/.15)*letGo();
   palms[side].updateWorldMatrix(true,false);base.updateWorldMatrix(true,false);
   am.copy(base.matrixWorld).invert().multiply(palms[side].matrixWorld).multiply(f.m);
   am.decompose(ap,aq,as);
   obj.position.lerp(ap,k);obj.quaternion.slerp(aq,k);
  }
  // Preserve the vessel's planned attitude. During blending the bell is
  // constrained in the final vessel frame, after both palm attachments.
  const beakerFit=span(now.t,.7,51.2,1.4);
  beaker.position.lerp(beakerPlanPos,beakerFit);
  beaker.quaternion.slerp(beakerAimQ,beakerFit);
  glass.quaternion.slerp(glassAimQ,span(now.t,45.5,51,1.4));
  const blendFit=span(now.t,22.7,30.4,.5)*(now.stopping?1-ease((now.stow??0)/STOW):1);
  if(blendFit>0){
   const pos=new T.Vector3(.035*Math.cos(now.t*4),30.6,.035*Math.sin(now.t*4))
    .applyQuaternion(beaker.quaternion).add(beaker.position);
   blender.position.lerp(pos,blendFit);
   blender.quaternion.slerp(beaker.quaternion,blendFit);
  }
  if(head){
   const sipFit=ease((now.t-45.8)/1.6)*ease((50.6-now.t)/1)*(now.stopping?0:1);
   if(sipFit){
    const lip=head.localToWorld(new T.Vector3(0,-.0257,.254));
    const rim=base.worldToLocal(lip).sub(new T.Vector3(0,10,3.1).applyQuaternion(glass.quaternion));
    glass.position.lerp(rim,sipFit);
   }
  }
  // Solve the hands to the final constrained props, so the visible grip
  // stays registered while the bell and rim retain their required poses.
  for(const [obj,f] of attachments){
   const side=state.held.indexOf(obj),k=state.strength[side];
   if(side<0||!palms[side]||!k)continue;
   const fit=obj===blender?blendFit:
    obj===beaker?beakerFit:span(now.t,45.5,51,1.4);
   if(!fit)continue;
   obj.updateWorldMatrix(true,false);
   am.copy(obj.matrixWorld).multiply(f.inv).decompose(ap,aq,as);
   const w=ease((k-.85)/.15);
   const arm=activeArms.sides[side?'R':'L'];
   const torso=root.getObjectByName('Torso');
   const pole=obj===beaker
    ?new T.Vector3(6,-1.2,.2).applyQuaternion(torso.getWorldQuaternion(new T.Quaternion()))
      .lerp(new T.Vector3(-6,-2,0).applyQuaternion(root.getWorldQuaternion(new T.Quaternion())),span(now.t,18,39,2))
    :obj===glass?new T.Vector3(1,-.85,-1.3).applyQuaternion(root.getWorldQuaternion(new T.Quaternion()))
    :arm.fore.getWorldPosition(new T.Vector3()).sub(arm.arm.getWorldPosition(new T.Vector3())).normalize();
   activeArms.reachTo(ap,side?'R':'L',{hand:aq,weight:w,bend:pole,bendWeight:1,shoulderFollow:false,localSolve:true,
    wristLimits:side===0?{fixedGrip:true,flexion:42,extension:42,side:23,swivel:.15}:null});
  }
 }
 // Resolve contact during the open-to-closed transition after the fitted thumb updates.
 const handSamples=[[],[]];
 root.getObjectByName('owner-hands')?.traverse(m=>{
  if(!m.isSkinnedMesh)return;
  const si=m.geometry.attributes.skinIndex,sw=m.geometry.attributes.skinWeight;
  for(let i=0;i<si.count;i++){
   let j=0;for(let n=1;n<4;n++)if(sw.getComponent(i,n)>sw.getComponent(i,j))j=n;
   const name=m.skeleton.bones[si.getComponent(i,j)]?.name||'';
   if(!/palm|thumb|finger|fseg/i.test(name))continue;
   const side=/(?:l$|-l(?:-|$))/i.test(name)?0:/(?:r$|-r(?:-|$))/i.test(name)?1:-1;
   if(side>=0)handSamples[side].push([m,i]);
  }
 });
 const invContact=new T.Matrix4(),cp=new T.Vector3(),normal=new T.Vector3(),bestN=new T.Vector3();
 const force=new T.Vector3(),torque=new T.Vector3(),cross=new T.Vector3(),turn=new T.Quaternion();
 const beakerAimQ=new T.Quaternion(),glassAimQ=new T.Quaternion();
 root.userData.juicePost=life=>{
  if(life?.id!=='juice'||!state)return;
  // The final IK fit can move the palm after the vessel constraint.
  // Register a closed right grip to the drawn palm before contact checks.
  for(const obj of [blender,glass]){
   if(state.held[1]!==obj||state.strength[1]<.99999||!palms[1])continue;
   palms[1].updateWorldMatrix(true,false);base.updateWorldMatrix(true,false);
   am.copy(base.matrixWorld).invert().multiply(palms[1].matrixWorld).multiply(attachments.get(obj).m);
   am.decompose(ap,aq,as);
   obj.position.lerp(ap,letGo());obj.quaternion.slerp(aq,letGo());
  }
  // Most frames have closed grips. Only transit frames need skin collision.
  if(state.strength.some(k=>k>0&&k<.99999))root.updateMatrixWorld(true);
  for(const [obj] of attachments){
   const side=state.held.indexOf(obj),k=state.strength[side];
   // During a stop the props already follow the continuous return path.
   // A per-frame collision correction can jump between opposite surfaces.
   if(side<0||!(k>0&&k<.99999)||life.stow!=null)continue;
   const shapes=obj===beaker?[[0,16.5,3.6]]:obj===glass?[[0,10,3.1]]:
    [[-7.25,7.25,2.35],[-20,-8,1.75],[-24.8,-19.8,3.25]];
   // Skin each hand once per frame. Solver iterations reuse these world
   // vertices instead of repeating skinning and matrix traversal.
   if(!cachedHands[side].length)continue;
   for(let i=0;i<handSamples[side].length;i++){
    const [m,n]=handSamples[side][i];
    m.getVertexPosition(n,cachedHands[side][i]).applyMatrix4(m.matrixWorld);
   }
   for(let pass=0;pass<20;pass++){
    obj.updateWorldMatrix(true,false);invContact.copy(obj.matrixWorld).invert();
    let depth=.1,total=0;force.set(0,0,0);torque.set(0,0,0);
    for(const vertex of cachedHands[side]){
     cp.copy(vertex).applyMatrix4(invContact);
     let d=Infinity,which=null;
     for(const [lo,hi,r] of shapes){
      const radial=Math.hypot(cp.x,cp.z)-r,low=lo-cp.y,high=cp.y-hi,dist=Math.max(radial,low,high);
      if(dist<d){d=dist;which=radial>=low&&radial>=high?0:low>high?-1:1;}
     }
     if(d>=-.1)continue;
     if(which===0)normal.set(cp.x,0,cp.z).normalize();else normal.set(0,which,0);
     if(-d>depth){depth=-d;bestN.copy(normal);}
     const w=(-d-.1)**3;
     force.addScaledVector(normal,w);torque.addScaledVector(cross.crossVectors(cp,normal),w);total+=w;
    }
    if(depth<=.25||!total)break;
    force.multiplyScalar(1/total);torque.multiplyScalar(1/total);
    if(depth>.5||force.length()<.15){force.copy(bestN);torque.set(0,0,0);}
    const step=Math.min(2,depth-.12);
    obj.position.addScaledVector(force.applyQuaternion(obj.quaternion),-step);
    const angle=Math.min(.08,torque.length()*step/12);
    if(angle>1e-6)obj.quaternion.multiply(turn.setFromAxisAngle(torque.normalize(),-angle));
   }
  }
  finishVisuals();
 };
 const cachedHands=handSamples.map(list=>list.map(()=>new T.Vector3()));
 const grips=[shaftGrip(T,false,0),shaftGrip(T)];
 const sip={hands:[new T.Quaternion(),new T.Quaternion()]};
 vesselGrip(T,sip,[.346,.181,.136,.29],.82,2.3,1.5,1);
 // Apply finger rotations in the solved palm frame, including at wrist limits.
 for(const [i,frame] of [[0,grips[0].frame],[1,grips[1].frame],[1,sip]]){
  const grasp=frame.grasp;
  frame.grasp=(arms,...args)=>{
   palms[i]?.getWorldQuaternion(frame.hands[i]);grasp(arms,...args);
   const obj=state?.held[i],angles=obj===beaker?[-.2,0,.1,-.2]:obj===blender?[0,0,0,0]:obj===glass?[0,0,0,0]:null;
   if(!angles)return;
   const axis=new T.Vector3(1,0,0).applyQuaternion(frame.hands[i]),q=new T.Quaternion();
   for(let j=0;j<4;j++)if(angles[j]&&arms.sides[i?'R':'L'].fingers[j]?.[0])
    arms.turn(arms.sides[i?'R':'L'].fingers[j][0],q.setFromAxisAngle(axis,angles[j]),state.strength[i]);
  };
 }
 const sipHand=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().set(
   0,0,1,0,-1,0,0,0,0,-1,0,0,0,0,0,1));
 sipHand.premultiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),.4));
 for(const g of grips){g.frame.weight=1;g.frame.close=1;}
 let now=null, state=null, activeArms=null,priorAim=null,priorTime=null;
 const knifeHome=[-77,3,22,0];
 const point=(obj,p)=>new T.Vector3(...p).applyQuaternion(obj.quaternion).add(obj.position);
 const place=(obj,p)=>{
  obj.position.set(p[0],p[1],p[2]);
  obj.rotation.set(0,0,p[3]||0);
 };
 function prepare(t,points,_arms,_weight,pose){
  if(!pose?.anchor||!pose.end)return;
  activeArms=_arms;
  const p=juicePlan(t);
  // Predict the next bell target from the last solved vessel frame.
  const fit=span(t,22.7,30.4,.5);
  if(fit&&now&&Math.abs(now.t-t)<.12){
   const target=new T.Vector3(.035*Math.cos(t*4),30.6,.035*Math.sin(t*4))
    .applyQuaternion(beaker.quaternion).add(beaker.position);
   for(let i=0;i<3;i++)p.blender[i]+=(target.getComponent(i)-p.blender[i])*fit;
  }
  // Convert avatar-side offsets to the counter frame (the stow arcs below).
  const d=(pose.yaw||0)-(pose.anchor.angle||0),cd=Math.cos(d),sd=Math.sin(d);
  const shift=(obj,side,forward,k)=>{
   obj[0]+=(side*cd+forward*sd)*k;
   obj[2]+=(side*sd-forward*cd)*k;
  };

  base.position.y=pose.height;
  // A stop lowers carried objects to the counter over the shared stow interval.
  if(pose.stow!=null){
   const k=ease(pose.stow/STOW),arc=Math.sin(Math.PI*k);
   for(const [key,home] of [['beaker',B0],['blender',H0],['fruit',F0],['milk',M0],['glass',G0]]){
    const a=p[key],dest=home;
    if(Math.hypot(a[0]-dest[0],a[1]-dest[1],a[2]-dest[2],a[3]-dest[3])<.001)continue;
    // A beaker standing on the worktop slides back along it; only a lifted one comes down through the air.
    const rise=key==='beaker'?clamp(a[1]/3):1;
    for(let j=0;j<4;j++)a[j]+=(dest[j]-a[j])*k;
    if(key==='blender'){
     a[1]+=12*arc;a[2]-=6*arc;
     // Carry the bell around the right side before hanging it up.
     shift(a,12*arc,8*arc,1);
    }
    else {
     a[1]+=8*arc*rise;
     if(key==='milk')shift(a,20*arc,20*arc,1);
     if(key==='glass')shift(a,10*arc,28*arc,1);
    }
   }
  }
  const cut=span(p.t,6.8,9.3,.45);
  const up=[-71,10,22,0],down=[-71,7,22,0];
  const knifePose=track(p.t,[[0,knifeHome],[6.6,knifeHome],[7.1,up],[7.5,down],[7.8,up],[8.2,down],
    [8.5,up],[8.9,down],[9.3,knifeHome]]);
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
   const lift=ease((p.t-44)/2.8)*ease((51.4-p.t)/1.5)*(pose.stow==null?1:1-ease(pose.stow/STOW));
   for(let i=0;i<3;i++)p.glass[i]+=(mouth[i]-p.glass[i])*lift;
  }

  for(const [obj,key] of [[beaker,'beaker'],[blender,'blender'],[fruit,'fruit'],[milk,'milk'],[glass,'glass']])place(obj,p[key]);
  beakerPlanPos.copy(beaker.position);
  glass.quaternion.copy(baseQ).invert().multiply(glassQ);
  beakerAimQ.copy(beaker.quaternion);glassAimQ.copy(glass.quaternion);
  const a=pose.anchor.angle||0,c=Math.cos(a),s=Math.sin(a),y=pose.yaw,cy=Math.cos(y),sy=Math.sin(y);
  // Where he stands now, side-step included.
  const step=juiceStep(pose),standX=pose.end.x+step*c,standY=pose.end.y+step*s;
  const toAim=local=>{
   const dx=pose.anchor.x+local.x*c-local.z*s-standX;
   const dz=pose.anchor.y+local.x*s+local.z*c-standY;
   return [dx*cy+dz*sy,-(-dx*sy+dz*cy),pose.height+local.y];
  };
  function fitAim(obj,local,k,prior){
   const dest=toAim(local),aim=mix(prior,dest,k);
   const out=local.clone().sub(obj.position);out.y=0;out.normalize().multiplyScalar(16*4*k*(1-k));
   const arc=toAim(local.clone().add(out));
   return aim.map((v,i)=>v+arc[i]-dest[i]);
  }
  // The free left arm hangs by his side.
  const hang=juiceAway(t),idle=[mix([-23,8,87],[-27,5,77],hang),[23,8,87]];
  // Each hand visits only objects it can reach. Between visits the wrist travels
  // in an arc above the worktop.
  const visits=[
   // The left hand leaves the beaker on the worktop while he is away at the sink.
   [[5.2,31.8,beaker,[3,7,0]],[35.6,51.2,beaker,[3,7,0]]],
   [[.05,6.2,fruit,[0,1,0]],[6.2,9.3,knife,[0,0,0]],[9.3,14.5,fruit,[0,1,0]],[14,19.2,milk,[0,7,0]],[18,40.2,blender,[0,0,0]],
    [39.8,52,glass,[2.8,5,0]]]
  ];
  const handQ=[],strength=[],held=[];
  for(let side=0;side<2;side++){
   let aim=idle[side].slice(),strengthK=0,orient=null;

   for(const [start,end,obj,off] of visits[side]){
    const k=obj===glass?ease((t-start)/1.5)*ease((end-t)/.4):obj===beaker?ease((t-start)/1.9)*ease((end-t)/1.9):
     obj===knife?span(t,start,end,1.55):obj===milk?ease((t-start)/1.6)*ease((end-t)/1.1):obj===blender?ease((t-start)/1.8)*ease((end-t)/1.1):
     obj===fruit&&start<1?ease((t-start)/1.5)*ease((end-t)/1.1):span(t,start,end,Math.min(1.1,(end-start)/3));
    if(!k)continue;
    if(obj===glass){
     const dest=toAim(glass.position);
     const wristOffset=new T.Vector3(-7,-5,0).applyQuaternion(rootTilt).negate();
     dest[0]+=wristOffset.x;dest[1]-=wristOffset.z;dest[2]+=wristOffset.y;
      aim=mix(aim,dest,k);aim[2]+=10*4*k*(1-k);
     strengthK=k;orient=glassQ.clone().multiply(sipHand);held[side]=obj;
     const [local,rotation]=fittedTarget(obj);
     aim=fitAim(obj,local,k,aim);orient.slerp(rotation,k);
     continue;
    }
    const radius=obj===beaker?3.6:obj===blender?2.35:obj===fruit?7:obj===milk?3.3:obj===glass?3.1:1;
    const azimuth=new T.Quaternion().setFromAxisAngle(axis,a-y);
    const wrap=obj.quaternion.clone().multiply(azimuth);
    const padding=obj===beaker?3.6:obj===blender?2.3:.8;
    const offset=new T.Vector3((side?1:-1)*(radius+padding),0,6).applyQuaternion(wrap);
    const centre=point(obj,off).add(offset),dest=toAim(centre);
    aim=mix(aim,dest,k);aim[2]+=(obj===blender?8:10)*4*k*(1-k);
    strengthK=k;
    const rot=new T.Quaternion().setFromAxisAngle(axis,y-a).multiply(wrap).multiply(grips[side].hand);
    root.getWorldQuaternion(q);rot.premultiply(q);
    orient=rot;held[side]=obj;
    if(attachments.has(obj)){
     const [local,rotation]=fittedTarget(obj);
     aim=fitAim(obj,local,k,aim);orient.slerp(rotation,k);
    }
   }
   points[side]=mix(idle[side],aim,pose.weight??1);
   const clock=t+(pose.stow??0);
   if(side===1&&priorAim&&Math.abs(clock-priorTime)<.12){
    const slow=span(t,12.6,16,.5),delta=points[side].map((v,i)=>v-priorAim[i]);
    const d=Math.hypot(...delta),k=slow*Math.max(0,1-1.1/Math.max(.001,d));
    points[side]=points[side].map((v,i)=>v-delta[i]*k);
    // Slow the wrist as it leaves the blender and reaches for the glass.
    const transition=span(t,38.5,41.3,.3),distance=Math.hypot(...points[side].map((v,i)=>v-priorAim[i]));
    const elapsed=Math.abs(clock-priorTime);
    const amount=elapsed>1e-6?transition*Math.max(0,1-60*elapsed/Math.max(.001,distance)):0;
    points[side]=points[side].map((v,i)=>v+(priorAim[i]-v)*amount);
   }
   if(side===1){priorAim=points[side].slice();priorTime=clock;}
   handQ[side]=orient;strength[side]=strengthK*(pose.weight??1);
  }

  p.stopping=pose.stow!=null;p.stow=pose.stow;
  state={handQ,strength,held};now=p;
  root.userData.juiceThumb=held.map((obj,i)=>thumbTargets.has(obj)?{at:thumbTargets.get(obj),k:strength[i]}:null);
 }
 function finishVisuals(){
  if(!now)return;
  const p=now;
  const whole=1-ease((p.t-7.7)/1.3);
  for(const obj of [apple,stem,banana]){obj.visible=whole>.01;obj.scale.setScalar(Math.max(.001,whole));}
  mixLiquid.visible=p.milkFill>0||p.pieces>0;
  const level=(.12*p.pieces+.66*p.milkFill)*(1-.8*p.poured);
  mixLiquid.scale.y=Math.max(.01,10*level);mixLiquid.position.y=.5+5*level;
  mixLiquid.material.color.setHex(0xf5dc99).lerp(new T.Color(0xf2d298),p.liquid);
  bits.forEach((m,i)=>{
   const a=i*2.4,r=1.6,leave=9.35+i*.095,k=ease((p.t-leave)/.65);
   m.visible=p.t>=7.7&&p.liquid<.98;
   if(!m.visible)return;
   const from=point(fruit,[r*Math.cos(a),1+i%3*.35,r*Math.sin(a)]);
   const dest=point(beaker,[r*Math.cos(a+p.t*4*p.blend),1.6+(i%4)*1.7,r*Math.sin(a+p.t*4*p.blend)]);
   m.position.copy(from).lerp(dest,k);m.position.y+=4*Math.sin(Math.PI*k);
  });
  drink.visible=p.poured>0;drink.scale.y=Math.max(.01,8*p.poured*(1-p.sipped));drink.position.y=.5+drink.scale.y/2;
  const line=(obj,a,b)=>{const d=b.clone().sub(a);obj.position.copy(a).addScaledVector(d,.5);obj.scale.y=d.length();obj.quaternion.setFromUnitVectors(axis,d.normalize());};
  stream.visible=p.milkFill>0&&p.milkFill<1&&p.t>15&&p.t<18;
  if(stream.visible)line(stream,point(milk,[0,12,0]),point(beaker,[0,16,0]));
  if(p.t>41.8&&p.t<44){stream.visible=true;line(stream,point(beaker,[0,16,0]),point(glass,[0,10,0]));}
  motor(p.blend===1&&now&&state&&p.stopping!==true);
  water.visible=p.rinse>.01||span(p.t,3.8,5.3,.25)>.01;
  if(water.visible)line(water,new T.Vector3(0,19.5,9),p.rinse>0?point(blender,[0,-21,0]):point(fruit,[0,4,0]));
 }
 function update(){}
 // The hand targets the planned prop, then the prop follows the solved palm.
 update.refine=()=>{
  followPalms();
  // Limit the final fitted wrist as well as the initial IK solution.
  activeArms?.limitWrist(activeArms.sides.L,{flexion:42,extension:42,side:23});
  if(state?.held[0]===beaker&&palms[0]){
   const k=ease((state.strength[0]-.98)/.02)*letGo();
   if(k){
    palms[0].updateWorldMatrix(true,false);base.updateWorldMatrix(true,false);
    am.copy(base.matrixWorld).invert().multiply(palms[0].matrixWorld).multiply(attachments.get(beaker).m);
    am.decompose(ap,aq,as);
    // On the worktop his hand can only slide it: upright, its base on the top. Lifted, it goes with the palm.
    const up=clamp(now.beaker[1]/3);
    ap.y=beaker.position.y+(ap.y-beaker.position.y)*up;
    beaker.position.lerp(ap,k);beaker.quaternion.slerp(aq,k*up);
   }
  }
  // The bell follows the corrected beaker frame during blending.
  const blendFit=now&&span(now.t,22.7,30.4,.5)*(now.stopping?1-ease((now.stow??0)/STOW):1);
  if(blendFit&&state.held[1]===blender){
   const pos=new T.Vector3(.035*Math.cos(now.t*4),30.6,.035*Math.sin(now.t*4))
    .applyQuaternion(beaker.quaternion).add(beaker.position);
   blender.position.lerp(pos,blendFit);blender.quaternion.slerp(beaker.quaternion,blendFit);
   blender.updateWorldMatrix(true,false);
   am.copy(blender.matrixWorld).multiply(attachments.get(blender).inv).decompose(ap,aq,as);
   activeArms.reachTo(ap,'R',{hand:aq,weight:ease((state.strength[1]-.85)/.15),
    bend:new T.Vector3(1,-.5,-2.5).applyQuaternion(root.getWorldQuaternion(new T.Quaternion())),
    bendWeight:1,shoulderFollow:false,localSolve:true});
  }
  // Keep the glass just below the moving lip while the wrist pronates.
  const pourFit=now&&span(now.t,40.3,46.2,1.1)*(now.stopping?1-ease((now.stow??0)/STOW):1);
  if(pourFit&&state.held[1]===glass){
   const lip=new T.Vector3(0,16,0).applyQuaternion(beaker.quaternion).add(beaker.position);
   glass.position.lerp(lip.add(new T.Vector3(0,-11.5,-2)),pourFit);
   glass.updateWorldMatrix(true,false);
   am.copy(glass.matrixWorld).multiply(attachments.get(glass).inv).decompose(ap,aq,as);
   // Stopped mid-pour, this second solve fades out with the stow and does not drop out at its end.
   activeArms.reachTo(ap,'R',{hand:aq,weight:ease((state.strength[1]-.85)/.15)*(now.stopping?1-ease((now.stow??0)/STOW):1),
    bend:new T.Vector3(1,-.85,-1.3).applyQuaternion(root.getWorldQuaternion(new T.Quaternion())),
    bendWeight:1,shoulderFollow:false,localSolve:true});
   const k=pourFit*ease((state.strength[1]-.98)/.02);
   if(k&&palms[1]){
    palms[1].updateWorldMatrix(true,false);base.updateWorldMatrix(true,false);
    am.copy(base.matrixWorld).invert().multiply(palms[1].matrixWorld).multiply(attachments.get(glass).m);
    am.decompose(ap,aq,as);glass.position.lerp(ap,k);glass.quaternion.slerp(aq,k);
   }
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
