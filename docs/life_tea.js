import { kitchenSink } from './kitchen_static.js';
import { brewMug, sipPose, sipLip } from './life_sip.js';
import { shaftGrip } from './life_tool_grip.js';

const clamp=x=>Math.max(0,Math.min(1,x));
const ease=x=>{x=clamp(x);return x*x*(3-2*x);};
const mix=(a,b,k)=>a+(b-a)*k;
const span=(t,a,b,r)=>ease((t-a)/r)*ease((b-t)/r);
const track=(t,keys)=>{
  if(t<=keys[0][0])return keys[0][1].slice();
  for(let i=1;i<keys.length;i++){
    const [b,q]=keys[i],[a,p]=keys[i-1];
    if(t<=b)return p.map((v,j)=>mix(v,q[j],ease((t-a)/(b-a))));
  }
  return keys.at(-1)[1].slice();
};

// All positions are in the brew counter's frame, centimetres above the worktop.
export function teaBeat(t,stow=null){
  const out=stow==null?0:ease(stow/3.4);
  const cup=track(t,[
    [0,[-12,0,-20,0]],[1,[-12,0,-20,0]],[1.7,[-12,5,-18,0]],[2.5,[-12,0,-16,0]],
    [22,[-12,0,-16,0]],[23.5,[-12,14,-10,0]],
    [33.1,[-12,14,-10,0]],[34.1,[-12,8,-20,0]],[35.1,[-12,0,-20,0]]
  ]);
  const kettle=span(t,6,15,1.25);
  const pour=span(t,8.1,12.7,.9);
  const steep=ease((t-9)/4.2);
  const bag=track(t,[
    [0,[-25,2.5,-20]],[3.2,[-25,2.5,-20]],[3.8,[-25,14,-20]],
    [4.6,[-12,14,-16]],[5.3,[-12,3,-16]],
    [15,[-12,3,-16]],[17.4,[-12,15,-16]],[18.4,[-12,15,-16]],
    [19.3,[-25,15,-20]],[20.5,[-25,2.5,-20]],[21.3,[-25,2.5,-20]]
  ]);
  const smell=span(t,23.3,26.6,1);
  const sip=Math.max(span(t,26.7,29.9,.9),span(t,30,33.1,.9));
  return {cup,bag,kettle,pour,steep,smell,sip,out,
    level:ease((t-8.6)/3.9),cupReach:span(t,.15,3.1,.75),
    bagReach:Math.max(span(t,2.55,5.8,.65),span(t,15.2,21.8,.9)),
    kettleReach:span(t,5.4,15.2,.8),
    handle:span(t,21.2,35.8,.9),lift:span(t,22,35.1,1.5)};
}

export function teaRig(T,root,arms,model){
  const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z), Q=()=>new T.Quaternion();
  const X=V(1,0,0),Y=V(0,1,0),rot=(a,n)=>Q().setFromAxisAngle(a,n);
  const base=new T.Group();base.name='life-tea';root.parent.add(base);base.visible=false;
  const group=(p,n)=>{const g=new T.Group();g.name=n;p.add(g);return g;};
  const mat=(c,opts={})=>new T.MeshStandardMaterial({color:c,...opts});
  const add=(p,geo,m,n)=>{const o=new T.Mesh(geo,m);o.name=n;p.add(o);return o;};
  const kettle=group(base,'tea-kettle');
  const sink=kitchenSink(T,72,60,82,false);
  const kettleModel=sink.getObjectByName('kitchen-parked-kettle').clone(true);
  kettleModel.position.sub(V(28,82,-12));kettle.add(kettleModel);
  const cup=group(base,'tea-cup');
  const mug=group(cup,'tea-ceramic');mug.position.x=-7;mug.rotation.y=Math.PI;
  const ceramic=mat(0xf2e5c9);
  const mesh=(p,geo,c,x,y,z)=>{
    const o=add(p,geo,mat(c),'tea-ceramic-part');o.position.set(x,y,z);return o;
  };
  const surface=brewMug(T,mug,mesh);
  const liquid=mug.getObjectByName('life-coffee-surface');
  // The mug's bottom is at -5 cm in the shared ceramic frame.
  mug.position.y=5;
  const saucer=group(base,'tea-saucer');saucer.position.set(-25,0,-20);
  add(saucer,new T.LatheGeometry([[0,0],[5,0],[6,.7],[6,1.1],[4, .55],[0,.55]]
    .map(([x,y])=>new T.Vector2(x,y)),32),ceramic,'tea-dish');
  const bag=group(base,'tea-bag');
  add(bag,new T.BoxGeometry(2.8,3.8,.75),mat(0xc8a77b),'tea-paper');
  const tag=group(base,'tea-tag');
  add(tag,new T.BoxGeometry(1.35,1.65,.12),mat(0x9d5540),'tea-label');
  const thread=add(base,new T.BufferGeometry().setFromPoints([V(),V(),V()]),new T.LineBasicMaterial({color:0xe2cba6}),'tea-thread');
  const water=add(base,new T.CircleGeometry(4.15,32),mat(0xd8bd72,{transparent:true,opacity:.86,side:T.DoubleSide}),'tea-water');
  water.rotation.x=-Math.PI/2;
  const stream=add(base,new T.CylinderGeometry(.25,.32,1,8),mat(0xc3e1e3,{transparent:true,opacity:.7}),'tea-stream');
  const drops=Array.from({length:8},()=>add(base,new T.SphereGeometry(.19,6,4),mat(0xb48346),'tea-drop'));
  const steam=Array.from({length:3},(_,i)=>{
    const curve=new T.CatmullRomCurve3(Array.from({length:6},(_,j)=>V(.6*Math.sin(j*1.5+i),j*1.35,.2*Math.cos(j))));
    return add(base,new T.TubeGeometry(curve,12,.12,5,false),mat(0xfff4df,{transparent:true,depthWrite:false}),'tea-steam');
  });
  const grip=[shaftGrip(T,false,0),shaftGrip(T)];
  const head=model.getObjectByName('Head'),spine=model.getObjectByName('Abdomen');
  const sharedSip=sipPose(T,root,head),sipPoints=[[],[]];
  const sipTilt=sharedSip(3.5,sipPoints,true).angle;
  const offset=V(0,7.5,-2.2);
  const last=[null,null],lastQ=[null,null];let clock=null;
  function idle(){for(const g of grip)g.frame.restore?.();base.visible=false;clock=null;last.fill(null);lastQ.fill(null);}
  function apply(pose,x,z,cx=0,cy=0){
    for(const g of grip)g.frame.restore?.();
    const t=pose.t??0,b=teaBeat(t,pose.stow),time=t+(pose.stow??0),dt=clock==null?0:time-clock;
    if(dt<0||dt>.12){last.fill(null);lastQ.fill(null);}
    const a=pose.anchor;
    base.visible=true;
    base.position.copy(base.parent.worldToLocal(V(a.x-cx,pose.height,a.y-cy)));
    const parentQ=base.parent.getWorldQuaternion(Q()).invert();
    base.quaternion.copy(parentQ).multiply(rot(Y,-(a.angle||0)));
    base.updateWorldMatrix(true,false);
    const local=p=>base.worldToLocal(p.clone()),world=p=>base.localToWorld(p.clone());
    const bq=base.getWorldQuaternion(Q());
    const sink=pose.kettleAnchor||a,sa=sink.angle||0,aa=a.angle||0;
    const sx=sink.x+28*Math.cos(sa)-12*Math.sin(sa)-a.x;
    const sz=sink.y-28*Math.sin(sa)-12*Math.cos(sa)-a.y;
    const parked=V(sx*Math.cos(aa)-sz*Math.sin(aa),(sink.h??pose.height)-pose.height,sx*Math.sin(aa)+sz*Math.cos(aa));
    const cupP=V(...b.cup.slice(0,3)),bagP=V(...b.bag);
    let tilt=0;
    // Bring the rim to the lower lip in head space, keeping the handle in the hand.
    const drink=Math.max(b.smell,b.sip),sipAngle=sipTilt*b.sip;
    const lip=local(sipLip(head,V()));
    const headQ= head.getWorldQuaternion(Q());
    const relativeQ=bq.clone().invert().multiply(headQ).multiply(rot(X,sipAngle));
    const rim=V(0,9.6,4.3).applyQuaternion(relativeQ);
    const mouthCup=lip.clone().sub(rim);
    cupP.lerp(mouthCup,drink);
    const forward=V(0,0,-1).applyQuaternion(root.getWorldQuaternion(Q())).applyQuaternion(bq.clone().invert());
    cupP.addScaledVector(forward,8*Math.sin(Math.PI*drink));
    let cupQ=Q().slerp(relativeQ,drink);
    const kettleP=parked.clone().lerp(V(-12,30,-10),b.kettle);
    const kettleQ=rot(Y,sa-aa).multiply(rot(V(0,0,1),-.95*b.pour));
    // The gooseneck tip is over the cup, away from the hand.
    if(b.pour>0){
      const tip=V(10,11,0).applyQuaternion(kettleQ);
      const goal=V(-12,12,-16).sub(tip);
      kettleP.lerp(goal,b.pour);
    }
    // On a stop, return only objects that are in flight. A bag already
    // steeping stays in the cup. The hand follows the same return frame.
    const elapsed=pose.stow??0;
    const kw=ease(elapsed/1.45),cw=ease(elapsed/2.25),bw=ease(elapsed/2.25);
    const bagReturning=t>2.7&&t<5||t>15.2&&t<20.5;
    const cupReturning=t>1&&t<2.5||t>22&&t<35.1;
    if(pose.stow!=null){
      kettleP.lerp(parked,kw);kettleP.y+=8*Math.sin(Math.PI*kw)*b.kettle;
      kettleQ.slerp(rot(Y,sa-aa),kw);
      if(cupReturning){
        cupP.lerp(V(-12,0,-20),cw);
        cupP.y+=5*Math.sin(Math.PI*cw);cupQ.slerp(Q(),cw);
      }
      if(bagReturning){
        const high=V(bagP.x,Math.max(15,bagP.y),bagP.z);
        if(bw<.3)bagP.lerp(high,bw/.3);
        else if(bw<.7)bagP.copy(high).lerp(V(-25,15,-20),(bw-.3)/.4);
        else bagP.set(-25,15,-20).lerp(V(-25,2.5,-20),(bw-.7)/.3);
      }
    }
    kettle.position.copy(kettleP);kettle.quaternion.copy(kettleQ);
    cup.position.copy(cupP);cup.quaternion.copy(cupQ);
    surface(t,sipAngle,1);if(liquid)liquid.visible=false;
    bag.position.copy(bagP);
    const onRim=span(t,4.6,15.2,.6);
    const tagP=bagP.clone().add(V(3,1,1.2));
    tagP.lerp(cupP.clone().add(V(5.2,8,0)),onRim);

    tag.position.copy(tagP);
    const rimP=cupP.clone().add(V(4.6,10,0).applyQuaternion(cupQ));
    rimP.lerp(bagP.clone().lerp(tagP,.5),1-span(t,3,17.4,1.4));
    const linePoints=thread.geometry.attributes.position;
    for(const [i,p] of [bagP.clone().add(V(0,1.9,0)),rimP,tagP].entries())linePoints.setXYZ(i,p.x,p.y,p.z);
    linePoints.needsUpdate=true;thread.geometry.computeBoundingSphere();
    water.visible=b.level>.01;
    water.position.copy(cupP).add(V(0,.65+7.2*b.level,0).applyQuaternion(cupQ));
    water.quaternion.copy(cupQ).multiply(rot(X,-Math.PI/2));
    water.material.color.set(0xe3d09b).lerp(new T.Color(0x9d5421),b.steep);
    const tip=V(10,11,0).applyQuaternion(kettleQ).add(kettleP),end=cupP.clone().add(V(0,8,0));
    const line=end.clone().sub(tip);
    stream.visible=b.pour>.99&&pose.stow==null;
    stream.position.copy(tip).addScaledVector(line,.5);
    stream.scale.y=Math.max(.01,line.length());
    stream.quaternion.setFromUnitVectors(Y,line.normalize());
    drops.forEach((d,i)=>{
      const phase=(time*2+i/8)%1;
      d.visible=t>17.5&&t<19&&(pose.stow==null||bw<.1);
      d.position.copy(bagP).add(V(0,-2-10*phase*phase,0));
    });
    steam.forEach((s,i)=>{
      const phase=(time*.55+i/3)%1;
      s.visible=b.level>.2;
      s.position.copy(cupP).add(V((i-1)*1.8,9+phase*5,0));
      s.material.opacity=.25*Math.sin(Math.PI*phase);
    });
    if(spine)arms.turn(spine,rot(V(1,0,0).applyQuaternion(root.quaternion),
      -.22*pose.weight*(b.kettleReach+b.bagReach)*(1-b.out)));
    const handFrame=(i,point,objQ,amount)=>{
      const g=grip[i],q=bq.clone().multiply(rot(Y,Math.PI)).multiply(g.hand);
      const dest=world(point);
      const shoulder=arms.sides[i?'R':'L'].arm.getWorldPosition(V());
      const dir=dest.clone().sub(shoulder).normalize();
      const finger=Y.clone().applyQuaternion(q);
      q.premultiply(Q().setFromUnitVectors(finger,dir));
      const wrist=dest.clone().sub(offset.clone().applyQuaternion(q));
      return {q,wrist,amount};
    };
    const frames=[
      handFrame(0,V(-4.8,5,0).applyQuaternion(cupQ).add(cupP),cupQ,0),
      handFrame(1,V(-7,5,0).applyQuaternion(kettleQ).add(kettleP),kettleQ,0)
    ];
    // Left hand places and later lifts the handle. Right hand takes the kettle
    // and then the tag, approaching each from the outside.
    frames[0]=handFrame(0,V(-4.8,5,0).applyQuaternion(cupQ).add(cupP),cupQ,Math.max(b.cupReach,b.handle));
    frames[1]=handFrame(1,V(-7,5,0).applyQuaternion(kettleQ).add(kettleP),kettleQ,b.kettleReach);
    if(b.bagReach>0){
      const f=handFrame(1,tagP,Q(),b.bagReach);
      if(f.amount>frames[1].amount)frames[1]=f;
    }
    for(let i=0;i<2;i++){
      const side=i?'R':'L',f=frames[i],s=arms.sides[side];
      const neutral=root.localToWorld(V(i?23:-23,85-root.position.y, -7));
      const release=pose.stow==null?1:1-ease((elapsed-2.25)/1.15);
      const w=f.amount*pose.weight*release;
      const target=neutral.clone().lerp(f.wrist,w);
      target.y+=12*Math.sin(Math.PI*w);
      const idleQ=root.getWorldQuaternion(Q()).multiply(rot(Y,i?Math.PI/2:-Math.PI/2)).multiply(rot(V(0,0,1),Math.PI));
      const hand=idleQ.slerp(f.q,w);
      if(last[i]&&dt>0&&dt<=.12){
        const d=target.distanceTo(last[i]);
        if(d>160*dt)target.lerp(last[i],1-160*dt/d);
        hand.copy(lastQ[i].clone().rotateTowards(hand,8*dt));
      }
      (last[i]??=V()).copy(target);(lastQ[i]??=Q()).copy(hand);
      const pole=V(i?.85:-.85,-1,-.25).applyQuaternion(root.quaternion);
      arms.reachTo(target,side,{hand,bend:pole,bendWeight:1,weight:pose.weight,
        wristLimits:{flexion:74.5,extension:69.5,side:29.5}});
      grip[i].frame.hands[i].copy(hand);
      grip[i].frame.grasp(arms,w*(i&&b.bagReach>0?.45:1));
    }
    clock=time;
  }
  apply.idle=idle;
  apply.restore=()=>{idle();for(const g of grip)g.frame.restore?.();};
  return apply;
}
