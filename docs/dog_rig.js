/**
 * Sculpted, lightweight Jack Russell rigs for the home3d plan.
 * Coordinates and makeDogRig(THREE, item) are kept compatible with the plan.
 * The head faces local +X; pose.x/y are plan coordinates and heading is radians.
 * update(dt, pose) accepts an optional world-space viewTarget {x,z}.
 */
export function makeDogRig(THREE, item = {}) {
  const isSara = item.id === '狗-2' || /莎拉|沙拉|sala|sarah/i.test(item.name || '');
  const w = Number(item.w) || (isSara ? 23 : 24), length = Number(item.d) || (isSara ? 55 : 58);
  const h = Number(item.h) || 42;
  const white = 0xf7f4eb, tan = isSara ? 0x9a6037 : 0xd8bd98, darkTan = 0x70452c;
  const harnessColor = isSara ? 0xb7c84b : 0x123b61;
  const trimColor = isSara ? 0xef7693 : 0x22b9a5;
  const root = new THREE.Group();
  root.name = `dog-rig-${item.id || item.name || 'dog'}`;
  root.userData.isDog = true;
  const body = new THREE.Group(); body.name = 'body'; root.add(body);
  const head = new THREE.Group(); head.name = 'head'; body.add(head);
  const furMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.94 });
  const strapMat = new THREE.MeshStandardMaterial({ color: harnessColor, roughness: 0.83 });
  const trimMat = new THREE.MeshStandardMaterial({ color: trimColor, roughness: 0.72 });
  const detailMat = new THREE.MeshStandardMaterial({ color: 0x321b13, roughness: 0.18 });
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const mix = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), clamp(t, 0, 1));
  const smooth=(a,b,x)=>{ const t=clamp((x-a)/(b-a),0,1); return t*t*(3-2*t); };
  const spot=(x,z,cx,cz,rx,rz,seed)=>{
    const angle=Math.atan2(z-cz,x-cx);
    const wobble=1+.10*Math.sin(angle*3+seed)+.055*Math.sin(angle*5-seed*1.7)+.035*Math.cos(angle*8+seed);
    const d=Math.sqrt(((x-cx)/rx)**2+((z-cz)/rz)**2)/wobble;
    return 1-smooth(.84,1.10,d);
  };
  function ellipsoid(parent, name, material, pos, scale, colorA = white, colorB = colorA, segments = 8, rings = 6) {
    const geo = new THREE.SphereGeometry(1, segments, rings), colors = [];
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), x = p.getX(i), z = p.getZ(i);
      const shade = 0.94 + 0.08 * Math.max(0, y) + 0.035 * Math.sin(x * 11 + z * 7);
      const c = mix(colorA, colorB, clamp((x + 1) * 0.5, 0, 1)).multiplyScalar(shade);
      colors.push(c.r, c.g, c.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const mesh = new THREE.Mesh(geo, material); mesh.name = name;
    mesh.position.set(...pos); mesh.scale.set(...scale); mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh); return mesh;
  }
  function furMesh(parent, name, geometry) {
    const mesh = new THREE.Mesh(geometry, furMat); mesh.name = name; mesh.castShadow = mesh.receiveShadow = true; parent.add(mesh); return mesh;
  }
  // Hand-shaped ring loft: broad rib cage, tucked waist, rounded haunches and a rising neck.
  const loftGeo = new THREE.BufferGeometry(), verts = [], cols = [], inds = [];
  const baseRings = [
    [-.39,.025,.025,.035],[-.38,.12,.10,.17],[-.365,.22,.17,.27],[-.29,.27,.20,.31],
    [-.15,.28,.19,.30],[0,.29,.195,.30],[.105,.33,.22,.32],[.19,.31,.245,.30],
    [.255,.20,.22,.23],[.28,.12,.13,.17],[.30,.025,.025,.035]
  ];
  const rings = isSara ? baseRings : (() => {
    const result=[];
    const cuts=[0,0,2,2,2,2,1,0,0,0];
    for(let i=0;i<baseRings.length-1;i++) {
      const a=baseRings[i], b=baseRings[i+1]; result.push(a);
      for(let n=1;n<=cuts[i];n++) result.push(a.map((v,k)=>v+(b[k]-v)*n/(cuts[i]+1)));
    }
    result.push(baseRings.at(-1));
    return result;
  })();
  const radial = 18;
  for (let j=0;j<rings.length;j++) {
    const [rx,ry,rz,rzScale] = rings[j];
    for (let i=0;i<=radial;i++) {
      const a=i/radial*Math.PI*2, sn=Math.sin(a), cs=Math.cos(a);
      const x=rx*length, y=h*(.52+ry*cs), z=w*rzScale*sn;
      verts.push(x,y,z);
      const shade=.91+.11*Math.max(0,cs)+.025*Math.sin(i*2.4+j*4);
      const rearSpot=spot(x/length,z/(w*.32),-.235,.60,.115,.53,1.1);
      const shoulderSpot=spot(x/length,z/(w*.32),.035,-.60,.105,.38,2.4);
      const brownAmount=isSara?0:Math.max(rearSpot,shoulderSpot);
      const c=new THREE.Color(white).lerp(new THREE.Color(0x95603c),brownAmount*.96).multiplyScalar(shade);
      cols.push(c.r,c.g,c.b);
      if(j<rings.length-1 && i<radial) { const k=j*(radial+1)+i; inds.push(k,k+1,k+radial+1,k+1,k+radial+2,k+radial+1); }
    }
  }
  const capStart=verts.length/3;
  verts.push(-.39*length,h*.52,0); cols.push(1,1,1);
  for(let i=0;i<radial;i++) { const k=i; inds.push(capStart,k+1,k); }
  const capEnd=verts.length/3;
  verts.push(.30*length,h*.52,0); cols.push(1,1,1);
  const endRing=(rings.length-1)*(radial+1);
  for(let i=0;i<radial;i++) inds.push(capEnd,endRing+i,endRing+i+1);
  loftGeo.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));
  loftGeo.setAttribute('color',new THREE.Float32BufferAttribute(cols,3)); loftGeo.setIndex(inds); loftGeo.computeVertexNormals();
  furMesh(body,'sculpted-ribcage-waist-haunch-neck',loftGeo);
  // A compact bean silhouette keeps the torso short and rounded in front and side views.
  body.scale.x = 0.72;

  // Legs have hip/knee/ankle pivots; compact geometry keeps the feet planted at rest.
  const legs=[];
  for (const front of [true,false]) for (const side of [-1,1]) {
    const x=front ? length*.15 : -length*.265, z=side*w*.235;
    const hip=new THREE.Group(); hip.name=`${front?'front':'rear'}-${side<0?'near':'far'}-hip`;
    hip.position.set(x,h*.38,z); body.add(hip);
    ellipsoid(hip,`${hip.name}-upper`,furMat,[0,-h*.085,0],[w*.13,h*.155,w*.13],white,white);
    // A softly defined knee overlaps the tapered lower leg; the whole limb swings at its hip.
    ellipsoid(hip,`${hip.name}-lower`,furMat,[0,-h*.235,0],[w*.10,h*.13,w*.105],white,white);
    ellipsoid(hip,`${hip.name}-paw`,furMat,[w*.045,-h*.315,0],[w*.145,h*.065,w*.14],white,white);
    // Paw undersides stay fur colored; no exposed dark pads.
    // Compact toe lobes stay grouped under the moving foot pivot.
    for(let t=-1;t<=1;t++) ellipsoid(hip,`${hip.name}-toe-${t}`,furMat,[w*.12,-h*.32,t*w*.055],[w*.048,h*.030,w*.036],white,white);
    legs.push({hip,front,side});
  }

  // Chibi head in centimeters, facing +X. The broad skull carries its painted
  // markings in vertex colors so patches cannot float away from the coat.
  head.position.set(length*.235,h*.69,0);
  head.scale.set(1.45,1.18,1.3);
  const skullGeo=new THREE.SphereGeometry(1,28,18), skullColors=[];
  const skullPos=skullGeo.attributes.position;
  for(let i=0;i<skullPos.count;i++) {
    const x=skullPos.getX(i)*9.85, y=skullPos.getY(i)*8.4+4, z=skullPos.getZ(i)*9.36;
    let color=new THREE.Color(white);
    if(isSara && y>1 && x>0.8 && Math.abs(z)>1.65) color.set(tan);
    if(!isSara && x>0.8 && Math.hypot((z+4)/4.4,(y-4)/5.5)<1) color.set(0xb87d50);
    const light=.97+.035*Math.max(0,skullPos.getY(i)); color.multiplyScalar(light);
    skullColors.push(color.r,color.g,color.b);
  }
  skullGeo.setAttribute('color',new THREE.Float32BufferAttribute(skullColors,3));
  const skull=new THREE.Mesh(skullGeo,furMat); skull.name='painted-chibi-skull'; skull.position.set(1.45,4,0); skull.scale.set(9.85,8.4,9.36); skull.castShadow=skull.receiveShadow=true; head.add(skull);
  // Brown rounded drooping triangles are vertex-painted so no part of an ear
  // can disappear into the white coat material.
  for(const side of [-1,1]) {
    const earGeo=new THREE.SphereGeometry(1,14,10), p=earGeo.attributes.position;
    const earColors=[];
    const earBase=new THREE.Color(isSara?0x774025:0xb57b4d), earTip=new THREE.Color(isSara?0x99522d:0xd2a375);
    for(let i=0;i<p.count;i++) {
      const yy=p.getY(i), xx=p.getX(i), zz=p.getZ(i);
      p.setZ(i,zz*(.9+.32*yy)-side*.52*yy);
      p.setX(i,xx*(.90+.28*yy)-.28*yy);
      const c=earBase.clone().lerp(earTip,(yy+1)*.5);
      earColors.push(c.r,c.g,c.b);
    }
    earGeo.setAttribute('color',new THREE.Float32BufferAttribute(earColors,3));
    earGeo.computeVertexNormals();
    const ear=new THREE.Mesh(earGeo,furMat); ear.name=`rounded-floppy-ear-${side}`;
    ear.position.set(2.8,5.1,side*9.1); ear.scale.set(4.7,6.6,3.35); ear.castShadow=ear.receiveShadow=true; head.add(ear);
  }
  // White rounded cheek/muzzle puffs fill the lower face without whisker spikes.
  for(const side of [-1,1]) {
    ellipsoid(head,`white-cheek-muzzle-${side}`,furMat,[11,.6,side*1.45],[2.6,2.2,2.4],white,white,12,8);
    ellipsoid(head,`glossy-eye-${side}`,detailMat,[10.3,3.9,side*4.1],[1.22,2.10,1.95],0x321b13,0x321b13,14,9);
    ellipsoid(head,`eye-white-catchlight-${side}`,furMat,[11.42,4.60,side*4.1],[.52,.55,.52],0xffffff,0xffffff,8,6);
    ellipsoid(head,`eye-white-catchlight-small-${side}`,furMat,[11.42,3.32,side*4.1],[.27,.29,.27],0xffffff,0xffffff,8,6);
    ellipsoid(head,`soft-pink-blush-${side}`,furMat,[9,1.3,side*5.4],[1.1,.58,.34],0xf2a0a0,0xe97f8b,10,7);
  }
  // Sarah's central blaze remains white as part of the directly painted skull.
  // Forward muzzle, petite button nose, and a readable curved smile.
  ellipsoid(head,'white-front-muzzle',furMat,[12.0,1.0,0],[2.65,2.15,2.6],white,white,14,9);
  ellipsoid(head,'small-round-nose',detailMat,[14.58,1.55,0],[1,1,1.38],0x321b13,0x321b13,12,8);
  for(const side of [-1,1]) {
    const smileCurve=new THREE.CatmullRomCurve3([[14.67,.55,0],[14.24,-.16,side*.9],[13.71,.16,side*1.85],[13.42,.66,side*2.25]].map(p=>new THREE.Vector3(...p)));
    const smile=new THREE.Mesh(new THREE.TubeGeometry(smileCurve,16,.17,8,false),detailMat); smile.name=`curved-happy-smile-${side}`; head.add(smile);
  }
  ellipsoid(head,'small-pink-tongue',furMat,[14.0,-.68,0],[.48,.62,.52],0xe8879a,0xc85a73,10,7);

  // Smooth plush tail: a rounded, tapering sweep ending in a soft ball.
  const tail=new THREE.Group(); tail.name='tail'; tail.position.set(-length*.34,h*.58,0); body.add(tail);
  const tailCurve=new THREE.CatmullRomCurve3([[0,0,0],[-2.2,4.8,0],[-2.5,10.2,0],[-.5,14.2,0]].map(p=>new THREE.Vector3(...p)));
  const tailGeo=new THREE.TubeGeometry(tailCurve,12,2.4,6,false), tailPos=tailGeo.attributes.position;
  for(let i=0;i<tailPos.count;i++) {
    const ring=Math.floor(i/7), t=ring/12, center=tailCurve.getPointAt(t);
    const shrink=1-.48*t, delta=new THREE.Vector3(tailPos.getX(i)-center.x,tailPos.getY(i)-center.y,tailPos.getZ(i)-center.z).multiplyScalar(shrink);
    tailPos.setXYZ(i,center.x+delta.x,center.y+delta.y,center.z+delta.z);
  }
  tailGeo.computeVertexNormals(); furMesh(tail,'smooth-plush-tapered-tail',tailGeo);
  ellipsoid(tail,'rounded-tail-tip',furMat,[-.5,14.2,0],[1.28,1.28,1.28],white,white,14,10);

  // Bright fitted side-V webbing. The accent runs 1.5 cm outside the strap
  // so its teal/pink edge remains visible against the coat from side view.
  const straps=new THREE.Group(); straps.name='close-fitting-harness'; body.add(straps);
  const tube=(name,points,radius,material,taperEnds=false)=>{
    const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
    const geometry=new THREE.TubeGeometry(curve,10,radius,5,false);
    if(taperEnds) {
      const position=geometry.attributes.position, radial=6, rings=11;
      for(let ring=0;ring<rings;ring++) {
        const t=ring/(rings-1), factor=Math.min(1,t/.22,(1-t)/.22), center=curve.getPointAt(t);
        for(let j=0;j<radial;j++) { const i=ring*radial+j, v=new THREE.Vector3().fromBufferAttribute(position,i); v.sub(center).multiplyScalar(factor).add(center); position.setXYZ(i,v.x,v.y,v.z); }
      }
      geometry.computeVertexNormals();
    }
    const mesh=new THREE.Mesh(geometry,material);
    mesh.name=name; mesh.castShadow=mesh.receiveShadow=true; straps.add(mesh); return mesh;
  };
  for(const side of [-1,1]) {
    const path=[[-5,33,0],[-5,32,4],[0,23,7.6],[10,19,7],[15.35,18.5,4.5],[17.05,18,-.18]]
      .map(([x,y,z])=>[x*length/58,y*h/42,z*side*w/24]);
    tube(`fitted-side-v-strap-${side}`,path,1.65,strapMat);
    const accentPath=path.slice(1,-1).map(([x,y,z],i)=>[x,y,z+side*(i===0||i===3?.85:1.5)*w/24]);
    tube(`visible-side-v-accent-${side}`,accentPath,.72,trimMat,true);
  }
  tube('dorsal-connecting-strap',[[-5,33,0],[-2,34,0],[2,34,0],[6,27,0]].map(([x,y,z])=>[x*length/58,y*h/42,z]),1.8,strapMat);
  const chestDownstroke=[[17.05,18,0],[16,15.2,0],[12,11,0]].map(([x,y,z])=>[x*length/58,y*h/42,z]);
  tube('center-chest-downstroke',chestDownstroke,1.28,strapMat);
  ellipsoid(straps,'small-back-buckle',trimMat,[1.8*length/58,34.4*h/42,0],[1.0,.65,.85],trimColor,trimColor,14,9);
  ellipsoid(straps,'front-chest-trim-buckle',trimMat,[17.95*length/58,18*h/42,0],[1.15,1.32,1.35],trimColor,trimColor,8,5);

  // Merge static meshes sharing a material inside each articulated segment.
  // This preserves independent hips, knees, head and tail while keeping calls low.
  function mergeLocalMeshes(group) {
    const buckets=new Map();
    for(const child of [...group.children]) if(child.isMesh && child.geometry) {
      const list=buckets.get(child.material)||[]; list.push(child); buckets.set(child.material,list);
    }
    for(const [material,meshes] of buckets) {
      if(meshes.length<2) continue;
      const positions=[], normals=[], colors=[], indices=[]; let offset=0;
      for(const mesh of meshes) {
        const g=mesh.geometry.clone();
        g.applyMatrix4(new THREE.Matrix4().compose(mesh.position,mesh.quaternion,mesh.scale));
        const p=g.attributes.position, n=g.attributes.normal, c=g.attributes.color;
        for(let i=0;i<p.count;i++) {
          positions.push(p.getX(i),p.getY(i),p.getZ(i));
          normals.push(n.getX(i),n.getY(i),n.getZ(i));
          if(c) colors.push(c.getX(i),c.getY(i),c.getZ(i));
          else if(meshes.some(m=>m.geometry.attributes.color)) colors.push(1,1,1);
        }
        const ix=g.index;
        if(ix) for(let i=0;i<ix.count;i++) indices.push(ix.getX(i)+offset);
        else for(let i=0;i<p.count;i++) indices.push(i+offset);
        offset+=p.count; g.dispose();
      }
      const merged=new THREE.BufferGeometry();
      merged.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
      merged.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
      if(colors.length) merged.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
      merged.setIndex(indices);
      const mesh=new THREE.Mesh(merged,material); mesh.name=`${group.name}-merged-${meshes[0].name}`; mesh.userData.mergedSources=meshes.map(old=>old.name);
      mesh.castShadow=mesh.receiveShadow=true;
      for(const old of meshes) { group.remove(old); old.geometry.dispose(); }
      group.add(mesh);
    }
  }
  const mergeTree=(group)=>{ for(const child of [...group.children]) if(child.isGroup) mergeTree(child); mergeLocalMeshes(group); };
  mergeTree(root);

  let elapsed=0, gaitPhase=0, lookYaw=0;
  // Blend a compact set of joint targets so every brain state can transition
  // without adding meshes, materials, or per-frame allocations.
  const pivotY=h*.52, baseHip=legs.map(({hip})=>hip.position.clone());
  const poseTargets={
    stand:{bodyY:0,bodyZ:0,front:0,rear:0},
    down:{bodyY:-h*.20,bodyZ:-.025,front:1.25,rear:.92},
    sit:{bodyY:-h*.035,bodyZ:.42,front:0,rear:1.12},
    stretch:{bodyY:-h*.07,bodyZ:-.24,front:1.18,rear:-.25},
  };
  const setBodyPose=(y,z)=>{body.rotation.z=z;body.position.set(Math.sin(z)*pivotY,y+pivotY*(1-Math.cos(z)),0);};
  const minLegY=hip=>{
    root.updateMatrixWorld(true);let min=Infinity;
    hip.traverse(mesh=>{if(!mesh.isMesh)return;const p=mesh.geometry.attributes.position,point=new THREE.Vector3();for(let i=0;i<p.count;i++){point.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld);min=Math.min(min,point.y);}});
    return min;
  };
  const floorOffsets={};
  for(const [state,target] of Object.entries(poseTargets)){
    setBodyPose(target.bodyY,target.bodyZ);
    floorOffsets[state]=legs.map((leg,i)=>{leg.hip.position.copy(baseHip[i]);leg.hip.rotation.z=leg.front?target.front:target.rear;return -minLegY(leg.hip)+.25;});
  }
  legs.forEach((leg,i)=>{leg.hip.position.copy(baseHip[i]);leg.hip.rotation.z=0;});setBodyPose(0,0);root.updateMatrixWorld(true);
  let poseBlend={bodyY:0,bodyZ:0,headZ:0,headY:h*.69,front:0,rear:0};
  const footOffsets=legs.map(()=>0);
  const update=(dtSeconds=0,pose={})=>{
    const dt=Number.isFinite(dtSeconds)?clamp(dtSeconds,0,.5):0;
    const state=['walk','rest','sit','down','stretch','eat','chase','idle','stand'].includes(pose.state)?pose.state:'stand';
    const speed=Number.isFinite(pose.speed)?Math.max(0,pose.speed):0;
    elapsed+=dt;
    gaitPhase=Number.isFinite(pose.phase)?pose.phase:gaitPhase+dt*(speed>0?speed*(state==='chase'?4.2:3.2):1.45);
    if(Number.isFinite(pose.x)) root.position.x=pose.x;
    if(Number.isFinite(pose.y)) root.position.z=pose.y;
    if(Number.isFinite(pose.heading)) root.rotation.y=-pose.heading;
    const moving=state==='walk'||state==='chase', gait=gaitPhase;
    const stride=clamp(speed/(state==='chase'?72:56),.38,1.2), swing=(state==='chase'?.48:.34)*stride;
    const stretchAmount=state==='stretch'?1:0;
    const posed=poseTargets[state==='rest'?'down':state]||poseTargets.stand;
    const targets={
      bodyY:state==='stretch'?posed.bodyY*stretchAmount:posed.bodyY,
      bodyZ:state==='stretch'?posed.bodyZ*stretchAmount:posed.bodyZ,
      headZ:state==='eat'?-.30:state==='down'?.08:state==='sit'?.04:state==='stretch'?.10*stretchAmount:0,
      headY:state==='eat'?h*.58:state==='down'?h*.67:state==='sit'?h*.66:state==='stretch'?h*(.66+.08*stretchAmount):h*.69,
      front:state==='stretch'?posed.front*stretchAmount:posed.front,
      rear:state==='stretch'?posed.rear*stretchAmount:posed.rear,
    };
    const blend=1-Math.exp(-dt*4.2);
    for(const key of Object.keys(poseBlend)) poseBlend[key]+=(targets[key]-poseBlend[key])*blend;
    if(pose.standImmediate){poseBlend.bodyY=poseBlend.bodyZ=poseBlend.headZ=poseBlend.front=poseBlend.rear=0;poseBlend.headY=h*.69;footOffsets.forEach((_,i)=>footOffsets[i]=floorOffsets.stand[i]);}
    const floorState=state==='rest'?'down':state;
    const offsets=floorOffsets[floorState]||floorOffsets.stand;
    legs.forEach((leg,i)=>{
      const offset=(i%2)*Math.PI+(leg.front?0:Math.PI), s=Math.sin(gait+offset);
      leg.hip.rotation.z=moving?s*swing:0;
      if(!moving) leg.hip.rotation.z=leg.front?poseBlend.front:poseBlend.rear;
      footOffsets[i]+=(offsets[i]-footOffsets[i])*blend;
      leg.hip.position.y=baseHip[i].y+footOffsets[i]-Math.sin(elapsed*1.65)*h*.004;
    });
    // Idle breathing and a quiet wag continue when brain phase or movement stops.
    const bodyZ=moving?Math.sin(gait*2)*.018:poseBlend.bodyZ;
    setBodyPose(poseBlend.bodyY+Math.sin(elapsed*1.65)*h*.004+(moving?Math.abs(Math.sin(gait*2))*h*.009:0),bodyZ);
    head.rotation.z=poseBlend.headZ+Math.sin(elapsed*.72)*.008;
    head.position.y=poseBlend.headY+Math.sin(elapsed*1.65)*h*.0025;
    const target=pose.viewTarget;
    let desired=0;
    if(target && Number.isFinite(target.x) && Number.isFinite(target.z)) {
      const dx=target.x-root.position.x, dz=target.z-root.position.z;
      const distance=Math.hypot(dx,dz);
      if(distance>1 && distance<420) {
        const worldAngle=Math.atan2(-dz,dx), local=worldAngle-root.rotation.y;
        desired=clamp(Math.atan2(Math.sin(local),Math.cos(local)),-.72,.72);
      }
    }
    lookYaw+=(desired-lookYaw)*(1-Math.exp(-dt*4.5)); head.rotation.y=lookYaw+Math.sin(elapsed*.43)*.025;
    tail.rotation.z=(moving?Math.sin(gait)*.13:Math.sin(elapsed*2.0)*.24);
    tail.rotation.x=Math.sin(elapsed*2.55)*.17;
  };
  root.userData.update=update;
  return {root,update};
}
