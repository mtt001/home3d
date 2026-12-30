import {refineFace,bindFaceExpression} from './dog_fur_shape.js';
/**
 * Sculpted, lightweight Jack Russell rigs for the home3d plan.
 * Coordinates and makeDogRig(THREE, item) are kept compatible with the plan.
 * The head faces local +X; pose.x/y are plan coordinates and heading is radians.
 * update(dt, pose) accepts an optional world-space viewTarget {x,z}.
 */
import {expression,sculptFace,coat,nesting,standing} from './dog_naturals.js';
import {harnessMesh,wearable} from './dog_harness.js';
import {bendNeck,CURL} from './dog_fur_motion.js';
import * as Motion from './motion_polish.js';
import {makePawHold} from './dog_paw_hold.js';
const {expressive}=Motion;

/**
 * Per-dog proportions, coat and motion parameters, measured from the owner's two home videos
 * (IMG_0178 / IMG_0179; see tests/home3d_dog_fine.test.mjs). Both dogs share one rig; only these numbers differ.
 *   lengthK        body length multiplier on item.d (body length / height at withers: Maji ~1.09, Sara ~1.12)
 *   bellyLift      raises the underside of the chest, so legs read longer (legs / withers: Maji ~0.34, Sara ~0.40)
 *   chestFull      extra chest and ruff width (coat volume)   coatBump  surface roughness of the long coat
 *   legFluff       lower-leg feathering radius multiplier     tailK     tail length multiplier (Maji ~0.55 of body length)
 *   tailFluff      tail plume radius multiplier
 *   headStand / headWalk / headSit   head height as a fraction of item.h
 *   tailStand / tailWalk / tailSit   tail base pitch (rad, + leans back); tailSit lays the tail on the floor
 *   wagBase / wagGain / wagAmp0 / wagAmp1   wag Hz = base + gain * excitement, amplitude rad = amp0 + amp1 * excitement
 *   strideCm       travel per gait cycle, 35 cm for both: the journey feeds the gait phase by distance, so a different value would slide the paws.
 *                  Walking at the 75 cm/s guided pace gives 2.1 cycles per second (measured 2.2 and 2.1, +-0.3)
 *   sitPitch       body pitch when sitting (rad, upright seat ~49 deg); sitRear folds the hind legs forward along the floor; sitHeadZ levels the head;
 *                  hockFold / hockSquash tuck the hind paws beside the forepaws
 *   tailCurl       how far the tail curls forward over the back when the dog is alert (莎拉)
 */
export const DOG_FINE = {
  maji: {
    lengthK: 1.02, bellyLift: .06, chestFull: .10, coatBump: .042, coatWidth: .05, legFluff: 1.2, tailK: 1.25, tailFluff: 1.18,
    headStand: .70, headWalk: .68, headSit: .68, tailStand: .10, tailWalk: .12, tailCurl: .15, tailSit: .75,
    wagBase: 1.4, wagGain: 3.2, wagAmp0: .12, wagAmp1: .28, strideCm: 35, sitPitch: .85, sitRear: .95, sitHeadZ: -.85, hockFold: 1.0, hockSquash: .4,
    measured: { bodyLenOverWithers: 1.09, legOverWithers: .34, chestDepthOverWithers: .62, headLenOverBody: .30,
      muzzleOverHead: .42, tailLenOverBody: .55, strideHz: 2.2, wagHz: 3.0, sitPitchRad: .85 },
  },
  sara: {
    lengthK: 1.05, bellyLift: .22, chestFull: 0, coatBump: .012, coatWidth: 0, legFluff: 1, tailK: 1.1, tailFluff: 1.3,
    headStand: .68, headWalk: .66, headSit: .70, tailStand: -.08, tailWalk: -.02, tailCurl: 1.0, tailSit: .75,
    wagBase: 1.4, wagGain: 3.2, wagAmp0: .1, wagAmp1: .22, strideCm: 35, sitPitch: .85, sitRear: .95, sitHeadZ: -.85, hockFold: 1.0, hockSquash: .4,
    measured: { bodyLenOverWithers: 1.12, legOverWithers: .40, chestDepthOverWithers: .57, headLenOverBody: .31,
      muzzleOverHead: .45, tailLenOverBody: .45, strideHz: 2.1, wagHz: 3.0, sitPitchRad: .85 },
  },
};

// Short legs, quick steps: the stride grows with speed (27 cm ambling, 35 at the guided 75 cm/s,
// about 60 flat out). 瑪吉 steps a touch quicker than 莎拉. Centimetres of travel per leg cycle.
export const dogStride=(speed,isSara)=>(speed<=75?20+.2*speed:Math.min(60,35+.3*(speed-75)))*(isSara?1.04:.96);

const SOLE_EASE=10;   // cm per second

const LAND_TIME=.42;
export function makeDogRig(THREE, item = {}, softCoat=false) {
  const isSara = item.breed_profile === 'sala' || item.id === '狗-2' || /莎拉|沙拉|sala|sarah/i.test(item.name || '');
  const F = isSara ? DOG_FINE.sara : DOG_FINE.maji;
  const w = Number(item.w) || (isSara ? 23 : 24), length = (Number(item.d) || (isSara ? 55 : 58)) * F.lengthK;
  const h = Number(item.h) || 42;
  const white = 0xfffef9, tan = isSara ? 0xc99a5e : 0xe2aa69, darkTan = 0x74442b;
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
  // Eyes and nose a touch wet-looking (owner likes the dogs cute): lower roughness, baked per vertex like the rest.
  const eyeGlossMat = new THREE.MeshStandardMaterial({ color: 0x15110f, roughness: 0.16 });
  const noseMat = new THREE.MeshStandardMaterial({ color: 0x1d1816, roughness: 0.44 });
  const shineMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 });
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
  ].map(([x,back,belly,width]) => {
    const mid=smooth(-.36,-.2,x)*(1-smooth(.2,.29,x)), chest=smooth(0,.2,x)*(1-smooth(.2,.29,x));
    return [x,back,belly*(1-F.bellyLift*mid),width*(1+F.chestFull*chest+F.coatWidth*mid)];
  });
  const tailBrown = 0x92502e;
  function bodyPigment(x, y, z) {
    const along=x/length, height=y/h, across=z/(w*.32);
    if(isSara) {
      // The saddle straddles the top of the rump and meets the mobile tail.
      const saddle=spot(along,across,-.352,0,.072,.8,2.7);
      return mix(white,tailBrown,saddle*smooth(.545,.64,height));
    }
    const haunch=spot(along,across,-.246,.58,.087,.45,1.1);
    const shoulder=spot(along,across,.042,-.62,.085,.425,2.4);
    return mix(white,0xd29250,Math.max(haunch,shoulder)*smooth(.44,.60,height));
  }
  function bodyPoint(profile, angle) {
    const [x,back,belly,width] = profile;
    const cs = Math.cos(angle), sn = Math.sin(angle);
    // Fuller ruff on 瑪吉, a lighter waist and closer coat on 莎拉.
    const waist = Math.exp(-(((x+.13)/.12)**2));
    const coat = F.coatBump*Math.sin(7*angle+31*x)*Math.cos(3*angle-17*x);
    return [x*length, h*(.52+(cs>0?back:belly)*(1+coat)*cs),
      w*width*sn*(1+coat+waist*(isSara?-.05:.06))];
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
    const steps=Math.ceil((end-start)*(isSara?60:(start>-.16&&start<.13?70:46)));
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
  const legs=[], hipFluff=[];
  for (const front of [true,false]) for (const side of [-1,1]) {
    const hip=new THREE.Group(); hip.name=`${front?'front':'rear'}-${side<0?'near':'far'}-hip`;
    hip.position.set(length*(front?.165:-.265),h*.405,side*w*(front?.201:.205)); body.add(hip);
    const upper=front
      ? [[.088,-.014,-.028,.11,.091],[.035,-.005,-.015,.133,.102],[-.054,.009,-.005,.108,.078],[-.145,.008,.003,.077,.059]]
      : [[.105,-.038,-.022,.127,.091],[.026,-.030,-.012,.153,.105],[-.060,.029,.002,.122,.087],[-.151,.060,.006,.082,.060]];
    const ankle=front ? .005 : -.063;
    const profile=[...upper,[-.231,ankle,.008,.087,.081],[-.315,ankle+.016,.008,.095,.091],
      [-.365,ankle+.051,.008,.126,.106],[-.392,ankle+.046,.008,.122,.102],[-.403,ankle+.040,.008,.065,.059]];
    sculptRings(hip,`${hip.name}-leg`,profile,isSara?10:8,([y,x,z,rx,rz],a) => {
      const f=1+(F.legFluff-1)*smooth(.1,-.2,y);
      return [w*(x+rx*Math.cos(a)*f),h*y,w*(side*z+rz*Math.sin(a)*f)];},
      (x,y,z)=>mix(white,0xe2d7bb,.09+.08*Math.sin(z*3+y*.8)**2));
    ellipsoid(hip,`${hip.name}-dark-paw-pad`,detailMat,[w*(ankle+.04),-h*.401,0],
      [w*.066,h*.006,w*.061]);
    hipFluff.push({hip,front,side});
    legs.push({hip,front,side});
  }

  // One continuous surface from the back of the skull through the muzzle.
  // Markings tint the underlying coat, so the blaze has no raised edge.
  head.position.set(length*.235,h*F.headStand,0);
  const skull=[
    [-.119,.074,.04,.073],[-.100,.084,.119,.197],[-.067,.097,.163,.269],
    [-.027,.109,.164,.277],[.015,.113,.154,.269],[.048,.105,.15,.248],
    [.065,.094,.152,.237],[.076,.085,.138,.220],[.085,.067,.125,.209],[.096,.053,.108,.198],[.119,.031,.076,.190],
    [.146,.023,.081,.182],[.173,.020,.072,.163],[.198,.020,.054,.119],[.212,.025,.023,.060]
  ];
  function facePoint([x,y,ry,rz],a) {
    const cs=Math.cos(a), sn=Math.sin(a);
    const cheek = smooth(-.08,.01,x)*(1-smooth(.085,.15,x));
    const fluff = (isSara?.016:.038)*Math.cos(11*a+27*x);
    return [length*x,h*(y+ry*cs*(1+fluff)),w*rz*sn*(1.015+.045*cs+fluff+cheek*(isSara?-.018:.085))];
  }
  function facePigment(x,y,z) {
    const px=x/length, py=y/h, pz=z/w;
    const fuzz=.009*Math.sin(py*211+pz*97)+.007*Math.sin(px*283-pz*151);
    // 莎拉 · a white blaze continuous from the crown down the muzzle.
    const blaze=.048+.016*smooth(.16,.25,py)+.048*(1-smooth(.05,.14,py));
    const mask=(1-smooth(.10,.13,px+fuzz*.4))*smooth(-.024,.028,py)
      *Math.max(1-smooth(-.08,-.04,px),smooth(blaze-.007,blaze+.007,Math.abs(pz)+fuzz*.25));
    // 瑪吉 · warm eye surrounds, stronger on one side.
    const eyePatch=spot(px,py,.053,.142,.108,.112,2.4)*smooth(.065,.137,Math.abs(pz)+fuzz);
    const amber=isSara?mask:(pz<0?eyePatch:.43*spot(px,py,.079,.128,.065,.058,1.5)*smooth(.09,.16,pz));
    const brow=spot(px,py,.076,.135,.049,.038,1.5)*smooth(.065,.14,Math.abs(pz));
    return mix(white,mix(tan,darkTan,.08+brow*(isSara?.32:.12)+.14*Math.sin(px*17+py*14)**2),amber)
      .multiplyScalar(.97+.025*Math.sin(pz*125+px*68)*Math.sin(py*146+px*83));
  }
  sculptRings(head,'cranium',skull,isSara?40:36,facePoint,facePigment);
  // 瑪吉 fluffy volume: a smooth, gently lumpy shell a little outside the skin gives the big rounded coat silhouette.
  // Pigment follows the body, so her patches show through it. The harness is lifted by the same amount.
  const coatLift=isSara?0:.85;
  if(!isSara){
    const sp=[],sc=[],si=[],pick=rings.filter((_,j)=>j%2===0||j===rings.length-1);
    for(const ring of pick) for(let i=0;i<radial;i++){
      const a=i/radial*Math.PI*2, cs=Math.cos(a), sn=Math.sin(a), [x,y,z]=bodyPoint(ring,a);
      const edge=smooth(-.39,-.34,ring[0])*(1-smooth(.24,.29,ring[0]));
      const lump=(.8+.7*Math.sin(a*4+x*.6)*Math.cos(x*.33+a*2)+.2*Math.sin(a*9-x*1.3))*edge;
      sp.push(x,y+cs*lump,z+sn*lump);
      const c=bodyPigment(x,y,z).multiplyScalar(.975+.045*Math.max(0,cs)+.012*Math.sin(a*7+x*.4)); sc.push(c.r,c.g,c.b);
    }
    for(let j=0;j<pick.length-1;j++) for(let i=0;i<radial;i++){
      const k=j*radial+i, n=j*radial+(i+1)%radial;
      si.push(k,n,k+radial,n,n+radial,k+radial);
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(sp,3)); g.setAttribute('color',new THREE.Float32BufferAttribute(sc,3));
    g.setIndex(si); g.computeVertexNormals(); furMesh(body,'fluff-shell',g);
  }
  // Blend overlapping coat lobes into their segment.
  const fluffBase=new THREE.SphereGeometry(1,6,3);
  function fluffBlobs(parent,name,blobs){
    const pos=[],nor=[],col=[],idx=[],bp=fluffBase.attributes.position,bn=fluffBase.attributes.normal,bi=fluffBase.index;
    const q=new THREE.Quaternion(),up=new THREE.Vector3(0,1,0),v=new THREE.Vector3(),nn=new THREE.Vector3();
    let off=0;
    for(const b of blobs){
      q.setFromUnitVectors(up,b.axis);
      for(let i=0;i<bp.count;i++){
        v.set(bp.getX(i)*b.rw,bp.getY(i)*b.rl,bp.getZ(i)*b.rw).applyQuaternion(q).add(b.p);
        nn.set(bn.getX(i),bn.getY(i),bn.getZ(i)).applyQuaternion(q).multiplyScalar(.4).addScaledVector(b.n,.9).normalize();
        pos.push(v.x,v.y,v.z); nor.push(nn.x,nn.y,nn.z);
        const shade=(.975+.035*(.5+.5*bp.getY(i)))*b.tint;
        col.push(b.color.r*shade,b.color.g*shade,b.color.b*shade);
      }
      for(let i=0;i<bi.count;i++) idx.push(bi.getX(i)+off);
      off+=bp.count;
    }
    const geo=new THREE.BufferGeometry();
    for(const [key,data] of [['position',pos],['normal',nor],['color',col]]) geo.setAttribute(key,new THREE.Float32BufferAttribute(data,3));
    geo.setIndex(idx);
    return furMesh(parent,name,geo);
  }
  const lie=(dir,n)=>dir.addScaledVector(n,-dir.dot(n)).normalize();
  function coatBlobs(face){
    const blobs=[], profile=face?skull:baseRings;
    let seed=face?405:504;
    const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    const count=face?48:72;
    for(let i=0;i<count;i++){
      const t=rand();
      // Leave the webbing, eyes and nose exposed.
      let x=face ? -.09+.269*t : (i<44 ? -.36+.32*t : -.03+.2*t);
      let a=i*2.399963+rand()*.23;
      if(!face&&i>=44) {
        a=Math.PI*(.68+.64*rand());                                      // belly and brisket, clear of the webbing
        if(Math.abs(x-.047)<.028) x+=.05;
        if(Math.abs(x-(.184+.045*(1-Math.cos(a))))<.03) x-=.07;
      }                      // chest and brisket
      if(!face&&x>.113&&Math.abs(Math.sin(a))<.22) a+=.4;
      if(face&&x>.035)a=(i%2?1:-1)*(1.58+rand()*1.55);
      const section=sectionAt(profile,x);
      const p=new THREE.Vector3(...(face?facePoint:bodyPoint)(section,a));
      const n=new THREE.Vector3(0,Math.cos(a),Math.sin(a));
      const axis=lie(new THREE.Vector3(face&&x>.092 ? .3 : -1,-.5-rand()*.5,0),n);
      const rw=(face?1.0:1.6)*(.85+rand()*.45), rl=rw*(face?1.8:1.9)*(.85+rand()*.4);
      p.addScaledVector(n,rw*.2);
      const base=(face?facePigment:bodyPigment)(p.x,p.y,p.z);
      blobs.push({p,n,axis,rw,rl,color:base,tint:.985+rand()*.03});
    }
    return blobs;
  }
  // Long coat along each leg (瑪吉): rounded lobes hanging from the elbow and hock down to the paw.
  function legBlobs(front){
    const blobs=[],ankle=front?.005:-.063;
    for(let k=0;k<4;k++)for(const dir of [-1,0,1]){
      const y=h*(-.045-.1*k), ang=dir*1.15, n=new THREE.Vector3(-Math.cos(ang)*.75-.25,0,Math.sin(ang)).normalize();
      const r=w*(.085+.01*(3-k)*.3);
      blobs.push({p:new THREE.Vector3(w*ankle+n.x*r,y,n.z*r),n,axis:new THREE.Vector3(-.12,-1,0).normalize(),
        rw:1.65-.08*k,rl:3.2-.1*k,color:new THREE.Color(0xf1e9d9),tint:.995+.01*dir});
    }
    return blobs;
  }
  if(!isSara){
    fluffBlobs(body,'wire-coat-body',coatBlobs(false));
    fluffBlobs(head,'wire-coat-face',coatBlobs(true));
    for(const {hip,front} of hipFluff) fluffBlobs(hip,`${hip.name}-fluff`,legBlobs(front));
  }
  // A lightweight, rig-local fetch anchor sits just beyond the front lip.
  const fetchSocket=new THREE.Object3D(); fetchSocket.name='fetchSocket';
  fetchSocket.position.set(length*.228,-h*.075,0); head.add(fetchSocket);
  // The ball sits between the jaws, behind the nose tip. Rope and hand
  // contacts retain the separate mouth anchor.
  const ballSocket=new THREE.Object3D();ballSocket.name='ballSocket';
  ballSocket.position.set(length*(isSara?.237:.232),-h*(1.5/42),0);head.add(ballSocket);
  root.userData.ballSocket=ballSocket;
  // The upper fold overlaps the skull. A slim outer rim tapers toward the cheek.
  const earRings=[
    [-.036,.252,.176,.012,.009],[-.032,.246,.199,.047,.057],
    [-.024,.229,.232,.068,.086],[-.006,.204,.263,.075,.082],
    [.018,.169,.289,.061,.054],[.046,.125,.293,.042,.029],
    [.066,.094,.278,.023,.015],[.070,.083,.264,.006,.005]
  ];
  for(const side of [-1,1]) {
    const earRoot=isSara?0x9a6035:side<0?0xe3cba3:0xebd8b6;
    const earTip=isSara?0x5f3a24:side<0?0xd8bd90:0xe0c89f;
    sculptRings(head,`folded-ear-${side}`,earRings,14,
      ([x,y,z,rx,rz],a)=>[length*(x+rx*Math.cos(a)),h*(y+(isSara?.018:-.008)*smooth(.23,.09,y)),w*(side*z+rz*Math.sin(a))],
      (x,y)=>mix(earRoot,earTip,1-smooth(.11,.256,y/h))
        .multiplyScalar(.94+.045*Math.sin(x*2+y*.8)));
    const eye=new THREE.Vector3(length*.085,h*.126,side*w*.158);
    const facing=new THREE.Vector3(.86,.16,side*.49).normalize();
    const orient=mesh=>mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),facing);
    // Slightly bigger eyes than the first rig (cuter), with a main and a small second catch-light.
    orient(ellipsoid(head,`eye-rim-${side}`,furMat,eye.toArray(),[w*.073,w*.059,w*.030],
      isSara?0x523121:0x82654e,isSara?0x523121:0x82654e,8,5));
    orient(ellipsoid(head,`glossy-eye-${side}`,eyeGlossMat,eye.clone().addScaledVector(facing,w*.013).toArray(),
      [w*.060,w*(isSara?.048:.053),w*.038],white,white,12,8));
    orient(ellipsoid(head,`eye-glint-${side}`,shineMat,eye.clone().addScaledVector(facing,w*.049)
      .add(new THREE.Vector3(0,w*.020,-w*.010)).toArray(),[w*.015,w*.015,w*.007],0xffffff,0xffffff,6,4));
    orient(ellipsoid(head,`eye-glint-small-${side}`,shineMat,eye.clone().addScaledVector(facing,w*.047)
      .add(new THREE.Vector3(0,-w*.016,w*.008)).toArray(),[w*.007,w*.007,w*.004],0xf3ebe0,0xf3ebe0));
  }
  ellipsoid(head,'leather-nose',noseMat,[length*.205,h*.032,0],[w*.060,h*.039,w*.086],white,white,12,8);
  ellipsoid(head,'nose-shine',shineMat,[length*.205+w*.014,h*.032+h*.034,-w*.022],[w*.024,h*.009,w*.022],0xd9d2cc,0xd9d2cc,8,4);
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
  // Fine, tapered cream whiskers rooted in each muzzle pad.
  for(const side of [-1,1])for(let k=0;k<4;k++){
    const start=new THREE.Vector3(length*(.154+k*.008),h*(.005-k*.005),side*w*.143);
    const end=start.clone().add(new THREE.Vector3(1.1-k*.47,-.55-k*.22,side*(isSara?2.1:2.8)));
    const delta=end.clone().sub(start);
    const hair=new THREE.Mesh(new THREE.CylinderGeometry(.018,.078,delta.length(),4,1,true),new THREE.MeshStandardMaterial({color:0xd2bda1}));
    hair.position.lerpVectors(start,end,.5);hair.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());
    hair.name='muzzle-hair-'+side+'-'+k;head.add(hair);
  }
  // Rough-coated Jack Russells wear a small beard and whisker puffs on the muzzle.
  ellipsoid(head,'rough-coat-beard',furMat,[length*.128,-h*.074,0],[length*.056,h*(isSara?.034:.050),w*.121],0xf1ebdf,white,10,6);
  for(const side of [-1,1]) ellipsoid(head,`whisker-puff-${side}`,furMat,[length*.168,h*.006,side*w*.104],
    [length*.043,h*(isSara?.041:.058),w*.067],isSara?0xf3eee4:white,white,8,6);
  // Layered cheek locks are merged with the face, not extra meshes per frame.
  for(const side of [-1,1]) for(let i=0;i<4;i++){
    const size=isSara?.72:1;
    const lock=ellipsoid(head,`cheek-lock-${side}-${i}`,furMat,
      [length*(.072+i*.028),h*(.035-i*.015),side*w*(.185-.014*i)],
      [1.65*size,(2.25-.16*i)*size,1.09*size],0xe5dccb,white,4,3);
    lock.rotation.z=-.36+i*.18;
  }
  ellipsoid(head,'lower-jaw',furMat,[length*.116,-h*.031,0],[length*.068,h*.039,w*.142],
    0xeee4d3,white,10,6);
  ellipsoid(head,'visible-pink-tongue',furMat,[length*.174,-h*(isSara?.068:.052),0],[length*.033,h*(isSara?.047:.025),w*.055],
    0xc35d7a,0xe5809e,10,6);

  const tail=new THREE.Group(); tail.name='tail';
  tail.position.set(-length*.34,h*.65,0); body.add(tail);
  // 莎拉 has a shorter white plume. Its root meets the brown saddle.
  const plume=isSara ? [
    [0,0,.067],[.055,-.023,.077],[.095,-.043,.080],[.120,-.057,.078],
    [.144,-.072,.084],[.179,-.089,.096],[.218,-.103,.101],
    [.254,-.114,.091],[.281,-.117,.069],[.301,-.113,.042],[.309,-.108,.008]
  ] : [
    [0,0,.063],[.06,-.029,.076],[.13,-.053,.082],[.20,-.060,.106],
    [.252,-.050,.113],[.294,-.035,.099],[.328,-.016,.079],
    [.351,-.003,.059],[.364,.004,.036],[.371,.008,.008]
  ];
  sculptRings(tail,'curved-white-tail',plume,isSara?16:12,([rise,x,radius],angle) =>
    [length*x*F.tailK+w*radius*F.tailFluff*Math.cos(angle), h*rise*F.tailK,
      w*((isSara?.08:0)*rise-radius*F.tailFluff*Math.sin(angle))],
    (x,y,z)=>mix(white,tailBrown,isSara?1-smooth(.13,.156,y/h+.009*Math.sin(z*1.5+x)):0));

  // Fuller plume: soft lobes around the tail, hair lying along it toward the tip.
  {
    const blobs=[], K=F.tailK, pts=plume.map(([rise,x,radius])=>new THREE.Vector3(length*x*K,h*rise*K,0));
    let seed=77; const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    for(let e=2;e<plume.length-1;e++){
      const axis=pts[e+1].clone().sub(pts[e-1]).normalize(), side=new THREE.Vector3(0,0,1);
      const perp=new THREE.Vector3().crossVectors(axis,side).normalize();
      for(let k=0;k<3;k++){
        const ang=e*1.7+k*(Math.PI*2/3), n=perp.clone().multiplyScalar(Math.cos(ang)).addScaledVector(side,Math.sin(ang)).normalize();
        const r=w*plume[e][2]*F.tailFluff*(isSara?.85:.95);
        const rw=(isSara?1.85:1.9)*(.85+.3*rand());
        const rootY=plume[e][0]*F.tailK;
        const col=isSara&&rootY<.15?new THREE.Color(tailBrown):new THREE.Color(0xf6f1e6);
        blobs.push({p:pts[e].clone().addScaledVector(n,r*.85),n,axis:axis.clone().addScaledVector(n,.45).normalize(),rw,rl:rw*1.45,color:col,tint:.985+.03*rand()});
      }
    }
    fluffBlobs(tail,'plume-fluff',blobs);
  }

  // Overlapping, tapered tufts baked into the existing head and tail segments.
  for(let i=0;i<8;i++){
    const a=i*2.4, t=i/8;
    const tuft=ellipsoid(tail,`plume-lock-${i}`,furMat,
      [length*(isSara?-.094:-.046+t*.024)+1.63*Math.cos(a),h*(.165+t*.105)*F.tailK,1.72*Math.sin(a)*F.tailFluff],
      [.89,2.5,.83],0xf0e9db,white,4,3);
    tuft.rotation.z=(isSara?.28:-.12)-.28*Math.cos(a);
    tuft.rotation.x=.32*Math.sin(a);
  }
  if(!isSara) for(let i=-4;i<=4;i+=2){
    const tuft=ellipsoid(head,`beard-tip-${i}`,furMat,
      [length*(.139+.009*Math.cos(i*2)), -h*.066, i*.67],
      [.76,2.42+.5*Math.cos(i*3),.78],0xede3ce,white,4,3);
    tuft.rotation.x=-i*.064;tuft.rotation.z=.19;
  }
  // Two webbing loops follow the sculpted coat. The rear loop sits behind the
  // forelegs; the angled front loop crosses the breast ahead of them.
  const straps=new THREE.Group(); straps.name='close-fitting-harness'; body.add(straps);
  const rear=()=>.047;
  const front=a=>.184+.045*(1-Math.cos(a));
  function makeBand(name,path,offset,width,material,lift) {
    const positions=[], indices=[], segments=24;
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
  makeBand('ribcage-ellipse-webbing',rear,0,3.7,isSara?trimMat:strapMat,.34+coatLift);
  makeBand('breast-webbing',front,0,4.2,strapMat,.34+coatLift);
  makeBand('harness-contrasting-trim',front,-1.56,.61,trimMat,.48+coatLift);
  makeBand('harness-second-trim',front,1.56,.61,trimMat,.48+coatLift);
  makeBand('rear-webbing-edge',rear,-1.5,.55,trimMat,.48+coatLift);
  function connector(name,angle,material,width) {
    const positions=[], indices=[];
    // Follow the curved chest instead of spanning the two edges with a flat chord.
    const rows=5, sections=Math.ceil(width*8), row=sections+1;
    for(let j=0;j<=rows;j++) for(let i=0;i<=sections;i++) {
      const a=angle+(2*i/sections-1)*width, rx=rear()+(front(a)-rear())*j/rows;
      const [x,y,z]=bodyPoint(sectionAt(baseRings,rx),a);
      positions.push(x,y+(.57+coatLift)*Math.cos(a),z+(.57+coatLift)*Math.sin(a));
      if(j<rows&&i<sections) {
        const k=j*row+i;
        indices.push(k,k+1,k+row,k+1,k+row+1,k+row);
      }
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geometry.setIndex(indices); geometry.computeVertexNormals();
    const mesh=new THREE.Mesh(geometry,material); mesh.name=name; mesh.castShadow=mesh.receiveShadow=true; straps.add(mesh);
  }
  connector('dorsal-harness-panel',0,strapMat,1.28);
  connector('sternum-harness-link',Math.PI,strapMat,.35);
  for(const side of [-1,1])connector('vest-border-'+side,side*1.33,trimMat,.045);
  const [bx,by]=bodyPoint(sectionAt(baseRings,.10),0);
  ellipsoid(straps,'webbing-buckle',detailMat,[bx,by+.73+coatLift,0],[1.5,.55,1.52],white,white,8,5);
  // Rolled piping and a brushed fastening loop, baked into the body draw.
  makeBand('webbing-piping',rear,1.22,.27,isSara?strapMat:trimMat,.49+coatLift);
  const clip=new THREE.Mesh(new THREE.TorusGeometry(1.06,.19,4,10),new THREE.MeshStandardMaterial({color:0xb7b4a6,roughness:.32}));
  clip.name='buckle-ring';clip.position.set(bx,by+1.12+coatLift,0);clip.rotation.y=Math.PI/2;straps.add(clip);
  // The leash clips onto the top of this buckle (read by worldDogTip in avatar_leashes.js).
  straps.userData.leashClip=[bx,by+.73+.5+coatLift,0];

  // Bake each articulated segment into one vertex-colored draw.
  const dogMat=new THREE.MeshStandardMaterial({color:0xffffff,vertexColors:true,roughness:1});
  dogMat.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\nattribute float aRough;\nvarying float vRough;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvRough=aRough;');
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>','#include <common>\nvarying float vRough;')
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=clamp(vRough,.04,1.);');
  };
  dogMat.customProgramCacheKey=()=>'home3d-dog-baked-v1';
  // Bake the harness into the body; retain its anchor.
  for(const child of [...straps.children]) if(child.isMesh) { child.userData.partGroup='harness'; body.add(child); }
  function bakeSegment(group) {
    const meshes=group.children.filter(child=>child.isMesh&&child.geometry);
    if(!meshes.length) return;
    const positions=[], normals=[], colors=[], rough=[], indices=[]; let offset=0;
    const ranges={}, parts=[]; const tmp=new THREE.Color();
    for(const mesh of meshes) {
      const g=mesh.geometry.clone(), src=mesh.material;
      g.applyMatrix4(new THREE.Matrix4().compose(mesh.position,mesh.quaternion,mesh.scale));
      const p=g.attributes.position, n=g.attributes.normal, c=g.attributes.color, ix=g.index;
      const indexStart=indices.length;
      for(let i=0;i<p.count;i++) {
        positions.push(p.getX(i),p.getY(i),p.getZ(i));
        normals.push(n.getX(i),n.getY(i),n.getZ(i));
        if(src.vertexColors&&c) tmp.setRGB(c.getX(i),c.getY(i),c.getZ(i)).multiply(src.color);
        else tmp.copy(src.color);
        colors.push(tmp.r,tmp.g,tmp.b); rough.push(src.roughness);
      }
      if(ix) for(let i=0;i<ix.count;i++) indices.push(ix.getX(i)+offset);
      else for(let i=0;i<p.count;i++) indices.push(i+offset);
      ranges[mesh.name]=[offset,offset+p.count];
      parts.push({name:mesh.name,vertexStart:offset,vertexCount:p.count,indexStart,indexCount:indices.length-indexStart,
        color:src.color.getHex(),roughness:src.roughness,group:mesh.userData.partGroup||null});
      offset+=p.count; g.dispose();
    }
    const merged=new THREE.BufferGeometry();
    merged.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    merged.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
    merged.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    merged.setAttribute('aRough',new THREE.Float32BufferAttribute(rough,1));
    merged.setIndex(indices);
    const mesh=new THREE.Mesh(merged,dogMat); mesh.name=`${group.name}-merged-${meshes[0].name}`;
    mesh.userData.mergedSources=meshes.map(old=>old.name); mesh.userData.mergedRanges=ranges; mesh.userData.parts=parts;
    mesh.castShadow=mesh.receiveShadow=true;
    for(const old of meshes) { group.remove(old); old.geometry.dispose(); }
    group.add(mesh);
  }
  const bakeTree=group=>{ for(const child of [...group.children]) if(child.isGroup) bakeTree(child); bakeSegment(group); };
  bakeTree(root);
  // Off by default: the page puts the harness on with the leash.
  wearable(root,body.children.find(child=>child.userData.parts?.some(p=>p.group==='harness')));

  let elapsed=0, gaitAcc=0, lastPoseGait=null, lookYaw=0, moveBlend=0, stairsBlend=0, climbRate=0, lastRootY=null, floorSettle=0;
  const soleLift=[0,0,0,0];   // cm each hip is moved so its sole meets the floor
  root.userData.soleLift=soleLift;
  let excite=.2, wagPhase=0, stillTime=0, lastLook=0, lastBob=0, standTime=0;
  // Crossing waits last 3.5-5.5 s: Sara sits down almost at once, Maji puts her nose down for a quick sniff
  // and only sits if the wait drags on.
  const sitAfter=isSara?2.2:14;
  const seed=[...String(item.id||item.name||'dog')].reduce((n,c)=>n*31+c.charCodeAt(0)&0xffff,7)/65535;
  // Blend a compact set of joint targets so every brain state can transition
  // without adding meshes, materials, or per-frame allocations.
  const pivotY=h*.52, baseHip=legs.map(({hip})=>hip.position.clone());
  const poseTargets={
    stand:{bodyY:0,bodyZ:0,front:0,rear:0},
    down:{bodyY:-h*.20,bodyZ:-.025,front:1.25,rear:.92},
    sit:{bodyY:-h*.105,bodyZ:F.sitPitch,front:.05-F.sitPitch,rear:F.sitRear},
    stretch:{bodyY:-h*.26,bodyZ:-.54,front:1.5,rear:-.16},
    eat:{bodyY:-h*.06,bodyZ:-.30,front:.34,rear:.04},
  };
  const setBodyPose=(y,z)=>{body.rotation.z=z;body.position.set(Math.sin(z)*pivotY,y+pivotY*(1-Math.cos(z)),0);};
  // Lowest world point of a part. Each geometry is cut into short runs of vertices with their own
  // bounds; a run that cannot go below the minimum so far is skipped. The result is the same.
  const RUN=48,bounds=new WeakMap();
  const boundsOf=(attribute,count=attribute.count)=>{
    let got=bounds.get(attribute);
    if(got&&got.version===attribute.version&&got.array===attribute.array)return got;
    const p=attribute.array,runs=Math.ceil(count/RUN),box=new Float64Array(runs*6);
    for(let r=0;r<runs;r++){
      const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
      for(let i=r*RUN*3,end=Math.min(count*3,(r+1)*RUN*3);i<end;i++){const k=i%3;if(p[i]<lo[k])lo[k]=p[i];if(p[i]>hi[k])hi[k]=p[i];}
      for(let k=0;k<3;k++){box[r*6+k]=(lo[k]+hi[k])/2;box[r*6+3+k]=(hi[k]-lo[k])/2;}
    }
    got={version:attribute.version,array:p,box,runs,count,first:0};bounds.set(attribute,got);return got;
  };
  const minLegY=hip=>{
    hip.updateWorldMatrix(true,true);let min=Infinity;
    hip.traverse(mesh=>{if(!mesh.isMesh||!mesh.layers.mask||mesh.userData.dogDetail)return;
      const attribute=mesh.geometry.attributes.position,p=attribute.array,e=mesh.matrixWorld.elements,got=boundsOf(attribute,mesh.geometry.userData.skinCount),box=got.box;
      const x=e[1],y=e[5],z=e[9],t=e[13],ax=Math.abs(x),ay=Math.abs(y),az=Math.abs(z);
      // The run that held the minimum last time goes first, so most others are skipped.
      for(let n=-1;n<got.runs;n++){
        const r=n<0?got.first:n,o=r*6;
        if(n===got.first||box[o]*x+box[o+1]*y+box[o+2]*z+t-box[o+3]*ax-box[o+4]*ay-box[o+5]*az>=min)continue;
        for(let i=r*RUN*3,end=Math.min(got.count*3,(r+1)*RUN*3);i<end;i+=3){
          const v=p[i]*x+p[i+1]*y+p[i+2]*z+t;if(v<min){min=v;got.first=r;}}
      }});
    return min;
  };
  root.userData.lowest=minLegY;
  // Fold the hocks while keeping the pads down.
  const foldHock=(leg,pitch,still=1)=>{
    if(leg.front)return;
    // The sculpted leg folds at its own soft hock (see bend), so its carrier stays unrotated and unsquashed.
    if(leg.skin)still=0;
    const hock=leg.hip.children[0], fold=still*clamp(pitch/poseTargets.sit.bodyZ,0,1);
    hock.rotation.z=-F.hockFold*fold;
    hock.scale.set(1+F.hockSquash*fold,1-F.hockSquash*fold,1);
  };
  // Sitting: the rump rests on the floor. Solve the body height from the coat itself so the rump touches the floor.
  {
    const loft=body.children.find(c=>c.userData.mergedRanges?.['sculpted-ribcage-waist-haunch-neck']);
    if(loft){
      const [a,b]=loft.userData.mergedRanges['sculpted-ribcage-waist-haunch-neck'], pos=loft.geometry.attributes.position;
      setBodyPose(0,poseTargets.sit.bodyZ); root.updateMatrixWorld(true);
      const point=new THREE.Vector3(); let min=Infinity;
      for(let i=a;i<b;i++){point.fromBufferAttribute(pos,i).applyMatrix4(loft.matrixWorld);min=Math.min(min,point.y);}
      poseTargets.sit.bodyY=.2-min;
    }
  }
  // An upright seat is taller than the standing legs reach from the raised shoulder, so the straight forelegs lengthen to the floor.
  const sitStretch=legs.map(()=>1);
  {
    const t=poseTargets.sit; setBodyPose(t.bodyY,t.bodyZ);
    legs.forEach((leg,i)=>{
      if(!leg.front)return;
      leg.hip.position.copy(baseHip[i]); leg.hip.rotation.z=t.front; leg.hip.scale.y=1; root.updateMatrixWorld(true);
      const hy=new THREE.Vector3().setFromMatrixPosition(leg.hip.matrixWorld).y;
      sitStretch[i]=clamp((hy-.25)/Math.max(1,hy-minLegY(leg.hip)),1,1.7);
      leg.hip.scale.y=1;
    });
  }
  const floorOffsets={};
  for(const [state,target] of Object.entries(poseTargets)){
    setBodyPose(target.bodyY,target.bodyZ);
    floorOffsets[state]=legs.map((leg,i)=>{leg.hip.position.copy(baseHip[i]);leg.hip.rotation.z=leg.front?target.front:target.rear;
      leg.hip.scale.y=target===poseTargets.sit?sitStretch[i]:1;
      foldHock(leg,target.bodyZ);
      return (.25-minLegY(leg.hip))/Math.cos(target.bodyZ);});
  }
  legs.forEach((leg,i)=>{leg.hip.position.copy(baseHip[i]);leg.hip.rotation.z=0;leg.hip.scale.y=1;foldHock(leg,0);});setBodyPose(0,0);root.updateMatrixWorld(true);
  // Hip-to-ground length of each standing leg, used to keep a planted paw on the spot.
  const legLen=legs.map((_,i)=>Math.max(8,baseHip[i].y+floorOffsets.stand[i]-.25));
  // Where each paw's sole stands, in the dog's own space (the jump below plants them from here).
  const restPaw=legs.map(({front},i)=>({x:baseHip[i].x+w*(front?.045:-.023),y:baseHip[i].y+floorOffsets.stand[i]-h*.401}));
  let postureMove=null,postureState=null,postureTargets=null,postureFeet=null;
  const posturePads=legs.map(()=>null),aim=new THREE.Quaternion();
  const lastSofaPads=legs.map(()=>null);
  const lastSofaRotations=legs.map(()=>null);
  let lastSofaSpine=null,lastSofaOrientation=null,lastSofaPitch=null,lastSofaHead=null,lastSofaSurface=null;
  let sofaDt=0,sofaRelease=0;
  const airTurn=new THREE.Quaternion();
  let wakePose=null;
  let coordinatedPose=null,coordinatedRelease=0,coordinatedRecall=false;
  const wakeParts=[body,head,tail,...legs.flatMap(({hip})=>{
    const parts=[];hip.traverse(o=>{if(!o.isMesh)parts.push(o);});return parts;
  })];
  let poseBlend={bodyY:0,bodyZ:0,headZ:0,headX:0,headY:h*F.headStand,front:0,rear:0,elbow:0,trail:0};
  // Second-order (critically damped) pose follow: a state change eases in and out, no velocity pop.
  const poseSpring={};for(const key of Object.keys(poseBlend))poseSpring[key]=Motion.makeSpring(poseBlend[key]);
  // Secondary motion: tail follow-through, chest breathing, acceleration lean, yawn, head look pitch.
  const tailY=Motion.makeSpring(),tailZ=Motion.makeSpring(),tailX=Motion.makeSpring();
  const tugShake=Motion.makeSpring(),brace=Motion.makeSpring();
  let shaking=0,shakeTurn=0,sniffFollow=0,sniffClock=0,backArch=0;const shakeAt=lag=>shaking*(isSara?.93:1)*Math.sin(shakeTurn-lag);
  const workoutTilt=Motion.makeSpring(),workoutNod=Motion.makeSpring();
  const lookPitch=Motion.makeSpring(),leanSpring=Motion.makeSpring();
  let headingSet=false,swinging=false,prevSpeed=0,accel=0,stopAge=-1,stopAmp=0,drive=0,breathPhase=isSara?2.1:0,poise=0,heed=1,winded=0,puff=0,warm=0,earFold=0,yawnAt=16+seed*30,yawnT=-1,gripTime=0;
  const footOffsets=legs.map(()=>0);
  const risePads=legs.map(()=>new THREE.Vector3()),riseDelta=new THREE.Vector3();
  const risingPaws=legs.map(()=>false),riseSettled=legs.map(()=>0),riseLocal=new THREE.Vector3();
  const riseMoving=legs.map(()=>false),riseOffsets=legs.map(()=>new THREE.Vector3());
  let wasSitting=false,riseSeen=false;
  const tailAnchor=new THREE.Vector3(),tailGoal=new THREE.Vector3(),tailShift=new THREE.Vector3();
  let tailSeen=false,tailFollowing=false;
  const gaitPads=legs.map(()=>new THREE.Vector3()),gaitCatch=legs.map(()=>false);
  let gaitSeen=false,wasMoving=false;
  const gaitRoot=new THREE.Vector3();
  let armLanding=false,armAge=-1,armDone=false;
  const blinkRanges=[];
  {
    const merged=head.children.find(child=>child.userData.mergedRanges?.['glossy-eye-1']);
    if(merged) for(const side of [-1,1]) for(const name of [`eye-rim-${side}`,`glossy-eye-${side}`,`eye-glint-${side}`,`eye-glint-small-${side}`]) {
      const [a,b]=merged.userData.mergedRanges[name], pos=merged.geometry.attributes.position;
      blinkRanges.push({a,b,pos,rest:pos.array.slice(a*3,b*3)});
    }
  }
  root.userData.fetchSocket=fetchSocket;
  const foldSpring=Motion.makeSpring(0);
  let curl=0,folded=0,doze=0,round=0;
  // Three ways to sleep: 0 flat on the side, 1 curled up, 2 on the chest with the chin on the paws. The next one
  // each nap; 瑪吉 and 莎拉 start on different ones. pose.nap fixes it (stills and tests).
  let naps=String(item.id)==='狗-2'?1:0,nap=0,wasAsleep=false;
  // Independent leg buffers support sit, limp and bow poses.
  function bend(leg,amount,sit=0,limp=0,bow=0){
    const skin=leg.skin,key=amount+sit*10+limp*100+bow*1000;
    if(!skin||Math.abs(key-skin.last)<.001)return;
    const {geometry,rest}=skin,p=geometry.attributes.position;
    for(let i=0;i<p.count;i++){
      const x=rest[3*i],y=rest[3*i+1],joint=leg.front?6:7;
      const a=((leg.front?.32:-1.12)*amount-1.25*sit+1.3*limp+.45*bow)*smoothstep(joint-2.5,joint+2.5,-y);
      const c=Math.cos(a),s=Math.sin(a);
      // Counter-rotate the toes so the pads, not the knuckles, meet the floor.
      const toe=(leg.front?-1.42*Math.min(amount,1.2)-2.5*limp-1.35*bow:-.5*sit)*smoothstep(10.5,14,-y);
      const u=Math.cos(toe)*x-Math.sin(toe)*(y+13);
      const v=Math.sin(toe)*x+Math.cos(toe)*(y+13)-13;
      p.setXYZ(i,c*u-s*(v+joint),s*u+c*(v+joint)-joint,rest[3*i+2]);
    }
    p.needsUpdate=true;geometry.computeBoundingSphere();skin.last=key;
    skin.bent=p.array.slice();skin.sunk='';
  }
  // Lying down, the body drops and the coat settles while the hind paws stay on the floor, which
  // left each thigh standing above the back like a ball. Draw what is outside the flank back into it.
  let flank=null;
  // The hind half of the settled back (dog_fur_motion coatCurve gives its shape), as the radius
  // of the skin from a line along the middle of the body, every 2 cm and every 15 degrees.
  const STEP=Math.PI/12;
  function flankProfile(){
    const mesh=body.getObjectByName('sculpt-body')?.children[0];
    if(!mesh?.isMesh)return null;
    const s=mesh.parent.scale,geometry=mesh.geometry.clone(),a=geometry.attributes.position;
    for(let i=0;i<a.count;i++){
      const y=a.getY(i),under=1-smoothstep(12,24,y);
      a.setXYZ(i,a.getX(i)*s.x,(y-.13*Math.max(0,y-12))*s.y,a.getZ(i)*s.z*(1+.105*under));
    }
    geometry.computeBoundingSphere();
    const skin=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));
    const ray=new THREE.Raycaster(),from=new THREE.Vector3(),along=new THREE.Vector3(),rows=new Map();
    for(let k=-16;k<=0;k++){
      let top=-Infinity,low=Infinity;
      for(let i=0;i<a.count;i++)if(Math.abs(a.getX(i)-k*2)<1.5){top=Math.max(top,a.getY(i));low=Math.min(low,a.getY(i));}
      if(top<=low)continue;
      const mid=(top+low)/2,radius=[];
      for(let j=-6;j<=6;j++){
        ray.set(from.set(k*2,mid,0),along.set(0,Math.cos(j*STEP),Math.sin(j*STEP)));
        const hit=ray.intersectObject(skin).pop();
        radius.push(hit?hit.distance:0);
      }
      if(radius[6])rows.set(k,{mid,radius});
    }
    geometry.dispose();skin.material.dispose();
    if(!rows.size)return null;
    return {rows,first:Math.min(...rows.keys()),last:Math.max(...rows.keys())};
  }
  // Sitting, a foreleg is not a post stuck under the chest: its upper half widens into the shoulder and elbow.
  // Only the vertices move; the leg meshes are copied once for each dog.
  function shoulder(leg,weight){
    const amount=Math.round(clamp(weight,0,1)*10)/10,mesh=leg.hip.getObjectByName('sculpt-'+leg.hip.name)?.children[0];
    if(!mesh?.isMesh||(leg.wide||0)===amount)return;
    leg.wide=amount;
    if(!leg.slim){mesh.geometry=mesh.geometry.clone();leg.slim=mesh.geometry.attributes.position.array.slice();}
    const p=mesh.geometry.attributes.position,a=p.array,from=leg.slim;
    for(let i=0;i<a.length;i+=3){
      const up=smoothstep(-13,-1,from[i+1])*amount;
      // More toward the chest behind and above the elbow than to the side, so the elbows stay in.
      a[i]=.8+(from[i]-.8)*(1+.85*up)-1.3*up;
      a[i+2]=from[i+2]*(1+.4*up);
    }
    p.needsUpdate=true;mesh.geometry.computeBoundingSphere();
  }
  function tuckHaunch(leg,weight){
    const skin=leg.skin;
    if(!skin)return;
    const w=Math.round(clamp(weight,0,1)*50)/50,hip=leg.hip,hock=hip.children[0];
    const holder=hock.getObjectByName(`sculpt-${hip.name}`),mesh=holder?.children[0];
    if(!mesh||!(flank??=flankProfile()))return;
    const key=w&&[w,hip.position.y.toFixed(1),hip.rotation.z.toFixed(2),hip.rotation.x.toFixed(2),hip.scale.y.toFixed(2),skin.last.toFixed(2)].join();
    if(key===skin.sunk||!w&&!skin.sunk)return;
    const g=skin.geometry,p=g.attributes.position,from=skin.bent||skin.rest;
    const toBody=new THREE.Matrix4(),v=new THREE.Vector3();
    for(const node of [hip,hock,holder,mesh]){node.updateMatrix();toBody.multiply(node.matrix);}
    const back=toBody.clone().invert();
    for(let i=0;i<p.count;i++){
      v.set(from[3*i],from[3*i+1],from[3*i+2]);
      if(w){
        v.applyMatrix4(toBody);
        const row=v.x<2&&flank.rows.get(clamp(Math.round(v.x/2),flank.first,flank.last));
        const up=row?v.y-row.mid:0;
        if(up>0){
          // Just inside the skin, so the two surfaces never fight; eased in above mid height.
          const r=Math.hypot(up,v.z),at=clamp(Math.atan2(v.z,up)/STEP+6,0,12),j=Math.min(11,Math.floor(at));
          const limit=(.82-(isSara?.1*(1-smoothstep(-18,-12,v.x)):0))*(row.radius[j]+(row.radius[j+1]-row.radius[j])*(at-j));
          if(limit&&r>limit){const k=1-(1-limit/r)*w*smoothstep(0,3,up);v.y=row.mid+up*k;v.z*=k;}
        }
        v.applyMatrix4(back);
      }
      p.setXYZ(i,v.x,v.y,v.z);
    }
    p.needsUpdate=true;g.computeBoundingSphere();
    skin.sunk=key||'';
  }
  let nextBlink=(isSara?1.4:2.8)+seed,blink=0,attention=0;
  // Ears: the folded-ear vertices live inside the merged head mesh, so they flop by
  // rewriting those vertices in place (no extra meshes or draw calls).
  const earFlop=[],zero=[0,0,0],poseKeys=Object.keys(poseBlend);
  {
    const merged=head.children.find(child=>child.userData.mergedRanges?.['folded-ear-1']);
    if(merged) for(const side of [-1,1]) {
      const [a,b]=merged.userData.mergedRanges[`folded-ear-${side}`];
      const pos=merged.geometry.attributes.position, nor=merged.geometry.attributes.normal;
      earFlop.push({side,a,b,pos,nor,restPos:pos.array.slice(a*3,b*3),restNor:nor.array.slice(a*3,b*3),
        pivot:[-length*.018,h*.255,side*w*.185],az:Motion.makeSpring(),ax:Motion.makeSpring(),shownX:0,shownZ:0});
    }
  }
  function flopEars(dt,vy,yawRate,speedFactor,perk=0) {
    for(const ear of earFlop) {
      const tz=clamp(-vy*.012,-.4,.4)-.22*speedFactor+.11*perk;
      const tx=.05+clamp(yawRate*.05*ear.side,-.25,.25)+.04*speedFactor;
      const az=clamp(Motion.stepSpring(ear.az,tz,dt,isSara?10.8:12.4,.52),-.6,.6),ax=clamp(Motion.stepSpring(ear.ax,tx,dt,isSara?10.8:12.4,.52),-.4,.5);
      if(Math.abs(ax-ear.shownX)<.002&&Math.abs(az-ear.shownZ)<.002) continue;
      ear.shownX=ax; ear.shownZ=az;
      const thetaX=-ear.side*ax, cx=Math.cos(thetaX), sx=Math.sin(thetaX), cz=Math.cos(az), sz=Math.sin(az);
      const rotate=(x,y,z,out,i,offset)=>{
        x-=offset[0]; y-=offset[1]; z-=offset[2];
        const y1=y*cx-z*sx, z1=y*sx+z*cx;          // swing outward about the front-back axis
        const x2=x*cz-y1*sz, y2=x*sz+y1*cz;        // flick forward/back about the side axis
        out[i]=x2+offset[0]; out[i+1]=y2+offset[1]; out[i+2]=z1+offset[2];
      };

      for(let i=0;i<ear.restPos.length;i+=3) {
        rotate(ear.restPos[i],ear.restPos[i+1],ear.restPos[i+2],ear.pos.array,ear.a*3+i,ear.pivot);
        rotate(ear.restNor[i],ear.restNor[i+1],ear.restNor[i+2],ear.nor.array,ear.a*3+i,zero);
      }
      ear.pos.needsUpdate=ear.nor.needsUpdate=true;
    }
  }
  const smoothstep=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
  const wrapAngle=a=>Math.atan2(Math.sin(a),Math.cos(a));
  // Lateral walk footfalls.
  const WALK=[0,Math.PI,Math.PI*.5,Math.PI*1.5];
  // A pivot can exhaust the paw lock before the normal swing. Take
  // a short recovery step instead of teleporting the planted pad.
  const recovery=legs.map(()=>({t:0,carry:0,offset:new THREE.Vector3(),from:new THREE.Vector3(),lifted:false,swing:0,sweep:0}));
  // A toe can still be vertically above its mark through lift-off and
  // touchdown without bearing weight. Keep the mark across those frames.
  const marked=[false,false,false,false];
  const contacts=root.userData.pawContacts=[false,false,false,false];
  const landPads=legs.map(()=>new THREE.Vector3());
  const lastRoot={x:null,z:0};let inPlace=0,gaitWas=null;
  const locks=legs.map(()=>new THREE.Vector3()),paw=new THREE.Vector3(),targetPaw=new THREE.Vector3();
  // Not travelling (turning on the spot, or just stopped): each paw stays where it is on the floor and is
  // picked up and put down again, one at a time, when the body has turned or settled away from it.
  const feet=legs.map(()=>({on:false,known:false,x:0,z:0,t:0,fx:0,fz:0,lx:0,lz:0,hx:0,hz:0})),STEP_S=.1,STEP_AT=1.4,STEP_MOST=13;
  let afterStretch=0;
  const toPlan=new THREE.Matrix4(),toBody=new THREE.Matrix4();
  const rollUp=new THREE.Vector3(),rollInverse=new THREE.Matrix4();
  let gallop=0,trot=0,turn=0,appendageTurn=0,previousYaw=null,wasFlying=false,impact=0,jumping=false,kicked=0;
  const LAND=.36;
  // Transverse gallop with unwrapped phase offsets.
  const GALLOP=[0,2*Math.PI-.82,Math.PI,Math.PI-.82];
  const TROT=[0,Math.PI,Math.PI+.32,.32], BOUND=[0,.28,Math.PI*.92,Math.PI*.92+.28];
  // Advance gait phase by distance traveled.
  const STRIDE_CM=F.strideCm;
  // Stance share of the cycle: walk (four-beat, mostly on the ground), trot, gallop.
  const HIP_PLAY=5.5, LEAP=1.08, WALK_DUTY=.62, TROT_DUTY=.48, GALLOP_DUTY=.29, SWING_EASE=.15;
  const gaitLength=v=>dogStride(v,isSara);
  let strideNow=gaitLength(0);
  // How far the toes hang below the pad point at each swing angle, per leg, so a planted paw
  // sits on the floor instead of through it. Filled once per geometry (the sculpt loads later).
  const SOLE_STEPS=13,SOLE_MAX=.9,soles=legs.map(()=>({skin:null,drop:new Float32Array(SOLE_STEPS),ready:false}));
  const solePoint=new THREE.Vector3();
  function soleDrop(i,theta){
    const leg=legs[i],table=soles[i];
    if(!table.ready||table.skin!==leg.skin){
      const {hip,front}=leg,rz=hip.rotation.z,rx=hip.rotation.x,sy=hip.scale.y;
      for(let k=0;k<SOLE_STEPS;k++){
        const a=(k/(SOLE_STEPS-1)*2-1)*SOLE_MAX;
        hip.rotation.z=a;hip.rotation.x=0;hip.scale.y=1/Math.cos(a);
        const low=minLegY(hip);
        solePoint.set(w*(front?.045:-.023),-h*.401,0).applyMatrix4(hip.matrixWorld);
        table.drop[k]=Number.isFinite(low)?solePoint.y-low:0;
      }
      hip.rotation.z=rz;hip.rotation.x=rx;hip.scale.y=sy;hip.updateWorldMatrix(false,true);
      table.skin=leg.skin;table.ready=true;
    }
    const u=(clamp(theta/SOLE_MAX,-1,1)+1)/2*(SOLE_STEPS-1),k=Math.min(SOLE_STEPS-2,Math.floor(u));
    return table.drop[k]+(table.drop[k+1]-table.drop[k])*(u-k);
  }
  const legCycle=(angle,out,duty,flat)=>{
    const u=((angle/(Math.PI*2))%1+1)%1;
    if(u<duty){out.x=1-2*u/duty;out.lift=0;}
    // In the swing the paw leaves and lands at rest on the ground, not moving with the body:
    // from where the dog is, it first trails a little further and reaches a little past its mark.
    else{
      const v=(u-duty)/(1-duty);out.x=-1+2/duty*(v*v*(3-2*v)-(1-duty)*v);out.lift=Math.sin(Math.PI*v)**.6;out.swing=v;
      if(flat){
        // The same speed at both ends, with a flat top, so the fastest point is no faster.
        const m=2*(1-duty)/duty,R=SWING_EASE,peak=(2+m)/(1-R)-m;
        const half=t=>{if(t>R)return (peak+m)*(t-R/2)-m*t;const q=t/R;return (peak+m)*R*(q*q*q-q*q*q*q/2)-m*t;};
        out.x=-1+(v<.5?half(v):2-half(1-v));
      }
    }
    return out;
  };
  const cycleOut={x:0,lift:0,swing:0};
  const tailHome=tail.position.clone(),plumeHome=tailHome.clone();
  const express=expression(isSara);
  let streetLook=0,pairLean=0,pairYaw=0,pairPitch=0,pivotWeight=0,pivotAngle=0,stepTurn=0;
  // Bound steps onto stair treads.
  const stairs={weight:0,tread:27,pitch:null,rise:0,angle:[0,0,0,0],size:[1,1,1,1]};
  const BOUND_WINDOW=.45, BOUND_LAG=.12, STAIR_KICK=.55;
  function treadLine(floor,x,z,dx,dz){
    // Nosings along the way it is heading, in cm along that line.
    const here=x*dx+z*dz,at=q=>floor(x+dx*(q-here),z+dz*(q-here)),edges=[];
    let last=at(here-75);
    for(let q=here-72;q<=here+75;q+=3){
      const next=at(q);
      if(Number.isFinite(next)&&Number.isFinite(last)&&Math.abs(next-last)>3){
        let lo=q-3,hi=q;for(let k=0;k<5;k++){const mid=(lo+hi)/2;if(Math.abs(at(mid)-last)>3)hi=mid;else lo=mid;}
        edges.push((lo+hi)/2);
      }
      last=next;
    }
    const nearest=edges.reduce((d,e)=>Math.min(d,Math.abs(e-here)),Infinity);
    if(nearest>=42)return null;
    // Synthetic treads extend the rhythm onto a landing, but their last
    // positional correction must reach zero before the sampler lets go.
    const printWeight=1-smoothstep(24,42,nearest);
    const gaps=edges.slice(1).map((e,i)=>e-edges[i]).filter(g=>g>18&&g<45).sort((a,b)=>a-b);
    const tread=gaps.length?gaps[gaps.length>>1]:stairs.tread;stairs.tread=tread;
    // A landing is walked as treads of the same depth, so the rhythm carries across it.
    const all=[edges[0]];
    for(const e of edges.slice(1)){
      const from=all[all.length-1],n=Math.max(1,Math.round((e-from)/tread));
      for(let k=1;k<=n;k++)all.push(from+(e-from)*k/n);
    }
    while(all[0]>here-75)all.unshift(all[0]-tread);
    while(all[all.length-1]<here+75)all.push(all[all.length-1]+tread);
    return {here,at,all,tread,printWeight};
  }
  // Where a pair's paws are when its own mark along the flight is q: on a tread, or crossing to the next.
  function printAt(line,q){
    const {all,at,tread}=line,W=tread*BOUND_WINDOW;
    let k=1;while(k<all.length-2&&Math.abs(all[k+1]-q)<Math.abs(all[k]-q))k++;
    const u=clamp((q-all[k]+W/2)/W,0,1),a=(all[k-1]+all[k])/2,b=(all[k]+all[k+1])/2,from=at(a),to=at(b);
    const move=smoothstep(0,1,u),up=to>from;
    return {q:a+(b-a)*move,ground:from+(to-from)*move,
      // Up rises before the nosing and down falls after it, so the paw goes over the edge.
      paw:from+(to-from)*smoothstep(0,1,clamp(up?u*1.7:(u-.41)*1.7,0,1)),lift:Math.sin(Math.PI*u)};
  }
  function bound(dt,pose,moving,speed){
    let line=null,dx=0,dz=0;
    if(pose.pawFloor&&moving&&speed>5){
      dx=Math.cos(-root.rotation.y);dz=Math.sin(-root.rotation.y);
      line=treadLine(pose.pawFloor,root.position.x,root.position.z,dx,dz);
    }
    stairs.weight+=((line?1:0)-stairs.weight)*(dt>0?1-Math.exp(-dt*7):0);
    const w0=stairs.weight,fresh=stairs.pitch===null;root.userData.stairBound=w0;
    if(w0<.01||!pose.pawFloor||!line&&fresh){stairs.pitch=null;return;}
    // Everything moves at a dog's pace toward what the flight asks; off the flight the last pose fades.
    const toward=(from,to,rate)=>fresh?to:from+clamp(to-from,-rate*dt,rate*dt);
    const len=h*.401,fore=baseHip[0].x,hind=baseHip[2].x;
    let pairs=null,aim=stairs.pitch??0,dxn=0,dzn=0;
    if(line){
      const {here,tread}=line,lag=tread*BOUND_LAG;
      pairs=[printAt(line,here+fore-lag),printAt(line,here+hind+lag)];
      // The height each hip must have for a leg of its true length to stand on its print.
      const hip=pairs.map((p,i)=>{const reach=clamp(p.q-(here+(i?hind:fore)),-len*.75,len*.75);
        return {y:p.ground+soles[i*2].drop[6]+Math.sqrt(len*len-reach*reach),at:i?hind:fore,by:baseHip[i*2].y};});
      aim=clamp(Math.atan2(hip[0].y-hip[1].y-(hip[0].by-hip[1].by),fore-hind),-.65,.65);
      stairs.pitch=toward(stairs.pitch,aim,2.5);
      const level=root.rotation.z;root.rotation.z+=(stairs.pitch-level)*w0;
      root.updateMatrix();body.updateWorldMatrix(true,false);
      let rise=0;
      for(const one of hip){solePoint.set(one.at,one.by,0).applyMatrix4(body.matrixWorld);rise+=(one.y-solePoint.y)/2;}
      stairs.rise=toward(stairs.rise,clamp(rise,-30,30),90);
    } else root.rotation.z+=(stairs.pitch-root.rotation.z)*w0;
    body.position.y+=stairs.rise*w0/Math.max(.5,Math.cos(root.rotation.z));
    body.updateWorldMatrix(true,false);
    dxn=Math.cos(-root.rotation.y);dzn=Math.sin(-root.rotation.y);
    // Keep the gaze closer to the horizon as the shoulders pitch up a flight.
    head.rotation.z-=.54*root.rotation.z*w0;
    const exact=[false,false,false,false];
    for(let i=0;i<4;i++){
      const leg=legs[i].hip,px=w*(legs[i].front?.045:-.023),drop=soles[i].drop[6];
      if(pairs){
        const pair=pairs[i<2?0:1];
        solePoint.copy(baseHip[i]).applyMatrix4(body.matrixWorld);
        const along=pair.q-(solePoint.x*dxn+solePoint.z*dzn),down=solePoint.y-(pair.paw+drop+len*.28*pair.lift);
        stairs.angle[i]=toward(stairs.angle[i],clamp(Math.atan2(along,Math.max(1,down))-root.rotation.z-body.rotation.z,legs[i].front?-.95:-STAIR_KICK,.95),9);
        // The paw really is on its print when neither limit nor pace is holding the leg back.
        exact[i]=Math.abs(stairs.angle[i]-(Math.atan2(along,Math.max(1,down))-root.rotation.z-body.rotation.z))<.2&&
          Math.abs(stairs.size[i]-Math.hypot(along,down)/len)<.2;
        // Legs keep their length: they only fold.
        stairs.size[i]=toward(stairs.size[i],clamp(Math.hypot(along,down)/len,.55,1),4);
      }
      leg.position.lerp(baseHip[i],w0);
      leg.rotation.x*=1-w0;
      leg.rotation.z+=(stairs.angle[i]-leg.rotation.z)*w0;
      leg.scale.y+=(stairs.size[i]-leg.scale.y)*w0;
      // A paw about to clip a nosing folds its leg out of the way.
      for(let k=0;k<3&&line&&w0>.6;k++){
        leg.updateWorldMatrix(false,false);
        solePoint.set(px,-len,0).applyMatrix4(leg.matrixWorld);
        const under=pose.pawFloor(solePoint.x,solePoint.z)-(solePoint.y-drop);
        if(!(under>1)||leg.scale.y<=.55)break;
        leg.scale.y=Math.max(.55,leg.scale.y-under/(len*Math.max(.5,Math.cos(leg.rotation.z+root.rotation.z+body.rotation.z))));
      }
      // Correct the residual toe offset in the pitched body frame. Fade out
      // towards mid-swing so the paw can still clear the next riser.
      if(pairs&&w0>.6){
        const print=pairs[i<2?0:1],weight=line.printWeight*smoothstep(.6,1,w0)*(1-print.lift);
        leg.updateWorldMatrix(false,false);
        solePoint.set(px,-len,0).applyMatrix4(leg.matrixWorld);
        const along=clamp(print.q-solePoint.x*dxn-solePoint.z*dzn,-2,2)*weight;
        const up=clamp(print.paw-minLegY(leg),-1.4,1.4)*weight;
        const a=root.rotation.z+body.rotation.z;
        leg.position.x+=along*Math.cos(a)+up*Math.sin(a);
        leg.position.y+=up*Math.cos(a)-along*Math.sin(a);
      }
      // Footsteps and contact shadows follow: a paw is down while its pair stands on a tread.
      if(w0>.5){marked[i]=false;contacts[i]=!!pairs&&w0>.9&&pairs[i<2?0:1].lift===0&&exact[i];}
    }
  }
  const fidgets=standing(isSara),BUSY=new Set(['shake','scratch','stretch','backStretch','yawn','belly','nest','sniff','lick','groom','gaze','pairSniff','pairRest']);
  const pawHold=makePawHold(THREE,root,legs,{width:w,length:h*.401,lowest:minLegY,sara:isSara});
  root.userData.pawHold=pawHold;   // restore() gives back the pose without the held paws
  // A planted paw turns its leg at the hip, or steps, instead of sliding.
  const V=()=>new THREE.Vector3(),pins=legs.map(()=>({ox:0,oy:0,oz:0,lx:0,lz:0,rest:0,low:0,up:0,wait:0,at:V(),p:V(),q:new THREE.Quaternion()}));
  let hush=0,lay=0;const from=V(),to=V(),was=V(),still0=new THREE.Quaternion(),spin=new THREE.Quaternion(),inv=new THREE.Matrix4();
  // Height of a paw's lowest point above the floor.
  const sole=s=>{
    const v=s.mesh.geometry.attributes.position.array,m=s.mesh.matrixWorld.elements;let low=Infinity;
    for(const j of s.ids)low=Math.min(low,m[1]*v[j]+m[5]*v[j+1]+m[9]*v[j+2]+m[13]);
    return low-root.matrixWorld.elements[13];
  };
  // A paw leaves the floor only while the others are down, or just its diagonal partner is up.
  // One the pose has held up for a while does not count while another paw stays down.
  const mayLift=i=>{
    let held=false,down=false;
    for(let j=0;j<4;j++){
      const o=pins[j],high=o.low+o.oy>.9;
      if(j===i)continue;
      if(o.t<0&&!high||o.flat)down=true;
      if(j===3-i)continue;
      if(o.t>=0&&!o.flat||high&&!(o.up>.3))return false;
      held||=high;
    }
    return down||!held;
  };
  function pinPaws(rawDt,dt,pose,speed,aloft){
    const cut=rawDt>.2||was.distanceTo(root.position)>40,still=speed<8;was.copy(root.position);
    // Not in jumps or floor lies (pawHold's). `lies`: the moments of lying down on a seat.
    lay=/^s[el]/.test(pose.sofa)?lay+dt:0;const lies=lay>0&&lay<1.8;
    hush=pose.jump||pose.airborne||pose.feet||pose.calledDrop||/^[dc]/.test(pose.sofa)?.8:lies?0:!pose.sofa&&/^(down|rest)$/.test(pose.state)?2:hush-dt;
    // (`aloft`: she is in his arms, dog_carry.js.)
    const ground=!cut&&!aloft&&!(root.userData.aloft>1)&&speed<140&&dt>0&&!(hush>0)&&!pose.steps;
    body.updateWorldMatrix(true,false);inv.copy(body.matrixWorld).invert();
    // Where every posed sole is, before any paw is chosen to step.
    for(let i=0;i<4;i++){
      const {skin,hip}=legs[i],s=pins[i];
      s.mesh??=skin&&hip.getObjectByName('sculpt-'+hip.name)?.children[0];
      if(!s.mesh)continue;
      if(!s.ids){const r=skin.rest,low=Math.min(...r.filter((_,j)=>j%3===1));s.ids=[];for(let j=0,n=0;j<r.length;j+=3)if(r[j+1]<low+1.2&&!(n++&3))s.ids.push(j);}
      s.mesh.updateWorldMatrix(true,false);
      const v=s.mesh.geometry.attributes.position.array,at=s.at.set(0,0,0);
      for(const j of s.ids){at.x+=v[j];at.y+=v[j+1];at.z+=v[j+2];}
      at.divideScalar(s.ids.length).applyMatrix4(s.mesh.matrixWorld);s.low=sole(s);s.up=s.low>.9?s.up+dt:0;
    }
    for(let i=0;i<4;i++){
      const hip=legs[i].hip,s=pins[i],{at,low}=s;
      if(!s.mesh)continue;
      const moved=Math.hypot(at.x-s.lx,at.z-s.lz),px=s.lx,pz=s.lz;s.lx=at.x;s.lz=at.z;s.rest=moved<3*dt?s.rest+dt:0;
      if(cut)s.on=s.ox=s.oy=s.oz=s.up=0;let far=Math.hypot(s.ox,s.oz);
      if(ground&&(contacts[i]||still&&(lies||!feet[i].on)&&low<(lies?1.5:.8))){
        if(!s.on){s.on=true;s.t=-1;s.len=0;s.held=far>0;s.x=(far?px:at.x)+s.ox;s.z=(far?pz:at.z)+s.oz;}
        else if(!s.held&&(s.len+=moved)>(lies?.15:still?.8:1.05)){s.held=true;s.x=px;s.z=pz;}
        let x=s.held?s.x:at.x,z=s.held?s.z:at.z;s.oy=0;
        // Lying on a seat the body carries it, so any paw may step.
        const late=Math.hypot(x-at.x,z-at.z),free=lies||mayLift(i),
          down=pins.some((o,j)=>j!==i&&o.t<0&&o.low+o.oy<.9);
        // No turn for .3 s: it comes home barely off the floor.
        s.wait=s.t<0&&!free&&late>.8?s.wait+dt:0;
        // Left far behind it cannot wait for its turn: it steps now.
        const must=down&&late>3.8&&s.wait>.03;
        if(s.t<0&&(free&&(late>(still?2.5:4)||late>.3&&s.rest>(pose.tug?.3:.2))||must||s.wait>(late>3.8?.14:.3)||free&&lay>1.1&&late>.9)){s.t=0;s.must=must;s.flat=!free&&!must;s.fx=x;s.fz=z;}
        // The pose lifted others meanwhile: this paw stays where it was drawn.
        else if(s.t>=0&&!s.flat&&!s.must&&!free){s.t=-1;s.held=true;x=s.x=px+s.ox;z=s.z=pz+s.oz;}
        if(s.t>=0){
          s.t+=dt;const k=Math.min(1,s.t/.22),u=smoothstep(.15,.85,k);
          x=s.fx+(at.x-s.fx)*u;z=s.fz+(at.z-s.fz)*u;
          if(k<1){s.oy=Math.sin(Math.PI*k)*(s.flat?Math.max(0,.85-low):lies?2.2+Math.max(0,-low):1.6);contacts[i]=false;}else{s.t=-1;s.flat=s.held=false;s.len=0;}
        }
        s.ox=x-at.x;s.oz=z-at.z;far=Math.hypot(s.ox,s.oz);
        // A paw waiting its turn is not stretched further than the leg reaches.
        if(far>11&&s.t<0){s.ox*=11/far;s.oz*=11/far;s.x=at.x+s.ox;s.z=at.z+s.oz;}
      }else{
        const k=far&&Math.max(0,far-30*dt)/far;
        s.on=s.flat=false;s.t=-1;s.wait=0;s.ox*=k;s.oz*=k;s.oy=Math.max(0,s.oy-30*dt);
        // Lift a low posed step clear, or only barely where that would leave the dog unsupported.
        if(ground&&!contacts[i]&&moved>.4)s.oy=Math.max(s.oy,(mayLift(i)?1.1:.85)-low);
      }
      if(Math.abs(s.ox)+Math.abs(s.oz)+s.oy<.05)continue;
      // Nor is the leg turned far to hold its place.
      hip.getWorldPosition(to);far=Math.hypot(s.ox,s.oz);
      const most=Math.max(3,.55*to.distanceTo(at));if(far>most){s.ox*=most/far;s.oz*=most/far;}
      s.p.copy(hip.position);s.q.copy(hip.quaternion);s.used=true;from.copy(at).applyMatrix4(inv).sub(hip.position);
      to.set(at.x+s.ox,at.y+s.oy,at.z+s.oz).applyMatrix4(inv).sub(hip.position);
      const more=to.length()-from.length();
      spin.setFromUnitVectors(from.normalize(),to.normalize());
      const bent=2*Math.acos(Math.min(1,Math.abs(spin.w)));if(bent>.6)spin.slerp(still0,1-.6/bent);
      hip.quaternion.premultiply(spin);hip.position.addScaledVector(to,more);
      // Turning the leg must not raise or sink the sole.
      s.mesh.updateWorldMatrix(true,false);
      const off=sole(s)-low-s.oy;
      if(Math.abs(off)>.05)hip.position.add(to.set(at.x,at.y-off,at.z).applyMatrix4(inv).sub(from.copy(at).applyMatrix4(inv)));
    }
  }
  const step=(dtSeconds=0,pose={})=>{
    const dt=Number.isFinite(dtSeconds)?clamp(dtSeconds,0,.5):0;
    pins.forEach((s,i)=>{if(s.used){legs[i].hip.position.copy(s.p);legs[i].hip.quaternion.copy(s.q);s.used=false;}});
    pawHold.restore();
    if(pose.wake!=null&&!wakePose)wakePose=wakeParts.map(o=>({
      p:o.position.clone(),q:o.quaternion.clone(),s:o.scale.clone()
    }));
    if(pose.wake==null)wakePose=null;
    sofaDt=dt;
    tail.position.copy(tailHome);
    tail.userData.resetPlume?.();
    const {confidence,tilt:listenTilt,roll,reach:scratch}=express(dt,pose);
    const nest=pose.activity==='nest';
    const asked=['walk','rest','sit','down','stretch','eat','chase','idle','stand','sniff'].includes(pose.state)?pose.state:'stand';
    // A long wait standing (e.g. at a crossing) ends with the dog sitting down; Sara settles first.
    standTime=asked==='stand'&&!pose.standImmediate&&!pose.tug?standTime+dt:0;
    const state0=!pose.activity&&!pose.sofa&&asked==='stand'&&standTime>sitAfter?'sit':asked;
    // A dog asleep in its floor nest (clip state 'stand') lies down with folded legs like any other sleeper;
    // left standing, the curl squashed a standing frame into a twisted, stiff-legged pose.
    const state=nest&&pose.actionTime>6.4&&state0==='stand'?'down':state0;
    const speed=Number.isFinite(pose.speed)?Math.max(0,pose.speed):0;
    elapsed+=dt;
    const mood=['watch','fetch','carry','pet'].includes(pose.playMood)?pose.playMood:'';
    // A dog on a narrow strip of bed dozes on its chest with its chin down, without rolling onto its side.
    const narrow=pose.sofa==='sleep'&&!!pose.loaf,asleep=pose.sofa==='sleep'&&!narrow||nest&&pose.actionTime>6.4,watching=pose.sofa==='watch';
    if(asleep&&!wasAsleep)nap=naps++%3;
    wasAsleep=asleep;
    if(asleep&&Number.isInteger(pose.nap))nap=pose.nap%3;
    const loaf=narrow||asleep&&nap!==0,sleeping=asleep&&nap===0,curled=asleep&&nap===1;
    const crouch=pose.sofa==='crouch'&&!pose.jump,flying=pose.airborne??(pose.sofa==='jump'||pose.sofa==='downhill');
    const flight=clamp(pose.flight||0,0,1),load=pose.load??1;
    if(pose.standImmediate)foldSpring.x=foldSpring.v=0;
    folded=Motion.stepSpring(foldSpring,pose.standImmediate?0:(state==='down'||state==='rest'?1:0),dt,flying?18:8,1);
    curl+=((sleeping?1:0)-curl)*(1-Math.exp(-dt*(flying?18:4)));
    doze+=((loaf?1:0)-doze)*(1-Math.exp(-dt*(flying?18:4)));
    round+=((curled?1:0)-round)*(1-Math.exp(-dt*(flying?18:3)));
    // Close both lids about the eye centre. Upload vertices only during a blink.
    // Idle variety: now and then a calm dog yawns (head back, eyes shut, deep breath).
    const paired=typeof pose.activity==='string'&&pose.activity.startsWith('pair');
    const calmNow=!pose.household&&!pose.quietBlocked&&!pose.activity&&!pose.playMood&&!pose.sound&&!pose.reply&&(asked==='stand'||asked==='idle'||asked==='sit')&&!pose.sofa;
    if(yawnT<0&&calmNow&&elapsed>=yawnAt&&dt>0)yawnT=0;
    if(yawnT>=0){yawnT+=dt;if(yawnT>2.4||!calmNow){yawnT=-1;yawnAt=elapsed+24+((Math.sin(elapsed*12.9+seed*40)+1)*.5)*30;}}
    const yawnAmt=pose.activity==='yawn'?Math.sin(Math.PI*clamp(pose.actionTime/2.4,0,1))**2:yawnT>=0?Math.pow(Math.sin(Math.PI*clamp(yawnT/2.4,0,1)),.7):0;
    if(dt>0&&(blink>0||elapsed>=nextBlink||curl>.001||doze>.001||yawnAmt>.5)){
      if(!blink&&elapsed>=nextBlink){blink=.18;nextBlink=elapsed+3.1+(1+Math.sin(elapsed*7+seed*9))*1.9;}
      blink=Math.max(0,blink-dt);if(yawnAmt>.5)blink=.09;
      const squint=1-.94*Math.max(curl,doze,Math.sin(blink*Math.PI/.18)),pivot=h*.126;
      if(!root.userData.sculpt)for(const range of blinkRanges) for(let i=range.a;i<range.b;i++){
        const y=range.rest[(i-range.a)*3+1];
        range.pos.array[i*3+1]=pivot+(y-pivot)*squint;
      }
      if(!root.userData.sculpt&&blinkRanges.length)blinkRanges[0].pos.needsUpdate=true;
    }
    attention+=((mood==='pet'?1:mood==='watch'?.55:0)-attention)*(1-Math.exp(-dt*5));
    const jumped=Number.isFinite(pose.x)&&(Math.hypot(pose.x-root.position.x,pose.y-root.position.z)>30||
      lastRootY!==null&&Math.abs(root.position.y-lastRootY)>30);
    // An edited or hidden support can relocate a sleeping dog discontinuously.
    // Discard the old world-space interpolation anchor at that boundary.
    if(jumped){coordinatedPose=null;coordinatedRelease=0;coordinatedRecall=false;}
    if(Number.isFinite(pose.x)) root.position.x=pose.x;
    if(Number.isFinite(pose.y)) root.position.z=pose.y;
    if(Number.isFinite(pose.heading)){
      // A dog swings round, it does not flip: a heading that changes all at once (at a bowl, a doorway) is
      // turned to over a few frames. Turning that is already gradual, a jump or a new place pass through.
      const travels=(pose.state==='walk'||pose.state==='chase')&&pose.speed>=8;
      const turnBy=wrapAngle(-pose.heading-root.rotation.y),most=(travels?7:3.6)*dt;
      if(!headingSet||dt<=0||jumped||pose.sofa||pose.jump||pose.standImmediate||Math.abs(turnBy)<=most)swinging=false;
      else if(Math.abs(turnBy)>(travels?.3:most))swinging=true;
      root.rotation.y=swinging?root.rotation.y+Math.sign(turnBy)*most:-pose.heading;
      headingSet=true;
    }
    const moving=state==='walk'||state==='chase';
    // Climbing: the caller sets root.position.y to the stair surface, so a steady
    // climb rate marks stairs. Steps there are slower hops with a higher lift.
    if(lastRootY!==null&&dt>0) climbRate+=((!pose.jump&&Math.abs(root.position.y-lastRootY)/dt<160?(root.position.y-lastRootY)/dt:0)-climbRate)*Math.min(1,dt*6);
    lastRootY=root.position.y;
    // A continuous hillside can have the same climb rate as a staircase.
    // The street says which it is (`hillside`); everywhere else a climb is stairs.
    const stairsTarget=moving&&!pose.hillside?smoothstep(18,32,Math.abs(climbRate)):0;
    const blend=1-Math.exp(-dt*4.2);
    stairsBlend+=(stairsTarget-stairsBlend)*(dt>0?1-Math.exp(-dt*5):0);
    root.userData.stairGait=stairsBlend;
    // The gait accumulates the caller's phase (brain or journey distance), so feet stay in
    // step with travel; stairs run it at half rate.
    const rate=1-.5*stairsBlend;
    // The caller advances the phase once per `fed` cm; the dog's own stride decides how many of
    // its cycles that distance is.
    const fed=Number.isFinite(pose.stride)&&pose.stride>0?pose.stride:STRIDE_CM;
    const strideWanted=Math.max(gaitLength(speed),fed>STRIDE_CM?fed:0);
    strideNow+=(strideWanted-strideNow)*(lastPoseGait===null?1:1-Math.exp(-dt*6));
    const cadence=rate*fed/strideNow;
    if(Number.isFinite(pose.phase)) {
      if(lastPoseGait===null) gaitAcc=pose.phase*cadence; else gaitAcc+=wrapAngle(pose.phase-lastPoseGait)*cadence;
      lastPoseGait=pose.phase;
    } else { lastPoseGait=null; gaitAcc+=dt*(speed>0?speed*Math.PI*2/strideNow*rate:1.45*rate); }
    const gait=gaitAcc;
    trot+=(smoothstep(50,56,speed)-trot)*(1-Math.exp(-dt*9));
    const sprint=expressive && state==='chase' ? smoothstep(86,128,speed)*(1-stairsBlend) : 0;
    gallop+=(sprint-gallop)*(1-Math.exp(-dt*8));
    const duty=WALK_DUTY+(TROT_DUTY-WALK_DUTY)*trot*(1-gallop)+(GALLOP_DUTY-WALK_DUTY)*gallop;
    root.userData.gait=moving?(gallop>.5?'gallop':trot>.5?'trot':'walk'):'idle';
    const turnRate=previousYaw===null||dt<=0?0:wrapAngle(root.rotation.y-previousYaw)/dt;
    previousYaw=root.rotation.y;
    turn+=(clamp(turnRate,-3,3)-turn)*(1-Math.exp(-dt*7));
    // Soft tissue trails the spine before the existing ear and tail springs react.
    appendageTurn+=(turn-appendageTurn)*(1-Math.exp(-dt*16));
    // Turning (nearly) on the spot: the paws step round instead of the whole dog swivelling on them.
    const onSpot=(state==='stand'||state==='idle')&&!pose.sofa&&!BUSY.has(pose.activity)&&!pose.tug&&!pose.playMood&&Math.abs(turn)>.19;
    stepTurn+=((onSpot?1:0)-stepTurn)*(dt>0?1-Math.exp(-dt*(onSpot?19:9)):0);
    if(pose.standImmediate)stepTurn=0;
    if(onSpot)standTime=0;
    const descending=pose.sofa==='downhill'&&flying;
    const inAir=flying&&(!descending||flight<.9);
    const touchdown=wasFlying&&!inAir;
    if(touchdown&&!pose.jump&&!jumping){impact=LAND;for(const ear of earFlop)ear.az.v-=3.5;tailZ.v+=3.2;}
    wasFlying=inAir;
    const landed=impact>0?1-impact/LAND:0,pulse=(a,b)=>landed>a&&landed<b?Math.sin(Math.PI*(landed-a)/(b-a)):0;
    const foreGive=impact>0?pulse(0,.65):0,hindGive=impact>0?pulse(.3,1):0;
    const downhill=stairsBlend*smoothstep(8,30,-climbRate);
    const cushion=downhill*Math.max(0,Math.sin(gait-Math.PI/2))**4;
    impact=Math.max(0,impact-dt);
    moveBlend+=((moving?1:0)-moveBlend)*(dt>0?1-Math.exp(-dt*8):0);
    if(pose.standImmediate) moveBlend=stairsBlend=0;
    const reach=strideNow*duty/2*(1+.25*stairsBlend);
    // Free to shift about: on its feet with nothing else to do.
    const upright=poseBlend.bodyZ/poseTargets.sit.bodyZ<.03&&folded<.03;
    const free=upright&&!moving&&(state==='stand'||state==='idle')&&!pose.sofa&&!pose.jump&&!pose.tug&&!pose.playMood&&!pose.petHand&&
      !pose.mealBite&&!pose.workout&&!pose.steps&&!pose.feet&&!pose.standImmediate&&!BUSY.has(pose.activity)&&yawnT<0;
    poise+=((free?1:0)-poise)*(1-Math.exp(-dt*(free?1.6:7)));
    // Someone to look at or answer holds its head; the weight still shifts under it.
    heed+=((pose.reply||pose.sound?0:pose.viewTarget?.3:1)-heed)*(1-Math.exp(-dt*6));
    const alive=fidgets(dt,free,!!pose.quietBlocked),gazing=poise*heed;
    const stretchAmount=state==='stretch'?1:0;
    afterStretch=stretchAmount?.9:Math.max(0,afterStretch-dt);
    // A play bow first (elbows down, rump up), then the weight goes forward and one hind leg trails out.
    const bowBeat=pose.actionTime||0;
    const bow=stretchAmount*(1-smoothstep(1.25,1.65,bowBeat)),lunge=stretchAmount*smoothstep(1.35,1.8,bowBeat)*(1-smoothstep(2.15,2.4,bowBeat));
    const posed=state==='eat'&&pose.mealBite?poseTargets.stand:poseTargets[state==='rest'?'down':state]||poseTargets.stand;
    const targets={
      bodyY:state==='stretch'?posed.bodyY*bow-h*.035*lunge:posed.bodyY,
      bodyZ:state==='stretch'?posed.bodyZ*bow+.17*lunge:posed.bodyZ,
      elbow:bow,trail:lunge,
      headZ:state==='eat'?(pose.mealBite?-.30:-.55):state==='down'?.08:state==='sit'?F.sitHeadZ:state==='stretch'?.46*bow+.1*lunge:0,
      headY:state==='eat'?h*.58:state==='down'?h*.79:state==='sit'?h*F.headSit:state==='stretch'?h*(.72+.04*bow):h*(moving?F.headWalk:F.headStand),
      headX:state==='eat'&&!pose.mealBite?length*.06:0,
      front:state==='stretch'?posed.front*bow-.45*lunge:posed.front,
      rear:state==='stretch'?posed.rear*bow-.12*lunge:posed.rear,
    };
    const beat=pose.actionTime||0;
    if(pose.activity==='sniff'&&!pose.quietBlocked){
      sniffFollow=smoothstep(0,.55,beat)*(1-smoothstep(1.8,2.6,beat));sniffClock=beat;
    }else if(sniffFollow>0){
      sniffFollow*=Math.exp(-dt*9);sniffClock+=dt;
      if(sniffFollow<.001)sniffFollow=0;
    }else sniffFollow=0;
    const sniff=sniffFollow;
    if(sniff){
      targets.headY-=h*.17*sniff;
      targets.headZ-=.45*sniff;
      targets.bodyZ-=.10*sniff;
      targets.bodyY-=h*.025*sniff;
      targets.front+=.28*sniff;
    }
    // During the fetch invitation the lead dips her chest, then springs her
    // forepaws up. The other dog watches from planted feet.
    const fetch=Number.isFinite(pose.fetchBeat)&&pose.fetchBeat>=0;
    const fetchWave=fetch?Math.min(1,pose.fetchBeat/.14):0;
    const beatFetch=fetch?pose.fetchBeat*Math.PI*2/.72:0;
    const fetchBow=fetch&&pose.fetchLead?Math.max(0,Math.sin(beatFetch))*fetchWave:0;
    const fetchHop=fetch&&pose.fetchLead?Math.max(0,-Math.sin(beatFetch))**2*fetchWave:0;
    if(fetchBow){
      targets.bodyY-=h*.26*fetchBow;targets.bodyZ-=.54*fetchBow;
      targets.front+=1.5*fetchBow;targets.rear-=.16*fetchBow;
      targets.headZ+=.34*fetchBow;
    }
    if(state==='eat'&&pose.mealBite){
      targets.headZ=pose.mealBite.pitch;
      targets.headY-=pose.mealBite.drop;
    }
    if(impact>0){targets.headY-=foreGive*h*.05;}
    if(crouch){targets.bodyY=-h*.106*load;targets.headY-=h*.11*load;targets.headZ=.15*load;}
    if(flying&&!pose.jump){targets.bodyZ=.27*Math.cos(Math.PI*flight)-(pose.sofa==='downhill'?.15:0);
      targets.headZ=-targets.bodyZ*.65;}
    if(loaf){targets.headY-=h*.32;targets.headZ-=.22;}
    // Tug of war is pulled with the whole dog: forepaws set out in front, chest down, weight back.
    const braced=clamp(Motion.stepSpring(brace,!moving&&!pose.sofa&&(state==='stand'||state==='idle')?clamp(pose.tug||0,0,1):0,dt,9,1),0,1);
    if(braced>0){
      targets.bodyZ-=.28*braced;targets.bodyY-=h*.07*braced;targets.headY-=h*.06*braced;targets.headZ+=.2*braced;
      targets.front+=.8*braced;targets.rear+=.26*braced;
    }
    const restingState=state==='rest'?'down':state;
    const canFold=['stand','idle','sit','down'].includes(restingState)&&!pose.jump&&!pose.steps&&!pose.feet&&!moving&&!pose.activity;
    if(canFold&&postureState!==restingState&&postureTargets&&!pose.standImmediate){
      const frontFirst=restingState==='sit'?false:restingState==='down'?isSara:true;   // getting up, the forepaws come back under the chest first
      postureMove={from:{...postureTargets},age:0,frontFirst,quick:postureState==='sit'&&restingState!=='sit'};
      if(posturePads.every(Boolean))postureFeet={rise:postureState==='down'&&(restingState==='stand'||restingState==='idle'),lower:restingState==='down',swing:postureState==='stand'||postureState==='idle'||restingState==='stand'||restingState==='idle',age:0,frontFirst,from:posturePads.map(p=>p.clone()),marks:[]};
    }
    if(!canFold||pose.standImmediate){postureMove=null;postureFeet=null;}
    if(postureMove){
      const m=postureMove;m.age+=dt;
      const age=m.age*(m.quick?2.4:1);
      const a=smoothstep(0,.48,age),b=smoothstep(.16,.68,age);
      const front=m.frontFirst?a:b,rear=m.frontFirst?b:a;
      for(const key of ['bodyY','bodyZ','headY','headZ','headX','front','rear']){
        const t=key==='front'?front:key==='rear'?rear:(front+rear)*.5;
        targets[key]=m.from[key]+(targets[key]-m.from[key])*t;
      }
      if(age>=.68)postureMove=null;
    }
    postureState=canFold?restingState:null;postureTargets=canFold?{...targets}:null;
    for(const key of poseKeys) poseBlend[key]=Motion.stepSpring(poseSpring[key],targets[key],dt,8,1);
    if(pose.standImmediate){poseBlend.bodyY=poseBlend.bodyZ=poseBlend.headZ=poseBlend.front=poseBlend.rear=0;poseBlend.headY=h*F.headStand;poseBlend.headX=poseBlend.elbow=poseBlend.trail=0;footOffsets.forEach((_,i)=>footOffsets[i]=floorOffsets.stand[i]);
      for(const key of poseKeys){poseSpring[key].x=poseBlend[key];poseSpring[key].v=0;}}
    // A bite at a bowl is held by the standing body, so the feet stand too.
    const floorState=state==='rest'?'down':state==='eat'&&pose.mealBite?'stand':state;
    const offsets=floorOffsets[floorState]||floorOffsets.stand;
    const sitAmt=clamp(poseBlend.bodyZ/poseTargets.sit.bodyZ,0,1)*(1-moveBlend);
    legs.forEach((leg,i)=>{
      // Phase pi/2 is the forward-most paw (touch-down), as with the old sine swing.
      const flat=TROT[i]+wrapAngle(WALK[i]-TROT[i])*(1-trot);
      const run=flat+(GALLOP[i]-flat)*gallop;
      const offset=run+wrapAngle(BOUND[i]-run)*stairsBlend;cycleOut.swing=0;
      const c=legCycle(gait+offset-Math.PI/2,cycleOut,duty,!pose.pawFloor);recovery[i].swing=c.swing;recovery[i].sweep=c.x;
      // Flex only the free limb. A squared envelope has zero velocity at contact.
      if(leg.skin?.swing)leg.skin.swing.value=c.lift*c.lift*moveBlend*(.38+.62*gallop);
      leg.planted=moving&&c.lift===0&&moveBlend>.3&&!flying&&!crouch;
      leg.hip.position.copy(baseHip[i]);
      leg.hip.rotation.x=0;
      const still=leg.front?poseBlend.front:poseBlend.rear;
      const theta=Math.asin(clamp(c.x*Math.min(reach,legLen[i]*.62)/legLen[i],-.9,.9));
      leg.hip.rotation.z=still+(theta-still)*moveBlend;
      // Reach past the touchdown point during gallop suspension. Both extra
      // reach and its derivative vanish before the stance solver takes over.
      if(root.userData.furStep)leg.hip.rotation.z+=gallop*moveBlend*c.x*c.lift*c.lift*.98*smoothstep(.17,.35,c.lift);
      // The planted leg stretches by 1/cos so the paw stays on the floor through the sweep;
      // the swinging leg shortens so the paw clears the ground.
      const lift=c.lift*(.16+.12*stairsBlend+.08*gallop);
      foldHock(leg,poseBlend.bodyZ,1-moveBlend);
      leg.hip.scale.y=1+((1-lift)/Math.cos(theta)-1)*moveBlend;
      // Tuck paws beneath the chest as the spine curls.
      leg.hip.scale.y*=1+(sitStretch[i]-1)*sitAmt;
      if(leg.front)leg.hip.scale.y*=1+.1*braced;
      if(leg.front)leg.hip.scale.y*=1+.16*poseBlend.elbow;   // the bow's forearms reach out past the chin
      // Lying on the chest the forearms stretch out in front, past the chin.
      if(leg.front)leg.hip.scale.y*=1+(pose.sofa?.12:.3)*folded*(1-roll)*(1-curl)*(1-round);
      // Sitting, the elbows stay close to the ribs.
      if(leg.front)leg.hip.position.z*=1-.16*sitAmt;
      // Belly-up: bend the elbows (paws curled toward the chest) and the hind knees/hocks instead of stiff straight legs.
      bend(leg,leg.front?folded*(1-roll)+foreGive*.45:folded+roll*1.3+hindGive*.25,leg.front?0:sitAmt*(i===3?1-scratch:1),leg.front?roll:i===3?scratch*.6:0,leg.front?Math.max(poseBlend.elbow,fetchBow):0);
      if(crouch)leg.hip.scale.y-=h*.106*load/legLen[i];
      if(flying&&!pose.jump){
        const tuck=smoothstep(.04,.39,flight)*(1-smoothstep(leg.front?.52:.73,leg.front?.86:1,flight));
        leg.hip.scale.y*=1-.39*tuck;
        leg.hip.rotation.z+=leg.front?.54*tuck:-.56*Math.sin(Math.PI*flight);
      }
      // The bow's hip height leaves with the bow: kept through the lean, it lifted both front paws 10 cm.
      const floorOffset=fetch&&pose.fetchLead?floorOffsets.stand[i]+(floorOffsets.stretch[i]-floorOffsets.stand[i])*clamp(-poseBlend.bodyZ/.54,0,1):
        state==='stretch'?floorOffsets.stand[i]+(offsets[i]-floorOffsets.stand[i])*bow:offsets[i];
      footOffsets[i]+=(floorOffset-footOffsets[i])*blend;
      leg.hip.position.y=baseHip[i].y+footOffsets[i]-Math.sin(elapsed*1.65)*h*.004;
      leg.swing=theta;leg.raised=c.lift;
      // Keep horizontal support through toe-off and just before touchdown.
      leg.support=gallop*smoothstep(0,.17,c.lift);
      leg.edge=gallop>.65&&c.lift>0&&c.lift<.17;
    });
    // Excitement drives the wag rate and amplitude. The brain may supply it; otherwise it follows the state.
    const target0=pose.viewTarget;
    const near=target0&&Number.isFinite(target0.x)&&Number.isFinite(target0.z)&&Math.hypot(target0.x-root.position.x,target0.z-root.position.z)<250;
    const baseExcite=Number.isFinite(pose.excitement)?clamp(pose.excitement,0,1):
      {chase:1,walk:.5,eat:.35,stand:near?.6:.3,idle:.2,sit:.3,stretch:.4,down:.05,rest:.05,sniff:.3}[state]??.3;
    excite+=(clamp(baseExcite+.12*Math.sin(elapsed*.41+seed*9),0,1)-excite)*(dt>0?1-Math.exp(-dt*2.5):0);
    wagPhase+=dt*(fetch?4.5:(F.wagBase+F.wagGain*excite)*(1+.38*confidence))*Math.PI*2;
    // Idle character: after a moment standing still the dog looks around, then sniffs the floor.
    const calm=calmNow&&!yawnAmt;
    stillTime=calm?stillTime+dt:0;
    const lookAround=paired||pose.consider?0:alive.yaw*gazing;
    const quickSniff=state==='sniff'?.85+.15*Math.sin(elapsed*8):!isSara&&stillTime>1&&stillTime<4.2?Math.sin((stillTime-1)/3.2*Math.PI):0;
    const sniffAmt=sniff>0?sniff*(.85+.15*Math.sin(sniffClock*8)):state==='sit'||pose.activity?alive.sniff*gazing:Math.max(quickSniff,alive.sniff*gazing);
    // Idle breathing and a quiet wag continue when brain phase or movement stops.
    const trotBounce=Math.abs(Math.sin(gait*2))*h*(.009+.003*smoothstep(.8,1.6,Math.abs(turn))+.035*stairsBlend)*moveBlend;
    const climbPitch=clamp(climbRate/60,-1,1)*.12*stairsBlend;
    // Weight transfer: nose dips as the dog pushes off, rear squats and chest lifts as it brakes.
    const actualSpeed=moving?speed:0;
    if(dt>0){
      if(prevSpeed>8&&actualSpeed<=8){stopAge=0;stopAmp=clamp(prevSpeed/60,0,1);}
      else if(stopAge>=0)stopAge+=dt;
      if(stopAge>.3)stopAge=-1;
      if(actualSpeed>8)stopAge=-1;
      accel+=(clamp((actualSpeed-prevSpeed)/dt,-400,400)-accel)*(1-Math.exp(-dt*6));
      prevSpeed=actualSpeed;
    }
    drive+=((actualSpeed>8?1:0)-drive)*(1-Math.exp(-dt*5));   // the lean fades out as he stops, never in one frame
    const lean=drive*Motion.stepSpring(leanSpring,clamp(-accel*.00031,-.085,.085)*(1-curl),dt,13,.85);
    // Positive yaw turns towards -Z. The waist bows outside the shoulder-haunch chord.
    const bendTurn=clamp(turn*1.45,-2.65,2.65)*(moveBlend+.3*stepTurn*(1-moveBlend))*(1-folded);
    root.userData.turnBend=bendTurn;
    root.userData.pitchLean=lean;
    const bodyZ=poseBlend.bodyZ+(Math.sin(gait*2)*.022+.068*gallop*Math.sin(gait-.4)-poseBlend.bodyZ)*moveBlend+climbPitch+lean;
    // The chest dips first (nose down), then the rear catches up and the back settles.
    setBodyPose(poseBlend.bodyY-.95*curl+Math.sin(elapsed*1.65)*h*(.004+curl*.01)+trotBounce-(foreGive+hindGive+cushion*.7)*h*.045,
      bodyZ+(hindGive-foreGive-cushion*.5)*.09);
    // Transfer the centre of mass against acceleration before the stride
    // catches up. The existing contact solver keeps the loaded pads anchored.
    const prepare=pose.prep||0;
    const settle=stopAge>=0?Math.sin(Math.PI*stopAge/.3)**2*stopAmp:0;
    if(Math.abs(accel)>.01)body.position.x+=drive*(1-prepare)*clamp(-accel*.009,-3.2,3.2)*(1-curl)*(1-folded);
    body.position.x+=(-1.8*prepare+2*settle)*(1-curl)*(1-folded);
    body.rotation.z-=.04*settle*(1-curl)*(1-folded);
    body.rotation.x=Math.sin(gait)*.03*moveBlend;
    const spineFlex=Math.sin(gait+.9)*(.03+.025*trot)*moveBlend;   // lateral spine flex: shoulders and pelvis counter-rotate in a trot
    // A walk nods gently twice per cycle. Diagonal support in a trot
    // stabilises the head, while the gallop follows the bending spine.
    const bob=Math.sin(gait*2+.7)*h*.011*moveBlend;
    const anticipation=mood?1:0;
    const moodTilt=mood?Math.sin(elapsed*(mood==='watch'?1.2:2.0)+seed*8)*.035:0;
    head.rotation.x=-body.rotation.x*.6+attention*(isSara?-1:1)*(.15+.095*Math.sin(elapsed*3.1))
      +anticipation*(.035+.018*Math.sin(elapsed*4.4+seed*5));
    // The tongue tip rides the existing fetch socket. No edits to either sculpt.
    const lick=pose.activity==='lick'&&!pose.quietBlocked&&!pose.playMood&&!pose.sound&&!pose.reply?
      Math.sin(Math.PI*clamp((beat<.95?beat-.28:beat-1.05)/.55,0,1))**2:0;
    // Out of breath after a run: the jaw works on the sculpt's own tongue, in time with a quick breath.
    // "puff" builds up over a second or two of running (a walk never does) and fades in a few seconds.
    const running=moving?smoothstep(95,150,speed):0;
    puff+=(running-puff)*(1-Math.exp(-dt*(running>puff?1.2:.32)));
    const pant=!lick&&!moving&&!yawnAmt&&!pose.activity&&!pose.sofa&&!pose.mealBite&&!pose.petHand&&state!=='eat'?
      smoothstep(.1,.4,puff)*(1-curl):0;
    const huff=.5+.5*Math.sin(elapsed*Math.PI*2*(isSara?3.1:3.4));
    root.userData.pant=pant;
    const tip=root.userData.lickTip;
    if(tip)tip.visible=lick>.001;
    if(tip?.visible){
      // A flat tongue from the lips to a point that climbs over the nose (fetch socket coordinates).
      const lip=length*.065,mouth=isSara?3.3:1.9;
      const ax=lip+.5,bx=ax+.3+2.1*lick,by=mouth+(isSara?3.2:2.9)*lick,side=.5*Math.sin(beat*7);
      tip.scale.set(Math.max(.7,Math.hypot(bx-ax,by-mouth)/2+.35),.42,1.15);
      tip.position.set((ax+bx)/2,(mouth+by)/2,side);
      tip.rotation.z=Math.atan2(by-mouth,bx-ax);
    }
    head.rotation.z=poseBlend.headZ+attention*(.24+.07*Math.sin(elapsed*5))+moodTilt+Math.sin(elapsed*.72)*.008-.32*sniffAmt+Math.sin(gait*2+1.1)*(.010-.004*trot)*moveBlend+Math.sin(elapsed*17)*.03*sniffAmt;
    head.position.y=poseBlend.headY+Math.sin(elapsed*1.65)*h*.0025+bob-h*.05*sniffAmt;
    head.rotation.z+=.36*yawnAmt;head.position.y+=h*.028*yawnAmt;

    const weight=Math.min(1,beat*4);
    const game=pose.workout&&pose.activity;
    const tilt=game==='watch'?.27*Math.sin(beat*2.6):0;
    const nod=game==='sniff'?-.16+.09*Math.sin(beat*13):game==='bark-hop'?.35*Math.sin(Math.min(Math.PI,beat*4)):0;
    head.rotation.x+=Motion.stepSpring(workoutTilt,tilt,dt,10,1);
    head.rotation.z+=Motion.stepSpring(workoutNod,nod,dt,16,1);
    streetLook+=((pose.sofa==='street'?1:0)-streetLook)*(1-Math.exp(-dt*5));
    head.position.y+=streetLook*h*.052;
    head.rotation.z+=streetLook*.18;
    // A dog shakes from the nose back: head first, then the shoulders and ribs, the tail and ears last,
    // three or four times a second with the eyes screwed up.
    if(pose.activity==='shake'){
      shaking=smoothstep(0,.22,beat)*(1-smoothstep(1.1,1.6,beat));
      shakeTurn=beat*(isSara?23.5:22.5);
    }else if(shaking>0){
      // Let the last ripple travel down the spine when a call interrupts it.
      shaking*=Math.exp(-dt*12);shakeTurn+=dt*(isSara?23.5:22.5);
      if(shaking<.001)shaking=0;
    }else shaking=0;
    if(shaking>0){
      body.rotation.x+=.27*shakeAt(1.15);
      head.rotation.x+=.54*shakeAt(0);head.rotation.y+=.08*shakeAt(1.6);
      head.position.y-=h*.045*shaking;
      body.position.z-=h*.405*body.rotation.x;
      for(const {hip} of legs)hip.rotation.x=-body.rotation.x;
      for(const ear of earFlop)ear.ax.v+=dt*260*shakeAt(.9)*ear.side;
    }
    if(pose.activity==='backStretch')backArch=Math.sin(Math.PI*clamp(beat/3,0,1))**2;
    else if(backArch>0){backArch*=Math.exp(-dt*6);if(backArch<.001)backArch=0;}
    else backArch=0;
    if(backArch>0){
      const arch=backArch;
      body.rotation.z+=.17*arch;
      body.position.y-=h*.048*arch;
      head.rotation.z+=.19*arch;
      for(const leg of legs)leg.hip.rotation.z+=arch*(leg.front?-.24:-.94);
    }
    if(pose.activity==='groom'){
      head.rotation.z-=weight*(.24+.12*Math.sin(beat*8));
    }else if(pose.activity==='window'||pose.activity==='welcome'){
      head.rotation.z+=weight*.16;head.rotation.x+=weight*.12*Math.sin(beat*2);
    }
    const target=state==='eat'&&pose.mealBite?null:pose.viewTarget;
    let desired=0;
    if(target && Number.isFinite(target.x) && Number.isFinite(target.z)) {
      const dx=target.x-root.position.x, dz=target.z-root.position.z;
      const distance=Math.hypot(dx,dz);
      if(distance>1 && distance<420) {
        const worldAngle=Math.atan2(-dz,dx), local=worldAngle-root.rotation.y;
        desired=clamp(Math.atan2(Math.sin(local),Math.cos(local)),-.72,.72);
      }
    }
    // Look up at a standing owner (viewTarget.y) when close; fade out with distance, never while sniffing or eating.
    let wantPitch=0;
    if(target&&Number.isFinite(target.y)){
      const d=Math.hypot(target.x-root.position.x,target.z-root.position.z);
      wantPitch=clamp(Math.atan2(target.y-root.position.y-h*.7,Math.max(20,d)),-.3,.5)*.7*(1-smoothstep(150,320,d))*(1-curl)*(state==='eat'||sniffAmt>.2?0:1);
    }
    // Looking up at him on purpose (dog_life.js): the whole head goes up to his face.
    if(pose.activity==='gaze'&&target&&Number.isFinite(target.y))
      wantPitch=clamp(Math.atan2(target.y-root.position.y-h*.7,Math.max(20,Math.hypot(target.x-root.position.x,target.z-root.position.z))),0,.85);
    const up=Motion.stepSpring(lookPitch,wantPitch,dt,9,.9);
    head.rotation.z+=up+alive.pitch*gazing;
    if(alive.flick&&poise>.5)for(const ear of earFlop)if(ear.side===alive.flick)ear.az.v-=2.6;
    if(pose.activity==='gaze')head.position.y+=h*.07*clamp(up/.6,0,1);
    lookYaw+=(desired-lookYaw)*(1-Math.exp(-dt*4.5));
    let yaw=lookYaw+Math.sin(elapsed*.43)*.025+lookAround*(desired?.4:1);
    // A glance across at the other dog.
    if(pose.mate&&alive.mate*gazing>.001){
      const dx=pose.mate.x-root.position.x,dz=pose.mate.y-root.position.z;
      if(dx*dx+dz*dz<300*300)yaw+=(clamp(wrapAngle(Math.atan2(-dz,dx)-root.rotation.y),-.75,.75)-yaw)*alive.mate*gazing;
    }
    const side=isSara?-1:1;
    head.rotation.y=watching&&!pose.ownerTalking?.17*Math.sin(elapsed*1.1+seed)+.06*Math.sin(elapsed*2.1):
      yaw*(1-curl)+side*.08*curl;
    head.rotation.y+=side*.46*(pose.glance||0)-(isSara?.55*doze*(1-round):0);
    head.rotation.z+=.07*(pose.glance||0);
    const tug=Motion.stepSpring(tugShake,pose.tug||0,dt,14,1);
    head.rotation.y+=tug*.38*Math.sin(elapsed*16);
    head.rotation.z+=tug*(.19+.10*Math.sin(elapsed*10));
    // The haul comes in jerks, a little quicker from 瑪吉.
    body.position.x-=braced*(3+2.2*Math.max(0,Math.sin(elapsed*(isSara?9:10.5))));
    // Chest breathing: the rate rises with excitement, effort and a yawn; the ribcage widens a touch.
    // Keep breathing elevated for a few seconds after a sprint, not a stroll.
    const effort=moving?smoothstep(130,200,speed):0;
    winded+=(effort-winded)*(1-Math.exp(-dt*(effort>winded?1.2:.32)));
    const breathRecovery=winded*(1-moveBlend)*(1-curl);
    breathPhase+=dt*(1.6+2.4*excite+1.6*moveBlend+2.2*yawnAmt+1.5*breathRecovery)*Math.PI*2*.5;
    const chest=Math.sin(breathPhase)*(.007+.01*yawnAmt+.008*breathRecovery)*(1-curl*.5);
    // Standing, the ribs are seen to fill.
    const ribs=Math.sin(breathPhase)*poise;
    body.scale.set(1-.05*curl,1+chest,1+chest*.8+.026*ribs);
    head.scale.set(1/body.scale.x,1/body.scale.y,1/body.scale.z);
    head.position.x=poseBlend.headX*(1-curl)+length*(.235-.055*curl)+streetLook*h*.087;
    head.position.z=-side*w*(.03*curl+.09*doze*(1-round)*(isSara?1:0));
    head.position.y-=h*.16*curl;
    head.position.y-=1.5*doze*(1-curl);
    head.rotation.z-=.29*curl;
    const alertCurl=smoothstep(.45,.75,excite);   // an alert dog (莎拉) carries her tail curled forward over her back
    const wag=Math.sin(wagPhase)*((F.wagAmp0+F.wagAmp1*excite)*(1-fetchWave)+1.22*fetchWave)*(state==='eat'?.4:1);
    let tailLift=state==='down'||state==='rest'?.68+Math.sin(elapsed*1.9)*.08:
      state==='sit'?F.tailSit+Math.sin(elapsed*2.0)*.04:
      moving?F.tailWalk+Math.sin(gait)*.1+.08*excite-F.tailCurl*alertCurl:F.tailStand+Math.sin(elapsed*2.0)*.24-F.tailCurl*alertCurl;
    tailLift-=.38*confidence;
    // Side-lying sleep: the tail extends straight back along the cushion.
    tailLift+=curl*(1.5-tailLift)-lean*1.6-yawnAmt*.12;
    // Dozing on the chest, the tail goes down too, round beside the flank.
    tailLift+=doze*(1-round)*(1.5-tailLift);
    // Spring-damped follow-through: the tail lags the body, overshoots a little on a stop and settles.
    tail.rotation.z=Motion.stepSpring(tailZ,tailLift,dt,isSara?18.5:21,.55);
    tail.rotation.x=Math.sin(elapsed*2.55)*.17;
    tail.rotation.y=Motion.stepSpring(tailY,wag*(1-curl)*(1-doze)-appendageTurn*.12-spineFlex*1.5,dt,expressive?44-13*gallop:58,.5);
    body.rotation.y=-turn*(.034*moveBlend+.012*stepTurn*(1-moveBlend))+spineFlex+
      (fetch?Math.sin(wagPhase-.6)*.075*fetchWave:0);
    tail.rotation.y+=(isSara?-1:1)*1.15*clamp(doze-round,0,1);
    if(shaking>0){tail.rotation.y+=.62*shakeAt(2.4);tail.rotation.x+=.45*shakeAt(2.9);}
    // The head leads into the turn and the shoulders lean in with speed.
    if(gallop>.001)head.rotation.z+=moveBlend*gallop*.025*Math.sin(gait-.65);
    head.rotation.y+=clamp(turn*(.1*moveBlend+.09),-.34,.34)*(1-curl)-spineFlex*.8;
    body.rotation.x-=turn*.022*clamp(speed/75,0,1)*moveBlend;
    if(round>.001){
      // Nose round to the flank, the tail swept the other way along the floor to meet it.
      head.rotation.y-=side*1.45*round;head.position.z+=side*w*.42*round;head.position.x-=length*.08*round;tail.position.z+=side*w*.34*round;tail.position.x+=length*.03*round;
      tail.rotation.y+=side*1.75*round;tail.rotation.z+=(2.35-tail.rotation.z)*round;
    }
    root.userData.furStep?.posture?.(head,tail,gait,trot,moveBlend*(1-gallop),folded,curl,roll,h,dt,pose,bendTurn,round);
    if(scratch){
      // The ear comes out and down to the paw while the head stays up: a lowered head sank into the shoulders
      // and left a dome. Chest and shoulders lean off the working side; the leg itself is aimed below.
      head.rotation.x+=scratch*.55;
      head.rotation.y-=scratch*.5;
      head.rotation.z-=scratch*.05;
      head.position.x-=scratch*length*.05;
      head.position.z+=scratch*w*.15;
      body.rotation.x-=scratch*.1;body.rotation.y-=scratch*.05;body.position.z+=scratch*h*.0405;
      for(const {hip,front} of legs)if(front)hip.rotation.x+=scratch*.1;
      const paw=legs[3].hip;
      // The working hip rolls out from under the rump so the leg passes outside the flank.
      paw.position.x+=scratch*length*(isSara?.14:.08);paw.position.y+=scratch*h*.05;paw.position.z+=scratch*w*(isSara?.78:.56);
      paw.children[0].rotation.z*=1-scratch;
      const hockScale=paw.children[0].scale;
      hockScale.x+=(1-hockScale.x)*scratch;
      hockScale.y+=(1-hockScale.y)*scratch;
    }
    root.userData.yawn=yawnAmt;
    // 瑪吉 reaches first. 莎拉 samples the other cheek on the second breath.
    const greeting=pose.activity==='pairSniff';
    const restTogether=pose.activity==='pairRest';
    const sample=beat-(isSara?1.65:.32);
    const reachNose=greeting?Math.sin(Math.PI*clamp(sample/1.6,0,1))**2:0;
    const inhale=greeting?.5+.5*Math.sin(beat*15+seed):0;
    const blendPair=1-Math.exp(-dt*9);
    pairLean+=((1.94*reachNose+.3*inhale)-pairLean)*blendPair;
    pairYaw+=((restTogether?-.27*side*smoothstep(3.5,5,beat):greeting?.12*Math.sin(beat*3):0)-pairYaw)*blendPair;
    pairPitch+=((greeting?-.14+.068*inhale+.13*reachNose:restTogether?-.08:0)-pairPitch)*blendPair;
    head.position.x+=pairLean;
    head.rotation.y+=pairYaw;
    head.rotation.z+=pairPitch;
    const pivoting=Number.isFinite(pose.pivot);
    if(pivoting)pivotAngle=pose.pivot;
    pivotWeight+=((pivoting?1:0)-pivotWeight)*(1-Math.exp(-dt*16));
    if((nest&&beat<6)||pivotWeight>.001){
      // Alternate diagonal pairs. Counter-rotate around the plan anchor
      // through stance, then return the raised paw to its next footprint.
      const angle=nest?nesting(beat):pivotAngle,stride=Math.PI/8;
      const strength=nest?1:pivotWeight;
      for(const [i,{hip}] of legs.entries()){
        const u=((angle/stride+(i===0||i===3?0:.5))%1+1)%1;
        const swing=Math.max(0,(u-.5)*2);
        const yaw=strength*stride*(u-.25-swing*swing*(3-2*swing));
        const x=hip.position.x,z=hip.position.z;
        hip.position.x=x*Math.cos(yaw)+z*Math.sin(yaw);
        hip.position.z=z*Math.cos(yaw)-x*Math.sin(yaw);
        hip.position.y+=strength*3*Math.sin(swing*Math.PI);
      }
    }
    // Head on one side: a roll about her own muzzle, so it still reads with her nose up at him.
    head.rotateX(listenTilt);
    // Keep the pad at touchdown in plan coordinates. Solve the small residual
    // in the moving body frame. Release on swing, a teleport or a tight turn.
    root.updateMatrix();body.updateMatrix();
    toPlan.multiplyMatrices(root.matrix,body.matrix);toBody.copy(toPlan).invert();
    // Walking on the spot (held up by something, or a preview): the ground runs back under the
    // dog, prints included. Otherwise the paws stick to old prints and snap when they let go.
    const spotDt=Math.max(dt,1e-4),gone=lastRoot.x===null?speed*spotDt:Math.hypot(root.position.x-lastRoot.x,root.position.z-lastRoot.z);
    lastRoot.x=root.position.x;lastRoot.z=root.position.z;
    inPlace+=((moving&&speed>1?1-smoothstep(.25,.6,gone/(speed*spotDt)):0)-inPlace)*(1-Math.exp(-dt*30));
    if(inPlace>.02&&!pose.pawFloor){
      const paced=gaitWas===null?speed*dt:clamp((gaitAcc-gaitWas)/(Math.PI*2)*strideNow,0,speed*dt*1.5);   // what the steps cover
      const back=inPlace*Math.max(0,paced-gone),bx=Math.cos(root.rotation.y)*back,bz=-Math.sin(root.rotation.y)*back;
      for(let i=0;i<4;i++){locks[i].x-=bx;locks[i].z-=bz;recovery[i].from.x-=bx;recovery[i].from.z-=bz;const s=pins[i];s.x-=bx;s.z-=bz;s.fx-=bx;s.fz-=bz;s.lx-=bx;s.lz-=bz;}
    }
    gaitWas=gaitAcc;
    const still=!(moving&&speed>=8)&&(moving||state==='stand'||state==='idle'||state==='eat'&&!!pose.mealBite)&&!pose.pawFloor&&
      !flying&&!crouch&&folded<.01&&sitAmt<.02&&!pose.sofa&&!BUSY.has(pose.activity)&&!pose.workout&&!pose.tug&&!nest&&pivotWeight<.001&&!(impact>0)&&
      !pose.standImmediate&&!jumped&&dt>0;
    // Setting off: the gait takes each paw from where it stands.
    if(!still)for(let i=0;i<4;i++){
      const foot=feet[i],{hip,front}=legs[i];
      if(!foot.on)continue;
      foot.on=false;
      hip.updateMatrix();
      paw.set(w*(front?.045:-.023),-h*.401,0).applyMatrix4(hip.matrix).applyMatrix4(toPlan);
      if((foot.x-paw.x)**2+(foot.z-paw.z)**2<(STEP_MOST*2)**2&&!flying&&!jumped){
        locks[i].set(foot.x,paw.y,foot.z);marked[i]=true;recovery[i].t=0;
        recovery[i].offset.copy(targetPaw.copy(locks[i]).applyMatrix4(toBody)).sub(solePoint.copy(paw).applyMatrix4(toBody));
      }
    }
    for(let i=0;i<4;i++){
      const {hip,front,planted}=legs[i];
      const step=recovery[i];
      // Treads (`pawFloor`) keep their own, older handling; everything else here is for the ground.
      const flat=!pose.pawFloor;
      const onFoot=moving&&!still&&moveBlend>(flat?.05:.3)&&!flying&&!crouch&&folded<.01;
      if(!onFoot){marked[i]=contacts[i]=false;step.t=step.carry=0;step.lifted=false;if(folded>=.01)step.ease=0;continue;}
      step.ease=Math.min(1,(step.ease??1)+dt/.25);   // up from the floor, the planned step comes in gradually
      const drop=soleDrop(i,legs[i].swing);
      hip.updateMatrix();
      paw.set(w*(front?.045:-.023),-h*.401,0).applyMatrix4(hip.matrix).applyMatrix4(toPlan);
      // Query the tread under the planted pad, not under the moving chest.
      const lock=locks[i],sample=contacts[i]&&planted?lock:paw;
      const ground=pose.pawFloor?.(sample.x,sample.z);
      // Without a sampled tread the ground is the plane the body is pitched to (a slope outdoors).
      rollUp.set(0,1,0).applyQuaternion(root.quaternion);
      const slope=Number.isFinite(ground)?clamp(ground-root.position.y,-10,10):
        clamp(-(rollUp.x*(sample.x-root.position.x)+rollUp.z*(sample.z-root.position.z))/rollUp.y,-10,10);
      const floorY=root.position.y+.1+slope;
      if(!planted&&!legs[i].edge){
        // Ease out what held the paw, so it does not jump as it lifts off.
        if(marked[i])step.carry=1;
        // It was just letting go of a stretched support: go on from where the paw is now.
        const letGo=!marked[i]&&step.t>0;
        if(letGo)step.carry=1-clamp((.8-step.t/.1)/.6,0,1);
        marked[i]=contacts[i]=false;step.t=0;
        if(step.carry>0){
          const k=smoothstep(0,1,step.carry);
          hip.position.x+=step.offset.x*k;hip.position.z+=step.offset.z*k;
          hip.updateMatrix();
          paw.set(w*(front?.045:-.023),-h*.401,0).applyMatrix4(hip.matrix).applyMatrix4(toPlan);
          step.carry=Math.max(0,step.carry-dt/.16);
        }
        if(flat&&!planted&&speed>0){
          // A swing is planned over the ground: leave from the old print, cross while raised, and come
          // down where the dog will need the paw, so a low paw is never carried sideways.
          if(!step.lifted){step.from.copy(step.carry>0&&!letGo?lock:paw);step.lifted=true;}
          const v=step.swing,wait=Math.min(.5,(1-v)*(1-duty)*strideNow/Math.max(12,speed));
          const q=Math.min(reach/legLen[i],.62),
            ahead=(Math.tan(Math.asin(q))-Math.tan(Math.asin(clamp(step.sweep*q,-.9,.9))))*legLen[i]*moveBlend,yaw=root.rotation.y,fx=Math.cos(yaw),fz=-Math.sin(yaw);
          const rx=paw.x-root.position.x+fx*ahead,rz=paw.z-root.position.z+fz*ahead,a=turn*wait,c=Math.cos(a),n=Math.sin(a);
          const toX=root.position.x+fx*speed*wait+rx*c+rz*n,toZ=root.position.z+fz*speed*wait+rz*c-rx*n;
          const k=smoothstep(.12,.84,v),weight=moveBlend*(1-gallop);
          targetPaw.set(step.from.x+(toX-step.from.x)*k,paw.y,step.from.z+(toZ-step.from.z)*k).lerp(paw,1-weight).applyMatrix4(toBody);
          step.offset.copy(targetPaw).sub(solePoint.copy(paw).applyMatrix4(toBody)).clampLength(0,14-8*smoothstep(100,150,speed));
          if(step.ease<1)step.offset.multiplyScalar(smoothstep(0,1,step.ease));
          hip.position.add(step.offset);
          hip.updateMatrix();paw.set(w*(front?.045:-.023),-h*.401,0).applyMatrix4(hip.matrix).applyMatrix4(toPlan);
        }
        // A swinging paw clears the ground.
        const under=floorY+drop+(2.2*legs[i].raised+1.2*legs[i].support)*moveBlend-paw.y;
        if(under>0){targetPaw.copy(paw);targetPaw.y+=under;hip.position.add(targetPaw.applyMatrix4(toBody).sub(paw.applyMatrix4(toBody)));}
        continue;
      }
      if(marked[i]&&(lock.x-paw.x)**2+(lock.z-paw.z)**2>(flat?200:30)){
        // At high cadence the next frame is already in swing. Lift before
        // releasing a stretched support rather than dragging the toe after it.
        step.t=legs[i].edge?.075:.1;
      }
      if(step.t>0){
        marked[i]=contacts[i]=false;
        const t=1-step.t/.1;
        // Across only once it is up, so the toes do not drag on the way.
        hip.position.addScaledVector(step.offset,1-smoothstep(.2,.8,t));
        hip.position.y+=2.6*Math.sin(t*Math.PI)**.5;
        step.t=Math.max(0,step.t-dt);
        continue;
      }
      step.lifted=false;
      if(!marked[i])lock.copy(paw);
      marked[i]=true;contacts[i]=planted;
      lock.y=floorY+drop+(legs[i].edge?1.5*legs[i].support:0);
      targetPaw.copy(lock).applyMatrix4(toBody);
      step.offset.copy(targetPaw).sub(paw.applyMatrix4(toBody)).clampLength(0,pose.pawFloor?11:14-8*smoothstep(100,150,speed));
      hip.position.add(step.offset);
    }
    for(let i=0;i<4;i++){
      const foot=feet[i],{hip,front}=legs[i];
      if(!still)continue;
      hip.updateMatrix();
      paw.set(w*(front?.045:-.023),-h*.401,0).applyMatrix4(hip.matrix).applyMatrix4(toPlan);
      if(!foot.on){
        const from=foot.known&&(foot.lx-paw.x)**2+(foot.lz-paw.z)**2<(STEP_MOST*2)**2;
        foot.on=true;foot.t=0;foot.x=from?foot.lx:paw.x;foot.z=from?foot.lz:paw.z;foot.hx=paw.x;foot.hz=paw.z;
      }
      // Where the paw is wanted, and where that will be when a step taken now lands.
      const aheadX=paw.x+(paw.x-foot.hx)/dt*STEP_S*.6,aheadZ=paw.z+(paw.z-foot.hz)/dt*STEP_S*.6;
      foot.hx=paw.x;foot.hz=paw.z;
      const off=Math.hypot(foot.x-paw.x,foot.z-paw.z);
      // One paw at a time, or a diagonal pair when the other is being left behind.
      const busy=feet.some((f,j)=>j!==i&&f.on&&f.t>0&&(i+j!==3||off<STEP_MOST*.5));
      if(!(foot.t>0)&&off>STEP_AT&&!busy){foot.t=STEP_S;foot.fx=foot.x;foot.fz=foot.z;}
      let lift=0;
      if(foot.t>0){
        foot.t=Math.max(0,foot.t-dt);
        const k=1-foot.t/STEP_S,across=smoothstep(.15,.85,k);
        foot.x=foot.fx+(aheadX-foot.fx)*across;foot.z=foot.fz+(aheadZ-foot.fz)*across;
        lift=2.4*Math.sin(Math.PI*Math.min(1,k*.9+.05));
      }
      contacts[i]=!(foot.t>0);
      // On the floor whatever the gait pose under it was doing.
      rollUp.set(0,1,0).applyQuaternion(root.quaternion);
      const floor=root.position.y+.1+clamp(-(rollUp.x*(foot.x-root.position.x)+rollUp.z*(foot.z-root.position.z))/rollUp.y,-10,10)+soleDrop(i,legs[i].swing);
      targetPaw.set(foot.x,Math.min(paw.y,floor+.3)+lift,foot.z).applyMatrix4(toBody);
      hip.position.add(targetPaw.sub(paw.applyMatrix4(toBody)));
    }
    // A hip only slides a little, or the leg comes away from the body. The rest of the way to the
    // paw's place is taken by turning the leg (and lengthening it a little) from the joint.
    const fromJoint=i=>{
      const leg=legs[i].hip,dx=leg.position.x-baseHip[i].x,dz=leg.position.z-baseHip[i].z,far=Math.hypot(dx,dz);
      if(far<=HIP_PLAY)return;
      const over=1-HIP_PLAY/far,px=w*(legs[i].front?.045:-.023),long=h*.401*leg.scale.y;
      // Where the pad is from the joint now, plus what the slide loses (leg order: tilt x, then swing z).
      const c=Math.cos(leg.rotation.z),n=Math.sin(leg.rotation.z),low=px*n-long*c;
      const x=px*c+long*n+dx*over,y=low*Math.cos(leg.rotation.x),z=low*Math.sin(leg.rotation.x)+dz*over;
      const down=-Math.hypot(y,z),length=Math.sqrt(Math.max(1,x*x+down*down-px*px));
      leg.scale.y=Math.min(Math.max(1.2,leg.scale.y),length*leg.scale.y/long);
      leg.rotation.x=Math.atan2(-z,-y);
      leg.rotation.z=Math.atan2(down,x)-Math.atan2(-h*.401*leg.scale.y,px);
      leg.position.x-=dx*over;leg.position.z-=dz*over;
    };
    if(!pose.pawFloor&&(moving||still)&&!flying&&!crouch&&folded<.01)for(let i=0;i<4;i++)fromJoint(i);
    // Correct ground contact during changes of speed.
    const level=Math.abs(root.rotation.x)<.02&&Math.abs(root.rotation.z)<.02&&Math.abs(climbRate)<4;
    if(moveBlend>.01&&!flying&&!crouch&&!pose.pawFloor&&level){
      body.updateWorldMatrix(true,false);
      const vertical=body.matrixWorld.elements[5],surface=root.matrixWorld.elements[13]+.05*vertical;
      if(vertical>1e-6)for(const {hip} of legs){
        const gap=(surface-minLegY(hip))/vertical;
        if(gap>0)hip.position.y+=gap;
      }
    }
    if(!flying&&!crouch&&folded<.01) bound(dt,pose,moving,speed);
    body.updateWorldMatrix(true,true);
    for(let i=0;i<4;i++){
      paw.set(w*(legs[i].front?.045:-.023),-h*.401,0).applyMatrix4(legs[i].hip.matrixWorld);
      // A leg turned far to reach its print stops short of the floor: set the whole leg down onto it.
      const high=paw.y-root.position.y-2.2,axis=body.matrixWorld.elements[5];
      if(contacts[i]&&level&&!pose.pawFloor&&(speed<8||speed<45&&Math.abs(legs[i].hip.rotation.z)>.6)&&high>0&&axis>.5){
        legs[i].hip.position.y-=Math.min(high+.5,3)/axis;legs[i].hip.updateWorldMatrix(false,true);
        paw.set(w*(legs[i].front?.045:-.023),-h*.401,0).applyMatrix4(legs[i].hip.matrixWorld);
      }
      // Walking out of a stretch a hind paw starts far behind: it comes up at a paw's pace (3.6 cm a frame), not in one bound.
      const far=Math.hypot(paw.x-feet[i].lx,paw.z-feet[i].lz),most=216*dt;
      if(moving&&afterStretch>0&&!stretchAmount&&!legs[i].front&&far>most&&far<40){
        const k=most/far;toBody.copy(body.matrixWorld).invert();solePoint.copy(paw).applyMatrix4(toBody);
        paw.x=feet[i].lx+(paw.x-feet[i].lx)*k;paw.z=feet[i].lz+(paw.z-feet[i].lz)*k;
        legs[i].hip.position.add(targetPaw.copy(paw).applyMatrix4(toBody).sub(solePoint));fromJoint(i);legs[i].hip.updateWorldMatrix(false,true);
      }
      feet[i].known=true;feet[i].lx=paw.x;feet[i].lz=paw.z;
    }
    // The seat elevation is already on root. Keep the pads still as the
    // sleeping torso breathes and curls. Use world Y to include parent scaling.
    if(!moving&&(braced>.01||pose.activity==='backStretch'||pose.activity==='shake'||folded>.001||watching||crouch||flying||impact>0||state==='sit'||sitAmt>.02)){
      // Settle the chest using only the visible torso, excluding head and legs.
      const support=state==='sit'&&root.userData.sculpt?Math.max(folded*folded,sitAmt):folded*folded;
      if(support>.001){
        body.updateWorldMatrix(true,false);
        const axis=root.matrixWorld.elements[5];
        let low=Infinity;
        for(const mesh of body.children)if(mesh.name==='sculpt-body'||(mesh.isMesh&&mesh.layers.mask))
          low=Math.min(low,minLegY(mesh));
        if(axis>1e-6&&Number.isFinite(low)){
          const gap=(low-root.matrixWorld.elements[13])/axis;
          body.position.y+=(.12-gap)*support;
        }
      }
      // The plain body (no sculpt yet) lets 瑪吉's rump through the floor when she sits: keep it under 2 cm.
      if(state==='sit'&&!root.userData.sculpt){
        body.updateWorldMatrix(true,false);
        const axis=root.matrixWorld.elements[5];
        let low=Infinity;
        for(const mesh of body.children)if(mesh.isMesh&&mesh.layers.mask)low=Math.min(low,minLegY(mesh));
        const sunk=(root.matrixWorld.elements[13]-low)/axis-1.9;
        if(axis>1e-6&&Number.isFinite(sunk)&&sunk>0)body.position.y+=sunk;
      }
      body.updateWorldMatrix(true,false);
      const vertical=body.matrixWorld.elements[5];
      if(vertical>1e-6){
        const surface=root.matrixWorld.elements[13]+.08*vertical;
        if(curl>.01||root.userData.furStep&&folded>.01)head.position.y+=Math.max(0,(surface-minLegY(head))/vertical);
        for(const {hip,front} of legs){
          const gap=(surface-minLegY(hip))/vertical;
          // Reach forward first; rear paws stay tucked a little longer.
          const contact=flying?1-smoothstep(0,.24,flight)+smoothstep(front?.74:.89,front?.94:1,flight):1;
          // The front pads take the load first. Unfold the hocks onto the
          // floor as the chest compresses, even on a coarse simulation step.
          if(!front&&((descending&&flight>.6)||impact>0))hip.position.y+=3*(1-smoothstep(0,.31,landed))*contact;
          hip.position.y+=gap*contact*(hip===legs[3].hip?1-scratch:1);
        }
      }
    }
    if(!moving&&impact>0){
      // Keep the forepads fixed while the elbows yield. Hind feet take
      // their mark only after the hocks open. Release on the next stride.
      for(let i=0;i<4;i++){
        const {hip,front}=legs[i],mark=landPads[i];
        hip.updateMatrix();
        paw.set(w*(front?.045:-.023),-h*.401,0).applyMatrix4(hip.matrix).applyMatrix4(toPlan);
        if(touchdown||(!front&&landed<.31))mark.copy(paw);
        targetPaw.copy(mark).setY(paw.y).applyMatrix4(toBody).sub(paw.applyMatrix4(toBody)).clampLength(0,4);
        hip.position.addScaledVector(targetPaw,1-smoothstep(.6,1,landed));
      }
    }
    if(!moving&&['stretch','belly','scratch','nest'].includes(pose.activity)){
      // Lift pads during the transfer of weight into a sit or bow.
      const age=beat-(nest?6:0);
      if(age>=0){
        const clearance=age<.8?3.6*Math.sin(Math.PI*Math.sqrt(age/.8)):0;
        for(const {hip,front} of legs){
          if(pose.activity==='stretch'&&!front)continue;
          if(!front||pose.activity!=='scratch')hip.position.y+=clearance;
        }
        // The bow keeps the hind paws where they stood: the body tips and the hips go up and
        // forward over them, instead of the pads skating back (2.3 cm in a tenth of a second).
        if(pose.activity==='stretch')legs.forEach((leg,i)=>{
          if(leg.front)return;
          const {hip}=leg,rest=restPaw[i];
          hip.updateMatrix();body.updateMatrix();
          paw.set(rest.x-baseHip[i].x,-h*.401,0).applyMatrix4(hip.matrix).applyMatrix4(body.matrix);
          const x=rest.x-paw.x,y=rest.y-paw.y,c=Math.cos(body.rotation.z),n=Math.sin(body.rotation.z);
          hip.position.x+=x*c+y*n;hip.position.y+=y*c-x*n;
        });
      }
      if(pose.activity==='scratch'){
        const gap=root.matrixWorld.elements[13]-minLegY(body);
        if(gap>0){
          body.position.y+=gap;
          for(const {hip,front} of legs)if(front){
            hip.position.y-=gap*Math.cos(body.rotation.z);
            hip.position.x-=gap*Math.sin(body.rotation.z);
          }
        }
      }
      const low=minLegY(tail),axis=root.matrixWorld.elements[5];
      if(axis>0&&Number.isFinite(low))tail.position.y+=Math.max(0,(root.matrixWorld.elements[13]-low)/axis);
    }
    if(!moving&&(poseBlend.elbow>.01||poseBlend.trail>.01||fetchBow>.01)){
      // Set the bent forearms down on the floor, and trail one hind leg with its toes just touching.
      const trailing=legs[isSara?3:2];
      trailing.hip.rotation.z-=.8*poseBlend.trail;
      trailing.hip.scale.y*=1+.22*poseBlend.trail;
      const axis=root.matrixWorld.elements[5],floor=root.matrixWorld.elements[13]+.15;
      body.updateWorldMatrix(true,true);
      // The bow takes the chest down to the floor, not through it.
      let chest=Infinity;
      for(const mesh of body.children)if(mesh.name==='sculpt-body'||mesh.isMesh&&mesh.layers.mask)chest=Math.min(chest,minLegY(mesh));
      if(axis>0&&chest<floor-.6){body.position.y+=(floor-.6-chest)/axis;body.updateWorldMatrix(true,true);}
      for(const leg of legs){
        // All four: the hind leg that trails out later also stands through the bow before it.
        const weight=smoothstep(0,.25,Math.max(poseBlend.elbow,poseBlend.trail,fetchBow));
        // Stepping out and back, the trailing toes and the forepaws clear the floor instead of dragging over it.
        const out=clamp(leg===trailing?poseBlend.trail:leg.front?Math.max(poseBlend.elbow,fetchBow):0,0,1),lift=12*out*(1-out);
        const gap=weight?minLegY(leg.hip)-floor-lift:0;
        if(!weight||!(axis>0)||!Number.isFinite(gap))continue;
        const d=gap*weight/axis;
        leg.hip.position.y-=d*Math.cos(body.rotation.z);leg.hip.position.x-=d*Math.sin(body.rotation.z);
      }
    }
    if(curl>.01){
      // Roll the spine for lateral sleep.
      const lie=smoothstep(0,1,curl),angle=-side*1.5*lie,sin=Math.sin(angle),cos=Math.cos(angle);
      body.rotation.x+=angle;
      body.position.y+=pivotY*(1-cos);body.position.z-=sin*pivotY;
      // The hips ride the body, so the roll already points every leg sideways on the belly side. Relax them
      // loosely forward (paws beside the belly) from the unraised hip position.
      for(const [i,{hip,front}] of legs.entries()){
        hip.position.lerp(baseHip[i],lie);
        // On the sofa the other dog lies head to tail with this one: less reach.
        const upper=baseHip[i].z*Math.sin(angle)<0;   // the upper legs stay lower: they drape across the lower ones
        hip.rotation.z=(front?(upper?.6:1.35):(upper?-.45:-.95))*(pose.sofa?.6:1)*lie+hip.rotation.z*(1-lie);
        // The upper pair drapes down over the lower one toward the cushion instead of hovering beside the flank.
        hip.rotation.x=(baseHip[i].z*Math.sin(angle)<0?.7*Math.sign(-angle):0)*lie;
        hip.scale.y=1;
      }
      head.position.y+=(pivotY*.92-head.position.y)*lie;head.position.z*=1-lie;
      head.rotation.z*=1-lie;head.rotation.y*=1-lie;
      tail.rotation.y*=1-lie;
      const floor=()=>root.matrixWorld.elements[13]+.1,axis=root.matrixWorld.elements[5];
      const down=new THREE.Vector3(),inv=new THREE.Matrix4();
      // The chin comes to rest only once he is mostly over: chest first, head last. Set at once, the head
      // dropped to the cushion in one frame on lying down, and dipped into it on getting up.
      const rest=smoothstep(.75,.995,lie);
      const settle=(part,share=1)=>{
        const gap=(minLegY(part)-floor())*share;
        if(!(axis>1e-6&&Number.isFinite(gap)&&gap>0))return;
        inv.copy(body.matrixWorld).invert();
        part.position.addScaledVector(down.set(0,-1,0).transformDirection(inv),gap/axis);
        part.updateWorldMatrix(false,true);
      };
      root.updateMatrixWorld(true);
      const low=minLegY(body);
      if(axis>1e-6&&Number.isFinite(low)){
        const lift=(floor()-low)/axis;
        body.position.y+=lift*(pose.sofa==='sleep'?lie:1);
        root.updateMatrixWorld(true);
      }
      settle(head,rest);settle(head,rest);
      // Tail: droop about the sideways axis until it rests on the cushion, then keep it from sinking.
      let best=0,bestTop=Infinity;
      for(let a=-.9;a<=.91;a+=.15){
        tail.rotation.y=a*lie;tail.updateWorldMatrix(false,true);
        const lo=minLegY(tail);if(lo<floor()-.3)continue;
        let hi=-Infinity;tail.traverse(m=>{if(!m.isMesh||!m.layers.mask)return;const p=m.geometry.attributes.position.array,e=m.matrixWorld.elements;
          for(let k=0;k<p.length;k+=3)hi=Math.max(hi,p[k]*e[1]+p[k+1]*e[5]+p[k+2]*e[9]+e[13]);});
        if(hi<bestTop){bestTop=hi;best=a;}
      }
      tail.rotation.y=best*lie;if(!tail.userData.posePlume)settle(tail,pose.sofa==='sleep'?lie:1);
    }
    if(state==='sit'||state==='down'||state==='rest'){
      // The tail laid on the floor beside a seated or lying dog must not sink into it.
      body.updateWorldMatrix(true,true);
      const low=minLegY(tail),axis=root.matrixWorld.elements[5];
      if(axis>0&&Number.isFinite(low))tail.position.y+=Math.max(0,(root.matrixWorld.elements[13]+.1-low)/axis);
    }
    if(roll>0){
      // Rotate around the spine instead of the floor origin. Solve support
      // from the lowest visible vertex even when the spine is upside down.
      const angle=roll*(isSara?-2.58:2.88);
      body.rotation.x+=angle;
      body.position.z-=Math.sin(angle)*pivotY;
      for(const [i,{hip,front}] of legs.entries()){
        hip.rotation.z+=roll*((front?-1.75:-.64)+(front?.07:.16)*Math.sin(elapsed*(front?2.2:5)+i));
        if(!front)hip.rotation.x+=roll*Math.sign(baseHip[i].z)*(isSara?-.55:.55);   // hind legs splay out slightly, frog-like
      }
      // The back carries the weight: the ears and the hanging tail must not prop the torso up in the air.
      const axis=root.matrixWorld.elements[5],floor=root.matrixWorld.elements[13]+.08;
      body.updateWorldMatrix(true,true);
      let low=Infinity;
      for(const part of body.children)if(part!==head&&part!==tail)low=Math.min(low,minLegY(part));
      if(axis>0&&Number.isFinite(low))body.position.y+=(floor-low)/axis;
      // Then lay the head and the tail back: a turn eased with the roll, plus a small lift for whatever still dips.
      // (Searching for the turn each frame snapped the head as an ear crossed the cushion.)
      head.rotation.z-=.55*roll;tail.rotation.z+=(isSara?.1:1.05)*roll;
      body.updateWorldMatrix(true,true);
      rollUp.set(0,1,0).transformDirection(rollInverse.copy(body.matrixWorld).invert());
      for(const part of [head,tail]){
        const gap=floor-minLegY(part);
        if(gap>0&&axis>0)part.position.addScaledVector(rollUp,gap/axis);
      }
    }
    if(pose.reply){
      head.rotation.z+=pose.reply.nod;
      head.rotation.x+=pose.reply.tilt;
      tail.rotation.y+=pose.reply.wag;
    }
    jumping=!!pose.jump;
    if(pose.jump) jumpPose(pose.jump,pose); else kicked=0;
    if(pose.feet)plantJumpFeet(pose);
    const ear=(pose.reply?.weight||0)*.35+confidence+.45*excite-.6*yawnAmt+.32*body.rotation.x;
    earFold+=(ear-earFold)*(1-Math.exp(-dt*13));
    // The neck turns down with a lowered head, so the shoulders never keep a hump.
    const neck=clamp((h*(F.headStand-.03)-head.position.y)/(h*.11),0,1)*(1-curl)*(1-roll);
    root.userData.neck=neck;
    const skin=root.userData.neckSkin;
    if(skin&&Math.abs(neck-skin.at)>(neck?.01:0)){bendNeck(skin.geometry,neck);skin.at=neck;}
    // Warm after a real run or a game of fetch or tug (not an ordinary trot): the tongue shows for a while.
    const playing=speed>95&&moving||pose.playMood==='fetch'||pose.playMood==='carry'||pose.tug>0;
    const gripTarget=clamp(pose.ballGrip??(pose.playMood==='carry'?1:0),0,1);
    gripTime=clamp(gripTime+clamp(gripTarget-gripTime,-dt/.15,dt/.15),0,1);
    const grip=gripTime*gripTime*(3-2*gripTime);
    root.userData.ballGrip=grip;
    warm=clamp(warm+dt*(playing?.4:-.06),0,1);
    const shut=lick||pant?0:Math.max(curl,doze,Math.min(1,sniffAmt*2),state==='eat'?1:0,state==='down'&&!pose.playMood?folded:0);
    const tongue=Math.max(smoothstep(.3,.7,warm),pant,yawnAmt*.8,lick)*(1-shut);
    root.userData.tongue=tongue;
    head.userData.flex?.(earFold,grip?0:Math.max(yawnAmt,pant*(.12+.45*huff),tongue*.16,(pose.fetchBark||0)*.85),Math.max(curl,doze,shaking,Math.sin(blink*Math.PI/.18)),grip?0:shut,grip?0:tongue,grip);
    root.userData.furStep?.(dt,pose);
    if(dt>0) {
      const twitch=curl*Math.pow(Math.max(0,Math.sin(elapsed*.79+seed)),110);
      flopEars(dt,(bob+trotBounce-lastBob)/dt+28*twitch+gallop*14*Math.sin(gait-.7),(yaw-lastLook)/dt+appendageTurn,moving?clamp(speed/56,0,1.3)*moveBlend:0,(near&&calm?.6:0)+attention*.5+ear-(root.userData.petted||0)*2);
      lastBob=bob+trotBounce; lastLook=yaw;
    }
    // Last, when the hind paws have found the floor.
    for(const leg of legs)if(leg.front)shoulder(leg,sitAmt);
    for(const leg of legs)if(!leg.front)tuckHaunch(leg,folded*(1-roll)*(1-curl)*(1-moveBlend));
    if(scratch>.001)scratchEar(scratch);
    if(pose.steps)plantSteps(pose);
    finishPosture(pose,dt,canFold);
    // Curled up asleep, the coat swings shoulders and hips to one side: the legs and the tail go with them.
    const swing=root.userData.furStep&&round>.001?(isSara?-1:1)*round*CURL:0;
    if(swing)for(const {hip} of legs)hip.position.z+=swing;
    if(poise>.001){
      // The trunk moves over the paws; each leg is taken back by as much, so no paw moves.
      const x=alive.x*poise,z=alive.z*poise,r=alive.roll*poise;
      body.position.x+=x;body.position.z+=z-h*.405*r;body.rotation.x+=r;
      for(const {hip} of legs){hip.position.x-=x;hip.position.z-=z;hip.rotation.x-=r;}
    }
    if(asleep&&(curl>.9||doze>.9)&&!pose.jump&&!pose.feet){
      const axis=root.matrixWorld.elements[5],floor=root.matrixWorld.elements[13];
      const low=minLegY(root);
      if(axis>1e-6&&Number.isFinite(low)&&low<floor+.2){
        body.position.y+=(floor+.2-low)/axis;
      }
    }
    if(pose.surface&&pose.rigOrigin!==undefined){
      lastSofaSurface={...localMark(pose.surface,pose.rigOrigin),
        base:root.matrixWorld.elements[13]-(pose.elevation||0)};
    }else if(pose.surface){
      lastSofaSurface={...pose.surface,base:root.matrixWorld.elements[13]-(pose.elevation||0)};
    }
    if(wakePose&&pose.wake<1){
      const u=clamp(pose.wake,0,1);
      wakeParts.forEach((o,i)=>{
        const s=wakePose[i];
        o.position.lerpVectors(s.p,o.position.clone(),u);
        o.quaternion.slerpQuaternions(s.q,o.quaternion.clone(),u);
        o.scale.lerpVectors(s.s,o.scale.clone(),u);
      });
    }
    if(pose.calledDrop)coordinatedRecall=true;
    if(!pose.sofa&&!pose.surface&&!pose.calledDrop&&!coordinatedPose)coordinatedRecall=false;
    if(pose.calledDrop||!coordinatedRecall&&(pose.sofa||pose.jump||pose.feet))coordinatedRelease=coordinatedRecall?.3:.5;
    else coordinatedRelease=Math.max(0,coordinatedRelease-dt);
    if(pose.calledDrop||coordinatedPose||!coordinatedRecall&&(pose.surface||pose.jump||pose.feet))advanceCoordinatedPose(pose,dt);
    absorbLanding(pose,dt);
    tail.userData.posePlume?.(side,curl,round,swing?plumeHome.copy(tailHome).setZ(tailHome.z+swing):tailHome,minLegY,root);
    pawHold.apply(dtSeconds,dt,pose,state,turnRate);
    if(pose.sofa||pose.surface||pose.steps||pose.feet||pose.jump||pose.airborne||pose.calledDrop||
       pose.elevation||(state!=='walk'&&state!=='chase'&&state!=='stand'&&state!=='idle')||folded>.01||impact>0)floorSettle=.6;
    else floorSettle=Math.max(0,floorSettle-dt);
    // The interpolated sole table is approximate after the body and hocks
    // turn. Bring the visible sole to the level floor at the end of the solve,
    // easing per leg, and let go again in the air and for any other pose.
    const onLevel=floorSettle===0&&(moving||state==='stand'&&!pose.activity&&!pose.standImmediate)&&!flying&&!crouch&&folded<.01&&!pose.pawFloor&&
      Math.abs(root.rotation.x)<.02&&Math.abs(root.rotation.z)<.02;
    if(onLevel||soleLift[0]||soleLift[1]||soleLift[2]||soleLift[3]){
      rollInverse.copy(body.matrixWorld).invert();
      for(let i=0;i<4;i++){
        const hip=legs[i].hip;let want=0;
        if(onLevel&&contacts[i]){
          const dy=root.matrixWorld.elements[13]+.1-minLegY(hip);
          if(Number.isFinite(dy)&&Math.abs(dy)<4)want=clamp(dy,-.95,.95);
        }
        soleLift[i]+=clamp(want-soleLift[i],-SOLE_EASE*dt,SOLE_EASE*dt);
        if(!soleLift[i])continue;
        targetPaw.set(0,soleLift[i],0).applyMatrix4(rollInverse);
        solePoint.set(0,0,0).applyMatrix4(rollInverse);
        hip.position.add(targetPaw.sub(solePoint));
      }
    }
    if(fetch&&pose.fetchLead){
      for(const leg of legs)if(leg.front)leg.hip.rotation.z+=.52*fetchHop;
      // Keep the hind pads on the floor and lift the forepads only on the hop.
      // Translate the hip in the body frame, preserving the length of each bone.
      body.updateWorldMatrix(true,true);
      const axis=root.matrixWorld.elements[5],floor=root.matrixWorld.elements[13]+.25;
      if(axis>0)for(const leg of legs){
        const gap=(minLegY(leg.hip)-floor-(leg.front?5*fetchHop:0))*fetchWave/axis;
        if(Number.isFinite(gap)){
          leg.hip.position.y-=gap*Math.cos(body.rotation.z);
          leg.hip.position.x-=gap*Math.sin(body.rotation.z);
        }
      }
    }
    // The final gait solve can move a sole below the plane after the swing
    // and stance corrections. Lift the attached limb without changing its length.
    if(moving&&!flying&&!crouch&&!pose.pawFloor&&!pose.surface&&!coordinatedPose&&!coordinatedRecall&&!pose.calledDrop&&
       Math.abs(root.rotation.x)<.02&&Math.abs(root.rotation.z)<.02){
      body.updateWorldMatrix(true,false);
      rollInverse.copy(body.matrixWorld).invert();
      solePoint.set(0,0,0).applyMatrix4(rollInverse);
      const ox=solePoint.x,oy=solePoint.y,oz=solePoint.z,floor=root.matrixWorld.elements[13]-.05;
      for(const {hip} of legs){
        const dy=floor-minLegY(hip);
        if(dy>0){
          targetPaw.set(0,dy,0).applyMatrix4(rollInverse);
          hip.position.x+=targetPaw.x-ox;hip.position.y+=targetPaw.y-oy;hip.position.z+=targetPaw.z-oz;
        }
      }
    }
    // Follow the final paw after posture and contact corrections. End the
    // follower by distance, including a rise interrupted by another state.
    if(gaitSeen&&root.position.distanceTo(gaitRoot)>30){risingPaws.fill(false);wasSitting=false;tailSeen=false;}
    const freeRise=!pose.sofa&&!pose.surface&&!pose.jump&&!pose.feet&&!pose.calledDrop&&
      (!pose.activity||pose.activity==='gaze')&&
      (state==='stand'||state==='idle'||moving)&&!coordinatedPose&&!coordinatedRecall;
    if(wasSitting&&state!=='sit'&&freeRise){risingPaws.fill(true);riseSettled.fill(0);riseMoving.fill(false);}
    body.updateWorldMatrix(true,false);
    rollInverse.copy(body.matrixWorld).invert();
    for(let i=0;i<4;i++){
      const hip=legs[i].hip;
      hip.updateWorldMatrix(false,false);
      paw.set(w*(legs[i].front?.045:-.023),-h*.401,0).applyMatrix4(hip.matrixWorld);
      if(riseSeen&&risingPaws[i]&&freeRise){
        if(moving){
          if(!riseMoving[i]){
            riseDelta.copy(paw).sub(risePads[i]).clampLength(0,110*dt).add(risePads[i]);
            riseOffsets[i].copy(riseDelta).sub(paw);
            riseMoving[i]=true;
          }else{
            const distance=riseOffsets[i].length();
            if(distance>0)riseOffsets[i].multiplyScalar(Math.max(0,1-Math.max(55,8*distance)*dt/distance));
          }
          riseDelta.copy(paw).add(riseOffsets[i]);
          targetPaw.copy(riseDelta).applyMatrix4(rollInverse);
          riseLocal.copy(paw).applyMatrix4(rollInverse);
          hip.position.add(targetPaw.sub(riseLocal));
          paw.copy(riseDelta);
          if(riseOffsets[i].lengthSq()<.0004)risingPaws[i]=false;
          else contacts[i]=false;
        }else{
        riseMoving[i]=false;
        riseDelta.copy(paw).sub(risePads[i]);
        const limit=(moving||state==='down'||state==='rest'?110:55)*dt;
        if(riseDelta.lengthSq()<=limit*limit)riseSettled[i]+=dt;
        else riseSettled[i]=0;
        if(riseSettled[i]>.65)risingPaws[i]=false;
        if(riseDelta.lengthSq()>limit*limit){
          contacts[i]=false;
          riseDelta.clampLength(0,limit).add(risePads[i]);
          targetPaw.copy(riseDelta).applyMatrix4(rollInverse);
          riseLocal.copy(paw).applyMatrix4(rollInverse);
          hip.position.add(targetPaw.sub(riseLocal));
          paw.copy(riseDelta);
        }
        }
      }else if(!freeRise)risingPaws[i]=false;
      risePads[i].copy(paw);
    }
    // A lock can be exhausted on a single frame during a turn or a
    // change of gait. Carry just that paw through the discontinuity.
    const gaitFree=!pose.sofa&&!pose.surface&&!pose.jump&&!pose.feet&&!pose.calledDrop&&!pose.wake&&
      !pose.activity&&!coordinatedPose&&!coordinatedRecall&&afterStretch<=0&&
      (!gaitSeen||root.position.distanceTo(gaitRoot)<=Math.min(300*dt,Math.max(1,speed*dt*1.6)));
    for(let i=0;i<4;i++){
      const hip=legs[i].hip;
      hip.updateWorldMatrix(true,false);
      paw.set(w*(legs[i].front?.045:-.023),-h*.401,0).applyMatrix4(hip.matrixWorld);
      if(gaitSeen&&(moving||wasMoving||gaitCatch[i])&&gaitFree){
        riseDelta.copy(paw).sub(gaitPads[i]);
        const slow=isSara?245:350,mid=isSara?460:500,fast=isSara?490:610;
        const pace=slow+(mid-slow)*smoothstep(55,70,speed)+(fast-mid)*smoothstep(90,110,speed);
        const limit=pace*dt;
        gaitCatch[i]=riseDelta.lengthSq()>limit*limit;
        if(gaitCatch[i]){
          riseDelta.clampLength(0,limit).add(gaitPads[i]);
          targetPaw.copy(riseDelta).applyMatrix4(rollInverse);
          riseLocal.copy(paw).applyMatrix4(rollInverse);
          hip.position.add(targetPaw.sub(riseLocal));
          paw.copy(riseDelta);contacts[i]=false;
        }
      }else gaitCatch[i]=false;
      gaitPads[i].copy(paw);
    }
    gaitSeen=true;wasMoving=moving;gaitRoot.copy(root.position);
    // On a chair descent the forefeet take the weight before the hind feet.
    // Keep the rear pads clear until the chest has had time to give.
    if(pose.surface&&(pose.feet?.down||pose.calledDrop)&&!pose.surface.support&&!armDone)armLanding=true;
    else if(pose.sofa&&pose.sofa!=='downhill'||pose.calledDrop&&pose.surface?.support) {armLanding=false;armAge=-1;armDone=false;}
    if(armLanding){
      const floor=root.matrixWorld.elements[13]-(pose.elevation||0);
      if(armAge<0&&Math.min(minLegY(legs[0].hip),minLegY(legs[1].hip))<floor+.8)armAge=0;
      const clear=3.5-4.2*smoothstep(.045,.095,armAge);
      for(let i=2;i<4;i++){
        const hip=legs[i].hip,low=minLegY(hip),up=floor+clear-low;
        if(up>0){
          targetPaw.set(0,up,0).applyMatrix4(rollInverse);
          riseLocal.set(0,0,0).applyMatrix4(rollInverse);
          hip.position.add(targetPaw.sub(riseLocal));
        }
      }
      if(armAge>=0){armAge+=dt;if(armAge>.13){armLanding=false;armAge=-1;armDone=true;}}
    }
    riseSeen=true;wasSitting=state==='sit';
    // A sleep-to-descent transfer can rotate the torso faster than the
    // tail attachment can follow. Carry the attachment in world space.
    tail.updateWorldMatrix(true,false);
    tailGoal.setFromMatrixPosition(tail.matrixWorld);
    if(pose.sofa==='sleep'||pose.wake!=null)tailFollowing=true;
    if(tailSeen&&tailFollowing){
      tailShift.copy(tailGoal).sub(tailAnchor);
      const limit=195*dt;
      if(tailShift.lengthSq()>limit*limit){
        tailShift.clampLength(0,limit).add(tailAnchor);
        tailGoal.applyMatrix4(rollInverse);
        tailShift.applyMatrix4(rollInverse);
        tail.position.add(tailShift.sub(tailGoal));
      }else if(pose.sofa!=='sleep'&&pose.wake==null)tailFollowing=false;
    }
    tail.updateWorldMatrix(true,false);
    tailAnchor.setFromMatrixPosition(tail.matrixWorld);tailSeen=true;
    pinPaws(dtSeconds,dt,pose,speed,flying||crouch||!level||pose.pawFloor);
  };
  // The chest gives when the forepaws take the weight of a jump down. It is laid
  // over the finished pose, from zero back to zero, and the legs do not move.
  const landMatrix=new THREE.Matrix4(),landTurn=new THREE.Quaternion();
  let landAge=LAND_TIME,landArmed=false;
  function absorbLanding(pose,dt){
    if(pose.calledDrop||pose.feet&&!pose.feet.down||pose.sofa&&!pose.feet)landArmed=false;
    else if(pose.feet&&pose.feet.progress<.6)landArmed=true;
    if(landArmed){
      root.updateWorldMatrix(true,true);
      const floor=root.matrixWorld.elements[13]-(pose.elevation||0);
      if(Math.min(minLegY(legs[0].hip),minLegY(legs[1].hip))<floor+1.2){landArmed=false;landAge=0;}
    }
    if(landAge>=LAND_TIME)return;
    landAge=Math.min(LAND_TIME,landAge+dt);
    const give=Math.sin(Math.PI*(landAge/LAND_TIME)**1.4)**2;
    if(give<1e-4)return;
    body.updateMatrix();landMatrix.copy(body.matrix);
    body.position.y-=2.6*give;body.rotation.z-=.06*give;
    body.updateMatrix();landMatrix.premultiply(rollInverse.copy(body.matrix).invert());
    landTurn.setFromRotationMatrix(landMatrix);
    for(const {hip} of legs){hip.position.applyMatrix4(landMatrix);hip.quaternion.premultiply(landTurn);}
    root.updateWorldMatrix(true,true);
  }
  // Advance the skeleton along a shared arc.
  const contactCache=new WeakMap();
  function advanceCoordinatedPose(pose,dt){
    const parts=wakeParts,hips=legs.map(l=>l.hip);
    root.updateWorldMatrix(true,true);
    const longest=pose.sofa==='jump'||pose.sofa==='downhill'?LEAP:1.25;
    // Express the old contact correction as rotation and bounded leg length
    // around the shoulder attachment.
    hips.forEach((hip,i)=>{
      const offset=hip.position.clone().sub(baseHip[i]);
      if(offset.lengthSq()<1e-8)return;
      const px=restPaw[i].x-baseHip[i].x,py=h*.401;
      const goal=new THREE.Vector3(px,-py*hip.scale.y,0).applyQuaternion(hip.quaternion).add(offset);
      hip.position.copy(baseHip[i]);
      hip.scale.y=clamp(Math.sqrt(Math.max(1,goal.lengthSq()-px*px))/py,.6,longest);
      hip.quaternion.setFromUnitVectors(new THREE.Vector3(px,-py*hip.scale.y,0).normalize(),goal.normalize());
    });
    root.updateWorldMatrix(true,true);
    if(pose.surface&&(pose.jump||pose.steps||pose.calledDrop)){
      const s=localMark(pose.surface,pose.rigOrigin),base=root.matrixWorld.elements[13]-(pose.elevation||0);
      const support=pose.surface.support;
      const supportX=support? support.x-(pose.rigOrigin?.x||0):0;
      const supportY=support? support.y-(pose.rigOrigin?.y||0):0;
      const ca=Math.cos(support?.angle||0),sa=Math.sin(support?.angle||0);
      let lift=0;
      hips.forEach(hip=>hip.traverse(m=>{
        if(!m.isMesh||!m.layers.mask)return;
        const a=m.geometry.attributes.position,e=m.matrixWorld.elements;
        for(let n=0;n<a.count;n++){
          const x=a.getX(n),y=a.getY(n),z=a.getZ(n);
          const wx=x*e[0]+y*e[4]+z*e[8]+e[12],wy=x*e[1]+y*e[5]+z*e[9]+e[13],
            wz=x*e[2]+y*e[6]+z*e[10]+e[14];
          const along=(wx-s.x)*s.dx+(wz-s.y)*s.dy;
          const sx=(wx-supportX)*ca+(wz-supportY)*sa,sz=-(wx-supportX)*sa+(wz-supportY)*ca;
          const inside=support?Math.min(support.w/2-Math.abs(sx),support.d/2-Math.abs(sz)):0;
          const floor=base+s.height*(support?smoothstep(-3,0,inside):smoothstep(s.edge-3,s.edge,along));
          lift=Math.max(lift,floor-wy);
        }
      }));
      if(lift>0){
        const inv=root.matrixWorld.clone().invert(),a=new THREE.Vector3(0,lift+.2,0).applyMatrix4(inv),
          b=new THREE.Vector3().applyMatrix4(inv);
        body.position.add(a.sub(b));
        root.updateWorldMatrix(true,true);
      }
    }
    if(pose.sofa==='downhill'&&!coordinatedRecall&&!pose.calledDrop&&pose.jump&&pose.elevation<3){
      const dip=(pose.softDrop?2:7)*(1-smoothstep(0,3,pose.elevation||0))*smoothstep(0,2,-pose.jump.rise);
      body.position.y-=dip;
      root.updateWorldMatrix(true,true);
      const floor=root.matrixWorld.elements[13]-(pose.elevation||0)+.2;
      for(const hip of hips){
        for(let n=0;n<12&&minLegY(hip)<floor;n++){
          hip.scale.y=Math.max(.6,hip.scale.y-.025);
          hip.updateWorldMatrix(false,true);
        }
      }
    }
    const bp=body.getWorldPosition(new THREE.Vector3()),bq=body.getWorldQuaternion(new THREE.Quaternion()),
      bs=body.getWorldScale(new THREE.Vector3());
    const locals=parts.slice(1).map(o=>({p:o.position.clone(),q:o.quaternion.clone(),s:o.scale.clone()}));
    const target={p:bp,q:bq,s:bs,locals};
    const pointsAt=(p,q,s,ls)=>{
      const mat=new THREE.Matrix4().compose(p,q,s);
      const pts=[new THREE.Vector3(0,pivotY,0),new THREE.Vector3(-.3*h,pivotY,0),
        new THREE.Vector3(.3*h,pivotY,0)].map(v=>v.applyMatrix4(mat));
      hips.forEach((hip,i)=>{
        const l=ls[parts.indexOf(hip)-1],m=new THREE.Matrix4().compose(l.p,l.q,l.s);
        pts.push(new THREE.Vector3(restPaw[i].x-baseHip[i].x,-h*.401,0).applyMatrix4(m).applyMatrix4(mat));
      });
      return pts;
    };
    const old=coordinatedPose;
    const level=pose.sofa==='jump'&&!pose.calledUp&&!coordinatedRecall?pointsAt(bp,bq,bs,locals):null;
    const contacts=hips.map((hip,i)=>{
      if(!coordinatedRecall&&pose.sofa==='crouch')return true;
      if(pose.feet)return ((i<2?pose.jump?.fore:pose.jump?.hind)?.free??1)<.01;
      if(!pose.steps)return false;
      const {from,to,progress}=pose.steps;
      const count=Math.max(1,Math.ceil(Math.hypot(to.x-from.x,to.y-from.y)/14),
        Math.ceil(Math.abs(to.heading-from.heading)/(Math.PI/6)));
      const phase=clamp(progress,0,1)*count,part=phase-Math.min(count-1,Math.floor(phase));
      const t=clamp((part-(i===0||i===3?0:.5))*2,0,1);
      return t===0||t===1;
    });
    target.contacts=contacts;
    // Cache visible limb vertices in hip space for the contact constraint.
    const contactVertices=pose.surface&&!coordinatedRecall?hips.map(hip=>{
      const inverse=hip.matrixWorld.clone().invert(),points=[];
      hip.traverse(m=>{
        if(!m.isMesh||!m.layers.mask)return;
        const a=m.geometry.attributes.position,mat=inverse.clone().multiply(m.matrixWorld);
        let entry=contactCache.get(m);
        if(!entry||entry.attribute!==a||entry.version!==a.version||!entry.matrix.equals(mat)){
          if(!entry||entry.points.length!==a.count)entry={points:Array.from({length:a.count},()=>new THREE.Vector3()),matrix:new THREE.Matrix4()};
          entry.attribute=a;entry.version=a.version;entry.matrix.copy(mat);
          for(let n=0;n<a.count;n++)entry.points[n].fromBufferAttribute(a,n).applyMatrix4(mat);
          contactCache.set(m,entry);
        }
        points.push(...entry.points);
      });
      return points;
    }):null;
    const contactSurface=contactVertices&&localMark(pose.surface,pose.rigOrigin);
    const contactBase=root.matrixWorld.elements[13]-(pose.elevation||0);
    const clearContact=r=>{
      if(!contactVertices)return;
      const world=new THREE.Matrix4().compose(r.p,r.q,r.s),m=new THREE.Matrix4();
      let lift=0;
      hips.forEach((hip,i)=>{
        const l=r.locals[parts.indexOf(hip)-1];
        m.compose(l.p,l.q,l.s).premultiply(world);
        const e=m.elements,s=contactSurface;
        for(const point of contactVertices[i]){
          const x=point.x*e[0]+point.y*e[4]+point.z*e[8]+e[12];
          const y=point.x*e[1]+point.y*e[5]+point.z*e[9]+e[13];
          const z=point.x*e[2]+point.y*e[6]+point.z*e[10]+e[14];
          const along=(x-s.x)*s.dx+(z-s.y)*s.dy;
          const support=pose.surface.support;
          let height=smoothstep(s.edge-3,s.edge,along);
          if(support){
            const dx=x-support.x+(pose.rigOrigin?.x||0),dz=z-support.y+(pose.rigOrigin?.y||0);
            const c=Math.cos(support.angle||0),n=Math.sin(support.angle||0);
            const inside=Math.min(support.w/2-Math.abs(dx*c+dz*n),support.d/2-Math.abs(-dx*n+dz*c));
            height=smoothstep(-3,0,inside);
          }
          const floor=contactBase+s.height*height;
          lift=Math.max(lift,floor+.2-y);
        }
      });
      r.p.y+=lift;
    };
    const blend=t=>{
      const r={p:old.p.clone().lerp(target.p,t),q:old.q.clone().slerp(target.q,t),
      s:old.s.clone().lerp(target.s,t),locals:locals.map((l,i)=>({
        p:old.locals[i].p.clone().lerp(l.p,t),q:old.locals[i].q.clone().slerp(l.q,t),
        s:old.locals[i].s.clone().lerp(l.s,t)})),contacts};
      // A planted pad is an IK constraint on the attached leg, with the
      // previous contact as its mark. The shared clock still controls travel.
      const inv=new THREE.Matrix4().compose(r.p,r.q,r.s).invert();
      const prior=pointsAt(old.p,old.q,old.s,old.locals);
      hips.forEach((hip,i)=>{
        if(!contacts[i]||!old.contacts?.[i])return;
        const l=r.locals[parts.indexOf(hip)-1],px=restPaw[i].x-baseHip[i].x,py=h*.401;
        const mark=prior[i+3].clone();
        if(level)mark.y=level[i+3].y;   // held in x and z, never hung above the seat
        const goal=mark.applyMatrix4(inv).sub(baseHip[i]);
        if(!coordinatedRecall)l.s.y=clamp(Math.sqrt(Math.max(1,goal.lengthSq()-px*px))/py,.6,level?LEAP:longest);
        const source=new THREE.Vector3(px,-py*l.s.y,0).applyQuaternion(l.q);
        const turn=new THREE.Quaternion().setFromUnitVectors(source.clone().normalize(),goal.clone().normalize());
        l.q.premultiply(turn);
        if(coordinatedRecall)l.s.y=clamp(Math.sqrt(Math.max(1,goal.lengthSq()-px*px))/py,.6,longest);
      });
      clearContact(r);
      if(coordinatedRecall&&!(pose.ascentRecall&&pose.surface)){
        const world=new THREE.Matrix4().compose(r.p,r.q,r.s),inv=world.clone().invert();
        hips.forEach((hip,i)=>{
          const l=r.locals[parts.indexOf(hip)-1],px=restPaw[i].x-baseHip[i].x,py=h*.401;
          const pad=new THREE.Vector3(px,-py,0).applyMatrix4(new THREE.Matrix4().compose(l.p,l.q,l.s)).applyMatrix4(world);
          const dx=pad.x-root.position.x,dz=pad.z-root.position.z,reach=Math.hypot(dx,dz);
          if(reach<=31)return;
          pad.x=root.position.x+dx*31/reach;pad.z=root.position.z+dz*31/reach;
          const goal=pad.applyMatrix4(inv).sub(baseHip[i]);
          l.p.copy(baseHip[i]);
          l.s.y=clamp(Math.sqrt(Math.max(1,goal.lengthSq()-px*px))/py,.6,longest);
          const source=new THREE.Vector3(px,-py*l.s.y,0).applyQuaternion(l.q).normalize();
          l.q.premultiply(new THREE.Quaternion().setFromUnitVectors(source,goal.normalize()));
        });
      }
      return r;
    };
    let result=target,full=true;
    if(old&&dt>0){
      const prior=pointsAt(old.p,old.q,old.s,old.locals),limit=(coordinatedRecall?180:174)*dt;
      const fits=r=>pointsAt(r.p,r.q,r.s,r.locals).every((p,i)=>p.distanceTo(prior[i])<=limit)&&
        r.locals.every((l,i)=>l.q.angleTo(old.locals[i].q)<= (coordinatedRecall?18:12)*dt);
      result=blend(1);
      if(!fits(result)){
        let lo=0,hi=1;
        for(let i=0;i<14;i++){const t=(lo+hi)/2;if(fits(blend(t)))lo=t;else hi=t;}
        result=blend(lo);full=false;
      }
    }
    const inv=root.matrixWorld.clone().invert(),parentQ=root.getWorldQuaternion(new THREE.Quaternion()).invert();
    body.position.copy(result.p).applyMatrix4(inv);
    body.quaternion.copy(parentQ.multiply(result.q));
    const parentS=root.getWorldScale(new THREE.Vector3());
    body.scale.copy(result.s).divide(parentS);
    parts.slice(1).forEach((o,i)=>{
      const l=result.locals[i];o.position.copy(l.p);o.quaternion.copy(l.q);o.scale.copy(l.s);
    });
    if(pose.motionClock&&(coordinatedRecall||pose.calledDrop)){
      pose.motionClock.advance=1;
      const actual=pointsAt(result.p,result.q,result.s,result.locals);
      const goal=pointsAt(target.p,target.q,target.s,target.locals);
      // Verify the visible sole against the floor as well as the target
      // skeleton before handing off to walking.
      body.updateWorldMatrix(true,true);
      const sole=Math.min(...hips.map(hip=>minLegY(hip)));
      pose.motionClock.complete=actual.every((p,i)=>p.distanceTo(goal[i])<=3 &&
        Math.abs(p.y-goal[i].y)<=1.5) &&
        sole<=root.matrixWorld.elements[13]+1.5;
    }
    if(pose.sofa==='sleep'&&pose.surface&&!coordinatedRecall){
      body.updateWorldMatrix(true,true);
      const low=minLegY(body),axis=root.matrixWorld.elements[5];
      const floor=root.matrixWorld.elements[13]+.1;
      if(axis>1e-6&&Number.isFinite(low)){
        const dy=floor-low;
        body.position.y+=dy/axis;
        result.p.y+=dy;
      }
    }
    coordinatedPose=(!coordinatedRecall&&(pose.surface||pose.sofa))||pose.calledDrop||coordinatedRelease>0||!full?result:null;
  }
  // A change of posture may solve the legs differently from one frame to the next (a move ends, or is
  // interrupted). The difference is carried over and fades out, so that no leg jumps.
  const legCarry=legs.map(()=>({p:new THREE.Vector3(),s:0,q:new THREE.Quaternion(),lp:new THREE.Vector3(),ls:1,raw:0,lq:new THREE.Quaternion(),t:1}));
  let hurry=.3,sink=0,sinkT=1,lastBodyY=0;
  let carryKey=null,carryReady=false,carryLow=false;
  const noTurn=new THREE.Quaternion(),turnBack=new THREE.Quaternion();
  function carryLeg(i,changed,dt,canFold=true){
    const c=legCarry[i],hip=legs[i].hip;
    // The elbow folds and stretches at a dog's pace, counted without what is carried over.
    if(postureFeet?.lower&&!changed&&c.raw&&legs[i].front)hip.scale.y=clamp(hip.scale.y,c.raw-7*dt,c.raw+5.5*dt);
    c.raw=hip.scale.y;
    if(changed&&!canFold){c.p.copy(c.lp);c.s=c.ls;c.q.copy(c.lq);c.t=0;c.leave=true;}
    else if(changed){
      c.leave=false;
      c.p.copy(c.lp).sub(hip.position);c.s=c.ls-hip.scale.y;
      c.q.copy(c.lq).multiply(turnBack.copy(hip.quaternion).invert());c.t=0;
    }
    if(c.t<1){
      c.t=Math.min(1,c.t+dt/(c.leave?hurry:.3));
      const k=1-c.t*c.t*(3-2*c.t);
      if(c.leave){
        // Walking off, the gait is taken up out of the resting pose.
        hip.position.lerp(c.p,k);hip.scale.y+=(c.s-hip.scale.y)*k;hip.quaternion.slerp(c.q,k);
      }else{
      hip.position.addScaledVector(c.p,k);hip.scale.y+=c.s*k;
      hip.quaternion.premultiply(turnBack.copy(noTurn).slerp(c.q,k));
      }
    }
    if(c.t<1){
      hip.updateWorldMatrix(true,true);
      const under=root.matrixWorld.elements[13]-.1-minLegY(hip);
      if(under>0)hip.position.y+=under;
    }
    c.lp.copy(hip.position);c.ls=hip.scale.y;c.lq.copy(hip.quaternion);
  }
  function finishPosture(pose,dt,canFold){
    hurry=clamp(.3-((pose.speed||0)-30)*.004,.06,.3);   // a dog that dashes off is up at once
    const key=pose.sofa||pose.standImmediate||curl>.03||root.position.y>1?undefined:canFold?postureFeet:false;
    const low=canFold&&['sit','down','rest'].includes(pose.state);   // walking off from a seat or into one
    const changed=carryReady&&key!==undefined&&key!==carryKey&&(!!(key||carryKey)||low||carryLow);
    carryLow=low&&Math.max(folded,poseBlend.bodyZ/poseTargets.sit.bodyZ)>.05;
    const was=carryKey;carryReady=key!==undefined;carryKey=key;
    if(!carryReady)for(const c of legCarry){c.t=1;c.raw=0;}
    if(carryReady&&changed&&!canFold){sink=lastBodyY-body.position.y;sinkT=0;}
    if(!carryReady||canFold)sinkT=1;
    if(!canFold&&key!==was&&!changed)for(const c of legCarry)c.t=1;
    if(sinkT<1){sinkT=Math.min(1,sinkT+dt/hurry);body.position.y+=sink*(1-smoothstep(0,1,sinkT));}
    lastBodyY=body.position.y;
    if(carryReady&&!canFold)for(let i=0;i<4;i++){
      carryLeg(i,changed,dt,false);
      if(legCarry[i].t<1)contacts[i]=false;   // on its way into the gait, not standing yet
    }
    if(!canFold||pose.standImmediate||curl>.03||root.position.y>1&&!pose.sofa){
      posturePads.fill(null);postureFeet=null;return;
    }
    root.updateWorldMatrix(true,false);body.updateWorldMatrix(true,false);
    const inv=body.matrixWorld.clone().invert(),floor=root.matrixWorld.elements[13]+.2;
    if(postureFeet)postureFeet.age+=dt;
    for(let i=0;i<4;i++){
      const hip=legs[i].hip,px=restPaw[i].x-baseHip[i].x;
      hip.updateWorldMatrix(false,true);
      const point=()=>new THREE.Vector3(px,-h*.401,0).applyMatrix4(hip.matrixWorld);
      let natural=point();
      if(postureFeet){
        const m=postureFeet,first=legs[i].front===m.frontFirst,start=m.rise&&!pose.sofa?(first?0:.1)+(i%2)*.13:(first?0:m.swing?.4:.16)+(i%2)*(m.swing?.16:.025);
        const t=clamp((m.age-start)/(m.rise&&!pose.sofa?.42:m.swing?.7:.48),0,1),u=t*t*(3-2*t);
        const lift=m.lower&&!pose.sofa&&legs[i].front?4.5*Math.sin(Math.PI*t)**.5:(m.swing?4:3)*Math.sin(Math.PI*t);
        if(pose.sofa==='downhill'){
          if(!m.marks[i]&&t>=1)m.marks[i]=natural.clone();
          const target=m.marks[i]?m.marks[i].clone():m.from[i].clone().lerp(natural,u);
          placeSofaFoot(i,target,inv,floor+lift);
        }else if(t<1&&!m.swing){
          // Between sitting and lying the legs are folded already: a small shift, as before.
          const target=m.from[i].clone().lerp(natural,u);target.y+=lift;
          hip.position.add(target.applyMatrix4(inv).sub(natural.clone().applyMatrix4(inv)).clampLength(0,2.5));
        }else if(t<1){
          // The leg swings from the shoulder or haunch, so the paw waits on its old mark and then steps.
          const target=m.from[i].clone().lerp(natural,u);
          // The leg may still point forwards as the chest comes up: its paw walks on the floor, not in the air.
          if(m.rise&&!pose.sofa)target.y=Math.min(target.y,m.from[i].y);
          target.y+=lift;
          const a=natural.applyMatrix4(inv).sub(hip.position),b=target.applyMatrix4(inv).sub(hip.position);
          const reach=b.length()/a.length();
          hip.quaternion.premultiply(aim.setFromUnitVectors(a.normalize(),b.normalize()));
          hip.scale.y*=clamp(reach,.6,1.4);
        }
        if(pose.sofa!=='downhill'){
          // Keep the shoulder and haunch attached while the elbows and hocks fold.
          hip.position.sub(baseHip[i]).clampLength(0,8.5);
          // Going down, the elbow folds into the chest instead of the shoulder rising out of the back.
          if(m.lower&&!pose.sofa&&legs[i].front)hip.position.y=Math.min(hip.position.y,2+6.5*smoothstep(.6,1,t));   // until the forearm is down
          hip.position.add(baseHip[i]);
          hip.updateWorldMatrix(false,true);
          // A stepping forepaw keeps its lift while the elbow folds.
          const ground=floor-.3+(m.lower&&!pose.sofa&&legs[i].front?lift:0);
          if(minLegY(hip)<ground){
            const original=hip.scale.y;
            let lo=original*(m.lower&&!pose.sofa&&legs[i].front?.3:.55),hi=original;
            for(let n=0;n<5;n++){
              hip.scale.y=(lo+hi)*.5;
              if(minLegY(hip)<ground)hi=hip.scale.y;else lo=hip.scale.y;
            }
            hip.scale.y=lo;
          }
        }
      }
      if(carryReady){
        carryLeg(i,changed,dt);hip.updateWorldMatrix(false,true);
        natural=point();
      }
      else if(postureFeet){hip.updateWorldMatrix(false,true);natural=point();}
      posturePads[i]=natural;
    }
    if(postureFeet&&postureFeet.age>=(postureFeet.swing?1.6:1.05)&&pose.sofa!=='downhill')postureFeet=null;
  }
  function placeSofaFoot(i,target,inv,floor,planted=false){
    const hip=legs[i].hip,px=restPaw[i].x-baseHip[i].x,py=h*.401;
    if(planted&&lastSofaPads[i]){
      target.x=lastSofaPads[i].x;target.z=lastSofaPads[i].z;
    }
    if(lastSofaPads[i]&&sofaDt>0){
      target.sub(lastSofaPads[i]).clampLength(0,2.55*sofaDt*60).add(lastSofaPads[i]);
    }
    const local=target.clone().applyMatrix4(inv).sub(baseHip[i]);
    const len=clamp(Math.sqrt(Math.max(1,local.lengthSq()-px*px))/py,.6,1.5);
    hip.position.copy(baseHip[i]);hip.scale.y=clamp(len,.9,jumping?LEAP:1.12);
    hip.quaternion.setFromUnitVectors(new THREE.Vector3(px,-py*len,0).normalize(),local.clone().normalize()).slerp(new THREE.Quaternion(),.65);
    if(lastSofaRotations[i]&&sofaDt>0)hip.quaternion.copy(lastSofaRotations[i].clone().rotateTowards(hip.quaternion,10*sofaDt));
    hip.updateWorldMatrix(false,true);
    // Solve within the limb's reach. Never translate the hip away from
    // its attachment to satisfy a world-space target.
    const floorY=typeof floor==='function'?floor(target):floor;
    for(let n=0;n<6&&minLegY(hip)<floorY;n++){
      hip.scale.y=Math.max(.6,hip.scale.y-.05);
      hip.updateWorldMatrix(false,true);
    }

  }
  // The hind paw goes up under the ear on the same side and digs there, five times a second.
  const scratchAim=new THREE.Vector3(),scratchRest=new THREE.Vector3(),scratchTurn=new THREE.Quaternion();
  function scratchEar(amount){
    const {hip}=legs[3],px=w*-.023,long=h*.401;
    root.updateWorldMatrix(true,false);body.updateWorldMatrix(true,false);head.updateWorldMatrix(false,false);
    const tap=elapsed*(isSara?31:34);
    // Under the ear and behind the jaw, in the head's own space.
    scratchAim.set(2+1.1*Math.sin(tap),2+(isSara?1.15:1.5)*Math.cos(tap),8).applyMatrix4(head.matrixWorld);
    body.worldToLocal(scratchAim).sub(hip.position);
    // Where the toes are with the hock bent (as `bend` draws it), so they still reach the ear.
    const a=1.3*.6*amount,c=Math.cos(a),n=Math.sin(a),below=long-7;
    scratchRest.set(c*px+n*below,n*px-c*below-7,0);
    const size=clamp(scratchAim.length()/scratchRest.length(),.75,1.42);
    scratchRest.y*=size;
    scratchTurn.setFromUnitVectors(scratchRest.normalize(),scratchAim.normalize());
    const aim=Math.min(1,amount*1.08);   // the paw arrives a little ahead of the lean
    hip.quaternion.slerp(scratchTurn,aim);
    hip.scale.y+=(size-hip.scale.y)*aim;
    hip.updateWorldMatrix(false,true);
  }
  // Brain marks use the floor plan's coordinates. The rendered room may be
  // centred elsewhere, so convert every mark into the rig's parent space.
  function localMark(mark,origin){
    return origin?{...mark,x:mark.x-origin.x,y:mark.y-origin.y}:mark;
  }
  function plantSteps(pose){
    const {progress}=pose.steps,from=localMark(pose.steps.from,pose.rigOrigin),to=localMark(pose.steps.to,pose.rigOrigin);
    root.updateWorldMatrix(true,false);body.updateWorldMatrix(true,false);
    const inv=body.matrixWorld.clone().invert(),base=root.matrixWorld.elements[13]-(pose.elevation||0);
    const count=Math.max(1,Math.ceil(Math.hypot(to.x-from.x,to.y-from.y)/14),
      Math.ceil(Math.abs(to.heading-from.heading)/(Math.PI/6)));
    const phase=clamp(progress,0,1)*count,whole=Math.min(count-1,Math.floor(phase)),part=phase-whole;
    for(let i=0;i<4;i++){
      const first=i===0||i===3,start=first?0:.5,t=clamp((part-start)*2,0,1);
      const u=(whole+t*t*(3-2*t))/count;
      const a=from.heading+(to.heading-from.heading)*u,c=Math.cos(a),n=Math.sin(a);
      const x=restPaw[i].x,z=baseHip[i].z,floor=base+from.height+(to.height-from.height)*u;
      const target=new THREE.Vector3(from.x+(to.x-from.x)*u+x*c-z*n,
        floor+restPaw[i].y+2.5*Math.sin(Math.PI*t),from.y+(to.y-from.y)*u+x*n+z*c);
      placeSofaFoot(i,target,inv,floor+.2,t===0||t===1);
    }
  }
  function plantJumpFeet(pose){
    const from=localMark(pose.feet.from,pose.rigOrigin),to=localMark(pose.feet.to,pose.rigOrigin);
    const s=localMark(pose.surface,pose.rigOrigin);
    root.updateWorldMatrix(true,false);body.updateWorldMatrix(true,false);
    const inv=body.matrixWorld.clone().invert(),base=root.matrixWorld.elements[13]-(pose.elevation||0);
    const footprint=(mark,i)=>{
      const x=restPaw[i].x,z=baseHip[i].z,c=Math.cos(mark.heading),n=Math.sin(mark.heading);
      return new THREE.Vector3(mark.x+x*c-z*n,base+mark.height+restPaw[i].y,mark.y+x*n+z*c);
    };
    for(let i=0;i<4;i++){
      const leg=legs[i],t=leg.front?pose.feet.fore:pose.feet.hind;
      const arc=Math.sin(Math.PI*t),target=footprint(from,i).lerp(footprint(to,i),t);
      const height=target.y,blend=smoothstep(0,.16,Math.min(t,1-t));
      target.y+=(base+pose.elevation+restPaw[i].y+(leg.front===pose.feet.down?-6:6)*arc-height)*blend;
      const width=Math.min(35,Math.max(3,s.edge-18));
      const topAt=p=>s.height*smoothstep(s.edge-width-8,s.edge-9,(p.x-s.x)*s.dx+(p.z-s.y)*s.dy);
      const top=topAt(target);
      target.y=Math.max(target.y,base+top+restPaw[i].y);
      const free=(leg.front?pose.jump?.fore:pose.jump?.hind)?.free;
      // In the air keep jumpPose's tuck and stretch.
      airTurn.copy(leg.hip.quaternion);
      const airLength=leg.hip.scale.y,air=(free||0)*(pose.jump?.w||0);
      placeSofaFoot(i,target,inv,p=>base+topAt(p)+.2,free<.01);
      if(air>0){
        leg.hip.quaternion.slerp(airTurn,air);leg.hip.scale.y+=(airLength-leg.hip.scale.y)*air;
        leg.hip.updateWorldMatrix(false,true);
        const under=base+topAt(target)+.2;
        for(let n=0;n<6&&minLegY(leg.hip)<under;n++){leg.hip.scale.y=Math.max(.6,leg.hip.scale.y-.05);leg.hip.updateWorldMatrix(false,true);}
      }
      // At contact, the visible sole takes the load. In flight it only
      // needs clearance from the floor and the lip.
    }
  }
  // A jump is choreographed whole (dog_sofa.js): body pitch and height, and for each pair of legs either a
  // mark the paws are planted on (ahead of the body, above or below it) or a free angle, length and knee.
  function jumpPose(j,pose){
    if(j.kick>kicked){for(const ear of earFlop)ear.az.v-=j.kick>1?3.5:2;tailZ.v+=j.kick>1?3.2:1.6;}
    kicked=j.kick;
    const k=j.w,mix=(a,b,t=k)=>a+(b-a)*t;
    head.rotation.z+=j.look+(j.head-j.pitch*.4)*k;
    tail.rotation.z+=j.tail;
    if(k<=0)return;
    body.rotation.set(body.rotation.x*(1-k),body.rotation.y*(1-k),mix(body.rotation.z,j.pitch));
    body.position.set(mix(body.position.x,Math.sin(j.pitch)*pivotY),mix(body.position.y,j.rise+pivotY*(1-Math.cos(j.pitch))),body.position.z*(1-k));
    body.updateMatrix();
    legs.forEach((leg,i)=>{
      const {hip,front}=leg,o=front?j.fore:j.hind,rest=restPaw[i],px=rest.x-baseHip[i].x,py=h*.401;
      // Going down the forepaws reach one just ahead of the other.
      // In a leap no leg grows past LEAP: a paw that cannot reach its mark stops short of it.
      let angle=o.angle-(i===1&&pose.feet?.down?.14:0),len=Math.min(o.len,LEAP);
      if(o.free<1){
        paw.set(rest.x+o.ds,rest.y+o.dh,baseHip[i].z).applyMatrix4(toBody.copy(body.matrix).invert()).sub(baseHip[i]);
        const sy=clamp(Math.sqrt(Math.max(0,paw.x*paw.x+paw.y*paw.y-px*px))/py,.5,LEAP);
        angle=mix(clamp(Math.atan2(paw.y,paw.x)-Math.atan2(-sy*py,px),-1.25,1.25),angle,o.free);
        len=mix(sy,len,o.free);
      }
      bend(leg,o.bend*o.free*k*(pose.feet?.18:1));
      hip.position.lerp(baseHip[i],k);
      hip.rotation.set(hip.rotation.x*(1-k),0,mix(hip.rotation.z,angle));
      hip.scale.y=mix(hip.scale.y,len);
      // The pads rest on the surface whatever the leg's lean, and never go under it.
      root.updateMatrixWorld(true);
      const up=root.matrixWorld.elements[5]*body.matrixWorld.elements[5];
      const floor=root.matrixWorld.elements[13]+(o.dh+.3)*root.matrixWorld.elements[5];
      const low=minLegY(hip);
      const ground=pose.surface?root.matrixWorld.elements[13]-(pose.elevation||0)+.2:0;
      const contact=(floor-low)*(1-smoothstep(0,.1,o.free));
      const gap=Math.max(ground-low,contact);
      if(pose.calledDrop||pose.feet){
        // Keep the hip attached. Shorten the folded leg to clear the floor.
        for(let n=0;n<6&&minLegY(hip)<ground;n++){
          hip.scale.y=Math.max(.6,hip.scale.y-.05);
          hip.updateWorldMatrix(true,true);
        }
      }else if(up>1e-6&&Number.isFinite(gap)){
        // Translate along world up, even while the spine is pitched.
        toBody.copy(body.matrixWorld).invert();
        targetPaw.set(0,gap*k,0);
        const origin=solePoint.set(0,0,0).applyMatrix4(toBody);
        hip.position.add(targetPaw.applyMatrix4(toBody).sub(origin));
      }
    });
  }
  // The rig works in world centimetres. A dog drawn in another unit (the walk page's metres) is posed in
  // centimetres and put back; viewTarget keeps its offset from the dog, which the caller gives in cm.
  const update=(dt,pose={})=>{
    const unit=root.scale.x;
    if(unit===1)return step(dt,pose);
    const parent=root.parent,{x,y,z}=root.position,t=pose.viewTarget;
    root.parent=null;root.scale.setScalar(1);root.position.divideScalar(unit);
    if(t)pose={...pose,viewTarget:{...t,x:t.x+root.position.x-x,z:t.z+root.position.z-z,y:t.y+root.position.y-y}};
    step(dt,pose);
    root.parent=parent;root.scale.setScalar(unit);root.position.multiplyScalar(unit);
    root.updateMatrixWorld(true);
  };
  root.userData.update=update;
  root.userData.softCoat=softCoat;
  attachSculpt(THREE, root, {isSara, length, h, w, body, head, tail, legs});
  return {root,update};
}

/**
 * Sculpted coat (HOME3D-TRIPO 12/19): a photo-matched GLB per dog, split into the same parts as this rig
 * (body, head, tail, four hips) and authored at the default size (length 59.16 / 57.75, h 42, w 24 / 23 cm).
 * It loads in the background; the procedural meshes above stay as the fallback (and in Node tests) and keep
 * driving every pose, gait and ear/tail motion, because the sculpt parts ride on the same pivots.
 */
export const DOG_SCULPT = {
  maji: { url: 'assets/dogs/maji-sculpt-v5.glb', length: 59.16, h: 42, w: 24 },
  sara: { url: 'assets/dogs/sara-sculpt-v5.glb', length: 57.75, h: 42, w: 23 },
};
const sculptCache = new Map();
function attachSculpt(THREE, root, {isSara, length, h, w, body, head, tail, legs}) {
  const spec = DOG_SCULPT[isSara ? 'sara' : 'maji'];
  if (!spec?.url) return;
  const browser = typeof window !== 'undefined' && typeof document !== 'undefined';
  // Hide the coded meshes by render layer, not material: toon mode swaps materials, and the rear sculpt legs
  // ride under the hock meshes, so `visible=false` would hide them too.
  const procMeshes = [];
  root.traverse(o => { if (o.isMesh) procMeshes.push(o); });
  // Tests hang the real sculpt on the rig through this; the browser loads it below.
  const mount = (gltf,looks) => {
    if (!gltf || root.userData.sculpt) return;
    const s = new THREE.Vector3(length / spec.length, h / spec.h, w / spec.w);
    const targets = { body, head, tail };
    for (const leg of legs) targets[leg.hip.name] = leg.front ? leg.hip : (leg.hip.children[0] || leg.hip);
    const parts = [];
    for (const [name, parent] of Object.entries(targets)) {
      const src = gltf.scene.getObjectByName(name);
      if (!src) return; // incomplete file: keep the procedural dog
      const holder = new THREE.Group(); holder.name = `sculpt-${name}`;
      src.children.filter(c => !targets[c.name]).forEach(c => {
        const part = c.clone(true);
        part.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; m.userData.isDog = true; } });
        holder.add(part);
      });
      if (src.isMesh) { const m = new THREE.Mesh(src.geometry, src.material); m.castShadow = true; holder.add(m); }
      const mesh=holder.children[0];
      if(mesh?.isMesh&&name==='head'){if(browser&&mesh.geometry.attributes.color&&mesh.geometry.attributes.uv)refineFace(THREE,mesh,isSara);const flex=sculptFace(mesh,isSara);head.userData.flex=bindFaceExpression(mesh,flex,head);}
      if(mesh?.isMesh)looks?.dressPart(THREE,mesh,name,isSara);
      if(mesh?.isMesh&&root.userData.softCoat)coat(mesh);
      if(mesh?.isMesh&&name==='body'){
        const g=mesh.geometry=mesh.geometry.clone(),a=g.attributes;
        // Read through the accessors: packed models keep the normals as normalised, interleaved integers.
        const read=b=>{const out=new Float32Array(b.count*3);for(let i=0;i<b.count;i++)out.set([b.getX(i),b.getY(i),b.getZ(i)],3*i);return out;};
        g.userData.rest=read(a.position);g.userData.restNormal=a.normal&&read(a.normal);
        root.userData.neckSkin={geometry:g,at:0};
      }
      if(mesh?.isMesh&&name==='body'){
        // Harness extraction changes the coat index offsets. Preserve the
        // appended lock count and resolve its start against the split coat.
        const lockCount=mesh.userData.forecoatStart==null?0:
          mesh.geometry.index.count-mesh.userData.forecoatStart;
        const harness=harnessMesh(THREE,mesh);
        if(harness){holder.add(harness);root.userData.harness=harness;}
        if(lockCount&&harness){
          const start=mesh.geometry.index.count-lockCount;
          const range=()=>mesh.geometry.setDrawRange(0,harness.visible?start:Infinity);
          const set=root.userData.setHarness,refresh=root.userData.refreshHarness;
          root.userData.setHarness=value=>{set?.(value);range();};
          root.userData.refreshHarness=()=>{refresh?.();range();};
          root.userData.refreshHarness();
        }
      }
      const limb=legs.find(l=>l.hip.name===name);
      if(limb&&holder.children[0]?.geometry){
        const mesh=holder.children[0],geometry=mesh.geometry.clone();
        mesh.geometry=geometry;
        looks?.tuckLegTop?.(geometry,Math.sign(limb.hip.position.z));
        limb.skin={geometry,swing:mesh.userData.swing={value:0},rest:geometry.attributes.position.array.slice(),last:0};
      }
      if(name==='tail')looks?.bindPlume?.(THREE,tail,holder);
      holder.scale.copy(s); parts.push([parent, holder]);
    }
    for (const [parent, holder] of parts) parent.add(holder);
    procMeshes.forEach(m => m.layers.disableAll());
    root.userData.sculpt = spec.url;
    // The sculpt's muzzle projects past the fetch socket. Keep this
    // animation accessory out of the seven-mesh procedural fallback.
    const tip=new THREE.Mesh(new THREE.SphereGeometry(1,12,8),new THREE.MeshStandardMaterial({color:0xd4778d,roughness:.48}));
    tip.name='lick-tip';tip.visible=false;tip.userData.dogDetail=true;root.userData.fetchSocket.add(tip);
    root.userData.lickTip=tip;
    root.userData.refreshHarness?.();
    if(root.userData.softCoat)import('./dog_fur.js').then(({dress,furTier})=>{
      root.userData.furStep=dress(THREE,root,furTier(globalThis.location?.search),isSara);
    }).catch(()=>{});
    if(browser)import('./asset_stream.js').then(m=>m.warm(root));
  };
  root.userData.mountSculpt = mount;
  if (!browser) return;
  const url = new URL(spec.url, import.meta.url).href;
  if (!sculptCache.has(url)) sculptCache.set(url, import('./asset_stream.js').then(m=>m.loadCharacter(url,true)).catch(() => null));
  Promise.all([sculptCache.get(url), import('./dog_looks.js').catch(() => null)]).then(a => mount(...a)).catch(() => {});
}
