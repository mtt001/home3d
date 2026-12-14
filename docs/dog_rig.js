/**
 * Sculpted, lightweight Jack Russell rigs for the home3d plan.
 * Coordinates and makeDogRig(THREE, item) are kept compatible with the plan.
 * The head faces local +X; pose.x/y are plan coordinates and heading is radians.
 * update(dt, pose) accepts an optional world-space viewTarget {x,z}.
 */
export function makeDogRig(THREE, item = {}) {
  const isSara = item.id === '狗-2' || /沙拉|莎拉|sala|sarah/i.test(item.name || '');
  const w = Number(item.w) || (isSara ? 23 : 24), length = Number(item.d) || (isSara ? 55 : 58);
  const h = Number(item.h) || 42;
  const white = 0xf7f4eb, tan = isSara ? 0xb4773c : 0xc69b70, darkTan = 0x96603b;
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
  const detailMat = new THREE.MeshStandardMaterial({ color: 0x201b18, roughness: 0.44 });
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const mix = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), clamp(t, 0, 1));
  function ellipsoid(parent, name, material, pos, scale, colorA = white, colorB = colorA) {
    const geo = new THREE.SphereGeometry(1, 10, 7), colors = [];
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
  const rings = [
    [-.39,.025,.025,.035],[-.38,.12,.10,.17],[-.365,.22,.17,.27],[-.29,.27,.20,.31],
    [-.15,.28,.19,.30],[0,.29,.195,.30],[.105,.33,.22,.32],[.19,.31,.245,.30],
    [.255,.20,.22,.23],[.28,.12,.13,.17],[.30,.025,.025,.035]
  ];
  const radial = 24;
  for (let j=0;j<rings.length;j++) {
    const [rx,ry,rz,rzScale] = rings[j];
    for (let i=0;i<=radial;i++) {
      const a=i/radial*Math.PI*2, sn=Math.sin(a), cs=Math.cos(a);
      const x=rx*length, y=h*(.52+ry*cs), z=w*rzScale*sn;
      verts.push(x,y,z);
      const c=new THREE.Color(white).multiplyScalar(.91+.11*Math.max(0,cs)+.025*Math.sin(i*2.4+j*4));
      cols.push(c.r,c.g,c.b);
      if(j<rings.length-1 && i<radial) { const k=j*(radial+1)+i; inds.push(k,k+1,k+radial+1,k+1,k+radial+2,k+radial+1); }
    }
  }
  const capStart=verts.length/3;
  verts.push(-.39*length,h*.52,0); cols.push(1,1,1);
  for(let i=0;i<radial;i++) { const k=i; inds.push(capStart,k+radial+1,k); }
  const capEnd=verts.length/3;
  verts.push(.30*length,h*.52,0); cols.push(1,1,1);
  const endRing=(rings.length-1)*(radial+1);
  for(let i=0;i<radial;i++) inds.push(capEnd,endRing+i,endRing+i+1);
  loftGeo.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));
  loftGeo.setAttribute('color',new THREE.Float32BufferAttribute(cols,3)); loftGeo.setIndex(inds); loftGeo.computeVertexNormals();
  furMesh(body,'sculpted-ribcage-waist-haunch-neck',loftGeo);
  // White brisket and a gently blended throat overlap the loft silhouette.
  ellipsoid(body,'white-chest',furMat,[length*.15,h*.49,0],[length*.10,h*.20,w*.27],white,white);
  for(let i=0;i<6;i++) {
    const side=i%2?1:-1, x=length*(.12+Math.floor(i/2)*.075);
    ellipsoid(body,`rough-ruff-lock-${i}`,furMat,[x,h*(.755-Math.floor(i/2)*.018),side*w*(.12+Math.floor(i/2)*.012)],[length*.032,h*.055,w*.035],white,white);
  }

  // Legs have hip/knee/ankle pivots; compact geometry keeps the feet planted at rest.
  const legs=[];
  for (const front of [true,false]) for (const side of [-1,1]) {
    const x=front ? length*.15 : -length*.265, z=side*w*.235;
    const hip=new THREE.Group(); hip.name=`${front?'front':'rear'}-${side<0?'near':'far'}-hip`;
    hip.position.set(x,h*.38,z); body.add(hip);
    ellipsoid(hip,`${hip.name}-upper`,furMat,[0,-h*.085,0],[w*.105,h*.145,w*.105],white,white);
    // A softly defined knee overlaps the tapered lower leg; the whole limb swings at its hip.
    ellipsoid(hip,`${hip.name}-lower`,furMat,[0,-h*.235,0],[w*.078,h*.12,w*.082],white,white);
    ellipsoid(hip,`${hip.name}-paw`,furMat,[w*.045,-h*.315,0],[w*.125,h*.052,w*.12],white,white);
    // Subtle toe lobes and cocoa paw pads are grouped under the foot pivot.
    for(let t=-1;t<=1;t++) ellipsoid(hip,`${hip.name}-toe-${t}`,furMat,[w*.12,-h*.32,t*w*.055],[w*.055,h*.032,w*.037],white,white);
    ellipsoid(hip,`${hip.name}-pads`,furMat,[w*.045,-h*.368,0],[w*.074,h*.012,w*.075],0x55463b,0x55463b);
    legs.push({hip,front,side});
  }

  // Tapered skull, sloped muzzle and a centered white blaze for Sarah.
  head.position.set(length*.235,h*.69,0);
  ellipsoid(head,'cranium',furMat,[length*.025,h*.095,0],[length*.145,h*.18,w*.30],white,white);
  ellipsoid(head,'short-rounded-muzzle',furMat,[length*.125,h*.005,0],[length*.065,h*.062,w*.17],white,white);
  for(const side of [-1,1]) for(let i=0;i<2;i++) {
    ellipsoid(head,`shaggy-beard-tuft-${side}-${i}`,furMat,[length*(.095+i*.035),h*(-.018-i*.012),side*w*(.11+i*.025)],[length*.035,h*.03,w*.035],white,white);
  }
  if(isSara) {
    ellipsoid(head,'brown-left-face',furMat,[length*.035,h*.125,-w*.23],[length*.10,h*.118,w*.075],tan,darkTan);
    ellipsoid(head,'brown-right-face',furMat,[length*.035,h*.125,w*.23],[length*.10,h*.118,w*.075],tan,darkTan);
    ellipsoid(head,'white-blaze',furMat,[length*.115,h*.13,0],[length*.11,h*.12,w*.085],white,white);
  } else {
    ellipsoid(head,'maggie-single-eye-tan-patch',furMat,[length*.04,h*.125,-w*.23],[length*.095,h*.12,w*.065],tan,0xdcc5a4);
  }
  // Thick triangular pinnae fold forward and droop from the skull.
  for(const side of [-1,1]) {
    const earGeometry=new THREE.BufferGeometry();
    const ex=-length*.015, ey=h*.15, ez=side*w*.265;
    const points=[ex,ey,ez, ex-length*.16,ey-h*.015,ez+side*w*.025, ex-length*.13,ey-h*.22,ez+side*w*.08];
    earGeometry.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
    const earColor=new THREE.Color(isSara?tan:0xd9bc99), earColors=[];
    for(let i=0;i<3;i++) earColors.push(earColor.r,earColor.g,earColor.b);
    earGeometry.setAttribute('color',new THREE.Float32BufferAttribute(earColors,3));
    earGeometry.setIndex(side>0?[0,1,2]:[0,2,1]); earGeometry.computeVertexNormals();
    furMesh(head,`folded-triangle-ear-${side}`,earGeometry).material=furMat;
    // Eyes sit high on the muzzle-facing plane with visible wet catchlights.
    ellipsoid(head,`glossy-eye-${side}`,detailMat,[length*.08,h*.14,side*w*.276],[w*.052,w*.054,w*.04],0x181614,0x181614);
    ellipsoid(head,`eye-white-catchlight-${side}`,furMat,[length*.092,h*.163,side*w*.31],[w*.019,w*.02,w*.014],0xffffff,0xffffff);
  }
  ellipsoid(head,'soft-black-nose',detailMat,[length*.195,h*.035,0],[w*.066,h*.052,w*.095],0x171512,0x171512);
  // Nose bridge seam and mouth corners use very small dark details.
  ellipsoid(head,'mouth-line',detailMat,[length*.155,-h*.012,0],[length*.045,h*.008,w*.012],0x312522,0x312522);
  ellipsoid(head,'visible-pink-tongue',furMat,[length*.14,-h*.048,0],[length*.035,h*.032,w*.045],0xe8879a,0xc85a73);
  for(const side of [-1,1]) ellipsoid(head,`mouth-corner-${side}`,detailMat,[length*.13,-h*.016,side*w*.07],[w*.016,h*.012,w*.012],0x312522,0x312522);

  // Tapered, curved tube tail is articulated by the named tail group.
  const tail=new THREE.Group(); tail.name='tail'; tail.position.set(-length*.34,h*.58,0); body.add(tail);
  function tailTube(points,radius,name) {
    const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
    const geometry=new THREE.TubeGeometry(curve,10,radius,6,false);
    const position=geometry.attributes.position;
    for(let i=0;i<position.count;i++) { const t=Math.floor(i/7)/10; const scale=1-t*.82; position.setXYZ(i,position.getX(i)*scale,position.getY(i)*scale,position.getZ(i)*scale); }
    geometry.computeVertexNormals(); furMesh(tail,name,geometry);
  }
  tailTube([[0,0,0],[-length*.025,h*.08,0],[-length*.04,h*.18,isSara?w*.025:0],[-length*.015,h*.27,isSara?w*.035:0]],w*.065,'curved-white-tail');
  if(!isSara) ellipsoid(tail,'full-tail-puff',furMat,[-length*.025,h*.17,0],[w*.075,h*.12,w*.075],white,white);
  else ellipsoid(tail,'tiny-tan-tail-base',furMat,[-length*.012,h*.025,0],[w*.06,h*.04,w*.055],tan,tan);

  // Flat harness ribbons follow the shoulder and chest. No oversized torus.
  const straps=new THREE.Group(); straps.name='close-fitting-harness'; body.add(straps);
  const ribbon=(name,a,b,width,depth) => {
    const d=new THREE.Vector3().subVectors(new THREE.Vector3(...b),new THREE.Vector3(...a));
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(width,d.length(),depth),strapMat); mesh.name=name;
    mesh.position.copy(new THREE.Vector3(...a).add(new THREE.Vector3(...b)).multiplyScalar(.5));
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize()); mesh.castShadow=true; straps.add(mesh); return mesh;
  };
  const cx=length*.145, shoulderZ=w*.245;
  ribbon('dorsal-webbing',[cx,h*.79,0],[cx-length*.035,h*.805,0],w*.105,1.5);
  // Slim side straps and chest yoke, one pair each side.
  for(const side of [-1,1]) {
    ribbon(`side-webbing-${side}`,[cx,h*.78,side*w*.08],[cx+length*.015,h*.43,side*shoulderZ],w*.075,1.35);
    ribbon(`chest-webbing-${side}`,[cx+length*.015,h*.43,side*shoulderZ],[cx+length*.055,h*.47,0],w*.07,1.35);
  }
  ellipsoid(straps,'small-back-buckle',strapMat,[cx-length*.005,h*.816,0],[w*.07,1.15,w*.052],harnessColor,harnessColor);
  // Ribbons sit just beyond the body profile so each side is visible.
  for(const side of [-1,1]) {
    ribbon(`outer-side-strap-${side}`,[cx,h*.79,side*w*.29],[cx-length*.015,h*.43,side*w*.285],w*.08,1.8);
    const trim=new THREE.Mesh(new THREE.BoxGeometry(w*.035,h*.31,1.9),trimMat); trim.name=`harness-trim-${side}`;
    trim.position.set(cx-length*.005,h*.61,side*w*.301); straps.add(trim);
  }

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
      const mesh=new THREE.Mesh(merged,material); mesh.name=`${group.name}-merged-${meshes[0].name}`;
      mesh.castShadow=mesh.receiveShadow=true;
      for(const old of meshes) { group.remove(old); old.geometry.dispose(); }
      group.add(mesh);
    }
  }
  const mergeTree=(group)=>{ for(const child of [...group.children]) if(child.isGroup) mergeTree(child); mergeLocalMeshes(group); };
  mergeTree(root);

  let elapsed=0, gaitPhase=0, lookYaw=0;
  const update=(dtSeconds=0,pose={})=>{
    const dt=Number.isFinite(dtSeconds)?clamp(dtSeconds,0,.5):0;
    const state=['walk','rest','eat','chase','idle'].includes(pose.state)?pose.state:'idle';
    const speed=Number.isFinite(pose.speed)?Math.max(0,pose.speed):0;
    elapsed+=dt;
    gaitPhase=Number.isFinite(pose.phase)?pose.phase:gaitPhase+dt*(speed>0?speed*(state==='chase'?4.2:3.2):1.45);
    if(Number.isFinite(pose.x)) root.position.x=pose.x;
    if(Number.isFinite(pose.y)) root.position.z=pose.y;
    if(Number.isFinite(pose.heading)) root.rotation.y=-pose.heading;
    const moving=state==='walk'||state==='chase', gait=gaitPhase;
    const stride=clamp(speed/(state==='chase'?72:56),.38,1.2), swing=(state==='chase'?.48:.34)*stride;
    legs.forEach((leg,i)=>{
      const offset=(i%2)*Math.PI+(leg.front?0:Math.PI), s=Math.sin(gait+offset);
      leg.hip.rotation.z=moving?s*swing:0;
      if(state==='rest') leg.hip.rotation.z=leg.front?-.82:.92;
    });
    // Idle breathing and a quiet wag continue when brain phase or movement stops.
    body.position.y=(state==='rest'?-h*.11:0)+Math.sin(elapsed*1.65)*h*.004 + (moving?Math.abs(Math.sin(gait*2))*h*.009:0);
    body.rotation.z=state==='rest'?-.08:moving?Math.sin(gait*2)*.018:0;
    head.rotation.z=(state==='eat'?-.30:state==='rest'?.18:Math.sin(elapsed*.72)*.018);
    head.position.y=(state==='eat'?h*.58:state==='rest'?h*.65:h*.69)+Math.sin(elapsed*1.65)*h*.0025;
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
