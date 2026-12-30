// Optional soft leashes. Geometry is allocated once and then updated in place.
export function isSafeLeashPath(start, end, rooms, walls) {
  const inRoom = (x, y, room) => {
    const pts = room?.points || [];
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi || 1e-9) + xi) inside = !inside;
    }
    return inside;
  };
  const room = (rooms || []).find(candidate => inRoom(start.x, start.y, candidate));
  if (!room || !inRoom(end.x, end.y, room)) return false;
  const orient = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const onSegment = (p, q, r) => q.x >= Math.min(p.x, r.x) - 1e-9 && q.x <= Math.max(p.x, r.x) + 1e-9 && q.y >= Math.min(p.y, r.y) - 1e-9 && q.y <= Math.max(p.y, r.y) + 1e-9;
  const intersects = (a, b, c, d) => {
    const o1 = orient(a,b,c), o2 = orient(a,b,d), o3 = orient(c,d,a), o4 = orient(c,d,b);
    if (o1 * o2 < 0 && o3 * o4 < 0) return true;
    return (Math.abs(o1) < 1e-9 && onSegment(a,c,b)) || (Math.abs(o2) < 1e-9 && onSegment(a,d,b)) ||
      (Math.abs(o3) < 1e-9 && onSegment(c,a,d)) || (Math.abs(o4) < 1e-9 && onSegment(c,b,d));
  };
  return !(walls || []).some(w => intersects(start, end, { x:w.x0, y:w.y0 }, { x:w.x1, y:w.y1 }));
}

// The direct assignment wins exact ties, keeping Maji on the left hand.
export function matchLeashHands(hands, dogs) {
  const dist2 = (a, b) => (a.x-b.x)**2 + (a.y-b.y)**2 + (a.z-b.z)**2;
  const direct = dist2(hands[0], dogs[0]) + dist2(hands[1], dogs[1]);
  const crossed = dist2(hands[0], dogs[1]) + dist2(hands[1], dogs[0]);
  return crossed < direct ? [1, 0] : [0, 1];
}

// Which hand holds which lead on a walk: each the lead of the dog on its side of him. He changes hands only after
// the dogs have stayed swapped for a moment, and then in one move that passes in front of him.
export const SWAP_JUMP=60,SWAP_MARGIN=20,SWAP_WAIT=.35,SWAP_SECONDS=1,SWAP_FRONT=18,PASS_FROM=.44;   // cm, s, s, cm
const PASS_SPEED=110;   // cm/s: a lead on its way from one parted hand to the other
export function createLeashSides(THREE,scale=1){
  let crossed=null,blend=1,wait=0,last=0;
  const motion={blend:1,crossed:0,free:undefined,passing:false};
  const starts=[new THREE.Vector3(),new THREE.Vector3()];
  function step(hands,tips,yaw,dt,fixed=false){
    const rx=Math.cos(yaw),rz=Math.sin(yaw);
    // How far 瑪吉 is to the right of 莎拉: above zero, the left hand (hands[0]) should hold 莎拉's lead.
    const right=(tips[0].x-tips[1].x)*rx+(tips[0].z-tips[1].z)*rz;
    // No dog swaps sides that far in one frame: the walk cut to another place, so take the right hands at once.
    if(crossed===null||Math.abs(right-last)>SWAP_JUMP*scale){crossed=!fixed&&right>0?1:0;blend=1;wait=0;}
    last=right;
    if(blend<1) {
      if(motion.free!==false||fixed||blend>=PASS_FROM)blend=Math.min(1,blend+Math.max(0,dt)/SWAP_SECONDS);
    }
    else{
      const wrong=fixed?crossed===1:(crossed?-right:right)>SWAP_MARGIN*scale;
      wait=wrong?wait+Math.max(0,dt):0;
      if(wrong&&(fixed||wait>=SWAP_WAIT)&&(motion.free!==false||fixed)){
        // The hands meet only for a pass begun with both hands available.
        // Keep that path if the umbrella takes a hand during the transfer.
        motion.passing=motion.free===true&&!fixed;
        crossed^=1;blend=0;wait=0;
      }
    }
    motion.blend=blend;motion.crossed=crossed;
    const k=blend*blend*(3-2*blend),out=Math.sin(Math.PI*k)*SWAP_FRONT*scale;
    for(let i=0;i<2;i++){
      const from=hands[i^crossed^1],to=hands[i^crossed];
      starts[i].set(from.x+(to.x-from.x)*k+Math.sin(yaw)*out,from.y+(to.y-from.y)*k,from.z+(to.z-from.z)*k-Math.cos(yaw)*out);
    }
    return starts;
  }
  return {step,motion,reset(){crossed=null;motion.blend=1;motion.passing=false;}};
}

// Ten segments (eleven rings) per leash.
export const LEASH_RINGS = 11;

// Parabolic catenary approximation. A rope of length `rope` between two points `d` apart
// hangs `sqrt(3 d (rope - d) / 8)` below the chord; it goes straight when the dog lags
// and the rope tightens. The ends stay exactly on the hand and the harness.
export function leashSag(distance, rope, maxSag = 36) {
  const slack = rope - distance;
  if (!(slack > 0) || !(distance > 0)) return 0;
  return Math.min(maxSag, Math.sqrt(3 * distance * slack / 8));
}

export function fillLeashCenters(centers, start, end, sag, amount = 1) {
  const last = centers.length - 1;
  for (let i = 0; i <= last; i++) {
    const t = i / last * amount, p = centers[i];
    p.x = start.x + (end.x - start.x) * t;
    p.y = start.y + (end.y - start.y) * t - 4 * sag * t * (1 - t);
    p.z = start.z + (end.z - start.z) * t;
  }
  return centers;
}

function makeTubeGeometry(THREE, ringCount = LEASH_RINGS, sides = 6) {
  const geometry = new THREE.BufferGeometry();
  const vertexCount = ringCount * sides;
  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const indices = [];
  for (let ring = 0; ring < ringCount - 1; ring++) for (let side = 0; side < sides; side++) {
    const a = ring * sides + side, b = ring * sides + (side + 1) % sides;
    const c = (ring + 1) * sides + side, d = (ring + 1) * sides + (side + 1) % sides;
    indices.push(a, b, c, b, d, c);
  }
  const position = new THREE.BufferAttribute(positions, 3);
  const normal = new THREE.BufferAttribute(normals, 3);
  position.setUsage(THREE.DynamicDrawUsage);
  normal.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', position);
  geometry.setAttribute('normal', normal);
  geometry.setIndex(indices);
  geometry.userData.ringCount = ringCount;
  geometry.userData.sides = sides;
  geometry.userData.positionBuffer = positions;
  geometry.userData.normalBuffer = normals;
  return geometry;
}

export function updateTubeGeometry(geometry, centers, radius = 0.74) {
  const { ringCount, sides, positionBuffer, normalBuffer } = geometry.userData;
  for (let ring = 0; ring < ringCount; ring++) {
    const p = centers[ring];
    const before = centers[Math.max(0, ring - 1)], after = centers[Math.min(ringCount - 1, ring + 1)];
    let tx = after.x - before.x, ty = after.y - before.y, tz = after.z - before.z;
    const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
    // tangent cross world-up forms a stable radial direction except vertically.
    let ax = tz, ay = 0, az = -tx;
    let al = Math.hypot(ax, ay, az);
    if (al < 1e-6) { ax = 1; ay = 0; az = 0; al = 1; }
    ax /= al; ay /= al; az /= al;
    let bx = ty * az - tz * ay, by = tz * ax - tx * az, bz = tx * ay - ty * ax;
    const bl = Math.hypot(bx, by, bz) || 1; bx /= bl; by /= bl; bz /= bl;
    for (let side = 0; side < sides; side++) {
      const angle = side / sides * Math.PI * 2, cs = Math.cos(angle), sn = Math.sin(angle);
      const nx = ax * cs + bx * sn, ny = ay * cs + by * sn, nz = az * cs + bz * sn;
      const i = (ring * sides + side) * 3;
      positionBuffer[i] = p.x + nx * radius; positionBuffer[i+1] = p.y + ny * radius; positionBuffer[i+2] = p.z + nz * radius;
      normalBuffer[i] = nx; normalBuffer[i+1] = ny; normalBuffer[i+2] = nz;
    }
  }
  geometry.getAttribute('position').needsUpdate = true;
  geometry.getAttribute('normal').needsUpdate = true;
}

export function createAvatarLeashes({ THREE, scene, bones, avatarRoot }) {
  const materials = [0x18344d, 0x9dbb38].map(color => new THREE.MeshStandardMaterial({ color, roughness: 0.78 }));
  const meshes = materials.map((material, index) => {
    const mesh = new THREE.Mesh(makeTubeGeometry(THREE), material);
    mesh.name = `avatar-leash-${index ? 'sala' : 'maji'}`;
    mesh.visible = false;
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  });
  const hands = [bones.palml, bones.palmr];
  const centerSets = meshes.map(() => Array.from({ length:LEASH_RINGS }, () => new THREE.Vector3()));
  const sags = [0, 0];
  const hide = () => meshes.forEach(mesh => { mesh.visible = false; });

  function update({ enabled = false, dogs = [], leashDogs = dogs, cx = 0, cy = 0, rooms = [], walls = [] } = {}) {
    avatarRoot.updateMatrixWorld(true);
    if (!enabled || hands.some(hand => !hand)) { hide(); return; }
    const namedDogs = [
      leashDogs.find(d => /狗-1|瑪吉|magi/i.test(`${d.id} ${d.name}`)),
      leashDogs.find(d => /狗-2|莎拉|sala|sarah/i.test(`${d.id} ${d.name}`))
    ];
    const targets = namedDogs.map(dog => {
      if (!dog || !Number.isFinite(dog.x) || !Number.isFinite(dog.y)) return null;
      const forward = (Number(dog.d) || 58) * 0.12, heading = Number(dog.heading) || 0;
      const x = dog.x + Math.cos(heading) * forward, y = dog.y + Math.sin(heading) * forward;
      const harnessTip = dog.harnessTip;
      const hasHarnessTip = harnessTip && Number.isFinite(harnessTip.x) && Number.isFinite(harnessTip.y) && Number.isFinite(harnessTip.z);
      return {
        x:hasHarnessTip ? harnessTip.x : x-cx,
        y:hasHarnessTip ? harnessTip.y : Math.max(18, (Number(dog.h) || 42) * 0.85 + 0.55),
        z:hasHarnessTip ? harnessTip.z : y-cy,
        plan:{x,y}
      };
    });
    if (targets.some(target => !target)) { hide(); return; }
    const dogPoints = targets.map(target => new THREE.Vector3(target.x, target.y, target.z));
    const palmPoints = hands.map(hand => hand.localToWorld(new THREE.Vector3(0, 0.18, 0)));
    const assignment = matchLeashHands(palmPoints, dogPoints);
    const avatarPlan = { x:avatarRoot.position.x + cx, y:avatarRoot.position.z + cy };
    const maxDistance = 240;

    meshes.forEach((mesh, dogIndex) => {
      const target = targets[dogIndex], handPoint = palmPoints[assignment[dogIndex]];
      const planDistance = Math.hypot(target.plan.x-avatarPlan.x, target.plan.y-avatarPlan.y);
      if (planDistance > maxDistance || !isSafeLeashPath(avatarPlan, target.plan, rooms, walls)) { mesh.visible = false; return; }
      const end = dogPoints[dogIndex], leashLength = handPoint.distanceTo(end);
      sags[dogIndex] += (leashSag(leashLength, 105) - sags[dogIndex]) * 0.3;
      const centers = fillLeashCenters(centerSets[dogIndex], handPoint, end, sags[dogIndex]);
      updateTubeGeometry(mesh.geometry, centers);
      mesh.visible = true;
    });
  }
  function dispose() { hide(); meshes.forEach(mesh => { scene.remove(mesh); mesh.geometry.dispose(); }); materials.forEach(material => material.dispose()); }
  return { update, hide, dispose, meshes };
}

// World coordinates use the scene's units. Scale converts centimetre dimensions.
export function worldDogTip(THREE, root, item = {}) {
  const harness = root?.getObjectByName('close-fitting-harness');
  if (!harness) return null;
  // Rigs from dog_rig.js publish the buckle they wear, so the rope ends on it with no gap.
  const clip = harness.userData?.leashClip;
  if (clip) return harness.localToWorld(new THREE.Vector3(clip[0], clip[1], clip[2]));
  return harness.localToWorld(new THREE.Vector3((Number(item.d)||58)*.082,(Number(item.h)||42)*.85+.55,0));
}

// Which way he faces. rotation.y alone reads 180 degrees minus the turn when the pose was set as a quaternion.
export const facingOf=q=>Math.atan2(2*(q.w*q.y+q.x*q.z),1-2*(q.x*q.x+q.y*q.y));

// A lead is computed on LEASH_RINGS nodes and drawn as a smooth curve through WORLD_RINGS rings.
export const WORLD_RINGS=41;
const SLIDE=260;   // cm a second: the most a lead moves sideways round him
// Round off the corners that bodies and legs put into the nodes (the ends stay), then take them out of the legs again.
export function relaxLead(nodes,limbs=null,passes=3){
  for(let round=0;round<2;round++){
    for(let pass=0;pass<passes;pass++){
      let px=nodes[0].x,py=nodes[0].y,pz=nodes[0].z;
      for(let i=1;i<nodes.length-1;i++){
        const p=nodes[i],q=nodes[i+1],x=p.x,y=p.y,z=p.z;
        p.x=(px+2*x+q.x)/4;p.y=(py+2*y+q.y)/4;p.z=(pz+2*z+q.z)/4;px=x;py=y;pz=z;
      }
    }
    if(!limbs||round)break;
    clearLimbs(nodes,limbs);passes=2;
  }
  return nodes;
}
// Clamped cubic B-spline: no corners, no overshoot, both ends exactly on the hand and the buckle.
export function smoothCurve(out,nodes){
  const n=nodes.length-1,at=(i,key)=>i<0?2*nodes[0][key]-nodes[1][key]:i>n?2*nodes[n][key]-nodes[n-1][key]:nodes[i][key];
  for(let k=0;k<out.length;k++){
    const u=k/(out.length-1)*n,i=Math.min(n-1,Math.floor(u)),t=u-i,s=1-t;
    const a=s*s*s/6,b=(3*t*t*t-6*t*t+4)/6,c=(-3*t*t*t+3*t*t+3*t+1)/6,d=t*t*t/6;
    for(const key of ['x','y','z'])out[k][key]=a*at(i-1,key)+b*at(i,key)+c*at(i+1,key)+d*at(i+2,key);
  }
  return out;
}

export function createWorldLeashes({THREE,scene,scale=1}) {
  const materials=[0x183b61,0xb7c84b].map(color=>new THREE.MeshStandardMaterial({color,roughness:.78}));
  const meshes=materials.map((material,i)=>{
    const mesh=new THREE.Mesh(makeTubeGeometry(THREE,WORLD_RINGS),material);
    mesh.name='world-leash-'+(i?'sara':'maji');mesh.visible=false;mesh.frustumCulled=false;scene.add(mesh);return mesh;
  });
  const sides=createLeashSides(THREE,scale);
  scene.userData.leashExchange=sides.motion;
  // His rig may take both leads into the left hand: the ropes of this scene start there when it does.
  scene.userData.oneHandLeash=true;
  const gathered=[new THREE.Vector3(),new THREE.Vector3()];
  const passed=[new THREE.Vector3(),new THREE.Vector3()];
  const over=[0,0];             // how far each lead has gone to its new hand, 0..1
  let beside=0,seen=0,held=0;   // the side both dogs are on (-1 his left, 1 his right, 0 one each)
  function sideOfDogs(hands,tips,yaw,dt){
    const rx=Math.cos(yaw),rz=Math.sin(yaw),mx=(hands[0].x+hands[1].x)/2,mz=(hands[0].z+hands[1].z)/2;
    const [a,b]=tips.map(t=>((t.x-mx)*rx+(t.z-mz)*rz)/scale);
    // A dog a little across his middle does not count: a rope behind him passes clear of his legs.
    const now=a<8&&b<8?-1:a>-8&&b>-8?1:0;
    seen=now===held?seen+Math.max(0,dt):0;held=now;
    // Apart again, he takes one in each hand sooner than he gathers them.
    if(seen>=(now?.8:.3))beside=now;
    scene.userData.leashSide=beside;
  }
  const hide=()=>{sides.reset();meshes.forEach(mesh=>{mesh.visible=false;});};
  const centerSets=meshes.map(()=>Array.from({length:LEASH_RINGS},()=>new THREE.Vector3()));
  const curves=meshes.map(()=>Array.from({length:WORLD_RINGS},()=>new THREE.Vector3()));
  // How far bodies and legs moved each node last frame, eased so the lead does not twitch from frame to frame.
  const offsets=meshes.map(()=>({d:new Float64Array(LEASH_RINGS*3),set:false,from:new THREE.Vector3(),to:new THREE.Vector3()}));
  const free=new Float64Array(LEASH_RINGS*3);
  const sags=[0,0];
  function update({hands,tips,taut=[],amounts=[],body=null,limbs=null,dt=1/60,yaw=null,clipping=false}={}) {
    if(!hands||!tips||[...hands,...tips].length!==4||[...hands,...tips].some(p=>!p||![p.x,p.y,p.z].every(Number.isFinite))){hide();return;}
    // hands are [left,right] when his yaw is given; without it the nearer hand takes each lead.
    const assignment=yaw===null?matchLeashHands(hands,tips):null,starts=assignment?null:sides.step(hands,tips,yaw,dt,clipping);
    if(yaw!==null&&!clipping)sideOfDogs(hands,tips,yaw,dt);
    meshes.forEach((mesh,i)=>{
      const amount=amounts[i]??1;
      if(amount<=0){mesh.visible=false;return;}
      let start=assignment?hands[assignment[i]]:starts[i];
      const end=tips[i],carry=clipping||yaw===null?null:scene.userData.leashCarry;
      // The rig brings the palms together. Transfer at the middle of the
      // reach, using the drawn palm positions for both ends of the exchange.
      if(!assignment&&!clipping&&sides.motion.passing&&sides.motion.blend<1&&!(carry?.[0]>.01||carry?.[1]>.01)){
        const to=i^sides.motion.crossed,k=Math.min(1,Math.max(0,(sides.motion.blend-PASS_FROM)/.12));
        // An umbrella opening early takes one hand away from the other: cross that gap at a hand's pace.
        over[i]=Math.min(k,over[i]+Math.max(0,dt)*PASS_SPEED*scale/Math.max(1e-6,hands[0].distanceTo(hands[1])));
        start=passed[i].copy(hands[to^1]).lerp(hands[to],over[i]);
      }
      if(carry&&(carry[0]>0||carry[1]>0))start=gathered[i].copy(start).lerp(hands[0],carry[0]).lerp(hands[1],carry[1]);
      // A dog that sniffs or lags pulls the rope tight; otherwise it hangs in a soft curve.
      sags[i]+=((taut[i]?0:leashSag(start.distanceTo(end),(body?145:100)*scale,26*scale))-sags[i])*(1-Math.exp(-21*dt));
      // Keep the final tangent above the buckle, even when the hand is close.
      const sag=body?Math.min(sags[i],Math.max(0,(start.y-end.y)*.19)):sags[i];
      const centers=fillLeashCenters(centerSets[i],start,end,sag,amount);
      const o=offsets[i];
      if((body||limbs)&&amount===1){
        for(let k=0;k<LEASH_RINGS;k++){const p=centers[k];free[3*k]=p.x;free[3*k+1]=p.y;free[3*k+2]=p.z;}
        if(body)clearBodies(centers,body,tips[1-i],scale);
        if(limbs)clearLimbs(centers,limbs);
        relaxLead(centers,limbs);
        // Ease the displacement, not the lead itself: the ends never lag behind the hand or the dog. A jump
        // of the hand or the dog (a seek, a cut) is taken at once; a lead that only changes sides of him slides over.
        let far=0;
        for(let k=0;k<LEASH_RINGS;k++){
          const p=centers[k];
          far=Math.max(far,Math.hypot(p.x-free[3*k]-o.d[3*k],p.y-free[3*k+1]-o.d[3*k+1],p.z-free[3*k+2]-o.d[3*k+2]));
        }
        const cut=!o.set||o.from.distanceTo(start)>25*scale||o.to.distanceTo(end)>25*scale;
        const ease=cut?1:Math.min(1-Math.exp(-24*dt),far>0?SLIDE*scale*dt/far:1);
        o.from.copy(start);o.to.copy(end);
        for(let k=0;k<LEASH_RINGS;k++){
          const p=centers[k],j=3*k;
          o.d[j]+=(p.x-free[j]-o.d[j])*ease;o.d[j+1]+=(p.y-free[j+1]-o.d[j+1])*ease;o.d[j+2]+=(p.z-free[j+2]-o.d[j+2])*ease;
          p.x=free[j]+o.d[j];p.y=free[j+1]+o.d[j+1];p.z=free[j+2]+o.d[j+2];
        }
        o.set=true;
      }else o.set=false;
      updateTubeGeometry(mesh.geometry,smoothCurve(curves[i],centers),.74*scale);mesh.visible=true;
    });
  }
  function dispose(){hide();meshes.forEach(mesh=>{scene.remove(mesh);mesh.geometry.dispose();});materials.forEach(m=>m.dispose());}
  return {update,hide,meshes,dispose};
}

// Project free rope nodes outside the torso cylinder. Lift the rope over
// both backs, keeping the two attachment points fixed even on slopes.
export function clearBodies(nodes,body,other,u){
  const start=nodes[0],tip=nodes.at(-1);
  for(let i=1;i<nodes.length-1;i++){
    const p=nodes[i],x=p.x-body.x,z=p.z-body.z,r=Math.hypot(x,z);
    if(r<21*u){
      const a=Math.atan2(start.z-body.z,start.x-body.x);
      const dx=r>.01*u?x/r:Math.cos(a),dz=r>.01*u?z/r:Math.sin(a);
      p.x=body.x+dx*21*u;p.z=body.z+dz*21*u;
    }
    for(const dog of [tip,other]){
      const d=Math.hypot(p.x-dog.x,p.z-dog.z)/u;
      if(d<46)p.y=Math.max(p.y,dog.y+u*Math.min(6,d*.34,(46-d)*.6));
    }
  }
  // Relax upward only, so smoothing never compromises clearance.
  for(let pass=0;pass<3;pass++)for(let i=1;i<nodes.length-1;i++){
    const p=nodes[i];
    p.y=Math.max(p.y,(nodes[i-1].y+nodes[i+1].y)*.5);
  }
  return nodes;
}

// His trunk and legs as capsules (bone to bone, radius in cm), read from the posed skeleton. The list is made once and
// refreshed in place.
const LIMBS=[['Hips','Torso',13],['Torso','Neck',14],['UpperLegL','LowerLegL',8],['UpperLegR','LowerLegR',8],
  ['LowerLegL','FootL',5.5],['LowerLegR','FootR',5.5]];
export function createLimbCapsules(THREE,root,scale=1){
  let bones=null;
  const list=LIMBS.map(([,,r])=>({a:new THREE.Vector3(),b:new THREE.Vector3(),r:r*scale}));
  return ()=>{
    if(!bones){
      const found={};root.traverse(o=>{if(o.isBone)found[o.name]=o;});
      if(!LIMBS.every(([a,b])=>found[a]&&found[b]))return null;
      bones=LIMBS.map(([a,b])=>[found[a],found[b]]);
    }
    bones.forEach(([a,b],i)=>{a.getWorldPosition(list[i].a);b.getWorldPosition(list[i].b);});
    return list;
  };
}

// Carry free rope nodes out of those capsules, all to the same side, so the rope runs round his hips and legs instead
// of through them. The two attachment points stay.
export function clearLimbs(nodes,limbs,margin=2.5){
  const start=nodes[0],hips=limbs[0].a,last=nodes.length-1;
  // Across the chord, towards the side of him the rope already passes: beside him for a dog behind, round the front
  // or back for a dog on the other side.
  const tip=nodes[last];
  let sx=-(tip.z-start.z),sz=tip.x-start.x;
  const sl=Math.hypot(sx,sz);if(!(sl>0))return nodes;
  sx/=sl;sz/=sl;
  if(sx*((start.x+tip.x)/2-hips.x)+sz*((start.z+tip.z)/2-hips.z)<0){sx=-sx;sz=-sz;}
  // How far sideways a point must go to leave a capsule.
  const out=(px,py,pz,{a,b,r})=>{
    const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z,len=x*x+y*y+z*z;
    const t=len?Math.max(0,Math.min(1,((px-a.x)*x+(py-a.y)*y+(pz-a.z)*z)/len)):0;
    const vx=px-a.x-x*t,vy=py-a.y-y*t,vz=pz-a.z-z*t,R=r+margin,c=vx*vx+vy*vy+vz*vz-R*R;
    if(c>=0)return 0;
    const along=vx*sx+vz*sz;
    return -along+Math.sqrt(along*along-c);
  };
  const aside=new Float64Array(last+1);
  const push=(i,move)=>{if(i>0&&i<last){nodes[i].x+=sx*move;nodes[i].z+=sz*move;aside[i]+=move;}};
  for(let pass=0;pass<4;pass++){
    for(let i=1;i<last;i++)for(const limb of limbs)push(i,out(nodes[i].x,nodes[i].y,nodes[i].z,limb));
    // The straight piece between two nodes can still cross a leg: move both of its ends.
    for(let i=0;i<last;i++)for(const limb of limbs){
      const p=nodes[i],q=nodes[i+1],move=out((p.x+q.x)/2,(p.y+q.y)/2,(p.z+q.z)/2,limb);
      if(!move)continue;
      const both=i>0&&i+1<last?1:2;
      push(i,move*both);push(i+1,move*both);
    }
  }
  // Pushed alone, those nodes make a sharp kink beside his hand. A rope under tension leaves in one line: no node lies
  // nearer than the straight line between its neighbours (this only ever moves nodes further out).
  if(aside.some(v=>v>.01))for(let pass=0;pass<60;pass++){
    let most=0;
    for(let i=1;i<last;i++){const more=(aside[i-1]+aside[i+1])/2-aside[i];if(more>0){push(i,more);most=Math.max(most,more);}}
    if(most<.05)break;
  }
  return nodes;
}
