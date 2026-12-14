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
  const detailMat = new THREE.MeshStandardMaterial({ color: 0x201b18, roughness: 0.44 });
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const mix = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), clamp(t, 0, 1));
  const smooth=(a,b,x)=>{ const t=clamp((x-a)/(b-a),0,1); return t*t*(3-2*t); };
  const spot=(x,z,cx,cz,rx,rz,seed)=>{
    const angle=Math.atan2(z-cz,x-cx);
    const wobble=1+.10*Math.sin(angle*3+seed)+.055*Math.sin(angle*5-seed*1.7)+.035*Math.cos(angle*8+seed);
    const d=Math.sqrt(((x-cx)/rx)**2+((z-cz)/rz)**2)/wobble;
    return 1-smooth(.84,1.10,d);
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
  // Build many short swept locks into one indexed geometry per articulated region.
  // A buried root and rounded, narrowing tip keep the coat shaggy rather than spiky.
  function makeFurBuilder(seed, bodySpots = false) {
    const positions=[], colors=[], indices=[]; let locks=0;
    const add=(points,radius)=>{
      const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
      const sides=4, steps=3, frames=curve.computeFrenetFrames(steps,false), base=positions.length/3;
      const phase=(seed+locks*2.399)%97, shade=.91+((Math.sin(phase*12.7)+1)*.5)*.105;
      for(let j=0;j<=steps;j++) {
        const t=j/steps, center=curve.getPointAt(t), taper=(.72+.28*Math.sin(Math.PI*t))*(1-t*.83);
        for(let i=0;i<sides;i++) {
          const a=i/sides*Math.PI*2, r=radius*taper;
          positions.push(center.x+r*(frames.normals[j].x*Math.cos(a)+frames.binormals[j].x*Math.sin(a)),center.y+r*(frames.normals[j].y*Math.cos(a)+frames.binormals[j].y*Math.sin(a)),center.z+r*(frames.normals[j].z*Math.cos(a)+frames.binormals[j].z*Math.sin(a)));
          const spotAmount=bodySpots&&!isSara?Math.max(
            spot(center.x/length,center.z/(w*.32),-.235,.60,.115,.53,1.1),
            spot(center.x/length,center.z/(w*.32),.035,-.60,.105,.38,2.4)
          ):0;
          const c=mix(0xf7f4eb,0xe9dfc9,.08+((Math.sin(phase*7.1+j*1.8)+1)*.5)*.16)
            .lerp(new THREE.Color(0x95603c),spotAmount*.96).multiplyScalar(shade);
          colors.push(c.r,c.g,c.b);
          if(j<steps) { const a0=base+j*sides+i, a1=base+j*sides+(i+1)%sides, b0=a0+sides,b1=a1+sides; indices.push(a0,a1,b0,a1,b1,b0); }
        }
      }
      // Close the tip with a small inset cap; roots remain embedded in the body.
      const tip=positions.length/3; positions.push(...points.at(-1)); colors.push(1,1,1);
      for(let i=0;i<sides;i++) indices.push(base+steps*sides+i,base+steps*sides+(i+1)%sides,tip);
      locks++;
    };
    return {add,geometry(name){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeVertexNormals();g.name=name;return g;},get count(){return locks;}};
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
  const radial = 24;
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
  // Golden-angle distribution breaks the old rows; exclude the harness footprint.
  const bodyFur=makeFurBuilder(isSara?21:11,!isSara);
  for(let i=0;i<78;i++) {
    const u=(i+.5)/78, angle=i*2.399963229728653;
    const allowed=u<.325/.415 ? -.33+.325*(u/(.325/.415)) : .17+.09*((u-.325/.415)/(1-.325/.415));
    const x=length*(allowed+((Math.sin(i*91.7)+1)*.5-.5)*.009);
    const a=angle+.34*Math.sin(i*81.612);
    let hi=1; while(hi<baseRings.length-1 && baseRings[hi][0]*length<x) hi++;
    const lo=Math.max(0,hi-1), t=clamp((x-baseRings[lo][0]*length)/((baseRings[hi][0]-baseRings[lo][0])*length),0,1);
    const profile=baseRings[lo].map((v,k)=>v+(baseRings[hi][k]-v)*t);
    const cs=Math.cos(a), sn=Math.sin(a), ry=profile[1], rz=profile[3];
    const y=h*(.52+ry*cs), z=w*rz*sn;
    const start=[x,y-h*.006-.4*cs,z-.4*sn], sweep=-length*(.025+((Math.sin(i*17.3)+1)*.5)*.022)*(isSara?1:1.35);
    const down=h*(.008+((Math.sin(i*7.1)+1)*.5)*.012);
    const outward=Math.sign(sn||cs)*(isSara?.65:1)*(.35+((Math.sin(i*31.9)+1)*.5)*.50);
    bodyFur.add([start,[x+sweep*.48,y-down*.4,z+outward*.45],[x+sweep,y-down,z+outward]],.58+((Math.sin(i*13.1)+1)*.5)*.22);
  }
  furMesh(body,'layered-rough-coat-locks',bodyFur.geometry('body-rough-tufts'));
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
    for(let t=-1;t<=1;t++) ellipsoid(hip,`${hip.name}-toe-${t}`,furMat,[w*.12,-h*.32,t*w*.055],[w*.043,h*.027,w*.029],white,white);
    const pawFur=makeFurBuilder(70+(front?3:0)+(side+1));
    for(let t=-1;t<=1;t++) pawFur.add([[w*.06,-h*.27,t*w*.055],[w*.12,-h*.34,t*w*.055],[w*.15,-h*.38,t*w*.06]],.34);
    furMesh(hip,`${hip.name}-tapered-paw-fringe`,pawFur.geometry('paw-fringe'));
    legs.push({hip,front,side});
  }

  // Tapered skull, sloped muzzle and a centered white blaze for 莎拉.
  head.position.set(length*.235,h*.69,0);
  ellipsoid(head,'cranium',furMat,[length*.025,h*.095,0],[length*.17,h*.20,w*.39],white,white,10,7);
  const faceFur=makeFurBuilder(isSara?39:31);
  head.scale.set(1.08,1.08,1.3);
  ellipsoid(head,'short-rounded-muzzle',furMat,[length*.125,h*.005,0],[length*.065,h*.062,w*.17],white,white,10,7);
  for(const side of [-1,1]) {
    for(let i=0;i<2;i++) ellipsoid(head,`shaggy-beard-tuft-${side}-${i}`,furMat,[length*(.095+i*.035),h*(-.018-i*.012),side*w*(.11+i*.025)],[length*.026,h*.024,w*.026],white,white);
    // Rounded cheek puffs replace sharp whisker-like coat strands.
    ellipsoid(head,`soft-cheek-${side}`,furMat,[length*.085,h*.005,side*w*.19],[length*.062,h*.060,w*.105],white,white,9,6);
  }
  if(isSara) {
    ellipsoid(head,'brown-left-face-mask',furMat,[length*.083,h*.142,-w*.148],[length*.078,h*.142,w*.122],tan,darkTan,10,7);
    ellipsoid(head,'brown-right-face-mask',furMat,[length*.083,h*.142,w*.148],[length*.078,h*.142,w*.122],tan,darkTan,10,7);
    ellipsoid(head,'broad-white-forehead-blaze',furMat,[length*.086,h*.183,0],[length*.084,h*.125,w*.078],white,white,10,7);
  } else {
    ellipsoid(head,'maggie-single-eye-tan-patch',furMat,[length*.092,h*.134,-w*.17],[length*.070,h*.12,w*.105],0xcdb28f,0xe0cfb5);
  }
  furMesh(head,'cheek-and-moustache-fringe',faceFur.geometry('face-rough-tufts'));
  // Forward-folded floppy pinnae hang from the cranium and taper into darker tips.
  for(const side of [-1,1]) {
    const earGeometry=new THREE.BufferGeometry(), earVerts=[], earColors=[], earIndices=[];
    const earRings=[[-.028,.243,.17,.01,.012],[-.028,.23,.20,.065,.062],[-.025,.195,.269,.081,.072],[-.014,.133,.31,.068,.055],[.012,.064,.335,.042,.044],[.03,.032,.34,.008,.008]], radial=10;
    const baseColor=new THREE.Color(isSara?tan:0xd8bd98), tipColor=new THREE.Color(isSara?darkTan:0xb99c78);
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
    ellipsoid(head,`glossy-eye-${side}`,detailMat,[length*.147,h*.115,side*w*.205],[w*.075,w*.068,w*.025],0x321b13,0x321b13,12,9);
    ellipsoid(head,`eye-white-catchlight-${side}`,furMat,[length*.166,h*.141,side*w*.224],[w*.022,w*.022,w*.010],0xffffff,0xffffff,8,6);
    ellipsoid(head,`eye-white-catchlight-small-${side}`,furMat,[length*.151,h*.096,side*w*.228],[w*.010,w*.010,w*.006],0xffffff,0xffffff,7,5);
    ellipsoid(head,`soft-pink-blush-${side}`,furMat,[length*.105,h*.005,side*w*.29],[w*.036,h*.024,w*.012],0xf2a0a0,0xe97f8b,8,5);
  }
  ellipsoid(head,'soft-black-nose',detailMat,[length*.195,h*.035,0],[w*.066,h*.052,w*.095],0x171512,0x171512,10,7);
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
    const geometry=new THREE.TubeGeometry(curve,10,radius,6,false);
    const position=geometry.attributes.position;
    const colors=[];
    for(let i=0;i<position.count;i++) {
      const ring=Math.floor(i/7), t=ring/10, center=curve.getPointAt(t);
      const delta=new THREE.Vector3(position.getX(i)-center.x,position.getY(i)-center.y,position.getZ(i)-center.z).multiplyScalar(1-.60*t);
      position.setXYZ(i,center.x+delta.x,center.y+delta.y,center.z+delta.z); colors.push(1,1,1);
    }
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3)); geometry.computeVertexNormals(); furMesh(tail,name,geometry); return curve;
  }
  const tailCurve=tailTube([[0,0,0],[-length*.025,h*.12,0],[-length*.04,h*.29,isSara?w*.025:0],[length*.015,h*.44,isSara?w*.035:0]],w*.065,'curved-white-tail');
  if(!isSara) {
    const tailFur=makeFurBuilder(57);
    for(let i=0;i<20;i++) {
      const t=.26+.60*i/20, end=Math.min(1,t+.12), center=tailCurve.getPointAt(t), tip=tailCurve.getPointAt(end), a=i/20*Math.PI*2;
      const spread=(u)=>[Math.cos(a)*Math.sin(Math.PI*u)*w*.075,Math.sin(a)*Math.sin(Math.PI*u)*w*.075];
      const p0=spread(0), p1=spread(.5), p2=spread(1);
      tailFur.add([[center.x+p0[0],center.y,center.z+p0[1]],[tailCurve.getPointAt((t+end)/2).x+p1[0],tailCurve.getPointAt((t+end)/2).y,tailCurve.getPointAt((t+end)/2).z+p1[1]],[tip.x+p2[0],tip.y,tip.z+p2[1]]],.75);
    }
    furMesh(tail,'feathered-white-tail-fringe',tailFur.geometry('tail-feather-tufts'));
  }
  else ellipsoid(tail,'tiny-tan-tail-base',furMat,[-length*.035,h*.165,0],[w*.06,h*.04,w*.055],tan,tan);

  // A close webbing loop follows the lofted ribcage, with narrow colored edge bands.
  const straps=new THREE.Group(); straps.name='close-fitting-harness'; body.add(straps);
  const cx=length*.082, bandWidth=5.5, loftY=h*.52, ry=h*.33, rz=w*.32, offset=.55, segments=24;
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
  // Fitted Y harness: two chest rails join a short dorsal saddle; no torso ring.
  const dorsal=ellipsoid(straps,'harness-dorsal-saddle',strapMat,[length*.045,h*.82,0],[length*.17,1.35,w*.13],harnessColor,harnessColor,10,6);
  for(const side of [-1,1]) {
    const yStrap=new THREE.CatmullRomCurve3([[length*.17,h*.68,side*w*.22],[length*.12,h*.78,side*w*.25],[length*.045,h*.83,side*w*.12],[length*.045,h*.83,-side*w*.12],[length*.12,h*.78,-side*w*.25],[length*.17,h*.68,-side*w*.22]].map(p=>new THREE.Vector3(...p)));
    const yMesh=new THREE.Mesh(new THREE.TubeGeometry(yStrap,14,2.6,6,false),strapMat); yMesh.name=`fitted-y-chest-strap-${side}`; straps.add(yMesh);
    const trimCurve=new THREE.CatmullRomCurve3([[length*.17,h*.68,side*w*.22],[length*.12,h*.78,side*w*.25],[length*.045,h*.83,side*w*.12]].map(p=>new THREE.Vector3(...p)));
    const trimMesh=new THREE.Mesh(new THREE.TubeGeometry(trimCurve,10,.8,5,false),trimMat); trimMesh.name=`y-harness-trim-${side}`; straps.add(trimMesh);
  }
  for(const side of [-1,1]) {
    const curve=new THREE.CatmullRomCurve3([[length*.13,h*.77,side*w*.17],[length*.095,h*.82,side*w*.12],[length*.035,h*.82,side*w*.08],[-length*.005,h*.78,0]].map(p=>new THREE.Vector3(...p)));
    const shoulder=new THREE.Mesh(new THREE.TubeGeometry(curve,8,.72,5,false),strapMat); shoulder.name=`fitted-shoulder-strap-${side}`; straps.add(shoulder);
    const edge=new THREE.Mesh(new THREE.TubeGeometry(curve,8,.28,5,false),trimMat); edge.name=`shoulder-strap-trim-${side}`; straps.add(edge);
  }
  ellipsoid(straps,'small-back-buckle',trimMat,[length*.045,h*.86,0],[w*.055,1.1,w*.045],trimColor,trimColor);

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
