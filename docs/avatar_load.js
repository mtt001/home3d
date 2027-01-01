// One-time mesh and clip preparation. Requested alongside the hands,
// outside the first frame's static module graph.
import { attachAvatarOutfit } from './avatar_outfit.js';

export async function dressAvatar(THREE,root,gltf,bones,home,face,sculpt,body,mount){
  const model=gltf.scene;
  // Evaluate the idle animation before measuring skinned vertices.
  const poseMixer = new THREE.AnimationMixer(model);
  const idleClip = gltf.animations?.find((clip) => /idle|stand|breath|rest/i.test(clip.name));
  if (idleClip) {
    poseMixer.clipAction(idleClip).play();
    poseMixer.update(3.3);
    model.updateMatrixWorld(true);
  }
  const bounds = new THREE.Box3().setFromObject(model, true);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  bounds.getSize(size);
  bounds.getCenter(center);
  if (!(size.y > 0)) throw new Error('Avatar model has no measurable height');

  // Put the feet on the origin and scale adult height to 170 cm.
  const normalized = new THREE.Group();
  const avatarScale = 170 / size.y;
  normalized.position.set(-center.x * avatarScale, -bounds.min.y * avatarScale, -center.z * avatarScale);
  normalized.scale.setScalar(avatarScale);
  // glTF character assets face +Z; align the rig's zero yaw to -Z.
  normalized.rotation.y = Math.PI;
  normalized.add(model);

  model.traverse((node) => {
    if (node.isBone) bones[node.name.toLowerCase()] = node;
  });

  let portrait = attachAvatarOutfit({ THREE, normalized, bones, home, cmPerUnit: avatarScale });
  const portraitAsset=await face;
  if(portraitAsset){
    const [mod,geometry]=portraitAsset;
    portrait=mod.mountPortrait(THREE,normalized,geometry,portrait);
  }
  // The former hands stay in view until the sculpted pair is ready.
  // They are far smaller than the portrait and normally here already; a slow line does not hold him up.
  let sculptedHands,fitClothing;
  const handsReady=sculpt?.then(asset=>{if(asset){sculptedHands=asset[0].mountHands(THREE,normalized,asset[1]);mount(sculptedHands)}})
    .catch(error=>console.warn('Sculpted hands unavailable',error));
  let ready;
  if(handsReady){
    let timer;
    ready=await Promise.race([Promise.all([handsReady,body]),
      new Promise(done=>{timer=setTimeout(done,2500)})]);
    clearTimeout(timer);
  }
  // Do not expose an unfinished material to a toon toggle while
  // the portrait, hands or wardrobe are still on the network.
  root.add(normalized);
  if(ready?.[1]&&sculptedHands&&portraitAsset){
    const [mod,bytes]=ready[1];
    try{
      fitClothing=await mod.fitReal(THREE,root,portraitAsset?.[1].userData.levels.far,bytes);
    }catch(error){console.warn('Using standard figure',error)}
  }
  return {normalized,avatarScale,portrait,fitClothing};
}

export function makeActions(THREE,gltf,actions){
  const model=gltf.scene;
  if (gltf.animations?.length) {
    const mixer = new THREE.AnimationMixer(model);
    const named = gltf.animations.map((clip) => [clip.name.toLowerCase(), mixer.clipAction(clip)]);
    actions.idle = named.find(([name]) => /idle|stand|breath|rest/.test(name))?.[1];
    actions.walk = named.find(([name]) => /walk|locomotion/.test(name))?.[1];
    actions.run = named.find(([name]) => /run/.test(name))?.[1];
    actions.sit = named.find(([name]) => /mansitting|sit|seat/.test(name))?.[1];
    actions.crouch = named.find(([name]) => /crouch|squat/.test(name))?.[1];
    if (actions.sit) { actions.sit.setLoop(THREE.LoopOnce, 1); actions.sit.clampWhenFinished = true; }
    return mixer;
  }
}

// The standing solver shifts the pelvis sideways and sets the knee pole.
// Both disappear when the sit clip takes over. Bridge from the last drawn
// pose, including a reversal, rather than from the idle clip's rest pose.
// Keep the ankle targets in world space and solve the two rigid links again.
export function seatBridge(T,bones,solve,root){
  const body=bones.body,V=()=>new T.Vector3(),Q=()=>new T.Quaternion();
  if(!body||!bones.lowerlegl||!bones.lowerlegr)return;
  const joints=[body],legs=['l','r'].map(side=>{
    const hip=bones['upperleg'+side],knee=bones['lowerleg'+side],foot=bones['foot'+side];
    joints.push(hip,knee,foot);
    // The foot is an independent IK control, not a child of the shin.
    // Capture its bind direction in shin space before the first animation.
    const shinAxis=knee.worldToLocal(foot.getWorldPosition(V())).normalize();
    return {hip,knee,foot,shinAxis,h:V(),k:V(),f:V(),end:V(),pole:V(),goal:V(),at:V(),bend:V(),correction:V(),turn:Q()};
  });
  const rest=joints.map(b=>({b,p:V(),q:Q()}));
  const from=V(),to=V(),start=Q(),finish=Q(),rotation=Q(),centre=V(),axis=V(),dir=V(),q=Q(),delta=Q();
  const out={elbow:{},wrist:{}};
  let active=false,changed=false,tail=0,holding=false;
  const origin=V(),shift=V(),offset=Q(),neutral=Q();
  function remember(now,enter,moving,stepping){
    // Footing can be released before the last frame of the rise. Only
    // the correction already on screen belongs to us after that frame.
    const track=now&&moving&&!stepping;
    if(enter||!now)tail=0;
    else if(holding&&!track&&changed)tail=.35;
    holding=track&&(enter||holding);
    active=holding||tail>0;
    if(active){
      if(root)origin.copy(root.position);
      body.getWorldPosition(from);body.getWorldQuaternion(start);
      for(const l of legs){
        l.hip.getWorldPosition(l.h);l.knee.getWorldPosition(l.k);l.foot.getWorldPosition(l.f);
      }
    }
    if(changed)for(const {b,p,q} of rest){b.position.copy(p);b.quaternion.copy(q);}
    changed=false;
  }
  function aim(b,localAxis,point){
    b.getWorldQuaternion(q);
    axis.copy(localAxis).normalize().applyQuaternion(q);
    dir.subVectors(point,centre.setFromMatrixPosition(b.matrixWorld)).normalize();
    delta.setFromUnitVectors(axis,dir);
    b.quaternion.copy(b.parent.getWorldQuaternion(rotation)).invert().multiply(delta).multiply(q);
    b.updateWorldMatrix(false,false);
  }
  function apply(dt){
    if(!active||!(dt>0))return;
    const max=89*dt;
    body.getWorldPosition(to);body.getWorldQuaternion(finish);
    if((root&&origin.distanceTo(root.position)>25)||from.distanceTo(to)>150){
      tail=0;holding=false;return; // repositioned, not a continuation of the rise
    }
    const unit=body.matrixWorld.getMaxScaleOnAxis();
    let distance=0;
    for(const l of legs){
      l.knee.getWorldPosition(l.pole);l.foot.getWorldPosition(l.end);
      distance=Math.max(distance,l.h.distanceTo(l.hip.getWorldPosition(axis)),l.k.distanceTo(l.pole),l.f.distanceTo(l.end));
    }
    if(tail>0){
      tail=Math.max(0,tail-dt);
      if(!tail)return;
      const k=tail/.35,w=k*k*(3-2*k);
      centre.copy(to).addScaledVector(shift,w);
      rotation.slerpQuaternions(neutral,offset,w).multiply(finish);
      for(const l of legs){
        l.at.copy(l.hip.position).multiplyScalar(unit).applyQuaternion(rotation).add(centre);
        l.goal.copy(l.end);
        dir.copy(l.pole).addScaledVector(l.correction,w).sub(l.at);
        solve(l.at,l.h.distanceTo(l.k),l.k.distanceTo(l.f),l.goal,dir,out,1);
        l.bend.copy(out.elbow);
      }
    }else{
      if(distance<=max)return;
      // Near full extension even a small pelvis drop can turn a knee too
      // fast. Check the solved joints, not just the interpolated endpoints.
      let t=max/distance;
      for(let n=0;n<10;n++){
        rotation.slerpQuaternions(start,finish,t);
        centre.lerpVectors(from,to,t);
        let step=0;
        for(const l of legs){
          l.at.copy(l.hip.position).multiplyScalar(unit).applyQuaternion(rotation).add(centre);
          l.goal.lerpVectors(l.f,l.end,t);
          dir.lerpVectors(l.k,l.pole,t).sub(l.at);
          solve(l.at,l.h.distanceTo(l.k),l.k.distanceTo(l.f),l.goal,dir,out,1);
          l.bend.copy(out.elbow);
          step=Math.max(step,l.at.distanceTo(l.h),l.bend.distanceTo(l.k));
        }
        if(step<=max)break;
        t*=.985*max/step;
      }
      shift.subVectors(centre,to);
      offset.copy(rotation).multiply(finish.invert());
      for(const l of legs)l.correction.subVectors(l.bend,l.pole);
    }
    for(const {b,p,q} of rest){p.copy(b.position);q.copy(b.quaternion);}
    changed=true;
    for(const l of legs)l.foot.getWorldQuaternion(l.turn);
    body.position.copy(body.parent.worldToLocal(centre));
    body.quaternion.copy(body.parent.getWorldQuaternion(q)).invert().multiply(rotation);
    body.updateMatrixWorld(true);
    for(const l of legs){
      aim(l.hip,l.knee.position,l.bend);aim(l.knee,l.shinAxis,l.goal);
      l.foot.position.copy(l.foot.parent.worldToLocal(l.goal));
      l.foot.quaternion.copy(l.foot.parent.getWorldQuaternion(q)).invert().multiply(l.turn);
      l.foot.updateMatrixWorld(true);
    }
  }
  return {remember,apply};
}

// A swivel about the shoulder-to-grip line leaves the wrist position
// unchanged. Undo its rotation at the palm, keeping every fingertip on
// the prop. Restore the authored pose before the next animation sample.
export function armRoom(T,bones,root){
  const trunk=bones.torso;
  if(!trunk)return;
  const V=()=>new T.Vector3(),Q=()=>new T.Quaternion();
  const limbs=['l','r'].map((side,i)=>({
    arm:bones['upperarm'+side],fore:bones['lowerarm'+side],palm:bones['palm'+side],
    sign:i?-1:1,upper:Q(),lower:Q(),hand:Q(),last:V(),lastWorld:V(),lastGrip:Q(),lastFore:Q(),live:false,changed:false
  }));
  if(limbs.some(l=>!l.arm||!l.fore||!l.palm))return;
  const inv=new T.Matrix4(),shoulder=V(),elbow=V(),wrist=V(),axis=V(),along=V(),across=V(),centre=V();
  const trial=V(),world=V(),grip=Q(),turn=Q(),parent=Q(),q=Q(),finger=V(),side=V(),back=V();
  // Small contact folds on the shirt cage, in bind space. Restore the
  // original coordinates even when the next action changes his outfit.
  // Palm orientations in the glass frame at the counter, halfway up
  // and at the lips. The fingers keep their original local grip.
  const glassGrip=new T.Quaternion(.532558,-.690978,.279306,-.401148).normalize();
  const midGrip=Q().set(.705381,-.49755,.279835,-.420207).normalize();
  const worldGrip=Q(),lowGrip=Q().set(.773626,-.348336,.407021,-.338377).normalize();
  let glass;
  const rear=V();
  // The coarse swivel probes use the same angles for both hands.
  const arcs=new Float64Array(25),cosines=new Float64Array(25),sines=new Float64Array(25);
  for(let k=0;k<=24;k++){
    arcs[k]=k*Math.PI/24;cosines[k]=Math.cos(arcs[k]);sines[k]=Math.sin(arcs[k]);
  }
  const pole=V(),desired=V(),from=V(),to=V();
  const clamp=x=>Math.max(0,Math.min(1,x));
  const top=root.getObjectByName('outfit-baked');
  const first=top?.userData.parts.find(p=>p.name==='outfit-smooth-shirt-torso')?.vertexStart;
  const p=top?.geometry.attributes.position;
  const folds=[];
  if(p&&first!=null)for(let j=0;j<25;j++)for(let r=1;r<14;r++){
    const i=first+j*21+r,x=p.getX(i),z=p.getZ(i);
    if(Math.abs(x)>.15||z>.10)folds.push({i,x,z,r});
  }
  // The shirt and the two sleeves have distinct vertex indices at the
  // same seam. Match once in bind space and move both sides of each weld.
  const seam=[];
  if(p)for(const side of ['l','r']){
    const start=top.userData.parts.find(part=>part.name==='outfit-continuous-sleeve-'+side)?.vertexStart;
    if(start==null)continue;
    for(let j=start;j<start+18;j++){
      for(const f of folds){
        if(Math.abs(p.getX(j)-p.getX(f.i))+Math.abs(p.getY(j)-p.getY(f.i))+Math.abs(p.getZ(j)-p.getZ(f.i))<1e-5){
          seam.push({j,i:f.i});break;
        }
      }
    }
  }
  function closeSeam(){
    for(const {j,i} of seam)p.setXYZ(j,p.getX(i),p.getY(i),p.getZ(i));
  }
  let pressed=false;
  function releaseCloth(){
    if(pressed){
      for(const f of folds)p.setXYZ(f.i,f.x,p.getY(f.i),f.z);
      closeSeam();p.needsUpdate=true;pressed=false;
    }
  }
  // The wrist starts almost reversed after putting down the bowls.
  // Complete that longer turn while the brush is still on the counter.
  let lastAction,fromBowls;
  function pickupRate(life,settling){
    const id=life?.id;
    if(id!==lastAction){
      fromBowls=lastAction==='bowls'&&id==='brush';
      lastAction=id;
    }
    if(!life?.choreography||life.weight>=1&&!settling)return 0;
    if(id==='brush')return fromBowls?6.7:6.26;
    return id==='phone'||id==='coffee'&&!life.fromBrew||id==='drink'?6.2:0;
  }
  // The wake-up controller owns its clock. Reuse a separate pose while
  // remapping the initial roll, without mutating the controller's sample.
  const rollPose={};
  let clock,amount;
  function restore(life){
    clock=life?.t;amount=life?.weight;
    releaseCloth();
    for(const l of limbs)if(l.changed){
      l.arm.quaternion.copy(l.upper);l.fore.quaternion.copy(l.lower);l.palm.quaternion.copy(l.hand);
      l.changed=false;
    }
    // When rolling into the wake-up pose, spend more of the fade on the
    // middle of the turn. Ease in and out without changing its duration.
    if(life?.id==='wake'&&life.t<.625&&life.weight>0&&life.weight<1){
      const t=1.6*life.t;
      const u=.81*t+.036*(1-(1-t)**6)+.154*t**7;
      // Interrupted fades and externally posed samples own their clock.
      if(Math.abs(life.weight-t*t*(3-2*t))<1e-5){
        for(const k in rollPose)if(!(k in life))delete rollPose[k];
        Object.assign(rollPose,life);rollPose.t=u/1.6;rollPose.weight=u*u*(3-2*u);
        life=rollPose;
      }
    }
    return life;
  }
  // During a cancelled wake-up the arm has no target to hold. Follow the
  // returning authored pose even after the life controller clears the action.
  // Limit the elbow on the upper-arm sphere, keeping both links rigid.
  let previousJob,returning=false,priorWeight=0,priorTime=0;
  function releaseArm(l,dt){
    const {arm,fore,palm}=l;
    arm.getWorldPosition(shoulder);fore.getWorldPosition(elbow);
    palm.getWorldQuaternion(grip);
    const span=elbow.distanceTo(l.lastWorld),step=(previousJob==='vacuum'?92:145)*dt;
    const roll=grip.angleTo(l.lastGrip),swing=fore.getWorldQuaternion(worldGrip);
    if(span<=step&&roll<=12*dt&&l.lastFore.angleTo(swing)<=5.7*dt){
      l.lastFore.copy(swing);
      l.lastWorld.copy(elbow);l.lastGrip.copy(grip);return false;
    }
    l.upper.copy(arm.quaternion);l.lower.copy(fore.quaternion);l.hand.copy(palm.quaternion);l.changed=true;
    if(span>step){
      from.subVectors(l.lastWorld,shoulder);to.subVectors(elbow,shoulder);
      const r=to.length(),h=from.length();
      const c=Math.max(-1,Math.min(1,(r*r+h*h-step*step)/(2*r*h||1e-9)));
      from.normalize();to.normalize();
      desired.copy(to).projectOnPlane(from).normalize().multiplyScalar(Math.sqrt(1-c*c)).addScaledVector(from,c);
      turn.setFromUnitVectors(to,desired);
      arm.parent.getWorldQuaternion(parent);
      arm.quaternion.premultiply(q.copy(parent).invert().multiply(turn).multiply(parent));
    }
    // When a swivel is unwrapped, the elbow can stay almost still while
    // the wrist describes a large arc. Release the forearm in world space.
    l.lastFore.rotateTowards(swing,5.7*dt);
    fore.quaternion.copy(fore.parent.getWorldQuaternion(parent).invert().multiply(l.lastFore));
    l.lastGrip.rotateTowards(grip,12*dt);
    palm.quaternion.copy(palm.parent.getWorldQuaternion(parent).invert().multiply(l.lastGrip));
    arm.updateMatrixWorld(true);fore.getWorldPosition(l.lastWorld);
    return true;
  }
  let best,angle;
  function consider(a,l,id,dt,active,nearEar,lateral,flex,minimum,cos=Math.cos(a),sin=Math.sin(a)){
    const sign=l.sign,milk=id==='fridge',listening=id==='phone'&&sign<0;
    trial.copy(centre).addScaledVector(along,cos).addScaledVector(across,sin);
    // Skip arcs already ruled out by the travel cost alone. Most
    // samples stay near the preceding frame during a held grip.
    const distance=active?trial.distanceTo(l.last):0;
    const over=Math.max(0,distance-(milk?(sign<0?58:70):id==='vacuum'?40:105)*dt);
    if(over*over*1800>=best)return;
    // Distance of the forearm centreline from the ellipse of the shirt.
    const dx=wrist.x-trial.x,dz=wrist.z-trial.z,dy=wrist.y-trial.y;
    let depth=0;
    for(let k=0;k<=5;k++){
      const u=k*.18,y=trial.y+dy*u;
      if(y>25||y< -31)continue;
      const x=(trial.x+dx*u)*.76,z=trial.z+dz*u-1;
      depth=Math.max(depth,18.5-1.3*u+(id==='brush'?1:id==='bowls'?1.65:0)-Math.sqrt(x*x+z*z)-Math.max(0,y-19)*.55);
    }
    const wing=Math.max(0,trial.x*sign-(30-10.3*nearEar));
    const behind=id==='coffee'&&sign>0?Math.max(0,trial.dot(rear)-shoulder.dot(rear)-9.7):0;
    const inside=Math.max(0,(id==="fridge"&&sign<0?21:15)-trial.x*sign);

    // Alignment is the forearm projection on the fingertip axis.
    const line=finger.x*dx+finger.y*dy+finger.z*dz;
    const bend=minimum?Math.max(0,minimum-line):0;
    const acrossPalm=Math.abs(side.x*dx+side.y*dy+side.z*dz);
    const flexion=back.x*dx+back.y*dy+back.z*dz;
    const strain=lateral?Math.max(0,acrossPalm-lateral*line,flexion-flex*line,-flexion-2.65*line):0;
    const high=id==='phone'&&sign>0?Math.max(0,trial.y-shoulder.y+22):listening?Math.max(0,trial.y-shoulder.y+20.5*nearEar):0;
    const loss=behind*behind*3000+strain*strain*1200+depth*depth*30+wing*wing*(id==='fridge'?800:10+nearEar*5000)+inside*inside*(milk?20:.6)+bend*bend*(milk?2000:1800)+high*high*300+
      trial.distanceToSquared(elbow)*.015+distance*distance*.16+over*over*1800;
    if(loss<best){best=loss;angle=a;}
  }
  const supported=/^(takein|bowls|juice|cook|tidy|wipe|towel|read|coffee|sleep|wake|vacuum|fridge|balcony|drink|phone|music|feed|water|eat|brush)$/;
  function apply(life,dt){
    const id=life?.id;
    if(dt>=.12){previousJob=null;returning=false;}
    if(previousJob&&(id!==previousJob||amount<priorWeight||clock<=priorTime&&life.weight<1))returning=true;
    // After the roll both swivels are zero. A complete new grip (for
    // example a replay opened at the sink) owns the palms immediately.
    if(id&&id!==previousJob&&life.weight===1)returning=false;
    previousJob=(id==='wake'&&clock<4||id==='vacuum')&&life.weight>0?id:null;
    priorWeight=amount;priorTime=clock;
    if(returning){
      const left=releaseArm(limbs[0],dt),right=releaseArm(limbs[1],dt);
      returning=!!previousJob&&life.weight<1||left||right;
      for(const l of limbs)l.live=false;
      return;
    }
    if(!id||!life.weight||life.fromBrew||life.fromKitchen||id==='takein'&&life.stops?.[life.leg]?.kind==='fold'||!supported.test(id)){
      for(const l of limbs)l.live=false;
      return;
    }
    const pour=id==='water'||id==='balcony',milk=id==='fridge',wash=id==='brush';
    const sip=id==='coffee'||id==='drink',time=life.t??0;
    const right=id==='phone'||wash||id==='drink';
    if(id==='feed'||id==='bowls'||pour||milk||sip||right||id==='eat'||id==='music'||id==='read'){
      for(const f of folds){
        const {i,r}=f,x=f.x=p.getX(i),z=f.z=p.getZ(i);
        const high=Math.max(0,1-Math.abs(r-11)/6);
        const low=Math.max(0,1-Math.abs(r-4)/6);
        const left=clamp((x-.08)*7),front=clamp((z-.10)*7);
        const side=clamp((-x-.10)*8);
        let dx=0,dz=0;
        if(id==='feed'){
          // owner_life_pose leans back and opens the inside elbow as
          // the jar crosses his ribs. Keep that two-handed grip intact.
          // The loaded forearm presses a diagonal fold to either side
          // as the dispenser passes from one bowl to the other.
          const start=clamp((time-.95)*2),near=clamp((time%14-6)*.8)*clamp(13-time%14);
          const load=start*clamp(1.35-Math.abs(r-8)*.32)*clamp((z-.035)*9)*clamp(.7+(near-.5)*x*10);
          dx=-.225*x*load-.115*near*start*clamp((x-.19)*7)*clamp(1.3-Math.abs(r-8)*.35);
          dz=-.093*load;
        }else if(id==='bowls'){
          // Brief pressure at the front when tipping the jar and then
          // gathering both dishes, released before carrying them away.
          const touch=Math.max(clamp(time-16)*clamp(20-time),clamp((time-23)*.8)*clamp(28-time),clamp(time-34)*clamp(38-time));
          dz=-.051*touch*front*clamp(1.4-Math.abs(x)*3)*Math.max(high,low);
        }else if(pour){
          dz=-.024*low*Math.max(0,1-Math.abs(x)*3)*clamp((z-.1)*6);
          dx=.032*high*side;
        }else if(milk)dx=.11*Math.max(low,high)*side;
        else if(id==='coffee')dx=-.035*high*clamp((x-.1)*8);
        else if(right){
          dx=(wash?.085:.14)*high*clamp((-x-.15)*6);
          if(id==='phone'&&x>0)dx-=.05*low;
        }else{
          dz=-(id==='music'?.089:.077)*low*left*front;
          if(id==='read')dz-=.032*high*front*clamp(-x*6);
        }
        p.setXYZ(i,x+dx*life.weight,p.getY(i),z+dz*life.weight);
      }
      closeSeam();pressed=true;p.needsUpdate=true;
    }
    // The book turn and both jar handles already constrain the two palms.
    if(id==='read'||id==='feed'){
      for(const l of limbs)l.live=false;
      return;
    }
    trunk.updateWorldMatrix(true,false);
    inv.copy(trunk.matrixWorld).invert();
    const scale=trunk.matrixWorld.getMaxScaleOnAxis();
    rear.set(0,0,1).transformDirection(root.matrixWorld).transformDirection(inv);
    for(const l of limbs){
      const {arm,fore,palm,sign}=l;

      const listening=id==='phone'&&sign<0;
      const nearEar=listening?Math.max(0,Math.min(1,(time-3.2)*1.5,(27.25-time)*1.5)):0;

      // Updating the palm already refreshed the entire ancestor chain.
      palm.getWorldQuaternion(grip);
      shoulder.setFromMatrixPosition(arm.matrixWorld).applyMatrix4(inv).multiplyScalar(scale);
      elbow.setFromMatrixPosition(fore.matrixWorld).applyMatrix4(inv).multiplyScalar(scale);
      wrist.setFromMatrixPosition(palm.matrixWorld).applyMatrix4(inv).multiplyScalar(scale);
      let glassHold=0;
      if(id==='drink'&&sign<0){
        glass??=root.getObjectByName('daily-glass');
        glassHold=glass?.userData.held??0;
        if(glassHold){
          const h=glass.userData.raise;
          if(h<.5)worldGrip.copy(lowGrip).slerp(midGrip,2*h);
          else worldGrip.copy(midGrip).slerp(glassGrip,2*h-1);
          worldGrip.premultiply(turn.setFromAxisAngle(trial.set(0,1,0),glass.userData.turn));
          grip.slerp(glass.getWorldQuaternion(q).multiply(worldGrip),glassHold);
        }
      }
      finger.set(0,1,0).applyQuaternion(grip).transformDirection(inv);
      side.set(1,0,0).applyQuaternion(grip).transformDirection(inv);
      back.crossVectors(side,finger);
      axis.subVectors(wrist,shoulder).normalize();
      along.subVectors(elbow,shoulder);
      centre.copy(shoulder).addScaledVector(axis,along.dot(axis));
      along.subVectors(elbow,centre);
      across.crossVectors(axis,along);
      const active=l.live===id&&dt<.12;
      const can=pour&&sign>0;
      const onlySpeed=id==='bowls'||id==='takein'||id==='juice'||id==='cook'||id==='tidy'||id==='wipe';

      // The approach and release at the fridge turn the wrist farther
      // sideways than the pull. Reserve some swivel for those phases.
      const t=time%14;
      const release=Math.max(0,Math.min(1,Math.max((.8-t)*2,(t-12)*2),(13.1-t)*4));
      // Ratios of sideways and normal components to the forearm's
      // longitudinal component are tangents of the two wrist angles.
      const lateral=milk?(sign>0?.51:.52-.04*release):id==='drink'?.49:pour?1.48:wash?1.09:id==='coffee'?1.04:0;
      const flex=wash?1.21:pour?4.7:2.65;
      best=Infinity;angle=0;
      const minimum=milk?(sign<0?21.7:21.35):can?13:id==='coffee'&&sign>0?20.5:sip?15.5:0;
      if(!onlySpeed)consider(0,l,id,dt,active,nearEar,lateral,flex,minimum);
      if(!onlySpeed&&best>.001){
        // Bracket on the swivel circle, then bisect only the best arc.
        for(let k=1;k<=24;k++){
          consider(arcs[k],l,id,dt,active,nearEar,lateral,flex,minimum,cosines[k],sines[k]);
          consider(-arcs[k],l,id,dt,active,nearEar,lateral,flex,minimum,cosines[k],-sines[k]);
        }
        for(let step=Math.PI/48;step>.001;step*=.5){
          const a=angle;consider(a-step,l,id,dt,active,nearEar,lateral,flex,minimum);consider(a+step,l,id,dt,active,nearEar,lateral,flex,minimum);
        }
      }
      const blend=clamp(life.weight);
      if(id==='wake')angle*=sign>0?clamp((2.15-time)/.94):clamp((4-time)/1.5);
      angle*=id==='coffee'?blend*blend*(3-2*blend):Math.min(1,2*blend);
      if(pour&&sign<0){
        // The handle first moves into his grip. Follow that original
        // reach, then roll the elbow as the can leaves the shelf.
        angle*=Math.max(0,Math.min(1,(t-.8)*1.5,(13.8-t)*1.5));
      }
      // A scene opened already in progress has no approach to carry
      // over. When the fade ends, finish catching up on the same arc.
      const entering=(id==='eat'||id==='wake'&&sign<0)&&(l.entered||blend<1);
      const limitTravel=active&&(onlySpeed||entering||blend<1&&id==='coffee');
      // The grip defines a circle of reachable elbows. Restrict the arc
      // to the part inside the travel sphere about the last world elbow.
      if(limitTravel){
        trial.copy(l.lastWorld).applyMatrix4(inv).multiplyScalar(scale).sub(centre);
        const x=trial.dot(along),y=trial.dot(across),r2=along.lengthSq();
        const maxTravel=(id==='juice'?149.95:144)*dt;
        const cut=(trial.lengthSq()+r2-maxTravel*maxTravel)*.5;
        if(x*Math.cos(angle)+y*Math.sin(angle)<cut&&r2>.001){
          const mid=Math.atan2(y,x),arc=Math.acos(Math.min(1,cut/(Math.hypot(x,y)||1e-9)));
          const d=Math.atan2(Math.sin(angle-mid),Math.cos(angle-mid));
          angle=mid+Math.sign(d)*arc;
        }
      }
      l.last.copy(centre).addScaledVector(along,Math.cos(angle)).addScaledVector(across,Math.sin(angle));
      // Near full extension this circle can collapse in one sample.
      // Round that cusp on the upper-arm sphere; the forearm points back
      // to the same grip. Refuse any correction that would move the palm
      // more than four millimetres, except for the free hand in bed.
      let rounded=false;
      if(limitTravel){
        pole.copy(l.lastWorld).applyMatrix4(inv).multiplyScalar(scale);
        const travel=pole.distanceTo(l.last);
        if(travel>(id==='juice'?149.95:147)*dt){
          desired.copy(pole).lerp(l.last,143*dt/travel).sub(shoulder)
            .setLength(elbow.distanceTo(shoulder)).add(shoulder);
          if(id==='wake'){
            // During the roll the shoulder itself is translating. Keep
            // the free elbow inside the arc reachable from its last point.
            from.subVectors(pole,shoulder);
            const r=elbow.distanceTo(shoulder),h=from.length();
            const c=Math.max(-1,Math.min(1,(r*r+h*h-(143*dt)**2)/(2*r*h||1e-9)));
            from.normalize();
            to.subVectors(l.last,shoulder).projectOnPlane(from).normalize();
            desired.copy(shoulder).addScaledVector(from,r*c).addScaledVector(to,r*Math.sqrt(1-c*c));
          }
          rounded=id==='wake'||Math.abs(desired.distanceTo(wrist)-elbow.distanceTo(wrist))<.4;
          if(rounded)l.last.copy(desired);
        }
      }
      l.lastWorld.copy(l.last).multiplyScalar(1/scale).applyMatrix4(trunk.matrixWorld);
      if(!active)l.entered=blend<1;
      l.live=id;
      if(previousJob){l.lastGrip.copy(grip);fore.getWorldQuaternion(l.lastFore);}
      if(!angle&&!rounded&&!glassHold)continue;
      l.upper.copy(arm.quaternion);l.lower.copy(fore.quaternion);l.hand.copy(palm.quaternion);l.changed=true;
      arm.parent.getWorldQuaternion(parent);
      if(rounded){
        from.subVectors(elbow,shoulder).transformDirection(trunk.matrixWorld);
        to.subVectors(desired,shoulder).transformDirection(trunk.matrixWorld);
        turn.setFromUnitVectors(from,to);
      }else{
        world.copy(axis).transformDirection(trunk.matrixWorld);
        turn.setFromAxisAngle(world,angle);
      }
      arm.quaternion.premultiply(q.copy(parent).invert().multiply(turn).multiply(parent));
      if(rounded){
        from.subVectors(wrist,elbow).transformDirection(trunk.matrixWorld).applyQuaternion(turn);
        to.subVectors(wrist,desired).transformDirection(trunk.matrixWorld);
        fore.parent.getWorldQuaternion(parent);
        turn.setFromUnitVectors(from,to);
        fore.quaternion.premultiply(q.copy(parent).invert().multiply(turn).multiply(parent));
      }
      palm.parent.getWorldQuaternion(parent);
      // In bed the hand is free and rolls with the forearm.
      if(id!=='wake'&&id!=='sleep'&&id!=='takein')palm.quaternion.copy(parent.invert().multiply(grip));
      palm.updateWorldMatrix(true,false);
      if(previousJob){palm.getWorldQuaternion(l.lastGrip);fore.getWorldQuaternion(l.lastFore);}
    }
  }
  const seatTmp=V(),seatShift=V();
  function lap(gait,reach,i,k,seatMemo,armsT,look){
    // Keep the wrist beyond the untucked hem while the pad rests on the thigh.
    if(reach.neutral&&!reach.legacySeat){
      gait.thighTop(i,seatTmp,0,1);
      gait.thighTop(i,seatShift,0,.83);
      const support=k*k*(1-armsT);

      // A high seat pitches the thighs down. Both wrists move forward
      // together but the two tilted palms have different contact pads.
      const high=clamp((seatMemo-7)/3.5);
      const tall=clamp((seatMemo-10.5)/3);
      const slide=.85-.55*high-.30*tall;
      reach.target.addScaledVector(seatTmp.sub(seatShift),slide*support);
      const slope=-.5*high-.41*tall;
      const bib=1.33-.37*i+2.74*clamp(1-seatMemo/7)
        -high*.35+tall*.86;
      reach.target.y+=support*((look==='apron'?bib:0)-.91-slope);
    }
  }
  function applyRoom(life,dt){
    apply(life,dt);
    if(life?.id!=='wipe'||life.stow==null)return;
    // The final room correction can turn the forearm after the cloth solve.
    const {fore,palm}=limbs[0];
    palm.getWorldPosition(wrist);fore.getWorldPosition(elbow);
    along.copy(wrist).sub(elbow).normalize();
    palm.getWorldQuaternion(grip);
    across.copy(along).applyQuaternion(q.copy(grip).invert());
    const x=Math.atan2(across.x,across.y),z=Math.atan2(across.z,across.y);
    const cx=Math.max(-29.5,Math.min(29.5,x*180/Math.PI))*Math.PI/180;
    const cz=Math.max(-69.5,Math.min(74.5,z*180/Math.PI))*Math.PI/180;
    if(Math.abs(cx-x)+Math.abs(cz-z)<1e-6)return;
    side.set(Math.tan(cx),1,Math.tan(cz)).normalize();
    turn.setFromUnitVectors(side,across);
    grip.multiply(turn);
    palm.parent.getWorldQuaternion(parent);
    palm.quaternion.copy(parent.invert().multiply(grip));
    palm.updateMatrixWorld(true);
  }
  return {apply:applyRoom,restore,releaseCloth,lap,pickupRate};
}
