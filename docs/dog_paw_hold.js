// Standing still, a change of posture used to drag the paws over the floor. This lays one thing per paw on top of
// the finished pose: drawn paw = posed paw + offset. A paw that is down keeps its place (the offset grows), then
// steps to the posed place. Everything else fades the offset out. The pose underneath is never changed.

const STEP=.22, FIRST=.2, DONE=1.18, SETTLED=8, REHOLD=.85, LIFT=2.5, MOST=16;   // s, s, s, cm/s, cm, cm

export function makePawHold(THREE, root, legs, {width, length, lowest, sara=false}) {
  const v=()=>new THREE.Vector3(), turn=new THREE.Quaternion(), still=new THREE.Quaternion(), unit=v(), a=v(), b=v(), q=v(), point=v();
  const paws=legs.map((leg,i)=>({leg,i,off:v(),pin:v(),held:false,at:-1,live:v(),was:v(),speed:0,lift:LIFT,sole:null,
    saved:false,p:v(),r:new THREE.Euler(),s:v()}));
  const last={x:null,y:0,z:0,posture:null,key:null,sofa:false,still:false,age:0};
  let fine=null;
  const inverse=new THREE.Matrix4();
  let solePaths=null,soleEnds=[];

  // The sole: the lowest points of the sculpted leg as they are now bent, else the nominal pad.
  function pad(paw,out){
    const {leg}=paw;
    if(leg.skin&&!paw.sole){
      const rest=leg.skin.rest;let low=Infinity;
      for(let j=1;j<rest.length;j+=3)low=Math.min(low,rest[j]);
      const ids=[];for(let j=1;j<rest.length;j+=3)if(rest[j]<low+1.2)ids.push(j-1);
      const mesh=leg.hip.getObjectByName('sculpt-'+leg.hip.name)?.children[0];
      if(mesh)paw.sole={ids,mesh,center:v(),version:-1};
    }
    if(!paw.sole)return out.set(width*(leg.front?.045:-.023),-length,0).applyMatrix4(leg.hip.matrixWorld);
    const sole=paw.sole,{ids,mesh,center}=sole,position=mesh.geometry.attributes.position;
    if(sole.position!==position||sole.version!==position.version){
      const at=position.array;center.set(0,0,0);
      for(const j of ids){center.x+=at[j];center.y+=at[j+1];center.z+=at[j+2];}
      center.divideScalar(ids.length);sole.version=position.version;sole.position=position;
    }
    return out.copy(center).applyMatrix4(mesh.matrixWorld);
  }

  function soleMatrices(){
    for(const p of paws)if(!p.sole)pad(p,p.live);
    let changed=!solePaths;
    for(let i=0;i<4;i++)if((paws[i].sole?.mesh||paws[i].leg.hip)!==soleEnds[i])changed=true;
    if(changed){
      const ends=paws.map(p=>p.sole?.mesh||p.leg.hip);
      const seen=new Set(),path=[];
      for(let node of ends){
        const branch=[];
        while(node&&node!==root&&!seen.has(node)){branch.push(node);node=node.parent;}
        for(const n of branch.reverse()){seen.add(n);path.push(n);}
      }
      solePaths=path;soleEnds=ends;
    }
    root.updateWorldMatrix(true,false);
    for(const node of solePaths)node.updateWorldMatrix(false,false);
  }

  // Give back the leg as it was posed.
  const posed=paw=>{const hip=paw.leg.hip;hip.position.copy(paw.p);hip.rotation.copy(paw.r);hip.scale.copy(paw.s);};

  // Turn and lengthen the leg about its joint so the sole goes to `target`, as far as a leg goes.
  function reach(paw,target){
    const hip=paw.leg.hip;
    q.copy(paw.live);hip.worldToLocal(q);
    b.copy(target);hip.parent.worldToLocal(b).sub(hip.position);
    const sy=hip.scale.y,far=b.length(),x=q.x*hip.scale.x,z=q.z*hip.scale.z;
    const long=Math.sqrt(Math.max(0,far*far-x*x-z*z))/Math.max(1e-6,Math.abs(q.y));
    hip.scale.y=Math.min(Math.max(sy,Math.min(1.45,sy*1.35)),Math.max(Math.min(sy,Math.max(.65,sy*.7)),long));
    a.set(x,q.y*hip.scale.y,z).applyQuaternion(hip.quaternion).normalize();
    turn.setFromUnitVectors(a,unit.copy(b).normalize());
    const angle=2*Math.acos(Math.min(1,Math.abs(turn.w)));
    hip.quaternion.premultiply(angle>1.1?still.identity().slerp(turn,1.1/angle):turn);
    hip.updateWorldMatrix(false,true);
  }

  // Bow/seat transfers and the tight nest turn need shorter steps than the
  // ordinary posture hold. Pin each sole in world space, then move it above
  // the floor. The pose below this correction is restored next frame.
  function fineSteps(dt,mode){
    if(fine?.mode!==mode)fine=null;
    if(!fine){
      fine={mode,age:0,active:-1,feet:paws.map(p=>({pin:p.was.clone(),from:v(),to:v(),prev:p.was.clone(),t:-1}))};
    }
    fine.age+=dt;
    // Only the sole matrices are needed here. Updating the whole dog also
    // walks the coat, eyes and hidden fallback meshes.
    soleMatrices();
    for(const p of paws){
      pad(p,p.live);p.held=false;p.off.set(0,0,0);
    }
    if(mode==='seat'&&fine.active<0){
      let next=-1,far=2.4;
      for(const p of paws){
        const f=fine.feet[p.i],d=Math.hypot(p.live.x-f.pin.x,p.live.z-f.pin.z);
        if(d>far){far=d;next=p.i;}
      }
      if(next>=0){
        const f=fine.feet[next],p=paws[next];
        f.from.copy(f.pin);f.to.copy(p.live);
        // Lead the moving pose a little, but keep the landing on the floor.
        const lead=point.copy(p.live).sub(f.prev).multiplyScalar(.05/Math.max(dt,1e-4)).clampLength(0,2);
        f.to.x+=lead.x;f.to.z+=lead.z;f.to.y=f.pin.y;
        fine.active=next;fine.t=0;
      }
    }
    for(const p of paws){
      const f=fine.feet[p.i],hip=p.leg.hip;
      // In a tight turn each foot needs its own short step. Waiting for
      // the opposite foot can pull a planted leg across the centre line.
      if(mode==='nest'&&f.t<0&&Math.hypot(p.live.x-f.pin.x,p.live.z-f.pin.z)>2.2){
        f.from.copy(f.pin);f.to.copy(p.live);
        const lead=point.copy(p.live).sub(f.prev).multiplyScalar(.035/Math.max(dt,1e-4)).clampLength(0,1.5);
        f.to.x+=lead.x;f.to.z+=lead.z;f.to.y=f.pin.y;f.t=0;
      }
      f.prev.copy(p.live);
      point.copy(f.pin);
      if(mode==='nest'&&f.t>=0){
        const t=Math.min(1,(f.t+dt)/.12),u=t*t*(3-2*t);
        point.copy(f.from).lerp(f.to,u);point.y+=2.8*Math.sin(Math.PI*t);
        f.t+=dt;
        if(t>=1){f.pin.copy(f.to);f.t=-1;}
      }else if(mode==='seat'&&fine.active===p.i){
        const t=Math.min(1,(fine.t+dt)/.16),u=t*t*(3-2*t);
        point.copy(f.from).lerp(f.to,u);point.y+=2.8*Math.sin(Math.PI*t);
        fine.t+=dt;
        if(t>=1){f.pin.copy(f.to);fine.active=-1;}
      }
      const shift=p.live.distanceToSquared(point);
      if(shift>.0001){
        p.p.copy(hip.position);p.r.copy(hip.rotation);p.s.copy(hip.scale);p.saved=true;
        if(shift<6.25){
          // A short correction in the joint's parent frame needs no joint
          // solve. The renderer updates the matrices before drawing.
          inverse.copy(hip.parent.matrixWorld).invert();
          a.copy(p.live).applyMatrix4(inverse);
          b.copy(point).applyMatrix4(inverse);
          hip.position.add(b.sub(a));p.was.copy(point);
          continue;
        }
        reach(p,point);
        pad(p,a);
        // Correct the small remainder of the joint solve in its parent space.
        b.copy(point);hip.parent.worldToLocal(b);hip.parent.worldToLocal(a);
        hip.position.add(b.sub(a));hip.updateWorldMatrix(false,true);
      }
      pad(p,p.was);
    }
  }

  return {
    // Before posing: give back the legs as they were posed last frame.
    restore(){
      for(const paw of paws)if(paw.saved){posed(paw);paw.saved=false;}
    },
    apply(rawDt,dt,pose,state,turnRate){
      const {x,y,z}=root.position;
      const moved=last.x===null?0:Math.hypot(x-last.x,z-last.z),rose=last.x===null?0:Math.abs(y-last.y);
      const cut=last.x===null||moved>40||rose>40||rawDt>.2;
      last.x=x;last.y=y;last.z=z;
      const still=dt>0&&!cut&&moved<3*dt&&rose<3*dt&&!(pose.speed>=3)&&Math.abs(turnRate)<.2&&
        (!pose.activity||pose.activity==='nest')&&!pose.jump&&!pose.airborne&&!pose.steps&&!pose.feet&&!pose.calledDrop&&
        !pose.tug&&pose.wake==null&&!pose.standImmediate&&!(y>1&&!pose.sofa&&!pose.surface);
      const posture=state==='rest'?'down':state==='idle'?'stand':state;
      const bowSeat=(posture==='sit'&&last.posture==='stretch')||(posture==='stretch'&&last.posture==='sit');
      const nestTurn=sara&&pose.activity==='nest'&&pose.actionTime<6.4;
      const listed=posture==='down'||posture==='sit'||posture==='stand';
      const key=listed?`${posture}/${pose.sofa||''}/${pose.activity||''}`:null;
      // Only once the dog is free of the nest clip. Sitting down from standing stays as posed: holding made it worse.
      // So does the sofa, where the pose keeps its own paws and they hardly move.
      const changed=still&&last.still&&key!==null&&last.key!==null&&key!==last.key&&!pose.activity&&!pose.sofa&&!last.sofa&&
        !(posture==='sit'&&last.posture==='stand');
      // Lying down, the forepaws slide out in front as they are posed.
      const lies=changed&&posture==='down'&&last.posture!=='down';
      if(changed){last.age=0;}else if(dt>0)last.age+=dt;
      last.still=still;last.key=key;last.posture=posture;last.sofa=!!pose.sofa;

      if(cut||pose.jump||pose.airborne||pose.sofa||pose.speed>=3)fine=null;
      if((bowSeat&&still)||nestTurn||fine?.mode==='seat'&&fine.age<2.2&&still){
        fineSteps(dt,nestTurn?'nest':'seat');
        return;
      }
      fine=null;

      soleMatrices();
      for(const paw of paws){
        b.copy(paw.live);pad(paw,paw.live);
        paw.speed=dt>0?b.distanceTo(paw.live)/dt:0;
        if(cut){paw.off.set(0,0,0);paw.held=false;}
        if(!still||key===null){paw.held=false;}
        if(changed){
          paw.at=-1;paw.lift=LIFT;paw.held=!(lies&&paw.leg.front)&&paw.was.y-y<5;
          if(paw.held)paw.pin.copy(paw.was);
        }
      }
      // One paw at a time: one whose place has come to rest, the one furthest from it first.
      // When the time left only just takes the paws still waiting, the next goes anyway.
      if(last.age>=FIRST&&!paws.some(paw=>paw.held&&paw.at>=0&&last.age-paw.at<STEP)){
        const waiting=paws.filter(paw=>paw.held&&paw.at<0),late=last.age>=DONE-STEP*waiting.length;
        let next=null,far=.8;
        for(const paw of waiting){const d=paw.pin.distanceTo(paw.live);if(d>far&&(late||paw.speed<SETTLED)){far=d;next=paw;}}
        if(next){next.at=last.age;next.lift=LIFT*Math.min(1,.4+far/5);}
      }
      for(const paw of paws){
        const {off,leg:{hip}}=paw,floor=root.matrixWorld.elements[13];
        if(paw.held){
          // Down means down: a held paw does not ride up with the pose.
          const up=Math.max(0,lowest(hip)-floor);
          const y=off.y;
          off.copy(paw.pin).sub(paw.live).setY(Math.max(-up,y-30*dt));   // caught mid-step, it comes down, not drops
          if(paw.at>=0){
            const t=Math.min(1,(last.age-paw.at)/STEP),f=t*t*(3-2*t);
            off.multiplyScalar(1-f);// A short shuffle is lifted less than a long step.
            off.y+=Math.max(0,paw.lift*Math.sin(Math.PI*t)-up*f);
            if(t>=1){off.set(0,0,0);if(last.age<REHOLD){paw.pin.copy(paw.live);paw.at=-1;}else paw.held=false;}
          }else if(last.age>DONE-STEP){
            // Time is up: what is still out of place goes now; a hair's breadth just fades.
            if(off.length()>.8)paw.at=last.age;else paw.held=false;
          }
          off.clampLength(0,MOST);
        }else if(dt>0){
          const l=off.length();
          if(l>0)off.multiplyScalar(Math.max(0,l-Math.min(150*dt,Math.max(12*l*dt,10*dt)))/l);
        }
        if(off.lengthSq()<.0025){if(!paw.held)off.set(0,0,0);paw.was.copy(paw.live);continue;}
        paw.p.copy(hip.position);paw.r.copy(hip.rotation);paw.s.copy(hip.scale);paw.saved=true;
        const low=Math.min(lowest(hip),floor);
        reach(paw,point.copy(paw.live).add(off));
        const under=low-lowest(hip);
        if(under>0){hip.position.y+=under/Math.max(.5,hip.parent.matrixWorld.elements[5]);hip.updateWorldMatrix(false,true);}
        // What a leg cannot hold it lifts and brings in.
        if(paw.held&&paw.at<0){pad(paw,paw.was);if(Math.hypot(paw.was.x-point.x,paw.was.z-point.z)>.6)paw.at=last.age;}
        pad(paw,paw.was);
      }
    },
  };
}
