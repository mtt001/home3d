// Basin coordinates follow the bathroom fixture (+z toward the mirror).
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
const pulse=(t,a,b,r)=>smooth((t-a)/r)*smooth((b-t)/r);
const mix=(a,b,k)=>a+(b-a)*k;

export function facewashBeat(t,stow=null){
  const out=stow==null?0:clamp(stow/3.4);
  const tap=pulse(t,.65,14.1,.8)*(1-smooth((out-.20)*4));
  const cup=pulse(t,1.5,14,1.05);
  const lift=Math.max(pulse(t,3.55,7.85,1.25),pulse(t,8.55,12.85,1.25));
  const towel=pulse(t,15.0,21.4,1.15);
  const pat=pulse(t,16.2,19.8,.8);
  const bend=pulse(t,1.65,14.5,1.55)*(1-smooth(out));
  const shut=Math.max(lift,pulse(t,15.3,20.6,.55))*(1-smooth(out*2));
  return {tap,cup,lift,towel,pat,bend,shut,out};
}

export function createFacewash(T,root,head,base){
  const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z), Q=()=>new T.Quaternion();
  const X=V(1,0,0),Y=V(0,1,0),Z=V(0,0,1);
  const rot=(axis,a)=>Q().setFromAxisAngle(axis,a);
  const basis=(x,y,z)=>Q().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z));
  const waterQ=basis(V(1,0,0),V(0,0,1),V(0,-1,0));
  const clothQ=rot(Y,Math.PI/2);
  const mat=(color,opts={})=>new T.MeshStandardMaterial({color,...opts});
  const add=(parent,geo,material,name)=>{const m=new T.Mesh(geo,material);m.name=name;parent.add(m);return m;};
  const group=(parent,name)=>{const g=new T.Group();g.name=name;parent.add(g);return g;};
  const water=mat(0x9ed9ed,{transparent:true,opacity:.68,roughness:.15,depthWrite:false});
  const stream=add(base,new T.CylinderGeometry(.65,.85,1,10),water,'facewash-stream');
  const drops=Array.from({length:26},()=>add(base,new T.SphereGeometry(1,7,5),water,'facewash-drop'));
  const lever=group(base,'facewash-lever');
  lever.position.set(0,100,13.4);
  add(lever,new T.BoxGeometry(6,1,2.1),mat(0xaeb8bd,{metalness:.55,roughness:.3}),'handle').position.x=3;
  // A small rail on the basin's right edge supports the folded towel.
  const metal=mat(0xaeb8bd,{metalness:.55,roughness:.3});
  const bar=add(base,new T.CylinderGeometry(.65,.65,12,10),metal,'facewash-rail');
  bar.rotation.x=Math.PI/2;bar.position.set(24,90,-3);
  for(const z of [-8,2]){
    const bracket=add(base,new T.BoxGeometry(8,1.2,1.2),metal,'rail-bracket');
    bracket.position.set(20,85,z);
    const post=add(base,new T.CylinderGeometry(.55,.55,5,8),metal,'rail-post');
    post.position.set(24,87.5,z);
  }
  const cloth=group(base,'facewash-towel');
  const fabric=mat(0x86aeb2,{side:T.DoubleSide,roughness:1});
  // A soft folded hand towel. The top edge is at y=3 in the grip frame.
  const sheet=new T.PlaneGeometry(9,14,12,18), pos=sheet.attributes.position;
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i), y=pos.getY(i)-4;
    pos.setXYZ(i,x,y,.22*Math.cos(x*1.35)+.08*Math.sin(y*2));
  }
  sheet.computeVertexNormals();
  add(cloth,sheet,fabric,'facewash-fabric');
  const seam=mat(0xb4ceca,{roughness:1});
  for(const y of [-10,-9.4]){
    const pts=Array.from({length:13},(_,i)=>V(-4.4+i*8.8/12,y,.24*Math.cos((-4.4+i*8.8/12)*1.35)+.09));
    add(cloth,new T.TubeGeometry(new T.CatmullRomCurve3(pts),16,.11,5,false),seam,'hem');
  }
  const goals=[V(),V()], hands=[Q(),Q()];
  const palmOffset=V(0,5,-2.2);
  const rest=[V(),V()], face=[V(),V()], waterAt=[V(),V()];
  const anchor=V(24,87,-3), anchorQ=clothQ.clone();
  const worldP=(p)=>base.localToWorld(p.clone());
  const baseQ=Q(),headQ=Q(),rootQ=Q(),tmp=V();
  function wrist(out,center,orientation){
    return out.copy(center).sub(tmp.copy(palmOffset).applyQuaternion(orientation));
  }
  function idle(){
    stream.visible=false;
    for(const drop of drops)drop.visible=false;
    lever.rotation.z=0;
    cloth.position.copy(anchor);cloth.quaternion.copy(anchorQ);
    fabric.opacity=1;seam.opacity=1;
  }
  function prepare(pose,x,z,weight,cx=0,cy=0){
    const t=pose.t||0, b=facewashBeat(t,pose.stow);
    const a=pose.anchor?.angle||0;
    root.updateWorldMatrix(true,false);
    base.scale.setScalar(1);
    const parent=base.parent;
    base.visible=true;
    base.position.copy(parent.worldToLocal(V((pose.anchor?.x??x)-cx,0,(pose.anchor?.y??z)-cy)));
    root.getWorldQuaternion(rootQ);
    parent.getWorldQuaternion(baseQ).invert();
    base.quaternion.copy(baseQ).multiply(rot(Y,-a));
    base.updateWorldMatrix(true,true);
    base.getWorldQuaternion(baseQ);
    head.getWorldQuaternion(headQ);
    // Actual fitted head frame is evaluated after the spine and planted-leg solve.
    const palmFace=[1,-1].map((s,i)=>{
      const lateral=s*(.153+.008*Math.sin(t*3.4));
      const p=head.localToWorld(V(lateral,.037+.008*Math.cos(t*3.4),.2674));
      const q=headQ.clone().multiply(rot(Y,s*.43)).multiply(rot(Z,-s*.65));
      face[i].copy(p);
      return q;
    });
    const restLocal=[[-26,7,85],[26,7,85]];
    for(let i=0;i<2;i++)root.localToWorld(rest[i].set(restLocal[i][0],85-root.position.y,-7));
    const wq=baseQ.clone().multiply(waterQ);
    for(let i=0;i<2;i++)waterAt[i].copy(worldP(V(i?3.3:-3.3,89.6,-4.2)));
    const tapQ=baseQ.clone().multiply(rot(X,-Math.PI/2));
    const tapAt=worldP(V(7,101.8,11.5));
    const parked=worldP(anchor), parkedQ=baseQ.clone().multiply(anchorQ);
    // The cloth is lifted from its rail and stays attached to the right palm.
    const cheek=head.localToWorld(V(-.155,-.005,.218));
    const dryQ=headQ.clone().multiply(rot(Y,-.52)).multiply(rot(Z,.57));
    const dryNormal=Z.clone().applyQuaternion(dryQ);
    cheek.addScaledVector(V(0,0,1).applyQuaternion(headQ),1.25);
    cheek.addScaledVector(dryNormal,.65+.65*(1-Math.cos((t-16)*Math.PI*2/1.05))*.5);
    const clothPos=parked.clone().lerp(cheek,b.towel);
    const clothRot=parkedQ.clone().slerp(dryQ,b.towel);
    // Follow the same arc on pickup and return, clear of the basin lip.
    clothPos.addScaledVector(V(0,1,0),12*Math.sin(Math.PI*b.towel));
    clothPos.addScaledVector(V(0,0,-1).applyQuaternion(baseQ),8*Math.sin(Math.PI*b.towel));
    if(b.out>0&&t>=15.0){
      const back=smooth(b.out*1.85);
      clothPos.lerp(parked,back);clothRot.slerp(parkedQ,back);
    }
    fabric.opacity=1;seam.opacity=1;
    cloth.position.copy(base.worldToLocal(clothPos.clone()));
    cloth.quaternion.copy(baseQ).invert().multiply(clothRot);
    lever.rotation.z=-.34*b.tap;
    const flow=b.tap;
    const top=95.3, bottom=mix(top,85.25,flow);
    stream.visible=flow>.015&&weight>.01;
    stream.position.set(0,(top+bottom)/2,-1.3);
    stream.scale.set(1,Math.max(.001,top-bottom),1);
    for(let j=0;j<drops.length;j++){
      const d=drops[j], phase=(t*1.7+j*.6180339)%1;
      // Water fragments at the stream and at the cupped hands.
      if(j<10){
        d.visible=flow>.15&&weight>.01;
        const y=top-(top-bottom)*phase;
        d.position.set(.45*Math.sin(j*2.1+t*9),y,-1.3+.45*Math.cos(j*2.1+t*9));
        const edge=smooth(phase/.12)*smooth((1-phase)/.12);
        d.scale.set(.20*edge,.65*edge,.20*edge);
      }else{
        if(j>=18){
          // A drop leaves the lower cheek only when it can fall into the bowl.
          const wet=Math.max(pulse(t,4.8,8.2,.6),pulse(t,9.8,13.2,.6));
          const source=base.worldToLocal(head.localToWorld(V((j%2?1:-1)*.09,-.08,.23)));
          const age=((t*3+j*.173)%1)*.32;
          const y=source.y-490*age*age;
          d.visible=wet>.05&&Math.abs(source.x)<22&&Math.abs(source.z)<19&&y>85.3&&weight>.01;
          d.position.set(source.x,y,source.z);
          const edge=smooth(age/.035)*smooth((y-85.3)/2);
          d.scale.set(.19*wet*edge,.42*wet*edge,.19*wet*edge);
          continue;
        }
        const splash=b.cup*(1-b.lift)*flow;
        d.visible=splash>.02&&weight>.01;
        const a=j*2.4, k=phase;
        d.position.set(Math.cos(a)*4*k,87.4+4*k-4*k*k,-2+Math.sin(a)*4*k);
        d.scale.setScalar(.32*splash*smooth(k/.15)*(1-k));
      }
    }
    for(let i=0;i<2;i++){
      const s=i?-1:1;
      const restQ=rootQ.clone().multiply(rot(Y,i?Math.PI/2:-Math.PI/2)).multiply(rot(Z,Math.PI));
      let q=restQ.clone();
      let goal=wrist(goals[i],rest[i],q);
      hands[i].copy(q);
      const waterW=b.cup*(1-b.lift);
      const gw=wrist(V(),waterAt[i],wq);
      goal.lerp(gw,waterW);goal.y+=12*Math.sin(Math.PI*waterW)*(1-b.lift);hands[i].slerp(wq,waterW);
      const gf=wrist(V(),face[i],palmFace[i]);
      goal.lerp(gf,b.lift);
      // Pull out from the cheeks on the way up and down.
      const arc=Math.sin(Math.PI*b.lift);
      goal.addScaledVector(V(i?1:-1,0,0).applyQuaternion(baseQ),17*arc);
      goal.addScaledVector(V(0,0,1).applyQuaternion(baseQ),3*arc);
      hands[i].slerp(palmFace[i],b.lift);
      if(i){
        const g=wrist(V(),tapAt,tapQ);
        const on=pulse(t,.05,2.15,.65);
        goal.lerp(g,on);goal.y+=12*Math.sin(Math.PI*on);goal.addScaledVector(V(1,0,0).applyQuaternion(baseQ),10*Math.sin(Math.PI*on));
        hands[i].slerp(tapQ,on);
        const off=pulse(t,12.95,14.55,.55);
        goal.lerp(g,off);goal.y+=12*Math.sin(Math.PI*off);goal.addScaledVector(V(1,0,0).applyQuaternion(baseQ),10*Math.sin(Math.PI*off));hands[i].slerp(tapQ,off);
      }
      if(i){
        const normal=Z.clone().applyQuaternion(clothRot);
        const grip=clothPos.clone().addScaledVector(normal,2.3);
        const g=wrist(V(),grip,clothRot);
        const k=smooth((t-14.3)/.7)*smooth((22.6-t)/.45);
        goal.lerp(g,k);hands[i].slerp(clothRot,k);
      }
      if(b.out>0){
        const before=goal.clone(),beforeQ=hands[i].clone();
        const release=smooth((b.out-.42)/.58);
        const g=i?wrist(V(),tapAt,tapQ):wrist(V(),rest[i],restQ);
        if(i&&b.towel>0){
          // Keep the cloth in his grasp until it reaches the ledge.
          const grip=clothPos.clone().addScaledVector(Z.clone().applyQuaternion(clothRot),2.3);
          goal.copy(wrist(V(),grip,clothRot));hands[i].copy(clothRot);
          const letGo=smooth((b.out-.55)/.45);
          goal.lerp(wrist(V(),rest[i],restQ),letGo);hands[i].slerp(restQ,letGo);
        }else{
          const close=i&&facewashBeat(t).tap>0?smooth(b.out/.43)*(1-release):0;
          goal.lerp(g,close);
          if(i)hands[i].slerp(tapQ,close);
          goal.lerp(wrist(V(),rest[i],restQ),release);
          hands[i].slerp(restQ,release);
        }
        const engage=smooth(b.out/.27);
        goal.lerp(before,1-engage);hands[i].slerp(beforeQ,1-engage);
      }
      // Fade in the IK with the scene, keeping the props in the room.
      goals[i].lerp(root.localToWorld(V(i?26:-26,85-root.position.y,-7)),1-weight);
    }
    return {goals,hands,beat:b,grip:[.12*b.cup*(1-b.lift)+.035*b.lift,.12*b.cup*(1-b.lift)+.035*b.lift+.26*b.towel]};
  }
  return {prepare,idle};
}

export function facewashRig(T,root,arms,model){
  const group=new T.Group(),base=new T.Group();
  root.add(group);group.visible=false;
  // The rail and returned towel stay at the basin when he walks away.
  root.parent.add(base);base.visible=false;
  const head=model.getObjectByName('Head'),spine=model.getObjectByName('Abdomen');
  const face=createFacewash(T,root,head,base);
  const axis=new T.Vector3(),q=new T.Quaternion();
  const dir=new T.Vector3(),bounded=new T.Vector3(),swing=new T.Quaternion(),world=new T.Quaternion(),parent=new T.Quaternion();
  function constrain(side){
    const s=arms.sides[side];
    s.palm.getWorldQuaternion(world);
    dir.copy(s.palm.getWorldPosition(bounded)).sub(s.fore.getWorldPosition(new T.Vector3()))
      .normalize().applyQuaternion(parent.copy(world).invert());
    const radial=Math.hypot(dir.x,dir.z);
    if(radial<1e-6&&dir.y>0)return;
    const x=radial?dir.x/radial:0,z=radial?dir.z/radial:1;
    const slope=1/Math.sqrt((x/Math.tan(29.5*Math.PI/180))**2+
      (z/Math.tan((z<0?69.5:74.5)*Math.PI/180))**2);
    const angle=Math.atan2(radial,dir.y),limit=Math.atan(slope);
    if(angle<=limit)return;
    bounded.set(x*Math.sin(limit),Math.cos(limit),z*Math.sin(limit));
    swing.setFromUnitVectors(bounded,dir);
    s.palm.parent.getWorldQuaternion(parent).invert();
    s.palm.quaternion.copy(parent).multiply(world).multiply(swing);
    s.palm.updateMatrixWorld(true);
  }
  const torso=model.getObjectByName('Torso')||model.getObjectByName('torso');
  const inv=new T.Matrix4(),sh=new T.Vector3(),el=new T.Vector3(),wr=new T.Vector3(),axisSW=new T.Vector3(),
    candidate=new T.Vector3(),local=new T.Vector3(),d=new T.Vector3(),prev=[null,null],pq=new T.Quaternion(),turn=new T.Quaternion();
  function clearSleeve(side,i){
    if(!torso)return;
    const s=arms.sides[side];
    s.arm.getWorldPosition(sh);s.fore.getWorldPosition(el);s.palm.getWorldPosition(wr);
    s.palm.getWorldQuaternion(world);
    torso.updateWorldMatrix(true,false);inv.copy(torso.matrixWorld).invert();
    const scale=torso.getWorldScale(new T.Vector3()).x;
    axisSW.copy(wr).sub(sh).normalize();
    let best=Infinity,angle=0;
    function score(a){
      candidate.copy(el).sub(sh).applyAxisAngle(axisSW,a).add(sh);
      let depth=0;
      for(let k=0;k<=12;k++){
        if(k<6)local.copy(sh).lerp(candidate,.48+k*.085);
        else local.copy(candidate).lerp(wr,(k-6)/7);
        local.applyMatrix4(inv).multiplyScalar(scale);
        if(local.y< -31||local.y>25)continue;
        depth=Math.max(depth,21-Math.hypot(local.x*.76,local.z-1)-Math.max(0,local.y-19)*.55);
      }
      d.copy(wr).sub(candidate).normalize().applyQuaternion(pq.copy(world).invert());
      const radial=Math.hypot(d.x,d.z), x=radial?d.x/radial:0,z=radial?d.z/radial:1;
      const slope=1/Math.sqrt((x/Math.tan(29.5*Math.PI/180))**2+(z/Math.tan((z<0?69.5:74.5)*Math.PI/180))**2);
      const excess=Math.max(0,Math.atan2(radial,d.y)-Math.atan(slope));
      const travel=prev[i]?candidate.distanceTo(prev[i]):candidate.distanceTo(el);
      const cost=depth*depth*10000+excess*excess*1e11+travel*travel*.5+a*a*.08;
      if(cost<best){best=cost;angle=a;}
    }
    score(0);
    for(let k=1;k<=12;k++){score(k*Math.PI/12);score(-k*Math.PI/12);}
    for(let step=Math.PI/24;step>.002;step*=.5){const a=angle;score(a-step);score(a+step);}
    candidate.copy(el).sub(sh).applyAxisAngle(axisSW,angle).add(sh);
    (prev[i]??=new T.Vector3()).copy(candidate);
    if(Math.abs(angle)>1e-5){
      arms.turn(s.arm,turn.setFromAxisAngle(axisSW,angle));
      s.palm.parent.getWorldQuaternion(pq).invert();s.palm.quaternion.copy(pq).multiply(world);
      s.palm.updateMatrixWorld(true);
    }
  }
  const last=[null,null],lastQ=[null,null];let clock=null;
  const apply=(pose,x,z,cx,cy)=>{
    const time=(pose.t??0)+(pose.stow??0),dt=clock==null?Infinity:time-clock;
    if(dt<0||dt>.12){last.fill(null);lastQ.fill(null);}
    group.visible=true;
    const bend=facewashBeat(pose.t,pose.stow).bend*pose.weight;
    if(bend)arms.stoop?.(4.2*bend,null,0,true);
    if(spine)arms.turn(spine,q.setFromAxisAngle(axis.set(1,0,0).applyQuaternion(root.quaternion),-.54*bend));
    const f=face.prepare(pose,x,z,pose.weight,cx,cy);
    for(const [i,side] of ['L','R'].entries()){
      // Bound the wrist path as the elbow folds around the tap and on cancellation.
      if(last[i]&&dt>=0&&dt<=.12){
        const d=last[i].distanceTo(f.goals[i]),step=300*dt;
        if(d>step)f.goals[i].lerp(last[i],1-step/d);
        f.hands[i].copy(lastQ[i].clone().rotateTowards(f.hands[i],12*dt));
      }
      (last[i]??=f.goals[i].clone()).copy(f.goals[i]);
      const pole=new T.Vector3(0,-1,0).applyQuaternion(f.hands[i]);
      pole.y-=.15;
      const target=f.goals[i].clone(),offset=new T.Vector3(0,5,-2.2);
      const center=target.clone().add(offset.clone().applyQuaternion(f.hands[i]));
      for(let pass=0;pass<(pose.weight>=.999?3:1);pass++){
        arms.reachTo(target,side,{hand:f.hands[i],bend:pole,bendWeight:1,weight:pose.weight});
        clearSleeve(side,i);
        constrain(side);
        if(pose.weight<.999)break;
        const palm=arms.sides[side].palm;
        const actual=palm.getWorldPosition(new T.Vector3()).add(offset.clone().applyQuaternion(palm.getWorldQuaternion(new T.Quaternion())));
        const error=center.clone().sub(actual);
        if(error.lengthSq()<.01)break;
        target.addScaledVector(error,.8);
      }
      arms.sides[side].palm.getWorldQuaternion(lastQ[i]??=new T.Quaternion());
      arms.grip(side,pose.weight*f.grip[i]);
    }
    clock=time;
    return group;
  };
  apply.idle=()=>{if(base.visible)face.idle();};
  return apply;
}
