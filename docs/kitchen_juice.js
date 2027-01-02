// The sink frame is shared by the parked appliances and the moving props.
import {kitchenSink} from './kitchen_static.js';
import {vesselGrip} from './life_grip.js';
import {shaftGrip} from './life_tool_grip.js';
import {juiceMotor as motor} from './juice_audio.js';
import {JUICE_STOW as STOW,juiceStep,juiceAway} from './life_brew_schedule.js';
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
const B0=[-45,0,8,0], H0=[-31,40,25.3,0], G0=[-60,0,-2,0], F0=[-70,3,16,0], M0=[-54,0,16,0];
// Where the beaker stands for the fruit and milk, and for blending.
const FILL=[-42,0,4,0], BLEND=[-42,0,4,0];
const over=(p,x,y,z,roll=0)=>[p[0]+x,p[1]+y,p[2]+z,roll];
// He works the bell gently up and down in the fruit (cm).
const pump=t=>span(t,23.6,29.6,.8)*.9*(1-Math.cos((t-23.6)*2.6));
const liftBell=stow=>ease(stow/.42);
export function juicePlan(t){
 t=Math.max(0,Math.min(JUICE_SECONDS,t));
 const beaker=track(t,[[0,B0],[6.8,B0],[8.8,FILL],[19.2,FILL],[22.4,BLEND],[37.8,BLEND],
  // Lifted in the left hand and rolled towards the glass standing at his right.
  [38.8,BLEND],[40.2,[-44,19,-1,0]],[41.9,[-44.4,19,3,1.9]],[43.7,[-44.4,19,3,1.9]],
  [44.3,[-43,16,0,0]],[45.2,B0]]);
 const blender=track(t,[[0,H0],[20.4,H0],[21.2,over(H0,0,4,-6)],[22.2,[-38,43,10,0]],[22.7,over(BLEND,0,43,0)],
  [23.2,over(BLEND,0,26,0)],[29.7,over(BLEND,0,26,0)],[30.4,over(BLEND,0,43,0)],[31,over(BLEND,6,43,2)],
  // Rinse with the bell under the spout.
  [32.7,[0,38,5,0]],[34.7,[0,38,5,0]],[36,[-14,46,12,0]],[37.7,over(H0,0,12,0)],[39.2,H0]]);
 const blend=span(t,23.2,29.9,.5);
 beaker[0]+=blend*.65*Math.cos(t*4);beaker[2]+=blend*.65*Math.sin(t*4);
 blender[0]+=blend*.85*Math.cos(t*4);blender[2]+=blend*.85*Math.sin(t*4);
 blender[3]=blend*.022*Math.sin(t*23);
 // The fruit bowl and milk jug are lifted only while the corresponding hand is on them.
 const fruit=track(t,[[0,F0],[2,F0],[3.8,[-4,6,9,0]],[4.7,[-4,6,9,0]],[6.2,F0],[10,F0],
  [11,over(FILL,-6,22,0,-2.15)],[12.3,over(FILL,-6,22,0,-2.15)],[13.1,over(FILL,-20,22,8)],[14,F0]]);
 // To the sink and back, and to the beaker: over what stands there, not through it.
 const hop=(a,b,r=.45)=>ease((t-a)/r)*ease((b-t)/r);
 fruit[1]+=17*(hop(2,3.8)+hop(4.7,6.2))+7*hop(10,11,.35);
 // Keep the tip beside the spout while the bowl passes underneath it.
 fruit[0]-=2.5*ease((t-2)/.7)*ease((6.2-t)/.7);
 const milk=track(t,[[0,M0],[15.2,M0],[16,over(FILL,-18,21,-4)],[16.6,over(FILL,-5,23,0,-1.8)],
  [17.5,over(FILL,-5,23,0,-1.8)],[18.2,over(FILL,-18,21,-4)],[19,M0]]);
 // The glass stays on the worktop; drinking carries it with the hand (see glassHand).
 const glass=G0.slice();
 const raise=ease((t-45.3)/2.2)*ease((51.1-t)/1.1)*(1-.2*span(t,48.1,49.3,.55));
 return {t,beaker,blender,fruit,milk,glass,raise,blend,rinse:span(t,32.2,35.4,.6),
  pieces:ease((t-11)/1.4),liquid:ease((t-23.7)/5),milkFill:ease((t-16.5)/1.1),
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
 const board=box(base,0xa87645,-70,.75,16,20,1.5,11);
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
 // These pieces have no parked counterpart. Fade them with the hands on
 // entry and exit; keep the beaker and bell full size against the worktop.
 const fading=[];
 for(const obj of [fruit,milk,glass,knife,board,...bits,stream,water]){
  obj.traverse(m=>{
   if(!m.isMesh)return;
   m.material=m.material.clone();m.material.transparent=true;fading.push(m.material);
  });
 }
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
 const beakerPlanPos=new T.Vector3();
 const blenderFit=attachments.get(blender);
 blenderFit.m.multiply(new T.Matrix4().makeRotationY(-1.5));blenderFit.inv.copy(blenderFit.m).invert();
 const palms=[null,null];
 root.traverse(b=>{if(b.isBone&&/^palm[lr]$/i.test(b.name))palms[b.name.toLowerCase().endsWith('l')?0:1]=b;});
 const thumbTargets=new Map([
  [beaker,new T.Vector3(-5.8,4.4,-3.3).multiplyScalar(.0284311)],
  [blender,new T.Vector3(-.0525415,.189824,-.110872)]
 ]);
 const am=new T.Matrix4(),ap=new T.Vector3(),aq=new T.Quaternion(),as=new T.Vector3();
 function fittedTarget(obj){
  obj.updateWorldMatrix(true,false);
  am.copy(obj.matrixWorld).multiply(attachments.get(obj).inv).decompose(ap,aq,as);
  const local=base.worldToLocal(ap.clone());
  return [local,aq.clone()];
 }
 // Told to stop, he has each thing back in its place before the pose ends: the palm lets it go there.
 const letGo=()=>now?.stopping?1-ease(((now.stow??0)/STOW-.78)/.22):1;
 // The right hand takes the bell and the glass from their side, the way he takes his water glass
 // (life_daily drink): forearm level and in line with the hand, elbow down, wrist all but straight.
 // The right hand takes the bell and the glass from their side, the way he takes his water glass
 // (life_daily drink): elbow down, forearm in line with the hand. Both are round, so the hand is free to
 // turn about them: it turns to wherever its own forearm comes from. The grips are the fitted ones.
 const yawQ=new T.Quaternion(),tiltQ=new T.Quaternion(),gripQ=new T.Quaternion(),uprightQ=new T.Quaternion(),rootQw=new T.Quaternion();
 const wristAt=new T.Vector3(),offs=new T.Vector3(),heading=new T.Vector3(),elbowAt=new T.Vector3(),X=new T.Vector3(1,0,0);
 const gripAt=new T.Vector3(),gripTurn=new T.Quaternion(),gripScale=new T.Vector3(),gripM=new T.Matrix4();
 const RIM=new T.Vector3(0,10,3.1);
 // Standing, the glass is off level in his hand: the thumb comes round to it.
 const glassThumb=new T.Vector3(-.1205,.1612,-.0771);
 const GLASS_SIDE=6.9,GLASS_UP=2.7,GLASS_AHEAD=3,glassSet=new T.Vector3(-.55,0,.45);
 const glassHandQ=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),.4).multiply(new T.Quaternion().setFromRotationMatrix(
  new T.Matrix4().makeBasis(new T.Vector3(0,-1,0),new T.Vector3(0,0,-1),new T.Vector3(1,0,0))));
 // Where the palm bone is for a grip on `obj` with the hand turned `turn` about it; world frame.
 // At his lips (`raise`) the near rim of the glass is on the lower lip.
 function wristFor(obj,turn,tilt,raise){
  if(obj===glass){
   // The hand of the approved 'drink' (life_daily): fingers forward, the wrist beside the lower half of
   // the glass, so the fingers go round it and at his lips they stay at his chin.
   gripM.compose(offs.set(-GLASS_SIDE,-GLASS_UP,-GLASS_AHEAD).addScaledVector(glassSet,1-ease(raise*8)).applyQuaternion(tiltQ.copy(glassHandQ).invert()).multiplyScalar(.0284311),
    tiltQ,gripScale.setScalar(.0284311));
  }else gripM.copy(attachments.get(obj).m);
  gripM.decompose(gripAt,gripTurn,gripScale);
  root.getWorldQuaternion(rootQw);
  uprightQ.copy(rootQw).multiply(tiltQ.setFromAxisAngle(X,tilt));
  gripQ.copy(uprightQ).multiply(yawQ.setFromAxisAngle(axis,turn)).multiply(gripTurn.invert());
  offs.copy(gripAt).multiplyScalar(palms[1].getWorldScale(gripScale).x).applyQuaternion(gripQ);
  obj.updateWorldMatrix(true,false);
  wristAt.setFromMatrixPosition(obj.matrixWorld);
  if(obj===glass&&raise&&head){
   const lip=head.localToWorld(new T.Vector3(0,-.0257,.254)).sub(RIM.clone().applyQuaternion(uprightQ));
   wristAt.lerp(lip,raise);
   wristAt.addScaledVector(new T.Vector3(0,0,-1).applyQuaternion(rootQw),3*Math.sin(Math.PI*raise));
  }
  return wristAt.sub(offs);
 }
 const turnOf=v=>Math.atan2(-v.x,-v.z);
 // Where the hand's own forearm axis points, seen from him.
 const along=()=>new T.Vector3(0,1,0).applyQuaternion(gripQ).applyQuaternion(rootQw.clone().invert());
 function sideGrip(obj,weight,blendFit){
  if(!weight||!activeArms||!palms[1])return;
  const arm=activeArms.sides.R,raise=obj===glass?now.raise*(now.stopping?1-ease((now.stow??0)/STOW):1):0;
  const tilt=.42*ease((raise-.6)/.4);
  if(obj===glass){obj.position.set(...now.glass.slice(0,3));obj.quaternion.identity();}
  // Solve, look where the forearm points, turn the hand to match and solve again.
  root.getWorldQuaternion(rootQw);
  const start=[arm.arm,arm.fore,arm.palm].map(b=>b.quaternion.clone());
  const back=rootQw.clone().invert(),trim=new T.Vector3(),rim=new T.Vector3();
  wristFor(obj,0,0,0);
  let turn=-turnOf(along());
  for(let i=0;i<8;i++){
   [arm.arm,arm.fore,arm.palm].forEach((b,n)=>b.quaternion.copy(start[n]));
   wristFor(obj,turn,tilt,raise);
   // Come in from beside it with the hand open, not through it.
   // Leaving the glass he draws off more gradually.
   const from=obj===glass&&now.t>48?.3:.6;
   wristAt.addScaledVector(heading.set(...(obj===glass?[.9,.5,.4]:[0,1,-.3])).applyQuaternion(rootQw).normalize(),(obj===glass?14:now.t>30?8:10)*(1-ease((state.strength[1]-from)/(.82-from)))*(1-raise));
   rim.copy(wristAt).add(offs);   // where the glass has to be in this hand
   wristAt.add(trim);
   // Lifting it to his lips the elbow comes a little forward, which keeps the wrist straight.
   const pole=(obj===glass?new T.Vector3(.75,-1,.15).lerp(new T.Vector3(.9,-.8,-.5),ease(raise*2))
    :new T.Vector3(1,-.6,-.1)).applyQuaternion(rootQw);
   activeArms.reachTo(wristAt,'R',{hand:gripQ,weight,bend:pole,bendWeight:1,localSolve:true,
    wristLimits:{flexion:74,extension:74,side:29.8}});
   if(i===7)break;
   arm.fore.updateWorldMatrix(true,false);arm.palm.updateWorldMatrix(true,false);
   if(i<5){
    heading.setFromMatrixPosition(arm.palm.matrixWorld).sub(elbowAt.setFromMatrixPosition(arm.fore.matrixWorld))
     .applyQuaternion(back);
    turn+=turnOf(heading)-turnOf(along());
   }else if(obj===glass){
    // The wrist limit may roll the hand a little; move the wrist so the glass still sits in it,
    // on the top as at his lips.
    // Matched at the glass's foot on the top and at the near rim by his lips.
    const at=RIM.clone().multiplyScalar(ease(raise*1.5)),palmQ=arm.palm.getWorldQuaternion(new T.Quaternion());
    elbowAt.copy(gripAt).multiplyScalar(palms[1].getWorldScale(gripScale).x).applyQuaternion(palmQ);
    elbowAt.add(heading.setFromMatrixPosition(arm.palm.matrixWorld));
    elbowAt.add(at.clone().applyQuaternion(palmQ.multiply(gripTurn.clone().invert())));
    trim.addScaledVector(rim.clone().add(at.applyQuaternion(uprightQ)).sub(elbowAt),ease((weight-.9)/.1));
   }
  }
  // Carried, the thing goes with the hand; in the beaker or at rest it stays where it is.
  const carried=obj===glass?ease(raise*60):
   ease(Math.hypot(now.blender[0]-H0[0],now.blender[1]-H0[1],now.blender[2]-H0[2])/1.5)*(1-blendFit);
  const k=carried*ease((weight-.9)/.1)*letGo();
  if(!k)return;
  palms[1].updateWorldMatrix(true,false);base.updateWorldMatrix(true,false);
  if(obj===glass){
   // Lifted, it goes with the hand as one piece, so the fingers stay round it.
   const palmQ=palms[1].getWorldQuaternion(new T.Quaternion());
   const world=gripAt.clone().multiplyScalar(palms[1].getWorldScale(gripScale).x)
    .applyQuaternion(palmQ).add(palms[1].getWorldPosition(new T.Vector3()));
   obj.position.lerp(base.worldToLocal(world),k);
   obj.quaternion.slerp(base.getWorldQuaternion(new T.Quaternion()).invert().multiply(palmQ.multiply(gripTurn.clone().invert())),ease(now.raise*8)*k);
  }else{
   am.copy(base.matrixWorld).invert().multiply(palms[1].matrixWorld).multiply(attachments.get(obj).m);
   am.decompose(ap,aq,as);
   obj.position.lerp(ap,k);obj.quaternion.slerp(aq,k);
  }
 }
 const leftElbow={t:null,angle:0},gripElbow={t:null,angle:0};
 function followPalms(){
  for(const [obj,f] of attachments){
   const side=state.held.indexOf(obj);if(obj!==beaker||side<0||!palms[side])continue;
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
  const blendFit=span(now.t,22.7,30.4,.5)*(now.stopping?1-liftBell(now.stow??0):1);
  if(blendFit>0){
   const pos=new T.Vector3(.035*Math.cos(now.t*4),30.6+pump(now.t),.035*Math.sin(now.t*4))
    .applyQuaternion(beaker.quaternion).add(beaker.position);
   blender.position.lerp(pos,blendFit);
   blender.quaternion.slerp(beaker.quaternion,blendFit);
  }
  // Solve the hands to the final constrained props, so the visible grip
  // stays registered while the bell and rim retain their required poses.
  for(const [obj,f] of attachments){
   const side=state.held.indexOf(obj),k=state.strength[side];
   if(side<0||!palms[side]||!k)continue;
   if(obj!==beaker)continue;
   const fit=beakerFit;
   if(!fit)continue;
   obj.updateWorldMatrix(true,false);
   am.copy(obj.matrixWorld).multiply(f.inv).decompose(ap,aq,as);
   const w=ease((k-.85)/.15);
   const arm=activeArms.sides[side?'R':'L'];
   const torso=root.getObjectByName('Torso');
   const pole=new T.Vector3(6,-1.2,.2).applyQuaternion(torso.getWorldQuaternion(new T.Quaternion()))
      .lerp(new T.Vector3(-6,-2,0).applyQuaternion(root.getWorldQuaternion(new T.Quaternion())),span(now.t,18,46,2));
   activeArms.reachTo(ap,side?'R':'L',{hand:aq,weight:w,bend:pole,bendWeight:1,localSolve:true,
    wristLimits:side===0?{fixedGrip:true,flexion:42,extension:42,side:23,swivel:.15,history:gripElbow,time:now?.t+(now?.stow??0),weight:1,rate:1.2}:null});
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
 const beakerAimQ=new T.Quaternion();
 root.userData.juicePost=life=>{
  if(life?.id!=='juice'||!state)return;
  // The final IK fit can move the palm after the vessel constraint.
  // Most frames have closed grips. Only transit frames need skin collision.
  if(state.strength.some(k=>k>0&&k<.99999))root.updateMatrixWorld(true);
  for(const [obj] of attachments){
   if(obj===glass)continue;
   const side=state.held.indexOf(obj),k=state.strength[side];
   // During a stop the props already follow the continuous return path.
   // A per-frame collision correction can jump between opposite surfaces.
   if(side<0||!(k>0&&k<.99999)||life.stow!=null)continue;
   const shapes=obj===beaker?[[0,16.5,3.6]]:[[-7.25,7.25,2.35],[-20,-8,1.75],[-24.8,-19.8,3.25]];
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
 // Fingers of the hand round the glass, and what they add while it stands and the hand is off level.
 const SIP=[-.054,-.219,-.27,1.15],SIP_DOWN=[.3,.2,0,-.4],sipCurl=SIP.slice();
 vesselGrip(T,sip,sipCurl,.82,2.44,-.75);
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
 for(const g of grips){g.frame.weight=1;g.frame.close=1;}
 let now=null, state=null, activeArms=null,priorAim=null,priorTime=null;
 const knifeHome=[-77,3,16,0];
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
   const target=new T.Vector3(.035*Math.cos(t*4),30.6+pump(t),.035*Math.sin(t*4))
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
   const progress=ease(pose.stow/STOW),nested=span(t,22.1,31,.2);
   const travel=ease((pose.stow-.42)/(STOW-.42));
   for(const [key,home] of [['beaker',B0],['blender',H0],['fruit',F0],['milk',M0],['glass',G0]]){
    const a=p[key],dest=home;
    const k=key==='beaker'||key==='blender'?progress+(travel-progress)*nested:progress,arc=Math.sin(Math.PI*k);
    if(Math.hypot(a[0]-dest[0],a[1]-dest[1],a[2]-dest[2],a[3]-dest[3])<.001)continue;
    // A beaker standing on the worktop slides back along it; only a lifted one comes down through the air.
    const rise=key==='beaker'?clamp(a[1]/3):1;
    for(let j=0;j<4;j++)a[j]+=(dest[j]-a[j])*k;
    if(key==='blender'){
     a[1]+=12*arc+18*liftBell(pose.stow)*(1-k)*nested;a[2]-=8*arc;
     // Carry the bell around the right side before hanging it up.
     shift(a,12*arc,8*arc,1);
    }
    else {
     a[1]+=8*arc*rise;
     if(key==='fruit'){a[1]+=21*arc;a[2]-=24*arc;}
     if(key==='milk')a[1]+=16*arc;
     if(key==='glass')shift(a,10*arc,28*arc,1);
    }
   }
  }
  const up=[-71,10,16,0],down=[-71,7,16,0];
  const knifePose=track(p.t,[[0,knifeHome],[7.4,knifeHome],[7.65,up],[7.9,down],[8.1,up],[8.35,down],
    [8.55,up],[8.8,down],[9.05,knifeHome]]);
  if(pose.stow!=null){
   const k=ease(pose.stow/STOW);
   for(let i=0;i<4;i++)knifePose[i]+=(knifeHome[i]-knifePose[i])*k;
   if(k>0&&k<1)knifePose[1]+=4*Math.sin(Math.PI*k);
  }
  place(knife,knifePose);
  for(const [obj,key] of [[beaker,'beaker'],[blender,'blender'],[fruit,'fruit'],[milk,'milk'],[glass,'glass']])place(obj,p[key]);
  beakerPlanPos.copy(beaker.position);
  beakerAimQ.copy(beaker.quaternion);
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
  // The free left arm hangs by his side. The right hand stays in front of him between two things:
  // drawn back to the hip, its elbow would stick out behind him.
  const hang=juiceAway(t),idle=[mix([-23,8,87],[-25,3,74],hang),mix([23,8,87],[16,40,98],
   ease((t-.2)/1.3)*ease((51-t)/1.2)*(pose.stow==null?1:1-ease(pose.stow/STOW)))];
  // Each hand visits only objects it can reach. Between visits the wrist travels
  // in an arc above the worktop.
  const visits=[
   // The left hand leaves the beaker on the worktop while he is away at the sink.
   [[5.2,31.8,beaker,[3,7,0]],[37,46.3,beaker,[3,7,0]]],
   // Nothing moves before his hand is on it, nor after it has let go.
   [[.05,7.2,fruit,[0,1,0]],[6.5,9.9,knife,[0,0,0]],[9,15,fruit,[0,1,0]],[14.2,19.9,milk,[0,7,0]],[18.8,40.2,blender,[0,0,0]],
    [40.4,52,glass,[2.8,5,0]]]
  ];
  const handQ=[],strength=[],held=[];
  for(let side=0;side<2;side++){
   let aim=idle[side].slice(),strengthK=0,orient=null;

   for(const [start,end,obj,off] of visits[side]){
    const k=obj===glass?ease((t-start)/1.5)*ease((end-t)/.65):obj===beaker?ease((t-start)/1.9)*ease((end-t)/(start>30?1.1:1.9)):
     obj===knife?span(t,start,end,.85):obj===milk?ease((t-start)/1)*ease((end-t)/.9):obj===blender?ease((t-start)/1.8)*ease((end-t)/1.1):
     obj===fruit&&start<1?ease((t-start)/1.5)*ease((end-t)/1.1):span(t,start,end,Math.min(1.1,(end-start)/3));
    if(!k)continue;
    if(obj===glass||obj===blender){
     // Aim the first solve where sideGrip will put the wrist, so it has little left to do.
     wristFor(obj,0,0,0);
     const local=base.worldToLocal(wristFor(obj,-turnOf(along()),0,obj===glass?p.raise:0).clone());
     aim=mix(aim,toAim(local),k);aim[2]+=8*4*k*(1-k);
     strengthK=k;orient=gripQ.clone();held[side]=obj;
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

  p.stopping=pose.stow!=null;p.stow=pose.stow;p.weight=(pose.weight??1)*(pose.stow==null?1:1-ease((pose.stow/STOW-.78)/.22));
  beaker.visible=blender.visible=pose.stow==null||pose.stow<STOW;
  state={handQ,strength,held};now=p;
  root.userData.juiceThumb=held.map((obj,i)=>thumbTargets.has(obj)?{at:thumbTargets.get(obj),k:strength[i]}:null);
  if(held[1]===glass)root.userData.juiceThumb[1]={at:glassThumb,k:strength[1]*(1-ease(p.raise*(t<48?8:3)))*(t<48?.82:1)};
 }
 function finishVisuals(){
  if(!now)return;
  const p=now;
  for(const material of fading)material.opacity=p.weight??1;
  const whole=1-ease((p.t-7.7)/1.3);
  for(const obj of [apple,stem,banana]){obj.visible=whole>.01;obj.scale.setScalar(Math.max(.001,whole));}
  mixLiquid.visible=p.milkFill>0||p.pieces>0;
  const level=(.12*p.pieces+.66*p.milkFill)*(1-.8*p.poured);
  mixLiquid.scale.y=Math.max(.01,10*level);mixLiquid.position.y=.5+5*level;
  mixLiquid.material.color.setHex(0xf5dc99).lerp(new T.Color(0xf2d298),p.liquid);
  bits.forEach((m,i)=>{
   const a=i*2.4,r=1.6,leave=10.9+i*.08,k=ease((p.t-leave)/.65);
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
  // The elbow that corrects the wrist follows at a bounded rate, so it cannot flip in one frame.
  activeArms?.limitWrist(activeArms.sides.L,{flexion:42,extension:42,side:23,history:leftElbow,time:now?.t+(now?.stow??0),weight:1,rate:1.8});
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
  const blendFit=now&&span(now.t,22.7,30.4,.5)*(now.stopping?1-liftBell(now.stow??0):1);
  if(blendFit){
   const pos=new T.Vector3(.035*Math.cos(now.t*4),30.6+pump(now.t),.035*Math.sin(now.t*4))
    .applyQuaternion(beaker.quaternion).add(beaker.position);
   blender.position.lerp(pos,blendFit);blender.quaternion.slerp(beaker.quaternion,blendFit);
  }
  const obj=state?.held[1];
  // Stopped, the thing is back in its place: the hand leaves it as the arm comes down, not at the end.
  if(obj===blender||obj===glass){
   const grip=ease(state.strength[1]/(now.t>30&&now.t<42?.75:.4));
   sideGrip(obj,grip*(obj===blender?1-.4*ease((now.stow??0)/STOW):1),blendFit);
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
  if(side&&state?.held[side]===glass){
   const low=1-ease((now?.raise??0)*8);
   SIP.forEach((v,i)=>{sipCurl[i]=v+low*SIP_DOWN[i];});
   palms[side]?.getWorldQuaternion(sip.hands[side]);sip.weight=k;sip.close=ease((k-.7)/.3);sip.curl=2.44;return sip;
  }
  // The bell's grip is closed on the hand as drawn.
  if(side&&state?.held[side]===blender&&palms[side])g.frame.hands[side].slerp(palms[side].getWorldQuaternion(new T.Quaternion()),k);
  else if(state?.handQ[side])g.frame.hands[side].slerp(state.handQ[side],k);
  g.frame.weight=k;g.frame.close=side&&state?.held[side]===blender?ease((k-.4)/.35):k;g.frame.curl=state?.held[side]===beaker?2.1:state?.held[side]===blender?2.2:2.5;return g.frame;
 };
 update.panGrip=()=>grip(0);update.spatulaGrip=()=>grip(1);
 return update;
}
