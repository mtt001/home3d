// Basin coordinates follow the bathroom fixture (+z toward the mirror).
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
const pulse=(t,a,b,r)=>smooth((t-a)/r)*smooth((b-t)/r);
const mix=(a,b,k)=>a+(b-a)*k;

export function facewashBeat(t,stow=null){
  const out=stow==null?0:clamp(stow/3.4);
  const tap=pulse(t,.65,14.1,.8)*(1-smooth((out-.20)*4));
  const cup=pulse(t,1.5,13.6,1.05);
  const lift=Math.max(pulse(t,3.55,7.85,1.25),pulse(t,8.55,12.85,1.25));
  const towel=pulse(t,15.7,22,1.3)*(1-smooth(out/.68));
  const pat=pulse(t,17,20.6,.8);
  const bend=pulse(t,1.65,14.5,1.55)*(1-smooth(out))+.90*towel;
  const shut=Math.max(lift,smooth(towel/.3));
  return {tap,cup,lift,towel,pat,bend,shut,out};
}

export function createFacewash(T,root,head,base){
  const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z), Q=()=>new T.Quaternion();
  const X=V(1,0,0),Y=V(0,1,0),Z=V(0,0,1);
  const rot=(axis,a)=>Q().setFromAxisAngle(axis,a);
  const basis=(x,y,z)=>Q().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z));
  const waterQ=basis(V(1,0,0),V(0,0,1),V(0,-1,0));
  const clothQ=Q();
  const mat=(color,opts={})=>new T.MeshStandardMaterial({color,...opts});
  const add=(parent,geo,material,name)=>{const m=new T.Mesh(geo,material);m.name=name;parent.add(m);return m;};
  const group=(parent,name)=>{const g=new T.Group();g.name=name;parent.add(g);return g;};
  const water=mat(0x9ed9ed,{transparent:true,opacity:.68,roughness:.15,depthWrite:false});
  const stream=add(base,new T.CylinderGeometry(.65,.85,1,10),water,'facewash-stream');
  const drops=Array.from({length:26},()=>add(base,new T.SphereGeometry(1,7,5),water,'facewash-drop'));
  const lever=group(base,'facewash-lever');
  const metal=mat(0xaeb8bd,{metalness:.55,roughness:.3});
  // Pivot at the top of the mixer. The end projects towards his right hand.
  lever.position.set(0,98,13.44);
  const handle=add(lever,new T.BoxGeometry(17.8,1.6,3.2),metal,'facewash-handle');
  handle.rotation.y=-.93;
  handle.position.set(-5.3,.45,-7.13);
  // A small rail on the basin's right edge supports the folded towel.
  const bar=add(base,new T.TorusGeometry(8,.65,10,32),metal,'facewash-rail');
  bar.position.set(-17,112.5,-12);
  for(const z of [-12]){
    const bracket=add(base,new T.BoxGeometry(8,1.2,1.2),metal,'rail-bracket');
    bracket.position.set(-13,85,z);
    const post=add(base,new T.CylinderGeometry(.55,.55,27,8),metal,'rail-post');
    post.position.set(-17,98.5,z);
  }
  const cloth=group(base,'facewash-towel');
  const fabric=mat(0x86aeb2,{side:T.DoubleSide,roughness:1});
  // Folded towel, with a flexible front and back joined along the hem.
  const sheet=new T.PlaneGeometry(28,30,28,45), pos=sheet.attributes.position;
  const restShape=[];
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i), y=pos.getY(i);
    restShape.push([x,y]);
    pos.setXYZ(i,x,y,.35*Math.cos(x*.9)+.12*Math.sin(y*1.4));
  }
  sheet.computeVertexNormals();
  add(cloth,sheet,fabric,'facewash-fabric');
  const back=sheet.clone(),layers=back.attributes.position;
  for(let i=0;i<layers.count;i++)layers.setZ(i,pos.getZ(i)+.7);
  back.computeVertexNormals();
  add(cloth,back,fabric,'facewash-fold');
  const hems=[];
  // Front of the fitted oval in head-space centimetres. The nose is a
  // separate, narrower ridge. Extend the cloth softly beyond the jaw.
  const rows=[
    [ -4,8.56,7.76,5.72,2.9,0 ],
    [ -2,8.77,8.39,7.25,5.14,1.0 ],
    [  0,9.27,8.91,7.84,6.11,2.0 ],
    [  2,9.82,9.61,9.07,7.46,1.95 ],
    [  4,10.07,9.93,9.82,8.39,4.11 ],
    [  6,10.06,9.71,8.89,7.53,3.22 ],
    [  8,10.06,9.72,8.75,6.87,3.0 ]
  ];
  function profile(x,y){
    const xx=Math.min(8,Math.abs(x))/2, ix=Math.min(3,Math.floor(xx)), u=xx-ix;
    const yy=Math.max(-4,Math.min(8,y)), j=Math.min(rows.length-2,Math.floor((yy+4)/2));
    const v=(yy-rows[j][0])/2;
    const at=r=>mix(rows[r][ix+1],rows[r][ix+2],u);
    const edge=Math.max(0,Math.abs(x)-8);
    const jaw=Math.max(0,-4-y), brow=Math.max(0,y-8);
    // Below the jaw the free hem hangs clear of the collar and chest.
    // The corners open out beside the neck as the wrists turn.
    const hem=smooth((-y-3-1.5*(1-smooth((Math.abs(x)-2)/2)))/2.4);
    return mix(mix(at(j),at(j+1),v)-.6*edge-.3*brow,11+1.35*jaw,hem)
      // Leave room for the lips and chin of the detailed portrait, and
      // let the upper corners fall forward instead of clipping the temples.
      +1.48*Math.exp(-(((x-.65)/3.5)**2)-(((y+3)/3.7)**2))
      +.9*smooth((y-7)/2)*smooth((Math.abs(x)-5)/2)
      +1.85*Math.exp(-((x/1.65)**2)-(((y-3.2)/2.6)**2));
  }
  let draped=-1,previousY=Infinity,previousZ=Infinity;
  function drape(amount,centerY=0,centerZ=0){
    if(amount===draped&&centerY===previousY&&centerZ===previousZ)return;
    draped=amount;previousY=centerY;previousZ=centerZ;
    const deform=(x,y)=>mix(.35*Math.cos(x*.9)+.12*Math.sin(y*1.4),
      profile(x,y+centerY)+.48-centerZ+.09*Math.cos(x*1.8),amount);
    const fold=1-smooth(amount/.78);
    // Gather the free panels around the cheeks. Use the same mapping
    // for both layers and the stitching so the hem follows each fold.
    const place=(a,i,x,y,thickness=0)=>{
      const drop=mix(y,7.5-Math.abs(y),fold);
      const width=x*(1-.25*fold);
      const curl=fold*Math.tanh(y)*1.1;
      const fy=y+centerY, ax=Math.abs(x);
      const corner=smooth((ax-9)/5)*smooth((Math.abs(y)-9)/6);
      const edge=smooth((ax-5)/8);
      const up=Math.max(0,fy-8);
      const high=smooth(up/6);
      const side=Math.min(ax,5)+2.3*Math.tanh(Math.max(0,ax-5)/3.5);
      const dx=Math.sign(x)*(side*(1-.22*high)-.50*corner-2.7*edge*smooth((-fy-1)/3)+.2*edge*Math.sin(y*1.09));
      const dy=y-up+6.7*Math.tanh(up/7.5)-Math.sign(y)*1.1*corner
        +.45*smooth((-y-10)/5)*Math.cos(x*1.15)+.25*edge*Math.sin(x*.7)+.4*edge*Math.sin(1.9*y);
      const h=dy+centerY;
      const z=profile(dx,h)+.48+.09*Math.cos(x*1.8);
      const top=10.6-.37*(h-8)-.086*dx*dx+.6*Math.sin(up*.99)+.32*Math.cos(x*1.5);
      const edgeDrape=mix(z,top,smooth((h-7)/3))+.27*edge*Math.sin(y*1.4)+.46*smooth((ax-4)/3)+.56*edge*smooth((h+1)/2)+.42*edge*Math.sin(y*2.12);
      const depth=mix(edgeDrape,8.1+.92*(-h-4)+.78*Math.sin(y*1.27),smooth((ax-4)/7)*smooth((-h-1)/3));
      const pz=mix(deform(x,y),depth-centerZ,smooth((amount-.68)/.32))+curl;
      a.setXYZ(i,mix(width,dx,amount),mix(drop,dy,amount),pz+thickness);
    };
    for(let i=0;i<pos.count;i++){
      const [x,y]=restShape[i];
      place(pos,i,x,y);layers.setXYZ(i,pos.getX(i),pos.getY(i),pos.getZ(i)+.45);
    }
    for(const geo of hems){
      const a=geo.attributes.position, orig=geo.userData.original;
      for(let i=0;i<a.count;i++)place(a,i,orig.getX(i),orig.getY(i),.48+orig.getZ(i)*.25);
      a.needsUpdate=true;
    }
    pos.needsUpdate=layers.needsUpdate=true;
    sheet.computeVertexNormals();back.computeVertexNormals();
    sheet.computeBoundingSphere();back.computeBoundingSphere();
  }
  const seam=mat(0xb4ceca,{roughness:1});
  for(const y of [-14,-13.4]){
    const pts=Array.from({length:13},(_,i)=>V(-13.5+i*27/12,y,.24*Math.cos((-13.5+i*27/12)*1.35)+.09));
    const geo=new T.TubeGeometry(new T.CatmullRomCurve3(pts),16,.11,5,false);
    geo.userData.original=geo.attributes.position.clone();
    hems.push(geo);add(cloth,geo,seam,'hem');
  }
  const goals=[V(),V()], hands=[Q(),Q()];
  const palmOffset=V(0,5,-2.2);
  const rest=[V(),V()], face=[V(),V()], waterAt=[V(),V()];
  const anchor=V(-17,97,-12), anchorQ=clothQ.clone();
  const worldP=(p)=>base.localToWorld(p.clone());
  const baseQ=Q(),headQ=Q(),rootQ=Q(),tmp=V();
  function wrist(out,center,orientation){
    return out.copy(center).sub(tmp.copy(palmOffset).applyQuaternion(orientation));
  }
  function idle(){
    stream.visible=false;
    for(const drop of drops)drop.visible=false;
    lever.rotation.z=0;
    cloth.position.copy(anchor);cloth.quaternion.copy(anchorQ);drape(0);
  }
  function stand(pose,x,z,cx=0,cy=0){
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
  }
  function prepare(pose,x,z,weight,cx=0,cy=0){
    const t=pose.t||0, b=facewashBeat(t,pose.stow);
    stand(pose,x,z,cx,cy);
    base.getWorldQuaternion(baseQ);
    head.getWorldQuaternion(headQ);
    // Actual fitted head frame is evaluated after the spine and planted-leg solve.
    const palmFace=[1,-1].map((s,i)=>{
      const lateral=s*(.151+.006*Math.sin(t*3.4));
      const p=head.localToWorld(V(lateral,.037+.008*Math.cos(t*3.4),.247));
      const q=headQ.clone().multiply(rot(Y,s*.43)).multiply(rot(Z,s*.25));
      face[i].copy(p);
      return q;
    });
    for(let i=0;i<2;i++)root.localToWorld(rest[i].set(i?26:-26,85-root.position.y,-7));
    const wq=baseQ.clone().multiply(waterQ);
    for(let i=0;i<2;i++)waterAt[i].copy(worldP(V(i?-3.3:3.3,91.5,-5.1)));
    const tapQ=baseQ.clone().multiply(rot(X,-Math.PI/2));
    const tapAt=worldP(V(-12,103,mix(3,-3,smooth((t-2)/2))));
    const parked=worldP(anchor), parkedQ=baseQ.clone().multiply(anchorQ);
    // Both palms follow the same folded cloth frame.
    const dryQ=headQ.clone();
    const patPhase=(t-16)*Math.PI*2/1.05;
    const sweep= Math.max(-1,Math.min(1,(t-18.8)/1.03));
    const patY=.103-.072*sweep+.013*Math.cos(patPhase);
    const cheek=head.localToWorld(V(0,patY,.291+.008*(1-Math.cos(patPhase))));
    const headScale=head.getWorldScale(V()).x;
    drape(b.towel,patY*headScale,.291*headScale);
    const clothPos=parked.clone().lerp(cheek,b.towel);
    const clothRot=parkedQ.clone().slerp(dryQ,b.towel);
    // Follow the same arc on pickup and return, clear of the basin lip.
    clothPos.addScaledVector(V(0,1,0),12*Math.sin(Math.PI*b.towel));
    clothPos.addScaledVector(V(0,0,1).applyQuaternion(baseQ),9.6*Math.sin(Math.PI*b.towel));
    cloth.position.copy(base.worldToLocal(clothPos.clone()));
    cloth.quaternion.copy(baseQ).invert().multiply(clothRot);
    lever.rotation.z=-.22*b.tap;
    const flow=b.tap, waterTime=t+(pose.stow??0);
    const top=95.3, bottom=mix(top,85.25,flow);
    stream.visible=flow>.015&&weight>.01;
    stream.position.set(0,(top+bottom)/2,-1.3);
    stream.scale.set(1,Math.max(.001,top-bottom),1);
    for(let j=0;j<drops.length;j++){
      const d=drops[j], phase=(waterTime*1.7+j*.6180339)%1;
      // Water fragments at the stream and at the cupped hands.
      if(j<10){
        d.visible=flow>.15&&weight>.01;
        const y=top-(top-bottom)*phase;
        d.position.set(.45*Math.sin(j*2.1+waterTime*9),y,-1.3+.45*Math.cos(j*2.1+waterTime*9));
        const edge=smooth(phase/.12)*smooth((1-phase)/.12);
        d.scale.set(.20*edge,.65*edge,.20*edge);
      }else{
        if(j>=18){
          // A drop leaves the lower cheek only when it can fall into the bowl.
          const wet=Math.max(pulse(t,4.8,8.2,.6),pulse(t,9.8,13.2,.6))*(1-smooth(b.out*4));
          const source=base.worldToLocal(head.localToWorld(V((j%2?1:-1)*.09,-.08,.23)));
          const age=((waterTime*3+j*.173)%1)*.32;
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
      const goal=wrist(goals[i],rest[i],restQ);
      hands[i].copy(restQ);
      // The fixture faces him. Its positive X is his left, the opposite of root X.
      const waterW=b.cup*(i?1:1-pulse(t,12.55,14.8,.52));
      const scoop=wq.clone().multiply(rot(Z,s*.16));
      const gw=wrist(V(),waterAt[i],scoop);
      goal.lerp(gw,waterW);goal.addScaledVector(V(s,0,0).applyQuaternion(baseQ),10*Math.sin(Math.PI*waterW));goal.y+=12*Math.sin(Math.PI*waterW)*(1-b.lift);hands[i].slerp(scoop,waterW);
      if(!i)goal.addScaledVector(Z.clone().applyQuaternion(baseQ),21*pulse(t,12.46,14.3,.55));
      const gf=wrist(V(),face[i],palmFace[i]);
      goal.lerp(gf,b.lift);
      // Pull out from the cheeks on the way up and down.
      const arc=Math.sin(Math.PI*b.lift)*smooth((1-b.lift)/.38);
      goal.addScaledVector(V(i?-1:1,0,0).applyQuaternion(baseQ),9*arc);
      goal.addScaledVector(V(0,0,1).applyQuaternion(baseQ),-20*arc*(1-b.lift)**3);
      hands[i].slerp(palmFace[i],b.lift);
      if(i){
        const g=wrist(V(),tapAt,tapQ);
        const on=pulse(t,.05,2.15,.65);
        goal.lerp(g,on);goal.y+=12*Math.sin(Math.PI*on);goal.addScaledVector(V(-1,0,0).applyQuaternion(baseQ),10*Math.sin(Math.PI*on));
        hands[i].slerp(tapQ,on);
        const off=smooth((t-12.05)/1.07)*smooth((14.64-t)/.72);
        goal.lerp(g,off);hands[i].slerp(tapQ,off);
      }
      {
        const normal=Z.clone().applyQuaternion(clothRot);
        const gx=s*mix(10.15,5.25,b.towel);
        const gz=mix(0,profile(gx,patY*headScale)+.48-.291*headScale,b.towel);
        const edge=smooth((b.towel-.18)/.44)*Math.max(pulse(t,15.7,17.58,.52),pulse(t,20.1,21.85,.48));
        const grip=clothPos.clone().addScaledVector(normal,gz+.85-(i?0:.31)*edge-.55*Math.sin(Math.PI*b.towel)+.65*b.towel*smooth((.09-patY)/.08))
          .add(V(gx+(i?-.34:1.12+1.02*smooth((b.towel-.68)/.29))*edge,0,0).applyQuaternion(clothRot));
        const grasp=clothRot.clone().multiply(rot(Y,s*.43*b.towel)).multiply(rot(Z,s*(.25*b.towel+(i?.18:.81)*edge)));
        const g=wrist(V(),grip,grasp);
        const k=(i?smooth((t-14.2)/1.5):smooth((t-13.9)/1.8))*smooth((23.3-t)/1.3);
        // Turn the fingers out around the folded edge as the palms close.
        goal.lerp(g,k);goal.y+=10*Math.sin(Math.PI*k);hands[i].slerp(grasp,k);
      }
      if(b.out>0){
        const before=goal.clone(),beforeQ=hands[i].clone();
        const release=smooth((b.out-.68)/.32);
        const close=i&&facewashBeat(t).tap>0?smooth(b.out/.43)*(1-release):0;
        const g=i?wrist(V(),tapAt,tapQ):wrist(V(),rest[i],restQ);
        goal.lerp(g,close);
        if(i)hands[i].slerp(tapQ,close);
        // Release only after the cloth has returned to the rail.
        goal.lerp(wrist(V(),rest[i],restQ),release);hands[i].slerp(restQ,release);
        const engage=smooth(b.out/.27);
        goal.lerp(before,1-engage);hands[i].slerp(beforeQ,1-engage);
      }
      // Fade in the IK with the scene, keeping the props in the room.
      goals[i].lerp(root.localToWorld(V(i?26:-26,85-root.position.y,-7)),1-weight);
    }
    const curl=.12*b.cup*(1-b.lift)+.035*b.lift+.07*b.towel+
      .38*pulse(t,15.1,22.55,.55)*(1-smooth(b.towel))*(1-smooth((b.out-.68)/.32));
    return {goals,hands,beat:b,grip:[curl,curl]};
  }
  function wrap(centres,drawn,b,t){
    const weight=(1-smooth((b.towel-.44)/.4))*pulse(t,15,22.75,.65)*(1-smooth((b.out-.68)/.28));
    if(!weight)return;
    // The grip is solved after the cloth is positioned. In each palm's
    // frame ease nearby fabric out of the palm while the edge is held.
    cloth.updateMatrix();
    const w=base.matrixWorld.clone().multiply(cloth.matrix);
    const inv=w.clone().invert(), q=Q().setFromRotationMatrix(w).invert();
    const contact=centres.map((p,i)=>({p:p.clone().applyMatrix4(inv),q:q.clone().multiply(drawn[i])}));
    const v=V(),d=V(),local=V();
    for(const a of [pos,layers,...hems.map(g=>g.attributes.position)]){
      for(let j=0;j<a.count;j++){
        v.fromBufferAttribute(a,j);
        for(const grip of contact){
          d.copy(v).sub(grip.p);
          if(d.lengthSq()>289)continue;
          local.copy(d).applyQuaternion(tmpQ.copy(grip.q).invert());
          const influence=smooth((7.5-Math.abs(local.x))/3)*smooth((9-Math.abs(local.y))/3)*smooth((17-d.length())/4);
          if(local.z>-.3)v.addScaledVector(tmp.set(0,0,1).applyQuaternion(grip.q),-weight*influence*(local.z+.3));
        }
        a.setXYZ(j,v.x,v.y,v.z);
      }
      a.needsUpdate=true;
    }
    sheet.computeVertexNormals();back.computeVertexNormals();
    draped=-1;
  }
  const tmpQ=Q();
  // place(x, y, layer) gives a towel point in the basin frame; the layer is 0 front, 1 back.
  function shape(place){
    cloth.position.set(0,0,0);cloth.quaternion.identity();
    const p=V();
    for(let i=0;i<pos.count;i++){
      const [x,y]=restShape[i];
      for(const [a,k] of [[pos,0],[layers,1]]){place(p.fromBufferAttribute(a,i),x,y,k);a.setXYZ(i,p.x,p.y,p.z);}
    }
    for(const geo of hems){
      const a=geo.attributes.position, orig=geo.userData.original;
      for(let i=0;i<a.count;i++){place(p.fromBufferAttribute(a,i),orig.getX(i),orig.getY(i),1.3);a.setXYZ(i,p.x,p.y,p.z);}
      a.needsUpdate=true;
    }
    pos.needsUpdate=layers.needsUpdate=true;
    sheet.computeVertexNormals();back.computeVertexNormals();
    sheet.computeBoundingSphere();back.computeBoundingSphere();
    draped=-1;
  }
  return {prepare,idle,wrap,stand,shape,anchor,lever,stream,drops,sheet,back,hems};
}

// One rail, towel and tap for both acts at the basin.
const basins=new WeakMap();
export function basinSet(T,root,head){
  let set=basins.get(root);
  if(!set){
    const base=new T.Group();
    // The rail and returned towel stay at the basin when he walks away.
    root.parent.add(base);base.visible=false;
    basins.set(root,set={base,face:createFacewash(T,root,head,base)});
  }
  return set;
}

// The wrist bends no further than a wrist does, with the hand's position kept.
export function wristLimit(T,arms){
  const dir=new T.Vector3(),bounded=new T.Vector3(),swing=new T.Quaternion(),world=new T.Quaternion(),parent=new T.Quaternion();
  return function constrain(side,tap=false,sideways=29.5){
    const s=arms.sides[side];
    s.palm.getWorldQuaternion(world);
    dir.copy(s.palm.getWorldPosition(bounded)).sub(s.fore.getWorldPosition(new T.Vector3()))
      .normalize().applyQuaternion(parent.copy(world).invert());
    const radial=Math.hypot(dir.x,dir.z);
    if(radial<1e-6&&dir.y>0)return;
    const x=radial?dir.x/radial:0,z=radial?dir.z/radial:1;
    const slope=1/Math.sqrt((x/Math.tan(sideways*Math.PI/180))**2+
      (z/Math.tan((z<0?69.5:74.5)*Math.PI/180))**2);
    const angle=Math.atan2(radial,dir.y),limit=Math.min(Math.atan(slope),tap?44*Math.PI/180:Infinity);
    if(angle<=limit)return;
    bounded.set(x*Math.sin(limit),Math.cos(limit),z*Math.sin(limit));
    swing.setFromUnitVectors(bounded,dir);
    s.palm.parent.getWorldQuaternion(parent).invert();
    s.palm.quaternion.copy(parent).multiply(world).multiply(swing);
    s.palm.updateMatrixWorld(true);
  }
}

export function facewashRig(T,root,arms,model){
  const head=model.getObjectByName('Head'),spine=model.getObjectByName('Abdomen');
  const {base,face}=basinSet(T,root,head);
  const axis=new T.Vector3(),q=new T.Quaternion();
  const world=new T.Quaternion(),parent=new T.Quaternion();
  const constrain=wristLimit(T,arms);
  const wrists=[null,null],roll=[[],[]],elbows=[null,null],last=[null,null],lastQ=[null,null],drawn=[null,null],centres=[null,null];let clock=null;
  const apply=(pose,x,z,cx,cy)=>{
    const time=(pose.t??0)+(pose.stow??0),dt=clock==null?Infinity:time-clock;
    if(dt<0||dt>.12){wrists.fill(null);roll[0]=[];roll[1]=[];elbows.fill(null);last.fill(null);lastQ.fill(null);drawn.fill(null);centres.fill(null);}
    const beat=facewashBeat(pose.t,pose.stow),bend=beat.bend*pose.weight;
    const transfer=beat.towel*Math.max(pulse(pose.t,15.7,17.58,.52),pulse(pose.t,20.1,21.85,.48));
    if(bend)arms.stoop?.(4.2*bend,null,0,true);
    if(spine)arms.turn(spine,q.setFromAxisAngle(axis.set(1,0,0).applyQuaternion(root.quaternion),-(.54+.225*transfer)*bend));
    const f=face.prepare(pose,x,z,pose.weight,cx,cy);
    for(const [i,side] of ['L','R'].entries()){
      // Bound the wrist path as the elbow folds around the tap and on cancellation.
      if(last[i]&&dt>=0&&dt<=.12){
        const d=last[i].distanceTo(f.goals[i]),step=175*dt;
        if(d>step)f.goals[i].lerp(last[i],1-step/d);
        f.hands[i].copy(lastQ[i].clone().rotateTowards(f.hands[i],8*dt));
      }
      (last[i]??=f.goals[i].clone()).copy(f.goals[i]);
      const working=pulse(pose.t,12.55,14.8,.52);
      const pickup=pulse(pose.t,14.45,23.3,.85)*(1-f.beat.towel);
      const returnPath=pulse(pose.t,12.15,14.75,.4);
      const pole=new T.Vector3(i?.82:-.82-1.2*pickup,-1,-.25+(i?1.05*working:-1.5*pickup))
        .lerp(new T.Vector3(i?.95:-1.4,-1,1.45),returnPath).applyQuaternion(root.quaternion);
      const nearFace=smooth((f.beat.towel-.38)/.42)*Math.max(pulse(pose.t,15.8,17.55,.42),pulse(pose.t,20.2,22,.42));
      pole.lerp(new T.Vector3(i?1.5:-1.5,-1,.05).applyQuaternion(root.quaternion),nearFace);
      pole.lerp(new T.Vector3(-1.35,-1,.75).applyQuaternion(root.quaternion),i?0:pulse(pose.t,22.6,23.95,.4));
      pole.lerp(new T.Vector3(.85,-1,.4).applyQuaternion(root.quaternion),i?pulse(pose.t,22.6,23.95,.4):0);
      const target=f.goals[i].clone(),offset=new T.Vector3(0,5,-2.2);
      const center=target.clone().add(offset.clone().applyQuaternion(f.hands[i]));
      for(let pass=0;pass<(pose.weight>=.999?3:1);pass++){
        // Project the backward direction into the elbow's plane of
        // rotation. Keep the elbow behind the palm as the wrist turns.
        const phase=Math.max(pulse(pose.t,14.3,17.5,.5),pulse(pose.t,20.10,23.85,.48));
        if(phase&&f.beat.towel<.48){
          const shoulder=arms.sides[side].arm.getWorldPosition(new T.Vector3());
          const along=target.clone().sub(shoulder).normalize();
          const back=new T.Vector3(0,0,1).applyQuaternion(root.quaternion);
          const normal=back.clone().addScaledVector(along,-along.dot(back));
          const bend=pole.clone().addScaledVector(along,-along.dot(pole)).normalize();
          const clearance=target.clone().sub(shoulder).dot(back)*.5-center.clone().sub(shoulder).dot(back);
          const required=Math.min(.92,Math.max(-.92,(.8-clearance)/26/Math.max(.08,normal.length())));
          normal.normalize();
          const k=bend.dot(normal);
          if(k<required&&normal.lengthSq()>.1){
            const across=along.clone().cross(normal).multiplyScalar(i?1:-1);
            const adjusted=across.multiplyScalar(Math.sqrt(1-required*required)).addScaledVector(normal,required);
            pole.lerp(adjusted,phase);
          }
        }
        // When the towel comes up, use the outward intersection of the
        // elbow circle with a plane just below shoulder height. This keeps
        // both arm lengths and the hand target, including on the way down.
        const lift=smooth((f.beat.towel-.15)/.32)*phase;
        if(lift){
          const {arm,fore,palm}=arms.sides[side],v=()=>new T.Vector3();
          const shoulder=arm.getWorldPosition(v()),joint=fore.getWorldPosition(v());
          const a=joint.distanceTo(shoulder),b=joint.distanceTo(palm.getWorldPosition(v()));
          const line=target.clone().sub(shoulder),d=line.length();
          const mid=(a*a-b*b+d*d)/(2*d),radius=Math.sqrt(Math.max(.01,a*a-mid*mid));
          line.normalize();
          const up=v().set(0,1,0).addScaledVector(line,-line.y);
          const h=Math.max(-.96,Math.min(.96,(-.7-mid*line.y)/(radius*up.length())));
          const out=v().crossVectors(up,line).normalize().multiplyScalar((i?-1:1)*Math.sqrt(1-h*h));
          pole.normalize().lerp(out.addScaledVector(up.normalize(),h),lift);
        }
        arms.reachTo(target,side,{hand:f.hands[i],bend:pole,bendWeight:1,weight:pose.weight});

        constrain(side,!!i&&(pose.t<2.2||working>0));
        if(pose.weight<.999)break;
        const palm=arms.sides[side].palm;
        const actual=palm.getWorldPosition(new T.Vector3()).add(offset.clone().applyQuaternion(palm.getWorldQuaternion(new T.Quaternion())));
        const error=center.clone().sub(actual);
        if(error.lengthSq()<.01)break;
        target.addScaledVector(error,.8);
      }
      (lastQ[i]??=new T.Quaternion()).copy(f.hands[i]);
      // The two possible wrist rotations meet at a half-turn as he lets
      // go of the rail. Follow the previous drawn hand through this point.
      const palm=arms.sides[side].palm;
      palm.getWorldQuaternion(world);
      if(drawn[i]&&dt>0&&dt<=.12&&drawn[i].angleTo(world)>10*dt){
        drawn[i].rotateTowards(world,10*dt);
        palm.parent.getWorldQuaternion(parent).invert();
        palm.quaternion.copy(parent).multiply(drawn[i]);
        palm.updateMatrixWorld(true);
        constrain(side,!!i&&(pose.t<2.2||working>0));
      }
      // Limit the drawn palm centre as well as the requested wrist path.
      const actual=palm.getWorldPosition(new T.Vector3()).add(offset.clone().applyQuaternion(palm.getWorldQuaternion(new T.Quaternion())));
      if(centres[i]&&dt>0&&dt<=.12){
        const delta=actual.clone().sub(centres[i]);
        if(delta.length()>250*dt){
          const goal=centres[i].clone().add(delta.setLength(250*dt))
            .sub(offset.clone().applyQuaternion(palm.getWorldQuaternion(new T.Quaternion())));
          arms.reachTo(goal,side,{hand:palm.getWorldQuaternion(new T.Quaternion()),bend:pole,bendWeight:1,weight:1});
          constrain(side,!!i&&(pose.t<2.2||working>0));
        }
      }
      // Move the elbow along the upper-arm sphere without stretching the
      // forearm. Hold the wrist target and reapply its orientation afterwards.
      const {arm,fore}=arms.sides[side];
      const pos=o=>o.getWorldPosition(new T.Vector3());
      const shoulder=pos(arm),elbow=pos(fore),want=elbow.clone();
      const handQ=palm.getWorldQuaternion(new T.Quaternion()),wrist=pos(palm);
      want.y=Math.min(want.y,shoulder.y-.6);
      if(elbows[i]&&dt>0&&dt<=.12){
        const step=want.clone().sub(elbows[i]);
        if(step.length()>155*dt)want.copy(elbows[i]).add(step.setLength(155*dt));
      }
      const prior=wrists[i];
      const slow=prior&&dt>0&&dt<=.12&&prior.distanceTo(wrist)>158*dt;
      if(slow)wrist.sub(prior).setLength(158*dt).add(prior);
      if(slow||want.distanceToSquared(elbow)>1e-8){
        const aim=(joint,tip,p)=>{
          const a=pos(joint);
          arms.turn(joint,new T.Quaternion().setFromUnitVectors(pos(tip).sub(a).normalize(),p.clone().sub(a).normalize()));
        };
        aim(arm,fore,want);
        aim(fore,palm,wrist);
        palm.quaternion.copy(palm.parent.getWorldQuaternion(parent).invert()).multiply(handQ);
        palm.updateMatrixWorld(true);
        constrain(side,!!i&&(pose.t<2.2||working>0));
      }
      // Preserve the solved joint positions as the sleeves follow the
      // arm's long axis. Limit only the twist about that axis.
      const wristQ=palm.getWorldQuaternion(new T.Quaternion());
      const savedFore=fore.getWorldQuaternion(new T.Quaternion());
      const orient=(b,q)=>{
        b.quaternion.copy(b.parent.getWorldQuaternion(parent).invert()).multiply(q);
        b.updateMatrixWorld(true);
      };
      for(const [k,joint,tip] of [[0,arm,fore],[1,fore,palm]]){
        if(k)orient(fore,savedFore);
        const dir=pos(tip).sub(pos(joint)).normalize();
        const goal=joint.getWorldQuaternion(new T.Quaternion()),prev=roll[i][k];
        if(prev&&dt>0&&dt<=.12){
          const carried=new T.Quaternion().setFromUnitVectors(prev.dir,dir).multiply(prev.q);
          carried.rotateTowards(goal,5*dt);
          orient(joint,carried);
          goal.copy(carried);
        }
        roll[i][k]={dir,q:goal};
      }
      orient(palm,wristQ);
      elbows[i]=pos(fore);wrists[i]=pos(palm);
      (centres[i]??=new T.Vector3()).copy(palm.getWorldPosition(new T.Vector3()))
        .add(offset.clone().applyQuaternion(palm.getWorldQuaternion(new T.Quaternion())));
      palm.getWorldQuaternion(drawn[i]??=new T.Quaternion());
      arms.grip(side,pose.weight*f.grip[i]);
    }
    face.wrap(centres,drawn,f.beat,pose.t);
    clock=time;
  };
  // 洗手 is the other act here (life_handwash.js), fetched with this one.
  let hands=null,pending=null,tried=0,fails=0;
  const fetchHands=()=>pending??=import('./life_handwash.js'+(fails?'?retry='+fails:'')).then(m=>hands=m.handwashRig(T,root,arms,model))
    .catch(e=>{pending=null;fails++;console.warn('handwash',e);});
  fetchHands();
  const act=(pose,x,z,cx,cy)=>{
    if(pose.id==='handwash'){clock=null;if(tried!==pose.anchor){tried=pose.anchor;fetchHands();}hands?.(pose,x,z,cx,cy);return;}
    hands?.idle();apply(pose,x,z,cx,cy);
  };
  act.idle=()=>{if(base.visible){hands?.idle();face.idle();}};
  return act;
}
