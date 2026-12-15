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
  const white = 0xf8f6ef, tan = isSara ? 0xb37a50 : 0xc59870, darkTan = 0x74442b;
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
  const smooth=(a,b,x)=>{ const t=clamp((x-a)/(b-a),0,1); return t*t*(3-2*t); };
  const spot=(x,z,cx,cz,rx,rz,seed)=>{
    const angle=Math.atan2(z-cz,x-cx);
    const wobble=1+.10*Math.sin(angle*3+seed)+.055*Math.sin(angle*5-seed*1.7)+.035*Math.cos(angle*8+seed);
    const d=Math.sqrt(((x-cx)/rx)**2+((z-cz)/rz)**2)/wobble;
    return 1-smooth(.73,1.20,d);
  };
  function ellipsoid(parent, name, material, pos, scale, colorA = white, colorB = colorA, segments = 6, rings = 4) {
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
  // Each torso section defines the back, underside and width independently.
  const loftGeo = new THREE.BufferGeometry(), verts = [], cols = [], inds = [];
  const baseRings = [
    [-.39,.025,.025,.035],[-.38,.12,.10,.14],[-.365,.205,.14,.245],[-.29,.225,.155,.302],
    [-.15,.24,.145,.277],[0,.261,.19,.315],[.105,.29,.23,.325],[.19,.345,.244,.296],
    [.255,.37,.18,.244],[.28,.30,.08,.18],[.30,.025,.025,.035]
  ];
  const tailBrown = 0x92502e;
  function bodyPigment(x, y, z) {
    const along=x/length, height=y/h, across=z/(w*.32);
    if(isSara) {
      // The saddle straddles the top of the rump and meets the mobile tail.
      const saddle=spot(along,across,-.344,0,.070,.82,2.7);
      return mix(white,tailBrown,saddle*smooth(.545,.64,height));
    }
    const haunch=spot(along,across,-.258,.53,.095,.48,1.1);
    const shoulder=spot(along,across,.030,-.61,.091,.40,2.4);
    return mix(white,0xc49368,Math.max(haunch,shoulder)*smooth(.44,.60,height));
  }
  function bodyPoint(profile, angle) {
    const [x,back,belly,width] = profile;
    const cs = Math.cos(angle), sn = Math.sin(angle);
    return [x*length, h*(.52+(cs>0?back:belly)*cs), w*width*sn];
  }
  function sectionAt(profiles, x) {
    const next = profiles.findIndex(section => section[0] >= x);
    if(next < 0) return profiles.at(-1);
    if(next === 0) return profiles[0];
    const a = profiles[next-1], b = profiles[next], t = (x-a[0])/(b[0]-a[0]);
    return a.map((v,i) => v+(b[i]-v)*t);
  }
  // Sample both coats evenly so the pigment follows the silhouette without
  // protruding strands. Share the top vertex across the seam of each ring.
  const rings=[];
  for(let j=0;j<baseRings.length-1;j++) {
    const start=baseRings[j][0], end=baseRings[j+1][0];
    const steps=Math.ceil((end-start)*60);
    for(let i=0;i<steps;i++) rings.push(sectionAt(baseRings,start+(end-start)*i/steps));
  }
  rings.push(baseRings.at(-1));
  const radial = 24;
  for (let j=0;j<rings.length;j++) {
    for (let i=0;i<radial;i++) {
      const a=i/radial*Math.PI*2, cs=Math.cos(a);
      const [x,y,z]=bodyPoint(rings[j],a);
      verts.push(x,y,z);
      const grain=Math.sin(a*9+x*.22)+.48*Math.sin(a*11+x*.35);
      const c=bodyPigment(x,y,z).multiplyScalar(.935+.065*Math.max(0,cs)+.012*grain);
      cols.push(c.r,c.g,c.b);
      if(j<rings.length-1) {
        const k=j*radial+i, next=j*radial+(i+1)%radial;
        inds.push(k,next,k+radial,next,next+radial,k+radial);
      }
    }
  }
  const capStart=verts.length/3;
  verts.push(-.39*length,h*.52,0); cols.push(1,1,1);
  for(let i=0;i<radial;i++) { const k=i; inds.push(capStart,(k+1)%radial,k); }
  const capEnd=verts.length/3;
  verts.push(.30*length,h*.52,0); cols.push(1,1,1);
  const endRing=(rings.length-1)*radial;
  for(let i=0;i<radial;i++) inds.push(capEnd,endRing+i,endRing+(i+1)%radial);
  loftGeo.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));
  loftGeo.setAttribute('color',new THREE.Float32BufferAttribute(cols,3)); loftGeo.setIndex(inds); loftGeo.computeVertexNormals();
  furMesh(body,'sculpted-ribcage-waist-haunch-neck',loftGeo);
  // Closed ring surfaces for parts whose coloration follows their anatomy.
  function sculptRings(parent, name, profile, radial, point, pigment) {
    const positions=[], colors=[], indices=[];
    for(let j=0;j<profile.length;j++) {
      for(let i=0;i<radial;i++) {
        const xyz=point(profile[j],i/radial*Math.PI*2);
        positions.push(...xyz);
        const c=pigment(...xyz);
        colors.push(c.r,c.g,c.b);
        if(j<profile.length-1) {
          const k=j*radial+i, n=j*radial+(i+1)%radial;
          indices.push(k,n,k+radial,n,n+radial,k+radial);
        }
      }
    }
    const end=(profile.length-1)*radial;
    for(let i=1;i<radial-1;i++) indices.push(0,i+1,i,end,end+i,end+i+1);
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    furMesh(parent,name,geometry);
  }

  // Sleeves of coat follow the forelegs and the bent, more muscular hind legs.
  const legs=[];
  for (const front of [true,false]) for (const side of [-1,1]) {
    const hip=new THREE.Group(); hip.name=`${front?'front':'rear'}-${side<0?'near':'far'}-hip`;
    hip.position.set(length*(front?.165:-.265),h*.405,side*w*(front?.201:.205)); body.add(hip);
    const upper=front
      ? [[.088,-.014,-.028,.11,.091],[.035,-.005,-.015,.133,.102],[-.054,.009,-.005,.108,.078],[-.145,.008,.003,.077,.059]]
      : [[.105,-.038,-.022,.127,.091],[.026,-.030,-.012,.153,.105],[-.060,.029,.002,.122,.087],[-.151,.060,.006,.082,.060]];
    const ankle=front ? .005 : -.063;
    const profile=[...upper,[-.231,ankle,.008,.087,.081],[-.315,ankle+.016,.008,.095,.091],
      [-.365,ankle+.051,.008,.126,.106],[-.392,ankle+.046,.008,.122,.102],[-.403,ankle+.040,.008,.065,.059]];
    sculptRings(hip,`${hip.name}-leg`,profile,10,([y,x,z,rx,rz],a) =>
      [w*(x+rx*Math.cos(a)),h*y,w*(side*z+rz*Math.sin(a))],
      (x,y,z)=>mix(white,0xe2d7bb,.09+.08*Math.sin(z*3+y*.8)**2));
    ellipsoid(hip,`${hip.name}-dark-paw-pad`,detailMat,[w*(ankle+.04),-h*.401,0],
      [w*.066,h*.006,w*.061]);
    legs.push({hip,front,side});
  }

  // One continuous surface from the back of the skull through the muzzle.
  // Markings tint the underlying coat, so the blaze has no raised edge.
  head.position.set(length*.235,h*.69,0);
  const skull=[
    [-.119,.074,.04,.073],[-.100,.084,.119,.197],[-.067,.097,.163,.269],
    [-.027,.109,.164,.277],[.015,.113,.154,.269],[.048,.105,.15,.248],
    [.065,.094,.152,.237],[.076,.085,.138,.220],[.085,.067,.125,.209],[.096,.053,.108,.198],[.119,.031,.076,.190],
    [.146,.023,.081,.182],[.173,.020,.072,.163],[.198,.020,.054,.119],[.212,.025,.023,.060]
  ];
  function facePoint([x,y,ry,rz],a) {
    const cs=Math.cos(a), sn=Math.sin(a);
    return [length*x,h*(y+ry*cs),w*rz*sn*(1.015+.045*cs)];
  }
  function facePigment(x,y,z) {
    const px=x/length, py=y/h, pz=z/w;
    const fuzz=.009*Math.sin(py*211+pz*97)+.007*Math.sin(px*283-pz*151);
    const blaze=.022+.026*smooth(.13,.255,py)+.040*(1-smooth(.07,.15,py));
    const mask=(1-smooth(.105,.151,px+fuzz))*smooth(.011,.074,py)
      *smooth(blaze-.016,blaze+.027,Math.abs(pz)+fuzz)*smooth(-.114,-.063,px);
    const eyePatch=spot(px,py,.069,.132,.108,.126,2.4) * smooth(.038,.145,-pz+fuzz);
    const amber=isSara?mask:eyePatch*.95;
    return mix(white,mix(tan,darkTan,.11+.14*Math.sin(px*17+py*14)**2),amber)
      .multiplyScalar(.97+.025*Math.sin(pz*125+px*68)*Math.sin(py*146+px*83));
  }
  sculptRings(head,'cranium',skull,40,facePoint,facePigment);
  // The upper fold overlaps the skull. A slim outer rim tapers toward the cheek.
  const earRings=[
    [-.023,.257,.190,.012,.009],[-.017,.251,.213,.049,.059],
    [-.020,.237,.250,.071,.091],[-.020,.211,.282,.079,.083],
    [-.003,.180,.304,.066,.057],[.019,.137,.323,.044,.029],
    [.038,.110,.324,.023,.015],[.043,.103,.320,.006,.005]
  ];
  for(const side of [-1,1]) {
    const earRoot=isSara?tan:side<0?0xdab790:0xe6d2bc;
    const earTip=isSara?darkTan:0xf6f2e8;
    sculptRings(head,`folded-ear-${side}`,earRings,14,
      ([x,y,z,rx,rz],a)=>[length*(x+rx*Math.cos(a)),h*y,w*(side*z+rz*Math.sin(a))],
      (x,y)=>mix(earRoot,earTip,1-smooth(.11,.256,y/h))
        .multiplyScalar(.94+.045*Math.sin(x*2+y*.8)));
    const eye=new THREE.Vector3(length*.085,h*.126,side*w*.158);
    const facing=new THREE.Vector3(.86,.16,side*.49).normalize();
    const orient=mesh=>mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),facing);
    orient(ellipsoid(head,`eye-rim-${side}`,furMat,eye.toArray(),[w*.063,w*.050,w*.028],
      isSara?0x523121:0x82654e,isSara?0x523121:0x82654e,10,6));
    orient(ellipsoid(head,`glossy-eye-${side}`,detailMat,eye.clone().addScaledVector(facing,w*.012).toArray(),
      [w*.050,w*(isSara?.039:.044),w*.034],white,white,16,10));
    orient(ellipsoid(head,`eye-glint-${side}`,furMat,eye.clone().addScaledVector(facing,w*.044)
      .add(new THREE.Vector3(0,w*.016,-w*.009)).toArray(),[w*.011,w*.011,w*.007],0xf3ebe0,0xf3ebe0));
  }
  ellipsoid(head,'leather-nose',detailMat,[length*.205,h*.032,0],[w*.060,h*.039,w*.086],white,white,12,8);
  for(const side of [-1,1]) {
    ellipsoid(head,`nostril-${side}`,furMat,[length*.225,h*.039,side*w*.047],
      [w*.014,w*.013,w*.027],0x15110f,0x201a17,8,4);
    const points=[[length*.194,-h*.017,side*w*.064],[length*.153,-h*.046,side*w*.126],
      [length*.105,-h*.036,side*w*.137],[length*.084,-h*.006,side*w*.121]];
    const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
    const mesh=new THREE.Mesh(new THREE.TubeGeometry(curve,7,w*.011,4,false),detailMat);
    mesh.name=`mouth-crease-${side}`; head.add(mesh);
  }
  ellipsoid(head,'open-mouth',detailMat,[length*.153,-h*.042,0],
    [length*.044,h*.025,w*.116],white,white,12,6);
  ellipsoid(head,'lower-jaw',furMat,[length*.116,-h*.031,0],[length*.068,h*.039,w*.142],
    0xeee4d3,white,10,6);
  ellipsoid(head,'visible-pink-tongue',furMat,[length*.174,-h*(isSara?.068:.052),0],[length*.033,h*(isSara?.047:.025),w*.055],
    0xc35d7a,0xe5809e,10,6);

  const tail=new THREE.Group(); tail.name='tail';
  tail.position.set(-length*.34,h*.65,0); body.add(tail);
  // Angle Sara’s shorter plume back. Keep the chestnut root above the back
  // even when the tail swings, with an ivory fan beyond the transition.
  const plume=isSara ? [
    [0,0,.067],[.055,-.023,.077],[.095,-.043,.080],[.120,-.057,.078],
    [.144,-.072,.084],[.179,-.089,.096],[.218,-.103,.101],
    [.254,-.114,.091],[.281,-.117,.069],[.301,-.113,.042],[.309,-.108,.008]
  ] : [
    [0,0,.063],[.06,-.029,.076],[.13,-.053,.082],[.20,-.060,.106],
    [.252,-.050,.113],[.294,-.035,.099],[.328,-.016,.079],
    [.351,-.003,.059],[.364,.004,.036],[.371,.008,.008]
  ];
  sculptRings(tail,'curved-white-tail',plume,16,([rise,x,radius],angle) =>
    [length*x+w*radius*Math.cos(angle), h*rise,
      w*((isSara?.08:0)*rise-radius*Math.sin(angle))],
    (x,y,z)=>mix(white,tailBrown,isSara?1-smooth(.107,.154,y/h+.009*Math.sin(z*1.5+x)):0));

  // Two webbing loops follow the sculpted coat. The rear loop sits behind the
  // forelegs; the angled front loop crosses the breast ahead of them.
  const straps=new THREE.Group(); straps.name='close-fitting-harness'; body.add(straps);
  const rear=()=>.047;
  const front=a=>.184+.045*(1-Math.cos(a));
  function makeBand(name,path,offset,width,material,lift) {
    const positions=[], indices=[], segments=32;
    for(let edge=0;edge<2;edge++) for(let i=0;i<segments;i++) {
      const a=i/segments*Math.PI*2;
      const rx=path(a)+(offset+(edge-.5)*width)/length;
      const [x,y,z]=bodyPoint(sectionAt(baseRings,rx),a);
      positions.push(x,y+lift*Math.cos(a),z+lift*Math.sin(a));
    }
    for(let i=0;i<segments;i++) {
      const n=(i+1)%segments;
      indices.push(i,n,segments+i,n,segments+n,segments+i);
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    g.setIndex(indices); g.computeVertexNormals();
    const mesh=new THREE.Mesh(g,material); mesh.name=name; mesh.castShadow=mesh.receiveShadow=true; straps.add(mesh);
  }
  makeBand('ribcage-ellipse-webbing',rear,0,3.1,isSara?trimMat:strapMat,.34);
  makeBand('breast-webbing',front,0,3.55,strapMat,.34);
  makeBand('harness-contrasting-trim',front,-1.28,.43,trimMat,.48);
  makeBand('harness-second-trim',front,1.28,.43,trimMat,.48);
  makeBand('rear-webbing-edge',rear,-1.1,.40,trimMat,.48);
  function connector(name,angle,material,width) {
    const positions=[], indices=[];
    for(let j=0;j<=8;j++) for(const side of [-1,1]) {
      const a=angle+side*width, rx=rear()+(front(a)-rear())*j/8;
      const [x,y,z]=bodyPoint(sectionAt(baseRings,rx),a);
      positions.push(x,y+.53*Math.cos(a),z+.53*Math.sin(a));
      if(j<8&&side===1) {const k=j*2; indices.push(k,k+1,k+2,k+1,k+3,k+2);}
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geometry.setIndex(indices); geometry.computeVertexNormals();
    const mesh=new THREE.Mesh(geometry,material); mesh.name=name; mesh.castShadow=mesh.receiveShadow=true; straps.add(mesh);
  }
  connector('dorsal-harness-panel',0,strapMat,.30);
  connector('sternum-harness-link',Math.PI,strapMat,.26);
  const [bx,by]=bodyPoint(sectionAt(baseRings,.10),0);
  ellipsoid(straps,'webbing-buckle',detailMat,[bx,by+.73,0],[1.5,.55,1.52],white,white,8,5);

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
    gaitPhase=Number.isFinite(pose.phase)?pose.phase:gaitPhase+dt*(speed>0?speed*.18:1.45);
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
    tail.rotation.z=state==='down'||state==='rest'?.68+Math.sin(elapsed*1.9)*.08:
      moving?Math.sin(gait)*.13:Math.sin(elapsed*2.0)*.24;
    tail.rotation.x=Math.sin(elapsed*2.55)*.17;
    tail.rotation.y=Math.sin(elapsed*(moving?5.2:3.4))*(state==='eat'?.12:.32);
  };
  root.userData.update=update;
  return {root,update};
}
