// Coffee corner on the east counter (廚房-9), from the owner's kitchen photo (2026-12-21):
// electric grinder at the fridge end, bean jars, a pour-over dripper on a glass carafe on a blue mat,
// a scale, and the two oval dog bowls in front. Owner: 「手沖咖啡，左邊的電動磨豆機，2個小狗碗，都是日常在做的」.
// Daily Life scenes here: 'brew' (grind, then pour over) and 'bowls' (the dogs' meal, kitchen_dogmeal.js).
//
// Cabinet-local coordinates in cm: x along the cabinet front (+ = east, the owner's left when facing it),
// z into the counter (+ = toward the back wall), y above the worktop.
import { mergeKitchen,parkKitchen,registerBrewCup,GRINDER_X,GRINDER_Z } from './kitchen_static.js';
import { createBrew } from './kitchen_brew.js';
export const CORNER_ID = '廚房-9';
export const STAND = 15;                 // the owner stands this far in front of the worktop edge
export const TIMER = [-2.5, -6];
export const SPOT = {
  grinder: [GRINDER_X, 0, GRINDER_Z-1], spout: [GRINDER_X, 13, GRINDER_Z-4],
  dripper: [-12, 0, -3], dripperTop: [-12, 25, -3],
  bowlA: [13, 0, -19], bowlB: [3.8, 0, -17.6],
  scale: [-12, 0, -3], jars: [1, 0, 20],
};
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const smooth = (x) => { const k = clamp01(x); return k * k * (3 - 2 * k); };
const pulse = (t, a, b, r = 0.8) => smooth((t - a) / r) * smooth((b - t) / r);
const mix = (a, b, u) => a.map((v, i) => v + (b[i] - v) * u);

// Where the dogs' meal things stand (kitchen_dogmeal.js): the grip point of each.
export const MEAL_SPOT = {
  chicken: [-4, 6, -20], scissors: [-9, 9, -14], jar: [6.4, 3, -3], lid: [6.4, 6.65, -3],
  bowlA: [13, 0, -19], bowlB: [3.8, 0, -17.6],
};
let meal = null, loading = null;
export const loadDogMeal = () => loading ??= Promise.all([import('./kitchen_dogmeal.js'), import('./kitchen_serve.js')])
  .then(([m, s]) => meal = {...m, ...s});
// Deterministic low-poly food pieces of one dish, visible from above.
export function dishFood(x, z) {
  return Array.from({length: 36}, (_, j) => {
    const a = j * 2.39996, r = Math.sqrt((j + .5) / 36);
    const kind = j % 5 === 0 ? 'greens' : j % 4 === 0 ? 'chicken' : 'kibble';
    return { kind, a, at: [x + 3.1 * r * Math.cos(a), kind === 'greens' ? 1.6 : kind === 'chicken' ? 1.4 : 1.35, z + 8 * r * Math.sin(a)] };
  });
}

// ---------- static dressing (part of the cabinet group, front = -z) ----------
export function coffeeCorner(T, d = 60, register = true) {
  const parts=[];
  const park=(group,ids)=>register?parkKitchen(group,ids):group;
  const part=(start,name,ids)=>{const group=new T.Group();group.name=name;for(const m of g.children.slice(start))group.add(m);mergeKitchen(T,group);park(group,ids);parts.push(group);return group;};
  const g = new T.Group();
  g.name = 'coffee-corner';
  const mats = new Map();
  const material = (color, opacity = 1) => {
    const key = color + ':' + opacity;
    if (!mats.has(key)) mats.set(key, new T.MeshStandardMaterial({color, roughness: .55,
      side: T.DoubleSide, transparent: opacity < 1, opacity, depthWrite: opacity === 1}));
    return mats.get(key);
  };
  const add = (geo, color, x, y, z, opacity = 1) => {
    const m = new T.Mesh(geo, material(color, opacity)); m.position.set(x,y,z); g.add(m); return m;
  };
  const box = (w,h,d,c,x,y,z) => add(new T.BoxGeometry(w,h,d),c,x,y,z);
  const cyl = (a,b,h,c,x,y,z,n=16,open=false,alpha=1) =>
    add(new T.CylinderGeometry(a,b,h,n,1,open),c,x,y,z,alpha);
  const ring = (r,t,c,x,y,z,alpha=1) => {
    const m=add(new T.TorusGeometry(r,t,5,18),c,x,y,z,alpha); m.rotation.x=Math.PI/2; return m;
  };
  const black='#232629', steel='#aab4b8', glass='#c2e1e3', cream='#f2e5c9';
  // Compact single-dose grinder with a clear dosing cup beneath the outlet.
  const [gx,,gz]=SPOT.grinder;
  box(8.5,2,11,black,gx,1,gz);
  box(6,20,5,black,gx,12,gz+2);
  cyl(4,4,10,'#41464b',gx,23,gz+1);
  cyl(4.1,4.1,1,steel,gx,28.4,gz+1);
  cyl(4,2.8,3,steel,gx,30,gz+1);
  box(4,3,5,black,gx,15,gz-3);
  // A shelf from the grinder holds the cup high enough for his little finger to pass under.
  box(3,.6,2.6,black,gx,3.3,gz-1.8);
  const doseStart=g.children.length;
  cyl(2.2,1.9,5,'#555b60',gx,6.1,gz-3);
  const dose=new T.Group();
  for(const m of g.children.slice(doseStart))dose.add(m);
  mergeKitchen(T,dose);dose.name='brew-dose';park(dose,['brew']);
  // Red-lidded transparent jars, including a small low kibble jar.
  const jars=[[-5,21,10],[2,21,10],[6,-14,10],[-5,21,10,11.15],[2,21,10,11.15],[MEAL_SPOT.jar[0],MEAL_SPOT.jar[2],6]];
  jars.forEach(([x,z,h,base=0],i)=>{
    const start=g.children.length;
    const r=i===5?2.5:i===2?2.8:3.3;
    cyl(r,r,h,'#a2cbcd',x,base+h/2,z,18,true,.22);
    cyl(r,r,.3,'#a2cbcd',x,base+.15,z,18,false,.22);
    if(i!==5)cyl(r*.83,r*.88,h*.73,i%2?'#674129':'#523520',x,base+h*.365+.3,z,16);
    else for(let layer=0;layer<3;layer++)for(let j=0;j<7;j++){
      const a=(j-1)*Math.PI/3+layer*.5, radial=j===0?0:1.4;
      const pellet=add(new T.IcosahedronGeometry(.68,0),'#493020',
        x+radial*Math.cos(a),base+.85+layer*1.35,z+radial*Math.sin(a));
      pellet.scale.y=.85;
    }
    const lidStart=g.children.length;
    cyl(r+.2,r+.2,1.3,'#c91f22',x,base+h+.5,z,20);
    if(i===2)part(lidStart,'brew-lid',['brew','bowls']);
    if(i!==5) for(let j=0;j<8;j++){
      const a=j*2.39996, yy=base+1.1+(j%4)*h*.16;
      const bean=add(new T.IcosahedronGeometry(1,0),i%2?'#805738':'#68452c',
        x+Math.cos(a)*r*.82,yy,z+Math.sin(a)*r*.82);
      bean.scale.set(.7,.9,.55);bean.rotation.z=a;
    }
    if(i===2)part(start,'brew-beans',['brew','bowls']);
    if(i===5)part(start,'parked-kibble-jar',['bowls']);
  });
  const [dx,,dz]=SPOT.dripper;
  box(12,1.7,15,'#f3f2eb',dx,.85,dz-1);
  box(11,.5,10,'#48b9b0',dx,1.95,dz+1);
  box(6,.12,2,'#555d5b',dx,1.8,dz-7);
  const glassStart=g.children.length;
  // Beaker and its clear loop handle, with unnumbered graduation strokes.
  cyl(4.2,4,11,glass,dx,7.7,dz,24,true,.45);
  cyl(4,4,.5,glass,dx,2.5,dz,24,false,.45);
  ring(4.2,.28,glass,dx,13.2,dz,.45);
  const handle=add(new T.TorusGeometry(3,.52,6,20),glass,dx-5,8,dz,.45);
  handle.scale.set(.8,1.25,1);
  for(let i=0;i<5;i++) box(i%2?1.2:2,.16,.12,'#dde8e6',dx-1.3,4.5+i*1.7,dz-4.1);
  part(glassStart,'brew-beaker',['brew']);
  const coneStart=g.children.length;
  cyl(5.4,5.4,1.1,black,dx,14,dz);
  ring(4.9,.35,black,dx,14.6,dz);
  cyl(6,2.3,8,glass,dx,18.3,dz,28,true,.38);
  // Slanted ribs follow the glass cone.
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6, b=a+.38;
    const curve=new T.LineCurve3(new T.Vector3(dx+2.4*Math.cos(a),14.5,dz+2.4*Math.sin(a)),
      new T.Vector3(dx+5.9*Math.cos(b),22.1,dz+5.9*Math.sin(b)));
    add(new T.TubeGeometry(curve,1,.22,4,false),glass,0,0,0,.62);
  }
  cyl(5.7,2,9.5,cream,dx,19.9,dz,28,true);
  ring(5.7,.18,cream,dx,24.65,dz);
  part(coneStart,'brew-cone',['brew']);
  // White timer sits beside the scale.
  const [timerX,timerZ]=TIMER;
  box(5.5,1.8,4.5,'#f4f2eb',timerX,.9,timerZ);
  box(3.6,.12,1.7,'#727d78',timerX,1.86,timerZ+.5);
  for(const dx of [-1.5,0,1.5]) cyl(.48,.48,.22,'#62a9bf',timerX+dx,1.9,timerZ-1.5,10);
  // A dry landing for the removed cone and a cup beside the scale.
  const plateStart=g.children.length;
  cyl(5.7,5.3,.55,cream,0,.3,-22,24);
  part(plateStart,'brew-plate',['bowls','serve']);
  const mugStart=g.children.length;
  cyl(4.8,4,9,cream,-12,4.5,-20,24,true);
  ring(4.7,.27,cream,-12,9,-20);
  cyl(4,4,.4,cream,-12,.3,-20,24);
  const mugHandle=add(new T.TorusGeometry(2.5,.65,6,18),cream,-17.2,5,-20);
  mugHandle.scale.y=1.2;
  // The coffee scene replaces this exact cup with the one in his hand.
  part(mugStart,'parked-brew-mug',['tea']);
  for(const key of ['bowlA','bowlB']){
    const bowlStart=g.children.length;
    const [x,,z]=SPOT[key];
    const wall=cyl(1,.82,3.8,cream,x,2,z,28,true); wall.scale.set(4.4,1,10);
    const floor=cyl(1,1,.45,cream,x,.5,z,28); floor.scale.set(3.7,1,8.5);
    const rim=add(new T.TorusGeometry(1,.065,6,28),cream,x,3.9,z);
    rim.rotation.x=Math.PI/2; rim.scale.set(4.4,10,1);
    for(const s of [-1,1]){
      const loop=add(new T.TorusGeometry(1.55,.4,6,16),cream,x,3.25,z+s*10.2);
      loop.rotation.x=Math.PI/2; loop.scale.y=.72;
    }
    const from={};   // where chicken and kibble start: cut off there after a stopped meal
    for(const bit of dishFood(x,z).sort((a,b)=>(a.kind!=='greens')-(b.kind!=='greens')||a.kind.localeCompare(b.kind))){
      const [px,py,pz]=bit.at;
      from[bit.kind]??=g.children.length;
      if(bit.kind==='greens'){
        add(new T.BoxGeometry(.65,.7,.8),'#8ba34d',px,1.3,pz);
        for(let k=0;k<3;k++){
          const m=add(new T.IcosahedronGeometry(.67,0),'#638b32',px+Math.cos(k*2.1)*.48,1.8,pz+Math.sin(k*2.1)*.48);
          m.rotation.y=bit.a;
        }
      } else if(bit.kind==='chicken'){
        const m=add(new T.BoxGeometry(1.35,.9,1.6),'#e2c19a',px,py,pz);m.rotation.y=bit.a;
      } else {
        const m=add(new T.IcosahedronGeometry(.66,0),'#523624',px,py,pz);
        m.scale.y=.75;m.rotation.y=bit.a;
      }
    }
    const upTo=end=>g.children.slice(bowlStart,end).reduce((n,m)=>n+(m.geometry.index??m.geometry.attributes.position).count,0);
    const cut={chicken:upTo(from.chicken),kibble:upTo(from.kibble)};
    // Both stand where his hands reach them. Brewing leaves the first one out; the second would be
    // under the coffee things.
    part(bowlStart,'parked-'+key,key==='bowlA'?['bowls','serve']:['brew','coffee','bowls','serve']).userData.upTo=cut;
  }
  mergeKitchen(T,g);g.add(dose,...parts);
  const cupFill=new T.Group();cupFill.name='parked-brew-cup-fill';
  const coffee=new T.Mesh(new T.CylinderGeometry(3.8,3.8,1,24),material('#442414'));
  cupFill.add(coffee);park(cupFill,['brew']);g.add(cupFill);
  if(register)registerBrewCup(coffee);
  return g;
}

// ---------- coordinates ----------
// Plan point of a cabinet-local spot (front = (-sin a, -cos a), as the furniture builder draws it).
export function spotPlan(anchor, [lx, , lz]) {
  const a = anchor.angle || 0, c = Math.cos(a), s = Math.sin(a);
  return { x: anchor.x + lx * c + lz * s, y: anchor.y - lx * s + lz * c };
}
// Base-frame position (x right, y up, z = -forward) of a spot for the owner standing at pose.end, facing pose.yaw.
export function spotBase(pose, key, lift = 0) {
  const p = spotPlan(pose.anchor, SPOT[key]), e = pose.end;
  const dx = p.x - e.x, dy = p.y - e.y, yaw = pose.yaw;
  return [dx * Math.cos(yaw) + dy * Math.sin(yaw), pose.height + SPOT[key][1] + lift, -(dx * Math.sin(yaw) - dy * Math.cos(yaw))];
}
// Wrist targets assume the nominal stand (owner on the cabinet centre line, STAND cm out): [right, forward, up].
const at = (key, dy = 0, top = 85) => { const [x, y, z] = SPOT[key]; return [-x, z + 30 + STAND, top + y + dy]; };

// Gooseneck kettle in the right hand: a vertical D-handle that the fingers wrap, turned so the
// spout points across the body. Kettle-local cm from the right wrist.
// `grip` is the hand's turn around that handle and `yaw` the kettle's: with the spout further across
// than the hand, the wrist pours from further out and the elbow stays by his ribs, not behind his back.
const rotY = ([x, y, z], a) => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];
const GRIP = 0.3, YAW = 1.3;
const HANDLE = rotY([-2.93, 0, -6.53], GRIP - YAW);   // the bar stays where the hand already holds it
export const KETTLE = { grip: GRIP, yaw: YAW, handle: HANDLE, tip: [HANDLE[0], -6, HANDLE[2] - 16.47] };
const turned = (p) => rotY(p, KETTLE.yaw);

// ---------- timelines (14 s loops like the other kitchen scenes) ----------
export function brewBeat(time) {
  const t = time % 14;
  return { t, grind: pulse(t, 0.5, 5.1, 0.55), carry: pulse(t, 4.9, 6.7, 0.45), tip: pulse(t, 5.5, 6.4, 0.3), pour: pulse(t, 7, 13.3, 0.6) };
}
export function coffeeTargets(id, time) {
  if (id === 'brew') {
    const b = brewBeat(time), cup = 6;   // the dosing cup sits 6 cm to the left hand's right
    const under = at('spout', -2); under[0] -= cup;
    const over = at('dripperTop', 6.5); over[0] -= cup;
    const left = mix(mix([-17, 20, 93], under, b.grind), over, b.carry);
    const tip = at('dripperTop', 8), [kx, , kz] = turned(KETTLE.tip);     // the spout tip sits over the paper filter
    const pour = [tip[0] - kx + 2.2 * Math.cos(time * 3), tip[1] + kz + 2.2 * Math.sin(time * 3), tip[2]];
    return [left, mix([16, 21, 101], pour, b.pour)];
  }
  // kitchen_dogmeal.js moves his hands; until it has come they wait in front of him.
  if (id === 'bowls') return [[-17, 18, 93], [17, 18, 93]];
  return null;
}

// ---------- Life props (owner base frame; positions solved from pose each frame) ----------
export function coffeeProps(T, id, { base, left, right, box, cup, mesh, root }) {
  const v = new T.Vector3();
  const tube = (parent, color, r = 0.35) => { const m = cup(parent, color, 0, 0, 0, r, 1); m.visible = false; return m; };
  const span = (m, a, b) => {   // stretch a unit cylinder from a to b (base frame)
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], len = Math.hypot(dx, dy, dz);
    m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    m.scale.set(1, Math.max(len, 0.01), 1);
    m.quaternion.setFromUnitVectors(v.set(0, 1, 0), v.clone().set(dx, dy, dz).normalize());
  };
  const local = (obj, p) => { obj.updateWorldMatrix(true, false); base.updateWorldMatrix(true, false); const w = obj.localToWorld(new T.Vector3(...p)); return base.worldToLocal(w).toArray(); };
  const crumbs = (color, n) => Array.from({ length: n }, () => { const m = cup(base, color, 0, 0, 0, 0.45, 0.9); m.visible = false; return m; });
  if (id === 'brew') return createBrew(T,{base,left,right,box,cup,mesh,root}, {coffeeCorner,spotBase,KETTLE});
  if (id === 'bowls' || id === 'serve') {
    // The scene's own module comes after the first picture; its props are made when it is here.
    let real = null;
    const make = m => real ??= (id === 'serve' ? m.createServe : m.createDogMeal)(T, {base,left,right,root});
    if (meal) make(meal); else loadDogMeal().then(make);
    const run = () => real?.();
    run.prepare = (...a) => real?.prepare(...a);
    run.panGrip = () => real?.panGrip?.();
    run.spatulaGrip = () => real?.spatulaGrip?.();
    return run;
  }
  return null;
}
