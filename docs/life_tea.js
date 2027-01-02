import { kitchenSink } from './kitchen_static.js';
import { brewMug, sipPose, sipLip } from './life_sip.js';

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
    [0,[-12,0,-20]],[1,[-12,0,-20]],[1.7,[-12,5,-18]],[2.5,[-12,0,-20]],
    [22,[-12,0,-20]],[23.5,[-12,14,-20]],
    [33.1,[-12,14,-20]],[34.1,[-12,8,-20]],[35.1,[-12,0,-20]]
  ]);
  const kettle=span(t,6.7,14.5,1.15);
  const pour=span(t,8.1,12.7,.9);
  const steep=ease((t-9)/8);
  const bag=track(t,[
    [0,[-27,2.45,-24]],[3.2,[-27,2.45,-24]],[3.8,[-27,14,-24]],
    [4.6,[-12,14,-20]],[5.3,[-12,3,-20]],
    [15.8,[-12,3,-20]],[17.4,[-12,15,-20]],[18.4,[-12,15,-20]],
    [19.3,[-27,15,-24]],[20.5,[-27,2.45,-24]],[21.3,[-27,2.45,-24]]
  ]);
  const smell=span(t,23.3,26.6,1);
  const sip=Math.max(span(t,26.7,29.9,.9),span(t,30,33.1,.9));
  return {cup,bag,kettle,pour,steep,smell,sip,out,
    level:ease((t-8.95)/2.9),cupReach:span(t,.15,3.1,.75),
    bagReach:Math.max(span(t,2.45,5.95,.65),span(t,15,21.6,.75)),
    kettleReach:span(t,5.95,15,.65),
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
  brewMug(T,mug,mesh);
  mug.getObjectByName('life-coffee-surface').visible=false;
  // The stock loop is a complete torus. Keep its outside arc only: the
  // hidden return through the opaque mug would show through the clear tea.
  const loop=mug.children.find(o=>o.geometry?.type==='TorusGeometry'&&o.scale.y>1);
  const geo=loop.geometry,idx=geo.index,keep=[];
  for(let i=0;i<idx.count;i+=3){
    const tri=[idx.getX(i),idx.getX(i+1),idx.getX(i+2)];
    if(tri.some(j=>geo.attributes.position.getX(j)>-.6))keep.push(...tri);
  }
  geo.setIndex(keep);
  const positions=geo.attributes.position;
  for(const j of keep){
    const wall=4+.8*(5+positions.getY(j)*loop.scale.y)/9;
    positions.setX(j,Math.max(positions.getX(j),wall-5.2));
  }
  // The mug's bottom is at -5 cm in the shared ceramic frame.
  mug.position.y=5;
  const saucer=group(base,'tea-saucer');saucer.position.set(-27,0,-24);
  add(saucer,new T.LatheGeometry([[0,0],[4.4,0],[5,.7],[5,1.1],[3.9,.55],[0,.55]]
    .map(([x,y])=>new T.Vector2(x,y)),32),ceramic,'tea-dish');
  const bag=group(base,'tea-bag');
  add(bag,new T.BoxGeometry(2.8,3.8,.75),mat(0xc8a77b),'tea-paper');
  const tag=group(base,'tea-tag');
  add(tag,new T.BoxGeometry(1.35,1.65,.12),mat(0x9d5540),'tea-label');
  const thread=add(base,new T.BufferGeometry().setFromPoints([V(),V(),V()]),new T.LineBasicMaterial({color:0xe2cba6}),'tea-thread');
  const water=add(base,new T.CircleGeometry(4.15,32),mat(0xd8bd72,{transparent:true,opacity:.86,side:T.DoubleSide}),'tea-water');
  const stream=add(base,new T.CylinderGeometry(.25,.32,1,8),mat(0xc3e1e3,{transparent:true,opacity:.7}),'tea-stream');
  const drops=Array.from({length:8},()=>add(base,new T.SphereGeometry(.19,6,4),mat(0xb48346),'tea-drop'));
  const steam=Array.from({length:3},(_,i)=>{
    const curve=new T.CatmullRomCurve3(Array.from({length:6},(_,j)=>V(.6*Math.sin(j*1.5+i),j*1.35,.2*Math.cos(j))));
    return add(base,new T.TubeGeometry(curve,12,.12,5,false),mat(0xfff4df,{transparent:true,depthWrite:false}),'tea-steam');
  });
  const head=model.getObjectByName('Head'),spine=model.getObjectByName('Abdomen');
  const sharedSip=sipPose(T,root,head),sipPoints=[[],[]];
  const sipTilt=sharedSip(3.5,sipPoints,true).angle;
  // A closed fist surrounds the vertical bar. X spans the knuckles, -Z faces the grip.
  const hold=Q().setFromRotationMatrix(new T.Matrix4().makeBasis(V(0,-1,0),V(0,0,1),V(-1,0,0)));
  const jugGrip=rot(Y,-0.031).multiply(hold).multiply(rot(Y,-0.68));
  const cupGrip=rot(Y,-0.714).multiply(hold).multiply(rot(Y,-0.74));
  const pinch=rot(X,Math.PI/2).multiply(rot(Y,Math.PI));
  // Fade the loose tea things as the kitchen takes back the parked mug and pot.
  const loose=[saucer,bag,tag,thread,water];
  const looseMaterials=loose.map(o=>o.material??o.children[0].material);
  for(const m of looseMaterials){m.transparent=true;m.userData.opacity=m.opacity;}
  const last=[null,null],lastQ=[null,null];let clock=null,seen=null,joined=null;
  function idle(){base.visible=false;clock=null;last.fill(null);lastQ.fill(null);}
  function apply(pose,x,z,cx=0,cy=0){

    const t=pose.t??0,b=teaBeat(t,pose.stow),time=t+(pose.stow??0),dt=clock==null?0:time-clock;
    if(dt<0||dt>.12){last.fill(null);lastQ.fill(null);}
    // This file came late: his arms and back ease into the running act.
    // `restore` clears the rest every frame, so this has its own memory.
    if(seen==null||time<seen||time>seen+3)joined=time>.05?time:null;
    seen=time;
    const join=joined==null?1:ease((time-joined)/1.2);
    const a=pose.anchor;
    base.visible=true;
    for(const m of looseMaterials)m.opacity=m.userData.opacity*pose.weight;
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
    const cupP=V(...b.cup),bagP=V(...b.bag);

    // Bring the rim to the lower lip in head space, keeping the handle in the hand.
    const drink=Math.max(b.smell,b.sip),sipAngle=sipTilt*b.sip;
    const lip=local(sipLip(head,V()));
    const headQ=head.getWorldQuaternion(Q());
    const relativeQ=bq.clone().invert().multiply(headQ).multiply(rot(X,-sipAngle));
    // Head +Z points forward. The near edge is behind the cup centre.
    const rim=V(0,9,-4.7).applyQuaternion(relativeQ);
    const mouthCup=lip.clone().sub(rim);
    mouthCup.y-=3*b.smell;
    cupP.lerp(mouthCup,drink);
    const forward=V(0,0,-1).applyQuaternion(root.getWorldQuaternion(Q())).applyQuaternion(bq.clone().invert());
    cupP.addScaledVector(forward,8*Math.sin(Math.PI*drink)+5*b.smell);
    const cupQ=Q().slerp(relativeQ,drink);
    const kettleP=parked.clone().lerp(V(-17,30,-19),b.kettle);
    const kettleQ=rot(Y,sa-aa).multiply(rot(V(0,0,1),-.95*b.pour));
    // The gooseneck tip is over the cup, away from the hand.
    if(b.pour>0){
      const tip=V(10,11,0).applyQuaternion(kettleQ);
      const goal=V(-12,12,-20).sub(tip);
      kettleP.lerp(goal,b.pour);
    }
    // On a stop, return only objects that are in flight. A bag already
    // steeping stays in the cup. The hand follows the same return frame.
    const elapsed=pose.stow??0;
    const kw=ease(elapsed/1.45),cw=ease(elapsed/2.25),bw=ease(elapsed/2.25);
    const bagReturning=t>3.2&&t<5.3||t>15.8&&t<20.5;
    const cupReturning=t>1&&t<2.5||t>22&&t<35.1;
    if(pose.stow!=null){
      kettleP.lerp(parked,kw);kettleP.y+=8*Math.sin(Math.PI*kw)*b.kettle;
      kettleQ.slerp(rot(Y,sa-aa),kw);
      if(cupReturning){
        cupP.lerp(V(-12,0,-20),cw);
        cupP.addScaledVector(forward,12*drink*Math.sin(Math.PI*cw));
        cupP.y+=5*Math.sin(Math.PI*cw);cupQ.slerp(Q(),cw);
      }
      if(bagReturning){
        const high=V(bagP.x,Math.max(15,bagP.y),bagP.z);
        if(bw<.3)bagP.lerp(high,bw/.3);
        else if(bw<.7)bagP.copy(high).lerp(V(-27,15,-24),(bw-.3)/.4);
        else bagP.set(-27,15,-24).lerp(V(-27,2.45,-24),(bw-.7)/.3);
      }
    }
    kettle.position.copy(kettleP);kettle.quaternion.copy(kettleQ);
    cup.position.copy(cupP);cup.quaternion.copy(cupQ);

    bag.position.copy(bagP);
    const onRim=span(t,4.55,17.4,.6)*(bagReturning?1-ease(elapsed/.55):1);
    const held=span(t,3.2,20.5,.6)*(bagReturning?1-ease((elapsed-1.7)/.55):1);
    const tagP=bagP.clone().add(V(2.8,mix(-1.075,5.2,held),.65));
    // Lay the string over the near rim. The pinching hand stays outside
    // the ceramic while lowering the tag and picking it back up.
    const pinchLift=b.bagReach*(1-b.out);
    tagP.lerp(cupP.clone().add(V(0,8+3*pinchLift+Math.max(0,bagP.y-3),-5.1-3.5*pinchLift)),onRim);

    tag.position.copy(tagP);
    const rimP=cupP.clone().add(V(0,9.3,-4.7).applyQuaternion(cupQ));
    rimP.lerp(bagP.clone().lerp(tagP,.5),1-onRim);
    const linePoints=thread.geometry.attributes.position;
    for(const [i,p] of [bagP.clone().add(V(0,1.9,0)),rimP,tagP].entries())linePoints.setXYZ(i,p.x,p.y,p.z);
    linePoints.needsUpdate=true;thread.geometry.computeBoundingSphere();
    water.visible=b.level>.01;
    water.position.copy(cupP).add(V(0,.65+7.2*b.level,0).applyQuaternion(cupQ));
    water.quaternion.copy(cupQ).multiply(rot(X,-Math.PI/2));
    water.material.color.set(0xe3d09b).lerp(new T.Color(0x9d5421),b.steep);
    const tip=V(10,11,0).applyQuaternion(kettleQ).add(kettleP),end=water.position.clone();
    const line=end.clone().sub(tip);
    stream.visible=b.pour>.99&&pose.stow==null;
    stream.position.copy(tip).addScaledVector(line,.5);
    stream.scale.y=Math.max(.01,line.length());
    stream.quaternion.setFromUnitVectors(Y,line.normalize());
    drops.forEach((d,i)=>{
      const phase=(time*2+i/8)%1;
      d.visible=t>17.5&&t<18.5&&pose.stow==null;
      d.position.copy(bagP).add(V(0,-2-5*phase*phase,0));
    });
    steam.forEach((s,i)=>{
      const phase=(time*.55+i/3)%1;
      s.visible=b.level>.2;
      s.position.copy(cupP).add(V((i-1)*1.8,9+phase*5,0));
      s.material.opacity=.25*Math.sin(Math.PI*phase)*pose.weight;
    });
    // Keep leaning until the mug is down even if he stopped in mid-sip.
    const lean=Math.max(b.kettleReach+b.bagReach,b.cupReach,b.handle*(1-b.lift*(1-cw)));
    const release=pose.stow==null?1:1-ease((elapsed-2.25)/1.15);
    if(spine)arms.turn(spine,rot(V(1,0,0).applyQuaternion(root.quaternion),
      -.22*pose.weight*join*lean*release));
    const handFrame=(i,point,amount,objQ=Q())=>{
      const tag=i&&b.bagReach>0;
      const q=bq.clone().multiply(objQ).multiply(tag?pinch:i?jugGrip:cupGrip);
      const offset=tag?V(-2.3,7,-4):i?V(-2.25,6.257,-3.486):V(0.14,5.838,-3.628);
      const wrist=world(point).sub(offset.clone().applyQuaternion(q));
      return {q,wrist,amount,offset};
    };
    const frames=[];
    // Left hand places and later lifts the handle. Right hand takes the kettle
    // and then the tag, approaching each from the outside.
    frames[0]=handFrame(0,V(-7.7,3.862,0).applyQuaternion(cupQ).add(cupP),Math.max(b.cupReach,b.handle),cupQ);
    frames[1]=handFrame(1,V(-7.7,4.711,0).applyQuaternion(kettleQ).add(kettleP),b.kettleReach,kettleQ);
    if(b.bagReach>0){
      const f=handFrame(1,tagP,b.bagReach);
      if(f.amount>frames[1].amount)frames[1]=f;
    }
    for(let i=0;i<2;i++){
      const side=i?'R':'L',f=frames[i];
      const neutral=root.localToWorld(V(i?23:-23,85-root.position.y, -7));
      const w=f.amount*pose.weight*release;
      const target=neutral.clone().lerp(f.wrist,w);
      target.y+=12*Math.sin(Math.PI*w);
      target.addScaledVector(V(0,0,-1).applyQuaternion(root.quaternion),15*Math.sin(Math.PI*w));
      const idleQ=root.getWorldQuaternion(Q()).multiply(rot(Y,i?Math.PI/2:-Math.PI/2)).multiply(rot(V(0,0,1),Math.PI));
      const hand=idleQ.slerp(f.q,w);
      if(join<1){
        const palm=arms.sides[side].palm;
        target.lerp(palm.getWorldPosition(V()),1-join);
        hand.slerp(palm.getWorldQuaternion(Q()),1-join);
      }
      if(last[i]&&dt>=0&&dt<=.12){
        const d=target.distanceTo(last[i]);
        if(d>160*dt)target.lerp(last[i],1-160*dt/d);
        hand.copy(lastQ[i].clone().rotateTowards(hand,8*dt));
      }
      (last[i]??=V()).copy(target);(lastQ[i]??=Q()).copy(hand);
      const pole=V(i?.85:-.85,-1,-.25).applyQuaternion(root.quaternion);
      const opts={hand,bend:pole,bendWeight:join,weight:pose.weight,
        wristLimits:{flexion:74.5,extension:69.5,side:29.5}};
      arms.reachTo(target,side,opts);
      // The wrist limit can rotate the grip off the handle. Re-solve around
      // the same point using the orientation the forearm can actually reach.
      const k=ease((w*join-.65)/.33);
      if(k>0){
        const pivot=target.clone().add(f.offset.clone().applyQuaternion(hand));
        for(let j=0;j<3;j++){
          const actual=arms.sides[side].palm.getWorldQuaternion(Q());
          const corrected=pivot.clone().sub(f.offset.clone().applyQuaternion(actual));
          arms.reachTo(target.clone().lerp(corrected,k),side,opts);
        }
      }
      const curl=i&&b.bagReach>0?2.65:i?2.564:2.919;
      arms.grip(side,w,curl);
      // Close the fingers around the same narrow loop without driving
      // the shorter ring and little fingers through the metal or ceramic.
      if(w>0&&!(i&&b.bagReach>0)){
        const arm=arms.sides[side],axis=X.clone().applyQuaternion(arm.palm.getWorldQuaternion(Q()));
        for(let n=1;n<4;n++)for(let j=0;j<3;j++)
          arms.turn(arm.fingers[n][j],rot(axis,w*curl*[0,.07,.135,.195][n]*[.36,.4,.24][j]));
      }
    }
    clock=time;
  }
  apply.idle=idle;
  apply.restore=idle;
  return apply;
}
