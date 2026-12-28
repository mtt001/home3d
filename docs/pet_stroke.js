// Petting as a few strokes over her own shape. The path is baked once per petting against the sculpted
// head and neck (head-local, so it rides along when she nods or leans) and only interpolated afterwards.
export const PET_TIME=6.4;
const clamp01=t=>Math.max(0,Math.min(1,t)),ramp=t=>{t=clamp01(t);return t*t*(3-2*t);};
export const petHandWeight=age=>ramp((age-.45)/.7)*ramp((5.8-age)/.9);
// [time, forward, up, his side]: directions from the middle of her skull. Each stroke ends in a short rest.
const KEYS=[
  // Sweep from the brow to the neck in .75 s, pause, then lift for the return.
  [1.15,.45,1,.12],[1.5,0,1,.12],[1.9,-.7,.75,.12],[2.15,-.85,.55,.12],
  [2.8,.45,1,.18],[3.05,.3,1,.18],[3.8,-.8,.65,.15],[4.2,-.85,.55,.15],
  [4.7,-.8,.65,.12],[5.35,-.8,.65,.12],
];
// Palm height kept over the skin (cm): a little fur under the hand.
const LEAVE=4.75,LEAVE_UP=10,CLEAR=.3,CLEAR_FROM=10,CLEAR_MAX=4;
const SKULL=[1.5,3,0],STEP=.1,FIRST=KEYS[0][0],LAST=KEYS.at(-1)[0],COUNT=Math.ceil((LAST-FIRST)/STEP)+1;

// He looks at her first (eyes, head, shoulders); only then do the feet come round.
export const PET_LOOK=.35;
// Stopped half way (another command, a tap): the hand comes off her and he straightens over half a
// second, from wherever he had got to. `keep` remembers a petting frame, `release` plays it out.
export function createPetRelease(){
  const held={bend:0,weight:0,hand:0,age:0},out={releasing:true,phase:'pet',age:0,bend:0,weight:0,hand:0,target:null,normal:null};
  return {
    // The phase stays the one he was in: taking the ball is another pose than stroking, and his head jumped.
    keep(g,age){held.bend=g.bend;held.weight=g.weight;held.hand=g.hand??0;held.age=g.age??age;out.phase=g.phase??'pet';out.photo=!!g.photo;out.knelt=g.knelt;out.face=g.face??null;out.target=g.target;out.normal=g.normal??null;
      // A photo's knees go only as deep as the hands on the dogs need, so the rise starts from those
      // same reaches and lean: without them the hips jumped up 13 cm on the first frame after a stop.
      held.lean=g.lean??0;held.reaches=g.photo?(g.reaches??[]).map(r=>({...r,target:r.target.clone()})):null;},
    release(dt){
      if(held.bend<=0)return null;
      held.bend=Math.max(0,held.bend-dt*2);
      const k=ramp(held.bend);
      out.age=held.age;out.bend=k;out.weight=Math.min(held.weight,k);out.hand=Math.min(held.hand,k*k);
      if(held.reaches){out.lean=held.lean*k;out.reaches=held.reaches.map(r=>({...r,weight:r.weight*k}));}
      else{delete out.lean;delete out.reaches;}
      return held.bend>0?out:null;
    },
  };
}

export function createPetStroke(T){
  const points=new Float32Array(COUNT*3),dirs=new Float32Array(COUNT*3);
  const from=new T.Vector3(),dir=new T.Vector3(),centre=new T.Vector3(),side=new T.Vector3(),q=new T.Quaternion();
  const surface=new T.Vector3(),inverse=new T.Quaternion(),matrix=new T.Matrix3();
  const ray=new T.Raycaster(),hits=[],meshes=[];
  const previous=new T.Vector3();
  let head=null,lift=0,home=null,lastAge=null,escape=0,quiet=0;
  function bake(rig,shoulder){
    head=rig.getObjectByName('head');meshes.length=0;lift=escape=0;quiet=.25;lastAge=null;home=shoulder?.clone()??null;
    rig.traverse(o=>{if(o.isMesh&&o.layers.mask&&!o.isInstancedMesh&&!/fins|whisk|harness|leg|tail/.test(o.name))meshes.push(o);});
    rig.updateMatrixWorld(true);
    head.getWorldQuaternion(q);inverse.copy(q).invert();
    const s=shoulder&&head.worldToLocal(side.copy(shoulder)).z<0?-1:1;
    centre.fromArray(SKULL);head.localToWorld(centre);
    let k=0;
    for(let i=0;i<COUNT;i++){
      const t=Math.min(LAST,FIRST+i*STEP);
      while(k<KEYS.length-2&&t>KEYS[k+1][0])k++;
      const a=KEYS[k],b=KEYS[k+1],u=ramp((t-a[0])/(b[0]-a[0]));
      dir.set(a[1]+(b[1]-a[1])*u,a[2]+(b[2]-a[2])*u,s*(a[3]+(b[3]-a[3])*u)).normalize();
      dir.toArray(dirs,i*3);
      dir.applyQuaternion(q);
      ray.set(from.copy(centre).addScaledVector(dir,30),side.copy(dir).negate());
      hits.length=0;ray.intersectObjects(meshes,false,hits);
      // Palm on the coat: just outside the skin, and never far off the skull.
      const r=hits.length?Math.min(12,30-hits[0].distance):6;
      from.copy(centre).addScaledVector(dir,r+.2);
      head.worldToLocal(from).toArray(points,i*3);
      // The palm lies the way the coat does. Only on the near surface, so a folded ear
      // cannot flip it over.
      const hit=hits[0];
      if(hit?.face){
        surface.copy(hit.face.normal).applyNormalMatrix(matrix.getNormalMatrix(hit.object.matrixWorld));
        if(surface.dot(dir)>.25){
          side.copy(dir).lerp(surface,.8).normalize().applyQuaternion(inverse).toArray(dirs,i*3);
        }
      }
    }
    // One facet is not her shape: even the palm's tilt out along the way.
    for(let pass=0;pass<3;pass++)for(let i=3;i<dirs.length-3;i++)dirs[i]=.25*dirs[i-3]+.5*dirs[i]+.25*dirs[i+3];
  }
  // World point and outward normal of the hand at `age` seconds. `lively` adds a kneading scratch behind the ear.
  function at(age,target,normal,lively=1){
    const x=clamp01((age-FIRST)/(LAST-FIRST))*(LAST-FIRST)/STEP,i=Math.min(COUNT-2,Math.floor(x)),u=Math.min(1,x-i);
    normal.fromArray(dirs,i*3).lerp(dir.fromArray(dirs,i*3+3),u).normalize();
    target.fromArray(points,i*3).lerp(from.fromArray(points,i*3+3),u);
    head.localToWorld(target);normal.applyQuaternion(head.getWorldQuaternion(q));
    const knead=ramp((age-.2)/.65)*ramp((3.9-age)/.25)*lively*.5*Math.sin(age*14);
    target.addScaledVector(side.set(0,1,0).cross(normal).normalize(),knead);
    // She is reached from the side and from below, and left the same way; never down over her eyes.
    // If her head moves faster than the wrist can follow, lift off. Wait
    // for it to settle before returning to the coat.
    if(lastAge!==null&&age>lastAge){
      const dt=Math.min(.1,age-lastAge),speed=target.distanceTo(previous)/dt;
      quiet=speed>125?0:quiet+dt;
      const want=quiet<.25?6:0,rate=want>escape?30:16;
      escape+=Math.max(-rate*dt,Math.min(rate*dt,want-escape));
    }else if(lastAge!==null&&age<lastAge){escape=0;quiet=.25;}
    previous.copy(target);lastAge=age;
    target.addScaledVector(normal,escape);
    // Lift just off the coat on the return, rather than brushing against its lie.
    const reset=ramp((age-2.18)/.22)*(1-ramp((age-2.58)/.22));
    target.addScaledVector(normal,2.5*reset);
    const away=1-ramp((age-.6)/(FIRST-.6));
    if(away>0){target.addScaledVector(normal,7*away);target.y-=5*away;}
    // Leaving, the palm first comes straight up off the coat, then back toward his own shoulder, so
    // the way down to his side does not run through her neck.
    target.addScaledVector(normal,LEAVE_UP*ramp((age-LEAVE)/.5));
    if(home)target.lerp(home,.5*ramp((age-LEAVE-.25)/.6));
    // The baked path cannot know how she holds her neck now: never leave the palm under the coat.
    // Out at once, back in gently, so the hand does not jitter over an ear.
    ray.set(from.copy(target).addScaledVector(normal,CLEAR_FROM),dir.copy(normal).negate());
    hits.length=0;ray.intersectObjects(meshes,false,hits);
    const need=hits.length?Math.max(0,Math.min(CLEAR_MAX,CLEAR-(hits[0].distance-CLEAR_FROM))):0;
    lift=need>lift?need:lift+(need-lift)*.12;
    return target.addScaledVector(normal,lift);
  }
  return {bake,at};
}
