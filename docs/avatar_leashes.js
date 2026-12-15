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

function makeTubeGeometry(THREE, ringCount = 9, sides = 6) {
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
      const end = dogPoints[dogIndex], leashLength = handPoint.distanceTo(end), sag = Math.min(36, leashLength * 0.16);
      const centers = Array.from({ length:9 }, (_, i) => {
        const t = i / 8;
        return new THREE.Vector3().lerpVectors(handPoint, end, t).add(new THREE.Vector3(0, -Math.sin(Math.PI*t)*sag, 0));
      });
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
  return harness.localToWorld(new THREE.Vector3((Number(item.d)||58)*.082,(Number(item.h)||42)*.85+.55,0));
}

export function createWorldLeashes({THREE,scene,scale=1}) {
  const materials=[0x183b61,0xb7c84b].map(color=>new THREE.MeshStandardMaterial({color,roughness:.78}));
  const meshes=materials.map((material,i)=>{
    const mesh=new THREE.Mesh(makeTubeGeometry(THREE),material);
    mesh.name='world-leash-'+(i?'sara':'maji');mesh.visible=false;mesh.frustumCulled=false;scene.add(mesh);return mesh;
  });
  const hide=()=>meshes.forEach(mesh=>{mesh.visible=false;});
  function update({hands,tips,taut=[],amounts=[]}={}) {
    if(!hands||!tips||[...hands,...tips].length!==4||[...hands,...tips].some(p=>!p||![p.x,p.y,p.z].every(Number.isFinite))){hide();return;}
    const assignment=matchLeashHands(hands,tips);
    meshes.forEach((mesh,i)=>{
      const amount=amounts[i]??1;
      if(amount<=0){mesh.visible=false;return;}
      const start=hands[assignment[i]],end=tips[i],sag=taut[i]?0:Math.min(36*scale,start.distanceTo(end)*.16);
      const centers=Array.from({length:9},(_,j)=>{
        const t=j/8*amount,p=new THREE.Vector3().lerpVectors(start,end,t);p.y-=Math.sin(Math.PI*t)*sag;return p;
      });
      updateTubeGeometry(mesh.geometry,centers,.74*scale);mesh.visible=true;
    });
  }
  function dispose(){hide();meshes.forEach(mesh=>{scene.remove(mesh);mesh.geometry.dispose();});materials.forEach(m=>m.dispose());}
  return {update,hide,meshes,dispose};
}
