// Coffee corner on the east counter (廚房-9), from the owner's kitchen photo (2026-12-21):
// electric grinder at the fridge end, bean jars, a pour-over dripper on a glass carafe on a blue mat,
// a scale, and the two oval dog bowls in front. Owner: 「手沖咖啡，左邊的電動磨豆機，2個小狗碗，都是日常在做的」.
// Daily Life scenes here: 'brew' (grind, then pour over) and 'bowls' (mix the dogs' fresh food).
//
// Cabinet-local coordinates in cm: x along the cabinet front (+ = east, the owner's left when facing it),
// z into the counter (+ = toward the back wall), y above the worktop.
import { mergeKitchen,parkKitchen } from './kitchen_static.js';
import { shaftGrip } from './life_tool_grip.js';
export const CORNER_ID = '廚房-9';
export const STAND = 15;                 // the owner stands this far in front of the worktop edge
export const TIMER = [-2.5, -6];
export const SPOT = {
  grinder: [13, 0, 2], spout: [13, 13, -1],
  dripper: [-12, 0, -3], dripperTop: [-12, 25, -3],
  bowlA: [14, 0, -17], bowlB: [4, 0, -17],
  scale: [-12, 0, -3], jars: [1, 0, 20],
};
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const smooth = (x) => { const k = clamp01(x); return k * k * (3 - 2 * k); };
const pulse = (t, a, b, r = 0.8) => smooth((t - a) / r) * smooth((b - t) / r);
const mix = (a, b, u) => a.map((v, i) => v + (b[i] - v) * u);

// ---------- static dressing (part of the cabinet group, front = -z) ----------
export function coffeeCorner(T, d = 60) {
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
  const doseStart=g.children.length;
  cyl(2.4,2,5,'#555b60',gx,4.5,gz-3);
  const dose=new T.Group();
  for(const m of g.children.slice(doseStart))dose.add(m);
  mergeKitchen(T,dose);parkKitchen(dose,['brew']);
  // Red-lidded transparent jars, including a small low kibble jar.
  const jars=[[-5,21,10],[2,21,10],[9,21,10],[-5,21,10,11.15],[2,21,10,11.15],[0,10,6]];
  jars.forEach(([x,z,h,base=0],i)=>{
    const r=i===5?2.5:3.3;
    cyl(r,r,h,'#a2cbcd',x,base+h/2,z,18,true,.22);
    cyl(r,r,.3,'#a2cbcd',x,base+.15,z,18,false,.22);
    if(i!==5)cyl(r*.83,r*.88,h*.73,i%2?'#674129':'#523520',x,base+h*.365+.3,z,16);
    else for(let layer=0;layer<3;layer++)for(let j=0;j<7;j++){
      const a=(j-1)*Math.PI/3+layer*.5, radial=j===0?0:1.4;
      const pellet=add(new T.IcosahedronGeometry(.68,0),'#493020',
        x+radial*Math.cos(a),base+.85+layer*1.35,z+radial*Math.sin(a));
      pellet.scale.y=.85;
    }
    cyl(r+.2,r+.2,1.3,'#c91f22',x,base+h+.5,z,20);
    if(i!==5) for(let j=0;j<8;j++){
      const a=j*2.39996, yy=base+1.1+(j%4)*h*.16;
      const bean=add(new T.IcosahedronGeometry(1,0),i%2?'#805738':'#68452c',
        x+Math.cos(a)*r*.82,yy,z+Math.sin(a)*r*.82);
      bean.scale.set(.7,.9,.55);bean.rotation.z=a;
    }

  });
  const [dx,,dz]=SPOT.dripper;
  box(12,1.7,15,'#f3f2eb',dx,.85,dz-1);
  box(11,.5,10,'#48b9b0',dx,1.95,dz+1);
  box(6,.12,2,'#555d5b',dx,1.8,dz-7);
  // Beaker and its clear loop handle, with unnumbered graduation strokes.
  cyl(4.2,4,11,glass,dx,7.7,dz,24,true,.29);
  cyl(4,4,.5,glass,dx,2.5,dz,24,false,.45);
  ring(4.2,.28,glass,dx,13.2,dz,.6);
  const handle=add(new T.TorusGeometry(3,.52,6,20),glass,dx+5,8,dz,.55);
  handle.scale.set(.8,1.25,1);
  for(let i=0;i<5;i++) box(i%2?1.2:2,.16,.12,'#dde8e6',dx-1.3,4.5+i*1.7,dz-4.1);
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
  // White timer sits beside the scale.
  const [timerX,timerZ]=TIMER;
  box(5.5,1.8,4.5,'#f4f2eb',timerX,.9,timerZ);
  box(3.6,.12,1.7,'#727d78',timerX,1.86,timerZ+.5);
  for(const dx of [-1.5,0,1.5]) cyl(.48,.48,.22,'#62a9bf',timerX+dx,1.9,timerZ-1.5,10);
  for(const key of ['bowlA','bowlB']){
    const [x,,z]=SPOT[key];
    const wall=cyl(1,.82,3.8,cream,x,2,z,28,true); wall.scale.set(4.4,1,10);
    const floor=cyl(1,1,.45,cream,x,.5,z,28); floor.scale.set(3.7,1,8.5);
    const rim=add(new T.TorusGeometry(1,.065,6,28),cream,x,3.9,z);
    rim.rotation.x=Math.PI/2; rim.scale.set(4.4,10,1);
    for(const s of [-1,1]){
      const loop=add(new T.TorusGeometry(1.55,.4,6,16),cream,x,3.25,z+s*10.2);
      loop.rotation.x=Math.PI/2; loop.scale.y=.72;
    }
    // Deterministic low-poly food pieces remain visible from above.
    for(let j=0;j<36;j++){
      const a=j*2.39996, r=Math.sqrt((j+.5)/36);
      const px=x+3.1*r*Math.cos(a), pz=z+8*r*Math.sin(a);
      if(j%5===0){
        const stem=add(new T.BoxGeometry(.65,.7,.8),'#8ba34d',px,1.3,pz);
        for(let k=0;k<3;k++){
          const m=add(new T.IcosahedronGeometry(.67,0),'#638b32',px+Math.cos(k*2.1)*.48,1.8,pz+Math.sin(k*2.1)*.48);
          m.rotation.y=a;
        }
      } else if(j%4===0){
        const m=add(new T.BoxGeometry(1.35,.9,1.6),'#e2c19a',px,1.4,pz);m.rotation.y=a;
      } else {
        const m=add(new T.IcosahedronGeometry(.66,0),'#523624',px,1.35,pz);
        m.scale.y=.75;m.rotation.y=a;
      }
    }
  }
  mergeKitchen(T,g);g.add(dose);return g;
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

// Wooden mixing spoon: the right hand wraps its shaft here (cm from the wrist).
// Pitch the shaft with the hand. Keep the tip at bowl depth by raising the wrist.
const SPOON_TURN = .75, SPOON_PITCH = -.24;
export const SPOON = rotY([-2.93, 6.53*Math.sin(SPOON_PITCH), -6.53*Math.cos(SPOON_PITCH)], SPOON_TURN);

// The powder jar in the left hand (cm from the wrist), and how far it is tipped.
const JAR = [4.5, 0, -7];
const jarTilt = (b) => -1.9 * Math.max(b.dustA, b.dustB);
// The hand points along its forearm: [across, up] in radians while resting and over each bowl.
const JAR_AIM = { rest: [0.6, -0.3], dustA: [0.87, -0.39], dustB: [1.25, -0.23] };
const jarAim = (b) => ['dustA', 'dustB'].reduce((v, k) => mix(v, JAR_AIM[k], b[k] ?? 0), JAR_AIM.rest);
// A point of the jar hand (cm from the wrist) once it is turned and tipped: [right, up, back].
const inJarHand = ([x, y, z], b) => {
  const a = jarTilt(b), [yaw, up] = jarAim(b), u = x * Math.cos(a) - y * Math.sin(a), v = x * Math.sin(a) + y * Math.cos(a);
  const h = v * Math.cos(up) - z * Math.sin(up), d = v * Math.sin(up) + z * Math.cos(up);
  return [u * Math.cos(yaw) - d * Math.sin(yaw), h, d * Math.cos(yaw) + u * Math.sin(yaw)];
};

// ---------- timelines (14 s loops like the other kitchen scenes) ----------
export function brewBeat(time) {
  const t = time % 14;
  return { t, grind: pulse(t, 0.5, 5.1, 0.55), carry: pulse(t, 4.9, 6.7, 0.45), tip: pulse(t, 5.5, 6.4, 0.3), pour: pulse(t, 7, 13.3, 0.6) };
}
export function bowlBeat(time) {
  const t = time % 14;
  return { t, dustA: pulse(t, 0.6, 3, 0.45), dustB: pulse(t, 2.9, 5.2, 0.45), stirA: pulse(t, 5.5, 9.7, 0.5), stirB: pulse(t, 9.7, 13.7, 0.5), wait: pulse(t, 5.5, 13.7, 0.5) };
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
  if (id === 'bowls') {
    const b = bowlBeat(time);
    // The fridge stands 3 cm beyond bowl A: work a little on the near side of it.
    const aside = (key) => key === 'bowlA' ? 1 : 0;
    // The wrist goes where the tipped jar's mouth comes over the middle of the bowl.
    const over = (key, side) => { const m = inJarHand([JAR[0], JAR[1] + 4.6, JAR[2]], { dustA: 0, dustB: 0, [side]: 1 }), p = at(key, 14); return [p[0] - m[0] + aside(key) / 2, p[1] + m[2], p[2] - m[1]]; };
    const left = mix(mix(mix([-17, 18, 93], over('bowlA', 'dustA'), b.dustA), over('bowlB', 'dustB'), b.dustB),
      [-14, 18, 110], b.wait);   // while he stirs, the jar waits in front of him, between the grinder and the fridge
    const [sx, , sz] = SPOON;   // the wrist sits behind and beside the spoon it holds
    const swirl = (key) => { const p = at(key, 14 - SPOON[1]); return [p[0] - sx + aside(key) + 2.5 * Math.cos(time * 5), p[1] + sz + 2.5 * Math.sin(time * 5), p[2]]; };
    return [left, mix(mix([24, 28, 104 - SPOON[1]], swirl('bowlA'), b.stirA), swirl('bowlB'), b.stirB)];
  }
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
  if (id === 'brew') {
    // Gooseneck kettle (handle in the right hand) and the grinder's dosing cup in the left.
    const kettle = new T.Group(); right.add(kettle); kettle.rotation.y = KETTLE.yaw;
    const [hx, , hz] = KETTLE.handle, bz = hz - 7.4;
    cup(kettle, 0xaab4b8, hx, -2.5, bz, 4.6, 10, 5.4);
    cup(kettle, 0xaab4b8, hx, 3, bz, 2.4, 1);
    const [tx, ty, tz] = KETTLE.tip;
    const neck = new T.CatmullRomCurve3([[hx, -6, bz - 4.8], [hx, -1, bz - 7], [tx, 0.6, tz + 3], [tx, -1.6, tz + 0.8], [tx, ty, tz]].map((p) => new T.Vector3(...p)));
    mesh(kettle, new T.TubeGeometry(neck, 18, 0.55, 6, false), 0xaab4b8, 0, 0, 0);
    const bar = cup(kettle, 0xaab4b8, hx, -0.8, hz, 1.25, 10.4); bar.name = 'life-kettle-handle';
    for (const y of [4, -5.6]) box(kettle, 0xaab4b8, hx, y, hz - 1.6, 1.6, 1.2, 3.8);
    const grip = root && shaftGrip(T), wrapHand = grip && new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), KETTLE.grip).multiply(grip.hand);
    if (grip) { grip.frame.weight = 1; grip.frame.close = 1; }
    const dose = new T.Group(); left.add(dose); dose.position.set(6, 0, 0);
    const doseCup = cup(dose, 0x55595e, 0, 0, 0, 2.7, 5.5, 2.5);
    doseCup.name = 'life-dose-cup';
    const grounds = cup(dose, 0x4a2a17, 0, -2.6, 0, 2.4, 0.4);
    const fall = crumbs(0x5a3420, 8);
    const water = tube(base, 0xd9eef5, 0.32); water.material.transparent = true; water.material.opacity = 0.75;
    const brewed = cup(base, 0x3b1a0b, 0, 0, 0, 3.8, 1);
    const drips = crumbs(0x3b1a0b, 3);
    kettle.name = 'life-kettle';
    const update = (time, weight, _m, pose) => {
      if (!pose?.anchor) return;
      const b = brewBeat(time);
      const spout = spotBase(pose, 'spout'), top = spotBase(pose, 'dripperTop'), carafe = spotBase(pose, 'dripper', 2.2);
      dose.rotation.z = 2.1 * b.tip;
      const fill = clamp01((b.t - 0.9) / 3.5) * (1 - clamp01((b.t - 5.6) / 0.7));
      grounds.scale.set(1, 1 + 7 * fill, 1); grounds.position.y = -2.6 + 1.4 * fill; grounds.visible = fill > 0.02;
      const mouth = local(dose, [0, 2.8, 0]);
      fall.forEach((m, i) => {
        const k = (time * 2.2 + i / fall.length) % 1;
        const grinding = b.t > 0.9 && b.t < 4.6, pouring = b.tip > 0.5;
        m.visible = grinding || pouring;
        const from = grinding ? spout : mouth, to = grinding ? mouth : top;
        m.position.set(from[0] + (to[0] - from[0]) * k + 0.6 * Math.sin(i * 7), from[1] + (to[1] - from[1]) * k, from[2] + (to[2] - from[2]) * k);
      });
      const tip = local(kettle, KETTLE.tip);
      water.visible = b.pour > 0.55;
      if (water.visible) span(water, tip, [top[0], top[1] - 2, top[2]]);
      const level = 8.5 * clamp01((b.t - 7.6) / 6);
      brewed.visible = level > 0.05;
      brewed.scale.y = Math.max(level, 0.01);
      brewed.position.set(carafe[0], carafe[1] + level / 2, carafe[2]);
      drips.forEach((m, i) => {
        const k = (time * 1.7 + i / 3) % 1;
        m.visible = b.pour > 0.55;
        m.position.set(carafe[0], top[1] - 7.5 - (11 - level) * k, carafe[2]);
      });
    };
    if (grip) update.spatulaGrip = () => { grip.frame.hands[1].copy(root.quaternion).multiply(wrapHand); return grip.frame; };
    return update;
  }
  if (id === 'bowls') {
    const jar = new T.Group(); left.add(jar); jar.position.set(...JAR);
    cup(jar, 0xd8a35a, 0, 0, 0, 2.1, 5);
    cup(jar, 0xf4f0e6, 0, 3, 0, 2.2, 1);
    jar.name = 'life-powder-jar';
    const spoon = new T.Group(); right.add(spoon); spoon.position.set(...SPOON); spoon.rotation.set(SPOON_PITCH,SPOON_TURN,0,"YXZ");
    cup(spoon, 0xb47b48, 0, -5, 0, 1.0, 9).name = 'life-spoon-shaft';
    const bowlOfSpoon = mesh(spoon, new T.SphereGeometry(2, 10, 6), 0xb47b48, 0, -10.5, 0);
    bowlOfSpoon.scale.set(1, 1.1, 0.45);
    const grip = root && shaftGrip(T);
    if (grip) { grip.frame.weight = 1; grip.frame.close = 1; }
    spoon.name = 'life-spoon';
    const dust = crumbs(0xd9b98a, 10);
    // The left hand wraps the jar and turns with it, so the jar never spins inside the fingers.
    const holdJar = root && { hands: [new T.Quaternion()], weight: 1, close: 0.66, grasp() {}, restore() {} };
    const wrapJar = holdJar && shaftGrip(T, false, 0).hand, roll = new T.Quaternion(), turn = new T.Euler(0, 0, 0, 'YXZ');
    const update = (time, weight, _m, pose) => {
      if (!pose?.anchor) return;
      const b = bowlBeat(time);
      const [yaw, up] = jarAim(b);
      jar.rotation.set(up, -yaw, jarTilt(b), 'YXZ');
      jar.position.set(...inJarHand(JAR, b));
      const mouth = local(jar, [0, 4.6, 0]);
      dust.forEach((m, i) => {
        const k = (time * 1.9 + i / dust.length) % 1, on = Math.max(b.dustA, b.dustB) > 0.5;
        m.visible = on;
        m.position.set(mouth[0] + Math.sin(i * 5) * 1.2, mouth[1] - 12 * k, mouth[2] + Math.cos(i * 3) * 1.2);
      });

    };
    if (holdJar) update.panGrip = (time) => {
      const b = bowlBeat(time);
      const [yaw, up] = jarAim(b);
      roll.setFromEuler(turn.set(up, -yaw, jarTilt(b)));
      holdJar.hands[0].copy(root.quaternion).multiply(roll).multiply(wrapJar);
      return holdJar;
    };
    if (grip) update.spatulaGrip = () => {
      grip.frame.hands[1].copy(root.quaternion).multiply(spoon.quaternion).multiply(grip.hand);
      return grip.frame;
    };
    return update;
  }
  return null;
}
