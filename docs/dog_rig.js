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
  const baseRings = [
    [-.39,.025,.025,.035],[-.38,.12,.10,.17],[-.365,.22,.17,.27],[-.29,.27,.20,.31],
    [-.15,.28,.19,.30],[0,.29,.195,.30],[.105,.33,.22,.32],[.19,.31,.245,.30],
    [.255,.20,.22,.23],[.28,.12,.13,.17],[.30,.025,.025,.035]
  ];
  // Maggie's coat gets extra longitudinal samples so the organic color edges stay soft.
  const rings = isSara ? baseRings : (() => {
    const result = [];
    for (let i=0;i<baseRings.length-1;i++) {
      const a=baseRings[i], b=baseRings[i+1], cuts=i<2?2:1; result.push(a);
      for(let n=1;n<=cuts;n++) result.push(a.map((v,k)=>v+(b[k]-v)*n/(cuts+1)));
    }
    result.push(baseRings.at(-1));
    return result;
  })();
  const radial = 24;
  const smooth=(a,b,x)=>{ const t=clamp((x-a)/(b-a),0,1); return t*t*(3-2*t); };
  const spot=(x,z,cx,cz,rx,rz,seed)=>{
    const angle=Math.atan2(z-cz,x-cx);
    const wobble=1+.10*Math.sin(angle*3+seed)+.055*Math.sin(angle*5-seed*1.7)+.035*Math.cos(angle*8+seed);
    const d=Math.sqrt(((x-cx)/rx)**2+((z-cz)/rz)**2)/wobble;
    return 1-smooth(.84,1.10,d);
  };
  for (let j=0;j<rings.length;j++) {
    const [rx,ry,rz,rzScale] = rings[j];
    for (let i=0;i<=radial;i++) {
      const a=i/radial*Math.PI*2, sn=Math.sin(a), cs=Math.cos(a);
      const x=rx*length, y=h*(.52+ry*cs), z=w*rzScale*sn;
      verts.push(x,y,z);
      const shade=.91+.11*Math.max(0,cs)+.025*Math.sin(i*2.4+j*4);
      const surfaceZ=z/(w*.32), bodyX=x/length;
      const rearSpot=spot(bodyX,surfaceZ,-.235,.60,.115,.53,1.1);
      const shoulderSpot=spot(bodyX,surfaceZ,.035,-.60,.105,.38,2.4);
      const brownAmount=isSara?0:Math.max(rearSpot,shoulderSpot);
      const c=new THREE.Color(white).lerp(new THREE.Color(0x95603c),brownAmount*.96).multiplyScalar(shade);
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
    ellipsoid(head,'brown-left-face',furMat,[length*.092,h*.134,-w*.17],[length*.071,h*.126,w*.11],tan,darkTan);
    ellipsoid(head,'brown-right-face',furMat,[length*.092,h*.134,w*.17],[length*.071,h*.126,w*.11],tan,darkTan);
  } else {
    ellipsoid(head,'maggie-single-eye-tan-patch',furMat,[length*.092,h*.134,-w*.17],[length*.071,h*.126,w*.11],0x95603c,0xc9a178);
  }
  // Closed, plump pinnae hang from the cranium and taper into darker tips.
  for(const side of [-1,1]) {
    const earGeometry=new THREE.BufferGeometry(), earVerts=[], earColors=[], earIndices=[];
    const earRings=[[-.028,.243,.17,.01,.012],[-.028,.23,.20,.065,.062],[-.025,.195,.269,.081,.072],[-.014,.133,.31,.068,.055],[.012,.064,.335,.042,.044],[.03,.032,.34,.008,.008]], radial=10;
    const baseColor=new THREE.Color(isSara?tan:0x95603c), tipColor=new THREE.Color(isSara?darkTan:0x68432f);
    for(let j=0;j<earRings.length;j++) {
      const [xc,yc,zc,xr,zr]=earRings[j], color=baseColor.clone().lerp(tipColor,j/(earRings.length-1));
      for(let i=0;i<radial;i++) {
        const a=i/radial*Math.PI*2;
        earVerts.push(length*(xc+xr*Math.cos(a)),h*yc,side*w*(zc+zr*Math.sin(a)));
        earColors.push(color.r,color.g,color.b);
        if(j<earRings.length-1) { const k=j*radial+i, n=j*radial+(i+1)%radial, m=(j+1)*radial+i, q=(j+1)*radial+(i+1)%radial; earIndices.push(k,n,m,n,q,m); }
      }
    }
    for(let i=1;i<radial-1;i++) earIndices.push(0,side>0?i+1:i,side>0?i:i+1);
    const end=(earRings.length-1)*radial;
    for(let i=1;i<radial-1;i++) earIndices.push(end,end+(side>0?i:i+1),end+(side>0?i+1:i));
    if(side<0) for(let i=0;i<earIndices.length;i+=3) [earIndices[i+1],earIndices[i+2]]=[earIndices[i+2],earIndices[i+1]];
    earGeometry.setAttribute('position',new THREE.Float32BufferAttribute(earVerts,3)); earGeometry.setAttribute('color',new THREE.Float32BufferAttribute(earColors,3));
    earGeometry.setIndex(earIndices); earGeometry.computeVertexNormals();
    furMesh(head,`plump-drooping-ear-${side}`,earGeometry);
  }
  for(const side of [-1,1]) {
    ellipsoid(head,`glossy-eye-${side}`,detailMat,[length*.147,h*.13,side*w*.171],[w*.055,w*.055,w*.055],0x181614,0x181614);
    ellipsoid(head,`eye-white-catchlight-${side}`,furMat,[length*.164,h*.147,side*w*.184],[w*.016,w*.016,w*.016],0xffffff,0xffffff);
  }
  ellipsoid(head,'soft-black-nose',detailMat,[length*.195,h*.035,0],[w*.066,h*.052,w*.095],0x171512,0x171512);
  // Dark curved smile sits on the exposed underside of the muzzle, beside the tongue.
  const smileMat=detailMat;
  for(const side of [-1,1]) {
    const smile=new THREE.CatmullRomCurve3([[length*.16,-h*.034,side*w*.035],[length*.155,-h*.052,side*w*.075],[length*.13,-h*.047,side*w*.11]].map(p=>new THREE.Vector3(...p)));
    const mesh=new THREE.Mesh(new THREE.TubeGeometry(smile,5,w*.008,5,false),smileMat); mesh.name=`curved-smile-${side}`; head.add(mesh);
  }
  ellipsoid(head,'visible-pink-tongue',furMat,[length*.14,-h*.065,0],[length*.035,h*.032,w*.045],0xe8879a,0xc85a73);

  // Tapered, curved tube tail is articulated by the named tail group.
  const tail=new THREE.Group(); tail.name='tail'; tail.position.set(-length*.34,h*.58,0); body.add(tail);
  function tailTube(points,radius,name) {
    const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
    const geometry=new THREE.TubeGeometry(curve,10,radius,6,false), frames=curve.computeFrenetFrames(10,false);
    const position=geometry.attributes.position;
    const colors=[];
    for(let i=0;i<position.count;i++) {
      const ring=Math.floor(i/7), t=ring/10, center=curve.getPointAt(t), angle=(i%7)/6*Math.PI*2;
      const delta=new THREE.Vector3().addScaledVector(frames.normals[ring],Math.cos(angle)).addScaledVector(frames.binormals[ring],Math.sin(angle)).multiplyScalar(radius*(1-.72*t));
      position.setXYZ(i,center.x+delta.x,center.y+delta.y,center.z+delta.z); colors.push(1,1,1);
    }
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3)); geometry.computeVertexNormals(); furMesh(tail,name,geometry);
  }
  tailTube([[0,0,0],[-length*.025,h*.12,0],[-length*.04,h*.29,isSara?w*.025:0],[length*.015,h*.44,isSara?w*.035:0]],w*.065,'curved-white-tail');
  if(!isSara) ellipsoid(tail,'full-tail-puff',furMat,[-length*.025,h*.17,0],[w*.075,h*.12,w*.075],white,white);
  else ellipsoid(tail,'tiny-tan-tail-base',furMat,[-length*.012,h*.025,0],[w*.06,h*.04,w*.055],tan,tan);

  // A close webbing loop follows the lofted ribcage, with narrow colored edge bands.
  const straps=new THREE.Group(); straps.name='close-fitting-harness'; body.add(straps);
  const cx=length*.082, bandWidth=3, loftY=h*.52, ry=h*.29, rz=w*.30, offset=.45, segments=24;
  const makeBand=(name,xCenter,width,material,extraOffset=offset)=>{
    const p=[], ix=[];
    for(let edge=0;edge<2;edge++) for(let i=0;i<segments;i++) {
      const a=i/segments*Math.PI*2, y=loftY+(ry+extraOffset)*Math.cos(a), z=(rz+extraOffset)*Math.sin(a);
      p.push(xCenter+(edge?width/2:-width/2),y,z);
    }
    for(let i=0;i<segments;i++) { const n=(i+1)%segments; ix.push(i,n,segments+i,n,segments+n,segments+i); }
    const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(p,3)); g.setIndex(ix); g.computeVertexNormals();
    const mesh=new THREE.Mesh(g,material); mesh.name=name; mesh.castShadow=mesh.receiveShadow=true; straps.add(mesh);
  };
  makeBand('ribcage-ellipse-webbing',cx,bandWidth,strapMat);
  makeBand('harness-colored-edge',cx-bandWidth/2+.55,1.1,trimMat,offset+.15);
  ellipsoid(straps,'small-back-buckle',strapMat,[cx,h*.52+ry+offset,0],[w*.07,1.15,w*.052],harnessColor,harnessColor);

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
