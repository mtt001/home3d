// Standing still, a change of posture used to drag the paws over the floor. This lays one thing per paw on top of
// the finished pose: drawn paw = posed paw + offset. A paw that is down keeps its place (the offset grows), then
// steps to the posed place. Everything else fades the offset out. The pose underneath is never changed.

const STEP=.22, FIRST=.2, DONE=1.18, SETTLED=8, REHOLD=.85, LIFT=2.5, MOST=16;   // s, s, s, cm/s, cm, cm

export function makePawHold(THREE, root, legs, {width, length, lowest}) {
  const v=()=>new THREE.Vector3(), turn=new THREE.Quaternion(), still=new THREE.Quaternion(), unit=v(), a=v(), b=v(), q=v(), point=v();
  const paws=legs.map((leg,i)=>({leg,i,off:v(),pin:v(),held:false,at:-1,live:v(),was:v(),speed:0,lift:LIFT,sole:null,
    saved:false,p:v(),r:new THREE.Euler(),s:v()}));
  const last={x:null,y:0,z:0,posture:null,key:null,sofa:false,still:false,age:0};

  // The sole: the lowest points of the sculpted leg as they are now bent, else the nominal pad.
  function pad(paw,out){
    const {leg}=paw;
    if(leg.skin&&!paw.sole){
      const rest=leg.skin.rest;let low=Infinity;
      for(let j=1;j<rest.length;j+=3)low=Math.min(low,rest[j]);
      const ids=[];for(let j=1;j<rest.length;j+=3)if(rest[j]<low+1.2)ids.push(j-1);
      const mesh=leg.hip.getObjectByName('sculpt-'+leg.hip.name)?.children[0];
      if(mesh)paw.sole={ids,mesh};
    }
    if(!paw.sole)return out.set(width*(leg.front?.045:-.023),-length,0).applyMatrix4(leg.hip.matrixWorld);
    const {ids,mesh}=paw.sole,at=mesh.geometry.attributes.position.array;
    out.set(0,0,0);
    for(const j of ids){out.x+=at[j];out.y+=at[j+1];out.z+=at[j+2];}
    return out.divideScalar(ids.length).applyMatrix4(mesh.matrixWorld);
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

      root.updateWorldMatrix(true,true);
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
