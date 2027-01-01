// Home3D · Wash and bedding props follow the hands.
import { stopAt, thingBeat } from './life_house.js';

const clamp = (x) => Math.max(0, Math.min(1, x));
const smooth = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); };
const ramp = (t, a, b) => smooth((t - a) / (b - a));

/** A padded piece of cloth: two faces joined round the edge, thin there and full inside.
 *  `at(u, v, p)` gives the middle surface and half thickness as [x, y, z, half]. */
export function sheet(out, nx, ny, at, flat = false, tone = null) {
  const front = [], back = [], p = [0, 0, 0, 0];
  let shade = 1;
  const push = (side) => {
    if (tone !== null) out.color.push(shade, shade, shade);
    out.position.push(p[0], p[1] + (flat ? side * p[3] : 0), p[2] + (flat ? 0 : side * p[3]));
    return out.position.length / 3 - 1;
  };
  for (let j = 0; j <= ny; j++) {
    for (let i = 0; i <= nx; i++) {
      const edge = i === 0 || j === 0 || i === nx || j === ny;
      at(i / nx, j / ny, p);
      // Rounded: full thickness a little way in from the hem. A garment keeps its thin edge.
      if (tone === null) p[3] *= Math.sqrt(Math.min(1, Math.min(i, nx - i, j, ny - j) / 1.6));
      // The lowest row is the hem: a shade darker.
      if (tone !== null) shade = tone * (j === ny ? 0.72 : 1);
      front.push(push(edge && tone === null ? 0 : 1));
      back.push(edge && tone === null ? front.at(-1) : push(-1));
    }
  }
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i, b = a + 1, d = a + nx + 1, c = d + 1;
      out.index.push(front[a], front[d], front[b], front[b], front[d], front[c]);
      out.index.push(back[a], back[b], back[d], back[b], back[c], back[d]);
    }
  }
  if(tone!==null){
    // Join the two faces at the hem and seams. Leaving these edges open
    // exposes the opposite face when the garment wraps around the arm.
    const join=(a,b)=>out.index.push(front[a],front[b],back[b],front[a],back[b],back[a]);
    for(let i=0;i<nx;i++){join(i,i+1);join(ny*(nx+1)+i+1,ny*(nx+1)+i);}
    for(let j=0;j<ny;j++){join((j+1)*(nx+1),j*(nx+1));join(j*(nx+1)+nx,(j+1)*(nx+1)+nx);}
  }
  return { front, back };
}
function geometryOf(T, out) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(out.position, 3));
  if (out.color?.length) g.setAttribute('color', new T.Float32BufferAttribute(out.color, 3));
  g.setIndex(out.index);
  g.computeVertexNormals();
  return g;
}

// Bend the existing garment panels around two soft creases. The crease is a
// circular arc of constant length, so the cloth turns over without shrinking.
// Work directly on the cloned attributes; the hanging garments share the
// original geometry and remain unchanged.
export function clothFold(mesh, length) {
  const geometry=mesh.geometry=mesh.geometry.clone(),pos=geometry.attributes.position,norm=geometry.attributes.normal;
  const rest=pos.array.slice(),normal=norm.array.slice(),p=pos.array,n=norm.array;
  const hinge=-8.5-length/2,band=2.4;
  let lastHalf=0,lastNarrow=0,lastCarry=0,lastLayer=0;
  mesh.frustumCulled=false;
  return (half,narrow,carry=0,layer=0)=>{
    if(half===lastHalf&&narrow===lastNarrow&&carry===lastCarry&&layer===lastLayer)return;
    lastHalf=half;lastNarrow=narrow;lastCarry=carry;lastLayer=layer;
    const a=Math.PI*half,b=Math.PI*narrow;
    const ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b);
    const ra=a?2*band/a:0,rb=b?2*band/b:0;
    for(let j=0;j<p.length;j+=3){
      let x=rest[j],y=rest[j+1],z=rest[j+2],nx=normal[j],ny=normal[j+1],nz=normal[j+2];
      if(a&&y<hinge+band){
        const s=hinge+band-y,inside=s<2*band;
        const angle=inside?a*s/(2*band):a,c=inside?Math.cos(angle):ca,h=inside?Math.sin(angle):sa;
        const tail=Math.max(0,s-2*band);
        const yy=hinge+band-ra*h-tail*c+z*h;
        const zz=ra*(1-c)+tail*h+z*c;
        const yn=ny*c+nz*h; nz=-ny*h+nz*c;ny=yn;y=yy;z=zz;
      }
      if(b&&x>-band){
        const s=x+band,inside=s<2*band;
        const angle=inside?b*s/(2*band):b,c=inside?Math.cos(angle):cb,h=inside?Math.sin(angle):sb;
        const tail=Math.max(0,s-2*band);
        const xx=-band+rb*h+tail*c-z*h;
        const zz=rb*(1-c)+tail*h+z*c;
        const xn=nx*c-nz*h; nz=nx*h+nz*c;nx=xn;x=xx;z=zz;
      }
      if(carry){
        // Wrap the width around the forearm. Beyond the sides of the arm,
        // the remaining fabric hangs straight down under gravity.
        const r=7.5+6*layer,sign=x<0?-1:1,d=Math.abs(x),arc=Math.min(d,Math.PI*r/2);
        const theta=carry*arc/r,c=Math.cos(theta),h=Math.sin(theta),radius=arc/(theta||1);
        const xx=sign*(radius*h+(d-arc)*c+z*h);
        const zz=radius*(c-1)-(d-arc)*h+z*c;
        const xn=nx*c+sign*nz*h;
        nz=-sign*nx*h+nz*c;nx=xn;x=xx;z=zz;
      }
      p[j]=x;p[j+1]=y;p[j+2]=z;n[j]=nx;n[j+1]=ny;n[j+2]=nz;
    }
    pos.needsUpdate=true;norm.needsUpdate=true;
  };
}

// Below the hanger (hook top at 0, shoulders at -8.5): a towel over the bar, a shirt with its
// sleeves hanging and a collar, trousers by the waistband with daylight between the legs.
// Thin cloth, about 1 cm, in soft upright folds: nowhere more than 3 cm front to back.
// A panel: [nx, ny, at, tone].
const folds = (u, v, n, at = 0) => 0.9 * Math.sin(u * n + at) * (0.25 + 0.75 * v);
const GARMENTS = [
  { color: 0x86a39a, width: 28, length: 50, panels: [[16, 12, (u, v, p) => {
    p[0] = (u - 0.5) * 28; p[1] = -8 - 46 * v; p[2] = folds(u, v, 13); p[3] = 0.55;
  }, 1]] },
  { color: 0xa9705e, width: 34, length: 46, panels: [
    // One continuous outline through the shoulders, cuffs and body. Separate
    // overlapping sleeve tips cut through the body when it bends over an arm.
    [20, 28, (u, v, p) => {
      const shoulder = smooth(v / .10);
      const cuff = Math.max(0, Math.min(1, (v - .57) / .075));
      const width = 10.5 + 8.3 * shoulder * (1 - cuff) + 2 * cuff + .75 * v;
      const neck = 2.5 * (1-smooth(Math.abs(u - .5) / .2)) * Math.max(0, 1 - v * 7);
      p[0] = (u - .5) * 2 * width;
      p[1] = -8.5 - 42 * v - neck - 3 * Math.abs(u - .5) * Math.max(0, 1 - 3 * v);
      p[2] = folds(u, v, 10, 1); p[3] = .5;
    }, 1],
  ] },
  { color: 0x525d6e, width: 24, length: 56, panels: [
    // A continuous waistband and two legs, with the inseam cut into the
    // outline. Overlapping leg panels otherwise leave loose tips at the fold.
    [24, 24, (u, v, p) => {
      const inseam = 36 * (1-smooth(Math.abs(u-.5)/.14));
      p[0] = (u-.5) * (23+v);
      p[1] = -8.5 - (47.5-inseam)*v;
      p[2] = folds(u,v,8) + .25*Math.sin(v*9+u*4);
      p[3] = .55;
    }, 1],
  ] },
];
// The hanger: a hook, two shoulders and the bar, one bent wire.
const WIRE = [[-1.8, -0.6], [0, 0.9], [2.1, -0.6], [0, -2.4], [0, -4.2], [15, -8.5], [-15, -8.5], [0, -4.2]];
export const HANG = { half: 15, drop: 8.5 };

/** Is the piece of furniture still where it stood when this was put on it? The editor may move
 *  or hide it; what we left on it is hidden then, not left in the air. */
function pin(top, id) {
  let o = null, x, z, turn, tall;   // tall: the walls lowered squeeze what stands high
  return () => {
    if (!o?.parent) {   // first look, or the editor has rebuilt the piece
      const had = !!o;
      o = null;
      top().traverse((n) => { if (!o && n.userData.id === id) o = n; });
      if (!o) return !had && x === undefined;
      if (x === undefined) { ({ x, z } = o.position); turn = o.rotation.y; tall = o.scale.y; }
    }
    return o.visible && o.position.x === x && o.position.z === z && o.rotation.y === turn && o.scale.y === tall;
  };
}

/** The washing that is on the pole when the day begins, there before he sets out for it.
 *  `station` is the take-in one. Returns a check to call each frame. */
export function washOnPole(T, scene, station) {
  const material = (color, more) => new T.MeshStandardMaterial({ color, roughness: 0.45, ...more });
  const part = (parent, geometry, color, x, y, z, more) => {
    const m = new T.Mesh(geometry, material(color, more));
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  const root = new T.Group();
  scene.add(root);
  const chores = houseChores(T, { root, v: (x, y, z) => new T.Vector3(x, y, z), part });
  scene.remove(root);
  return chores.hangOut(station, scene);
}

export function houseChores(T, k) {
  const { root, arms, v, part, local, planned } = k;
  const FORWARD = v(1, 0, 0);
  const R = v(), L = v(), mid = v(), goal = v(), to = v(), peg = v(), spot = v(), spot3 = v();
  const SOFT = { relax: 0.35, tuck: 0.12 };
  const scene = () => { let top = root; while (top.parent) top = top.parent; return top; };
  const palm = (side, out) => root.worldToLocal(arms.sides[side].palm.getWorldPosition(out));
  // Both hands reach (R to +x of him); R, L and mid then hold where the palms really are.
  function both(right, left, weight, curl, flat = null) {
    if (weight > 0) {
      k.reach('R', right, flat ?? k.wrapR, weight, SOFT);
      arms.grip('R', curl * weight);
      k.reach('L', left, flat ?? k.wrapL, weight, SOFT);
      arms.grip('L', curl * weight);
    }
    root.updateWorldMatrix(true, true);
    palm('R', R);
    palm('L', L);
    mid.addVectors(R, L).multiplyScalar(0.5);
  }
  // His eyes follow what his hands have.
  const seen = v();
  function look(point, weight) {
    const d = Math.hypot(point.x, point.z);
    k.turnBody(k.head, FORWARD, Math.max(-0.55, Math.min(0.4, Math.atan2(point.y - 158, Math.max(15, d)) * 0.8)) * weight);
  }
  function bend(height, weight) {
    const low = clamp((118 - height) / 70) * weight;
    if (low > 0) {
      k.arms.stoop?.(18 * low);
      k.turnBody(k.spine, FORWARD, -0.75 * low);
    }
  }

  // ---- the wash ----
  const cloth = new Map();
  const made = (key, make) => cloth.get(key) ?? cloth.set(key, make()).get(key);
  function garment(parent, n, sway) {
    const spec = GARMENTS[n], g = new T.Group(), swing = new T.Group();
    g.name = 'wash-' + n;
    g.add(swing);
    const wire = made('wire', () => {
      const path = new T.CurvePath();
      for (let i = 1; i < WIRE.length; i++)
        path.add(new T.LineCurve3(v(...WIRE[i - 1], 0), v(...WIRE[i], 0)));
      return new T.TubeGeometry(path, 90, 0.55, 6);
    });
    part(swing, wire, 0xb9bec6, 0, 0, 0, { metalness: 0.7 });
    const body = made(n, () => {
      const out = { position: [], index: [], color: [] };
      for (const [nx, ny, at, tone] of spec.panels) sheet(out, nx, ny, at, false, tone);
      return geometryOf(T, out);
    });
    const mesh = part(swing, body, spec.color, 0, 0, 0, { side: T.DoubleSide, roughness: 0.95, vertexColors: true });
    // A little sway on the pole, only while it is being drawn.
    if (sway) mesh.onBeforeRender = () => { swing.rotation.x = 0.06 * Math.sin(performance.now() * 0.0015 + n * 2.1); };
    g.userData.n = n;
    parent.add(g);
    return g;
  }
  function folded(parent, n) {
    const out = { position: [], index: [] };
    sheet(out, 10, 10, (u, v2, p) => {
      p[0] = (u - 0.5) * GARMENTS[n].width * 0.5; p[1] = 0; p[2] = (v2 - 0.5) * GARMENTS[n].length * 0.5; p[3] = 1.5;
    }, true);
    return part(parent, geometryOf(T, out), GARMENTS[n].color, 0, 0, 0, { side: T.DoubleSide, roughness: 0.9 });
  }
  let line = null;   // left in the flat: three on the pole, three folded on the board
  function washLine(top = scene()) {
    line ??= top.getObjectByName('house-wash')?.userData.line;
    if (line) return line;
    const group = new T.Group();
    group.name = 'house-wash';
    top.add(group);
    const hung = [], pile = [];
    for (let n = 0; n < 3; n++) {
      hung.push(garment(group, n, true));
      pile.push(folded(group, n));
      hung[n].visible = pile[n].visible = false;
    }
    return (line = group.userData.line = { group, hung, pile, rods: [], at: '', pin: null });
  }
  // The rod goes up with the first washing, and again if the pole has moved since.
  function onLine(pose, stop, top) {
    const left = washLine(top), s = pegSpot(pose, 1, 0), at = `${spot.x},${spot.y},${s.spot.h}`;
    if (left.at !== at) {
      for (const rod of left.rods) { left.group.remove(rod); rod.geometry.dispose(); rod.material.dispose(); }
      left.rods = rail(pose, left.group, stop);
      left.at = at;
      left.pin = pin(() => top ?? scene(), '陽台-12');
    }
    left.group.visible = true;
    return left;
  }
  function hangOut(station, top) {
    if (top.getObjectByName('house-wash')) return null;
    const stop = station.stops[0], left = onLine(station, stop, top);
    for (let n = 0; n < 3; n++) {
      left.hung[n].visible = true;
      onPole(station, n, left.hung[n], stop);
    }
    left.pin();
    return () => { left.group.visible = left.pin(); };
  }
  function buildWash(group, pose) {
    const held = [0, 1, 2].map((n) => garment(group, n, false));
    const folds = pose.id === 'takein'
      ? held.map((g, n) => clothFold(g.children[0].children[1], GARMENTS[n].length)) : null;
    // What he carries fades with the pose when he is called away, never gone in one frame.
    const skins = [];
    for (const g of held) g.traverse((o) => { if (o.material) { o.material.forceSinglePass = true; skins.push(o.material); } });
    return { group, held, folds, skins };
  }
  function fade(skins, weight) {
    const opacity = Math.min(1, weight), through = opacity < 1;
    for (let i = 0; i < skins.length; i++) {
      const m = skins[i];
      m.opacity = opacity;
      if (m.transparent !== through) { m.transparent = through; m.needsUpdate = true; }
    }
  }
  const pegOf = (pose, n) => pose.stops.find((x) => x.spot && x.n === n && x.kind !== 'fold');
  // Our wash has a second, thinner rod beside the pole, `RAIL` cm toward where he stands:
  // hung there it clears what is already on the pole.
  const RAIL = 15;
  function pegSpot(pose, n, out) {
    const s = pegOf(pose, n), dx = s.end.x - s.spot.x, dy = s.end.y - s.spot.y, l = Math.hypot(dx, dy) || 1;
    spot.x = s.spot.x + out * dx / l;
    spot.y = s.spot.y + out * dy / l;
    return s;
  }
  // Where piece n hangs (flat coordinates).
  function onPole(pose, n, mesh, stop) {
    const s = pegSpot(pose, n, RAIL);
    mesh.position.set(spot.x - (pose.origin?.x ?? 0), s.spot.h + 2, spot.y - (pose.origin?.y ?? 0));
    mesh.rotation.set(0, turnOf(stop), 0);
  }
  // The same place in his frame.
  function pegPoint(pose, n, into) {
    const s = pegSpot(pose, n, RAIL);
    return planned(pose, spot, s.spot.h + 2, into);
  }
  // The rod and its two arms to the pole.
  function rail(pose, group, stop) {
    const rods = [];
    const rod = (from, to) => {
      const length = from.distanceTo(to), m = part(group, new T.CylinderGeometry(0.8, 0.8, length, 8), 0xb9bec6,
        0, 0, 0, { metalness: 0.7 });
      m.position.addVectors(from, to).multiplyScalar(0.5);
      m.quaternion.setFromUnitVectors(v(0, 1, 0), to.clone().sub(from).normalize());
      rods.push(m);
    };
    const ends = [0, 2].map((n) => {
      const at = (out) => {
        const s = pegSpot(pose, n, out), k4 = (n - 1) * 14;
        return v(spot.x + stop.along.x * k4 - (pose.origin?.x ?? 0), s.spot.h + 2.5,
          spot.y + stop.along.y * k4 - (pose.origin?.y ?? 0));
      };
      return [at(RAIL), at(0)];
    });
    rod(ends[0][0], ends[1][0]);
    for (const [near, far] of ends) rod(near, far);
    return rods;
  }
  const turnOf = (stop) => Math.atan2(-stop.along.y, stop.along.x);
  // Waiting their turn over his left shoulder, so both hands are free for the one he holds.
  function shoulder(mesh, order) {
    local(mesh.position, -15 - order * 1.5, 7 - order * 1.5, 143 + order * 2.2);
    mesh.rotation.set(0, Math.PI / 2 - 0.2, 0);
    mesh.scale.set(0.55, 0.5, 1);
    mesh.children[0].children[0].visible = false;
  }
  // All of them, one on another in both arms.
  function bundle(mesh, order) {
    mesh.position.set(mid.x + (order - 1), mid.y + 2.6 * order + 1, mid.z - 9);
    mesh.rotation.set(-1.45, 0, (order - 1) * 0.12);
    mesh.scale.set(0.8, 0.42, 1);
  }
  const carry = (s, out) => local(out, s * 12, 25, 101);
  // A hanger held by its two shoulders in the hands, `grab` of the way from where it was.
  function inHands(held, grab, turn) {
    held.position.lerp(to.set(mid.x, mid.y + HANG.drop, mid.z), grab);
    held.rotation.set(held.rotation.x * (1 - grab), held.rotation.y + Math.atan2(Math.sin(turn - held.rotation.y),
      Math.cos(turn - held.rotation.y)) * grab, held.rotation.z * (1 - grab));
    held.scale.lerp(one, grab);
  }
  const one = v(1, 1, 1);
  // Fingers run along the hanger shoulders, with the palm faces down.
  const hookBasis=new T.Matrix4(), hookX=v(), hookY=v(), hookZ=v(0,1,0);
  const hookTurn=new T.Quaternion(), hookR=new T.Quaternion(), hookL=new T.Quaternion();
  function hookHands(yaw,amount) {
    hookTurn.setFromAxisAngle(hookZ,yaw+(Math.cos(yaw)<0?Math.PI:0));
    for(let i=0;i<2;i++){
      const s=i?-1:1;
      hookY.set(-s,0,0);hookX.crossVectors(hookY,hookZ);
      hookBasis.makeBasis(hookX,hookY,hookZ);
      const q=i?hookL:hookR;
      q.setFromRotationMatrix(hookBasis).premultiply(hookTurn);
      q.slerp(i?k.wrapL:k.wrapR,1-amount);
    }
  }
  // One piece: up from his chest to the rod, on, and the next off his shoulder.
  function hang(prop, pose, stop, n, t, weight) {
    pegPoint(pose, n, peg);
    const yaw = turnOf(stop) - root.rotation.y, sx = Math.cos(yaw) >= 0 ? HANG.half : -HANG.half;
    const raised = ramp(t, 1, 2.3) * (1 - ramp(t, 3.4, 4.2));
    const first = n === 0, more = n < 2;
    // 0 at the chest .. 1 reaching for the next one.
    const fetch = more ? ramp(t, 3.9, 4.6) * (1 - ramp(t, 4.7, 5.4)) : 0;
    const chest = (s, out) => local(out, s * HANG.half, 31, 118);
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1, out = i ? spot3 : goal;
      chest(s, out);
      // Keep the hanger in front of his face while lifting it. The hands
      // approach the peg again before the hook is released.
      const clear = 1 - ramp(t, 2.45, 3);
      to.set(peg.x + s * sx * Math.cos(yaw), peg.y - HANG.drop - 42 * clear, peg.z - s * sx * Math.sin(yaw) - 12 * clear);
      // Out first and then up: the cloth stays clear of his face.
      out.lerp(to, raised).z -= 9 * Math.sin(Math.PI * raised);
      out.lerp(local(to, -13 + s * 8, 17, 132), fetch);
    }
    // Straight out of his arms the first time; nothing left to hold after the last.
    if (first) {
      const from = 1 - ramp(t, 0, 0.8);
      goal.lerp(carry(1, to), from);
      spot3.lerp(carry(-1, to), from);
    }
    const hold = weight * (more ? 1 : 1 - ramp(t, 4.4, 5.6));
    const open = ramp(t, 2.9, 3.2) * (1 - ramp(t, more ? 4.5 : 9, more ? 4.9 : 10));
    both(goal, spot3, hold, 0.55 - 0.45 * open);
    const turn = Math.atan2(-(R.z - L.z), R.x - L.x) + (sx < 0 ? Math.PI : 0);
    for (let p = 0; p < 3; p++) if (p !== n && prop.held[p].visible) shoulder(prop.held[p], p);
    const held = prop.held[n];
    if (held.visible) {
      if (first) bundle(held, n);
      inHands(held, first ? ramp(t, 0.2, 0.8) : 1, turn);
      if (t > 2.4) {
        const on = ramp(t, 2.4, 3);
        held.position.lerp(peg, on);
        held.rotation.y += Math.atan2(Math.sin(yaw - held.rotation.y), Math.cos(yaw - held.rotation.y)) * on;
      }
    }
    if (more && t > 4.4) inHands(prop.held[n + 1], ramp(t, 4.4, 4.9), turn);
    // At the peg while it goes on, then down to the one in his hands.
    look(seen.copy(mid).lerp(peg, ramp(t, 2.3, 2.6) * (1 - ramp(t, 3.3, 3.8))), hold);
  }
  // The carrying frame follows the actual forearm. Its vertical axis is
  // projected perpendicular to the arm so the cloth rests on top of it.
  const elbow=v(), wrist=v(), foldFrom=v(), foldDest=v(), carryHand=v();
  const armX=v(),armY=v(),armZ=v(),basis=new T.Matrix4();
  const fromQ=new T.Quaternion(),toQ=new T.Quaternion(),boardQ=new T.Quaternion(),boardEuler=new T.Euler();
  const flatQ=new T.Quaternion();
  const faceOffset=v(), rightQ=new T.Quaternion(), leftQ=new T.Quaternion();
  const palmAt=v(),foreAxis=v(),handAxis=v(),axisTurn=new T.Quaternion(),worldTurn=new T.Quaternion();
  function limitWrist(side) {
    const s=arms.sides[side],knuckle=s.fingers?.[1]?.[0] ?? s.middle;
    if(!knuckle)return;
    s.palm.getWorldPosition(palmAt);
    s.fore.getWorldPosition(foreAxis).subVectors(palmAt,foreAxis).normalize();
    knuckle.getWorldPosition(handAxis).sub(palmAt).normalize();
    const angle=handAxis.angleTo(foreAxis),limit=30*Math.PI/180;
    if(angle<=limit)return;
    axisTurn.setFromUnitVectors(handAxis,foreAxis);
    worldTurn.identity().slerp(axisTurn,(angle-limit)/angle);
    arms.turn(s.palm,worldTurn);
  }
  function onArm(mesh,order,fold) {
    root.worldToLocal(arms.sides.L.fore.getWorldPosition(elbow));
    palm('L',wrist);
    if(!fold){
      mesh.position.copy(elbow).lerp(wrist,0.6);
      mesh.position.y+=5+1.6*order;
      mesh.rotation.set(0,Math.atan2(-(wrist.z-elbow.z),wrist.x-elbow.x),0);
      mesh.scale.set(0.6,0.55,1);
    }else{
      armY.subVectors(elbow,wrist).normalize();
      armZ.set(0,1,0).addScaledVector(armY,-armY.y).normalize();
      armX.crossVectors(armY,armZ).normalize();
      basis.makeBasis(armX,armY,armZ);
      mesh.quaternion.setFromRotationMatrix(basis);
      mesh.position.copy(elbow).lerp(wrist,0.75).addScaledVector(armY,20)
        .addScaledVector(armZ,7.5+6*order);
      mesh.scale.set(1,1,1);
      fold(1,0,1,order);
    }
    mesh.children[0].children[0].visible=!fold;
  }
  // Down off the rod: the first with both hands, the rest with the right, the left arm carrying.
  function unpeg(prop, pose, stop, n, t, weight) {
    pegPoint(pose, n, peg);
    const yaw = turnOf(stop) - root.rotation.y, sx = Math.cos(yaw) >= 0 ? HANG.half : -HANG.half;
    const raised = ramp(t, 0, 1.2) * (1 - ramp(t, 1.5, 3.2));
    const lay = ramp(t, 2.45, 3.8), first = n === 0;
    local(spot3, -7, 34, 104);   // the carrying arm, its forearm level across him
    if (first) {
      to.set(peg.x - (sx+3*Math.sign(sx)) * Math.cos(yaw), peg.y - HANG.drop + 3.5, peg.z + (sx+3*Math.sign(sx)) * Math.sin(yaw) + 3);
      spot3.lerp(local(peg, -HANG.half, 32, 118), 1 - lay).lerp(to, raised);
      pegPoint(pose, n, peg);
      local(goal, HANG.half, 31, 118).lerp(to.set(peg.x + (sx+3*Math.sign(sx)) * Math.cos(yaw), peg.y - HANG.drop + 3.5, peg.z - (sx+3*Math.sign(sx)) * Math.sin(yaw) + 3), raised);
    } else local(goal, 14, 30, 112).lerp(to.copy(peg).setY(peg.y - 1).setZ(peg.z + 3), raised);
    // Clear his cheek to the right before lowering the garment. Both hands
    // travel together while it hangs from the hanger.
    const clearFace = ramp(t, 1.4, 2.05) * (1 - ramp(t, 2.1, 3.15));
    if (first) {
      goal.x += 26 * clearFace;
      spot3.x += 26 * clearFace;
    }
    // Onto the arm.
    goal.lerp(local(to, 0, 27, 121), lay);
    const up = ramp(t, 0, 1.08), right = weight * up * (1 - ramp(t, 2.45, 3.15)), left = first ? weight * up : weight;
    const open = ramp(t, 3, 3.4);
    hookHands(yaw,raised);
    if (right > 0) {
      k.reach('R', goal, hookR, right, SOFT);
      limitWrist('R');
      arms.grip('R', 0.55 * right * (1 - 0.8 * open));
    }
    if (left > 0) {
      k.reach('L', spot3, first?hookL:k.wrapL, left, SOFT);
      limitWrist('L');
      arms.grip('L', 0.45 * left);
    }
    root.updateWorldMatrix(true, true);
    palm('R', R);
    palm('L', L);
    mid.addVectors(R, L).multiplyScalar(0.5);
    for (let p = 0; p < n; p++) if (prop.held[p].visible) onArm(prop.held[p], p, prop.folds?.[p]);
    const held = prop.held[n];
    if (held.visible) {
      const off = ramp(t, 1.2, 1.5);
      const turn = first ? Math.atan2(-(R.z - L.z), R.x - L.x) + (sx < 0 ? Math.PI : 0) : yaw;
      const front=Math.cos(turn)>=0?4.5:-4.5;
      held.position.copy(peg).lerp(first
        ? to.set(mid.x - front*Math.sin(turn), mid.y + HANG.drop - 3.5, mid.z - front*Math.cos(turn))
        : to.set(R.x - front*Math.sin(turn), R.y + 1, R.z - front*Math.cos(turn)), off);
      held.rotation.set(0, yaw + Math.atan2(Math.sin(turn - yaw), Math.cos(turn - yaw)) * off, 0);
      held.scale.set(1, 1, 1);
      if (lay > 0) {
        const on = pileAt.copy(held.position), turned = held.rotation.y;
        fromQ.copy(held.quaternion);
        onArm(held,n,prop.folds?.[n]);
        if(prop.folds){
          toQ.copy(held.quaternion);
          held.quaternion.copy(fromQ).slerp(toQ,lay);
          prop.folds[n](lay,0,lay,n);
        }else{
          held.rotation.y=turned+Math.atan2(Math.sin(held.rotation.y-turned),Math.cos(held.rotation.y-turned))*lay;
          held.scale.set(1-0.4*lay,1-0.45*lay,1);
        }
        held.position.lerpVectors(on,held.position,lay);
      }
    }
    // At the peg as he reaches up, then down to the cloth.
    look(seen.copy(peg).lerp(mid, ramp(t, 1.4, 2.2)), weight * up * (1 - ramp(t, 3.4, 4)));
  }
  const pileAt = v();
  function wash(prop, pose, weight) {
    const { stop, t } = stopAt(pose), left = onLine(pose, stop), taking = pose.id === 'takein';
    const n = stop.n ?? 0, folding = stop.kind === 'fold', k3 = Math.min(2, Math.floor(t / 4)), u = t - 4 * k3;
    fade(prop.skins, weight);
    for (let p = 0; p < 3; p++) {
      const there = stop.kind === 'load' ? false : stop.kind === 'hang' ? p < n || p === n && t >= 3 :
        stop.kind === 'unpeg' ? p > n || p === n && t < 1.3 : false;
      left.hung[p].visible = there;
      if (there) onPole(pose, p, left.hung[p], stop);
      left.pile[p].visible = folding && t >= 4 * p + 3.8;
      if (left.pile[p].visible) {
        // The stack on the board, a little to the side of where he folds.
        const board = stop.board, angle = board.angle;
        left.pile[p].position.set(board.x + 19 * Math.cos(angle) - (pose.origin?.x ?? 0),
          board.h + 2 + p * 3, board.y - 19 * Math.sin(angle) - (pose.origin?.y ?? 0));
        left.pile[p].rotation.y = angle;
      }
      const held = prop.held[p];
      held.visible = stop.kind === 'load' ? t >= 2.2 : stop.kind === 'hang' ? p > n || p === n && t < 3 :
        stop.kind === 'unpeg' ? p < n || p === n && t >= 1.3 : t < 4 * p + 3.8;
      held.scale.set(1, 1, 1);
      if (!folding) prop.folds?.[p](0, 0);
      held.children[0].children[0].visible = !folding;   // the hanger comes off to fold
    }
    if (stop.kind === 'load') {
      // Down to the door, then up with the wash in both arms.
      planned(pose, stop.spot, stop.spot.h + 14, to);
      const up = ramp(t, 2.3, 3.8), out = ramp(t, 0.6, 1.8);
      const reach = out * (1 - up);
      bend(101 + (to.y + root.position.y - 101) * reach, weight);
      both(carry(1, goal).lerp(peg.copy(to).setX(to.x + 12), reach),
        carry(-1, spot3).lerp(peg.copy(to).setX(to.x - 12), reach), weight * ramp(t, 0.1, 1), 0.45);
      for (let p = 0; p < 3; p++) if (prop.held[p].visible) bundle(prop.held[p], p);
      look(mid, weight * ramp(t, 0.1, 1));
      return;
    }
    if (stop.kind === 'hang') return hang(prop, pose, stop, n, t, weight);
    if (stop.kind === 'unpeg') return unpeg(prop, pose, stop, n, t, weight);
    // First lay the entire armful on the free end of the board. The top
    // piece comes across to the middle; the others remain supported here.
    const board=stop.board;
    planned(pose,board,board.h+2,to);
    const boardYaw=board.angle-root.rotation.y;
    const wx=Math.cos(boardYaw),wz=-Math.sin(boardYaw);
    const zx=Math.sin(boardYaw),zz=Math.cos(boardYaw);
    boardQ.setFromEuler(boardEuler.set(-Math.PI/2,boardYaw,0,'YXZ'));
    flatQ.copy(boardQ);
    const land=ramp(t,0,0.55), transfer=ramp(u,k3===0?0.55:1.05,1.2);
    const half=ramp(u,1.2,2.2),narrow=ramp(u,2.3,3),place=ramp(u,2.85,3.2),release=ramp(u,3.2,3.98);
    bend(112,weight*land);
    for(let p=0;p<3;p++){
      const mesh=prop.held[p];
      if(!mesh.visible||p<k3)continue;
      const spec=GARMENTS[p],active=p===k3,across=active?transfer:0;
      // The waiting pile is at -14 cm; the finished stack is at +19 cm.
      // The folded origin is offset from the centre of the cloth panel.
      const waitX=to.x-11*wx-(20+8.5+spec.length*.25)*zx;
      const waitZ=to.z-11*wz-(20+8.5+spec.length*.25)*zz;
      const centreX=to.x-4*wx+(9-8.5-spec.length*.5)*zx;
      const centreZ=to.z-4*wz+(9-8.5-spec.length*.5)*zz;
      const half=active?ramp(u,1.2,2.2):0,narrow=active?ramp(u,2.3,3):0;
      foldDest.set(waitX+(centreX-waitX)*across,
        to.y+1+3*(2-p)*(1-ramp(across,.65,1))+4*Math.sin(Math.PI*across),
        waitZ+(centreZ-waitZ)*across);
      // Keep the panel's centre over its working area as the hems turn in.
      foldDest.x+=across*(spec.length*.25*half*zx+spec.width*.25*narrow*wx);
      foldDest.z+=across*(spec.length*.25*half*zz+spec.width*.25*narrow*wz);
      if(active&&place>0){
        foldDest.x+=(23*wx-9*zx)*place;
        foldDest.z+=(23*wz-9*zz)*place;
        foldDest.y=to.y+1+3*p*place+2*Math.sin(Math.PI*place);
      }
      if(t<0.55){
        onArm(mesh,p,prop.folds[p]);
        foldFrom.copy(mesh.position);fromQ.copy(mesh.quaternion);
        mesh.position.copy(foldFrom).lerp(foldDest,land);
        mesh.quaternion.copy(fromQ).slerp(boardQ,land);
      }else{
        mesh.position.copy(foldDest);mesh.quaternion.copy(boardQ);
      }
      mesh.scale.set(1,1,1);
      const foldHalf=active?1-across+half:1;
      prop.folds[p](Math.min(1,foldHalf),active?narrow:0,1-land,p);
      mesh.children[0].children[0].visible=false;
    }
    // The panel stays centred as it folds. Grip its near edge, which remains
    // half a folded panel away from that centre.
    // The hems go round their creases in an arc and his hands go with them,
    // or the cloth would turn over through his fingers.
    const spec=GARMENTS[k3],wide=spec.width*.5,fall=spec.length*.5;
    const over=Math.PI*half,side=Math.PI*narrow;
    const near=spec.length*.25*half+fall*Math.cos(over);
    const shiftX=23*wx-9*zx,shiftZ=23*wz-9*zz;
    const correction=over?(4.8/over)*(1-Math.cos(over))-2.4*Math.sin(over):0;
    const lift=to.y+fall*Math.sin(over)+correction+2*Math.sin(Math.PI*place);
    // Hands follow the active garment from the waiting pile to the board.
    const band=2.4, radius=side?2*band/side:0;
    const rx=side?-band+radius*Math.sin(side)+(wide-band)*Math.cos(side):wide;
    const rise=side?radius*(1-Math.cos(side))+(wide-band)*Math.sin(side):0;
    const waitOffset=1-transfer,lx=-wide;
    const handX=-11*waitOffset-4*transfer+shiftX*place;
    const handZ=-20*waitOffset+9*transfer+shiftZ*place;
    const handY=lift+3*(2-k3)*waitOffset+3*k3*place;
    goal.set(to.x+rx*wx+near*zx+handX,handY+rise,to.z+rx*wz+near*zz+handZ);
    spot3.set(to.x+lx*wx+near*zx+handX,handY,to.z+lx*wz+near*zz+handZ);
    if(t<0.65)spot3.lerp(local(carryHand,-7,24,104),1-ramp(t,0.05,.65));
    // Move from the finished piece to the next one while both remain
    // supported by the board. Keep the hands on a continuous path.
    if(k3>0&&u<1.05){
      const prev=GARMENTS[k3-1],w=prev.width*.5,z=-prev.length*.25;
      const travel=ramp(u,0,1.05),y=to.y+3*(k3-1),arcHeight=9.6/Math.PI;
      foldFrom.set(to.x-w*wx+z*zx-4+shiftX,y+2*arcHeight,to.z-w*wz+z*zz+9+shiftZ);
      goal.lerpVectors(foldFrom,goal,travel);
      foldFrom.y=y+arcHeight;
      spot3.lerpVectors(foldFrom,spot3,travel);
    }
    flatQ.copy(boardQ);
    const leftHand=weight*(1-(k3===2?release:0)),right=leftHand*land;
    // Put the palm faces on the upper face of the panel. The wrist is
    // behind the contact point along the hand, including as the hem turns.
    const flatten=ramp(t,0.05,.65);
    rightQ.copy(k.wrapR).slerp(flatQ,flatten);
    leftQ.copy(k.wrapL).slerp(flatQ,flatten);
    goal.sub(faceOffset.set(0,5,-2.2).applyQuaternion(rightQ).multiplyScalar(flatten));
    spot3.sub(faceOffset.set(0,5,-2.2).applyQuaternion(leftQ).multiplyScalar(flatten));
    if(right>0){k.reach('R',goal,rightQ,right,SOFT);limitWrist('R');arms.grip('R',.4*right*(1-flatten)+.04*right*flatten);}
    if(leftHand>0){k.reach('L',spot3,leftQ,leftHand,SOFT);limitWrist('L');arms.grip('L',.45*leftHand*(1-flatten)+.04*leftHand*flatten);}
    look(mid,leftHand);
  }
  // ---- the bedding ----
  const QUILT = { w: 92, d: 150, thick: 4.2 }, FLAT = 0.12;
  let quilt = null;
  function makeQuilt(pose, bed) {
    const at = `${bed.x},${bed.y},${bed.angle},${bed.h}`;
    if (quilt?.at === at) return quilt;
    if (quilt) {   // the mattress has been moved: a new one where it is now
      quilt.mesh.removeFromParent();
      quilt.mesh.geometry.dispose();
      quilt.mesh.material.dispose();
    }
    const out = { position: [], index: [] };
    const faces = sheet(out, 24, 36, (u, v2, p) => {
      p[0] = (u - 0.5) * QUILT.w; p[1] = 0; p[2] = (v2 - 0.5) * QUILT.d; p[3] = QUILT.thick / 2;
    }, true);
    const geometry = geometryOf(T, out), position = geometry.attributes.position;
    // Per vertex: where it lies, and how far it stands off the lower face.
    const rest = new Float32Array(3 * position.count), top = new Set(faces.front);
    for (let i = 0; i < position.count; i++) {
      rest[3 * i] = position.getX(i);
      rest[3 * i + 1] = top.has(i) ? 2 * Math.max(0, position.getY(i)) : 0;
      rest[3 * i + 2] = position.getZ(i);
    }
    geometry.attributes.normal.needsUpdate = true;
    const mesh = part(scene(), geometry, 0x8fb0d4, 0, 0, 0, { side: T.DoubleSide, roughness: 0.95 });
    mesh.name = 'house-quilt';
    mesh.frustumCulled = false;
    const k2 = bed.d / 2 - QUILT.d / 2 + 2;
    mesh.position.set(bed.x + bed.tail.x * k2 - (pose.origin?.x ?? 0), bed.h + 0.8,
      bed.y + bed.tail.y * k2 - (pose.origin?.y ?? 0));
    mesh.rotation.y = -bed.angle;
    return (quilt = { mesh, rest, base: lieOn(mesh, rest), index: geometry.index.array, hand: { R: v(), L: v() },
      at, pin: pin(scene, '和室-4'), live: false, dirty: false });
  }
  // What lies on the mattress (cushions are part of its mesh) lifts the quilt over it, once.
  function lieOn(mesh, rest) {
    const base = new Float32Array(rest.length / 3);
    let futon = null;
    scene().traverse((o) => { if (o.userData.id === '和室-4' || o.name === '和室-4') futon ??= o; });
    if (!futon) return base;
    futon.updateWorldMatrix(true, true);
    mesh.updateWorldMatrix(true, false);
    const ray = new T.Raycaster(), from = v(), down = v(0, -1, 0);
    for (let i = 0; i < base.length; i++) {
      for (const [dx, dz] of [[0, 0], [-4, 0], [4, 0], [0, -4], [0, 4]]) {
        mesh.localToWorld(from.set(rest[3 * i] + dx, 40, rest[3 * i + 2] + dz));
        ray.set(from, down);
        const hit = ray.intersectObject(futon, true)[0];
        if (hit) base[i] = Math.max(base[i], mesh.worldToLocal(hit.point).y);
      }
    }
    return base;
  }
  // Smooth normals by hand: nothing is made while it moves.
  function normals(geometry, index) {
    const p = geometry.attributes.position.array, n = geometry.attributes.normal.array;
    n.fill(0);
    for (let i = 0; i < index.length; i += 3) {
      const a = 3 * index[i], b = 3 * index[i + 1], c = 3 * index[i + 2];
      const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
      const wx = p[c] - p[a], wy = p[c + 1] - p[a + 1], wz = p[c + 2] - p[a + 2];
      const x = uy * wz - uz * wy, y = uz * wx - ux * wz, z = ux * wy - uy * wx;
      n[a] += x; n[a + 1] += y; n[a + 2] += z; n[b] += x; n[b + 1] += y; n[b + 2] += z;
      n[c] += x; n[c + 1] += y; n[c + 2] += z;
    }
    for (let i = 0; i < n.length; i += 3) {
      const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
      n[i] /= l; n[i + 1] /= l; n[i + 2] /= l;
    }
    geometry.attributes.normal.needsUpdate = true;
  }
  // Soft folds, never below the lower face.
  const folds = (x, z, rumple) => rumple * (2.6 * (1 + Math.sin(x * 0.12 + z * 0.055)) +
    2 * (1 + Math.sin(z * 0.13 - x * 0.07 + 1.7)) + 1.1 * (1 + Math.sin(x * 0.24 + z * 0.19)));
  // `hold` 0..1: the hem he has (`side` true: the long edge; false: the foot) goes through his palms.
  function shape(q, rumple, wave, hold, side) {
    const position = q.mesh.geometry.attributes.position, rest = q.rest, { R: a, L: b } = q.hand;
    const hemX = QUILT.w / 2, hemZ = QUILT.d / 2;
    for (let i = 0; i < position.count; i++) {
      let x = rest[3 * i];
      const off = rest[3 * i + 1], z = rest[3 * i + 2], floor = q.base[i] + off;
      let y = floor + folds(x, z, rumple), dz = 0;
      const tail = clamp(z / hemZ);
      y += wave * tail * tail * (1 + 0.25 * Math.sin(z * 0.11 - x * 0.04));
      if (hold > 0) {
        const near = side ? clamp((x - (hemX - 62)) / 62) : clamp((z - (hemZ - 105)) / 105);
        const e = near * near * (3 - 2 * near) * hold;
        if (e > 0) {
          const along = side ? z : x, from = side ? b.z : b.x, span = (side ? a.z : a.x) - from;
          const s = clamp((along - from) / (Math.abs(span) < 1 ? 1 : span));
          const handY = b.y + (a.y - b.y) * s;
          y += (handY + off - y) * e;
          if (side) x += (b.x + (a.x - b.x) * s - hemX) * e;
          else dz = (b.z + (a.z - b.z) * s - hemZ) * e;
        }
      }
      position.setXYZ(i, x, Math.max(floor, y), z + dz);
    }
    position.needsUpdate = true;
    normals(q.mesh.geometry, q.index);
  }
  function buildBed(group) { return { group }; }
  // Palms down, fingers forward; and the middle of the palm's face, seen from the wrist.
  const PALM_DOWN = new T.Quaternion().setFromRotationMatrix(
    new T.Matrix4().makeBasis(v(1, 0, 0), v(0, 0, -1), v(0, 1, 0)));
  const FACE = [0, 5, -2.2], turned = new T.Quaternion();
  const face = (side, out) => {
    const bone = arms.sides[side].palm;
    bone.getWorldPosition(out).add(spot3.set(...FACE).applyQuaternion(bone.getWorldQuaternion(turned)));
    return out;
  };
  // The top of the quilt where it lies, at (x, z) on it.
  function topAt(q, x, z, rumple) {
    const i = Math.round(clamp(x / QUILT.w + 0.5) * 24), j = Math.round(clamp(z / QUILT.d + 0.5) * 36);
    return q.base[j * 25 + i] + QUILT.thick + folds(x, z, rumple);
  }
  const stride = [[0, 0], [0, 0]];
  function bed(prop, pose, weight) {
    const { stop, t } = stopAt(pose), q = makeQuilt(pose, stop.bed), shaking = stop.kind === 'shake';
    q.mesh.visible = true;
    q.pin();
    q.live = q.dirty = true;
    const end = shaking ? 10 : 8;
    // Down to the quilt as he arrives, up again before he leaves it.
    const present = weight * ramp(t, 0.05, 0.9) * (1 - ramp(t, end - 0.9, end - 0.1));
    const hands = weight * ramp(t, 0.05, 0.9) * (1 - ramp(t, end - 1, end - 0.3));
    // Shaking: down for the hem, up with it, two shakes, and down to lay it. Smoothing: down all the while.
    const deep = shaking ? 1 - ramp(t, 1.4, 2.3) + ramp(t, 7.2, 8.3) : 1;
    // Everything that lifts it fades with the pose: stopped half way, it comes down flat.
    const up = shaking ? weight * (24 * (ramp(t, 2.3, 3) - ramp(t, 3.2, 3.9) + ramp(t, 4.3, 5) - ramp(t, 5.2, 5.9)) +
      12 * (ramp(t, 6, 6.5) - ramp(t, 6.7, 7.2))) : 0;
    const folded = shaking ? 1 - 0.4 * ramp(t, 3.2, 4.2) - 0.25 * ramp(t, 5.3, 6.4) : 0.35 - 0.23 * ramp(t, 1.4, 5.6);
    const rumple = FLAT + (folded - FLAT) * weight;
    // Let the arriving foot land before he lifts the other into his stance.
    // Lift, move, then lower it; reverse that sequence as he leaves.
    const step = ramp(t, .55, .95) * (1 - ramp(t, end - .78, end - .4));
    const lift = (a, b) => ramp(t, a, a + .12) * (1 - ramp(t, b - .12, b));
    stride[0][0] = 16 * step * weight;
    stride[0][1] = weight * 4 * (lift(.43, 1.07) + lift(end - .9, end - .28));
    arms.stoop?.((6 + (shaking ? 20 : 22) * deep) * present, stride,
      stride[0][0] * (shaking ? .5 : -.6));
    k.turnBody(k.spine, FORWARD, -(0.6 + 0.28 * deep - 0.04 * up / 24 + (shaking ? 0 : .04)) * present);
    k.turnBody(k.head, FORWARD, -(0.3 - 0.12 * deep) * present);
    // Hand targets given on the quilt, then in his own frame.
    q.mesh.updateWorldMatrix(true, false);
    // Two strokes outward over the cloth and back.
    const stroke = 13 * (0.5 - 0.5 * Math.cos((t - 1.2) / 2.2 * 2 * Math.PI)) * ramp(t, 1.1, 1.3) * (1 - ramp(t, 5.5, 5.7));
    for (let i = 0; i < 2; i++) {
      const out = i ? spot3 : goal, s = i ? -1 : 1;
      if (shaking) {
        out.set(s * 21, 0, QUILT.d / 2 + 3 * (1 - deep));
        q.mesh.localToWorld(out).setY((stop.spot.h + 8) * deep + 78 * (1 - deep) + up);
        root.worldToLocal(out);
      } else {
        // From the side he looks back across the bed: his right is toward the foot.
        const x = QUILT.w / 2 - 18 - stroke, z = s * 15 - (stop.bed.d / 2 - QUILT.d / 2 + 2);
        out.set(x, topAt(q, x, z, rumple), z);
        root.worldToLocal(q.mesh.localToWorld(out));
        out.y += -FACE[2] - 0.8;
        out.z += FACE[1];
      }
    }
    if (goal.x < spot3.x) { to.copy(goal); goal.copy(spot3); spot3.copy(to); }
    both(goal, spot3, hands, shaking ? 0.6 : 0.05, shaking ? null : PALM_DOWN);
    // The cloth goes where his palms are.
    root.updateWorldMatrix(true, true);
    q.mesh.worldToLocal(face('R', q.hand.R));
    q.mesh.worldToLocal(face('L', q.hand.L));
    const hold = shaking ? weight * ramp(t, 0.75, 1) * (1 - ramp(t, end - 1.3, end - 0.9)) : 0;
    shape(q, rumple, up * 0.55, hold, false);
    prop.group.userData.off = [null];
  }
  // Every frame, chore or not: left alone the quilt lies flat, and nothing outlives its furniture.
  function rest() {
    if (line?.pin) line.group.visible = line.pin();
    if (!quilt) return;
    quilt.mesh.visible = quilt.pin();
    if (quilt.dirty && !quilt.live) {
      shape(quilt, FLAT, 0, 0, false);
      quilt.dirty = false;
    }
    quilt.live = false;
  }
  return { buildWash, wash, buildBed, bed, rest, hangOut };
}

// The cloth and loose objects are only needed once a living-room job is requested.
export function houseWipingAndTidy(T, k) {
  const { root, arms, v, part, local, planned, palm } = k;
  const Q = () => new T.Quaternion(), UP = v(0,1,0), a = v(), b = v(), low = v(), hand = Q();
  const clamp = x => Math.max(0, Math.min(1, x));
  const smooth = x => { const t = clamp(x); return t*t*(3-2*t); };
  const ball = (parent, color, x, y, z, r, sx = 1, sy = 1, sz = 1) => {
    const m = part(parent, new T.SphereGeometry(r, 12, 8), color, x, y, z);
    m.scale.set(sx, sy, sz);
    return m;
  };
  const disc = (parent, color, x, y, z, r, h, r1 = r) => part(parent, new T.CylinderGeometry(r, r1, h, 24), color, x, y, z);
  const at = v();

  // ---- tidying: three loose things, each carried home ----
  const THINGS = ['cushion', 'magazine', 'cup'];
  function buildTidy(group) {
    const things = THINGS.map((name) => {
      const g = new T.Group();
      g.name = 'tidy-' + name;
      group.add(g);
      return g;
    });
    const [cushion, magazine, cup] = things;
    ball(cushion, 0x2f7d8c, 0, 0, 0, 10, 1.7, 0.6, 1.5);
    ball(cushion, 0xf0d9a8, 0, 5.6, 0, 1.4, 1, 0.5, 1);
    part(magazine, new T.BoxGeometry(20, 1.2, 27), 0xf4f1ea);
    part(magazine, new T.BoxGeometry(18, 0.2, 12), 0xc4503a, 0, 0.7, -5);
    disc(cup, 0x2f6f95, 0, 0, 0, 3.6, 9, 3.2);
    part(cup, new T.TorusGeometry(2.6, 0.6, 8, 16), 0x2f6f95, 4.2, 0, 0);
    return { group, things };
  }
  // Each hand: offset from the middle of the thing (s right, f forward, h up).
  const GRIPS = { cushion: [['L', -19, 0, 0], ['R', 19, 0, 0]], magazine: [['R', 12, -6, 0]], cup: [['R', 6, -1, 0]] };
  const HOLD = { cushion: [0, 30, 100], magazine: [2, 24, 98], cup: [8, 25, 100] };
  function tidy(prop, pose, weight) {
    let off = null;
    THINGS.forEach((name, k2) => {
      const beat = thingBeat(pose, k2), stop = pose.stops[2 * k2 + (beat.home ? 1 : 0)];
      const spot = beat.home ? stop.lives : stop.lies, thing = prop.things[k2];
      planned(pose, spot, spot.h, thing.position);
      const hands = weight * beat.hands;
      if (beat.held > 0) thing.position.lerp(local(a, ...HOLD[name]), beat.held);
      thing.position.y += 8 * Math.sin(Math.PI * beat.held);
      thing.rotation.y = beat.held > 0.5 ? 0 : -root.rotation.y + (beat.home ? 0 : 0.7);
      if (hands <= 0) return;
      // Bend to what is low; straighten as it comes up.
      const low2 = clamp((95 - spot.h) / 50) * (1 - beat.held) * hands;
      // Knees first, the back less: not a straight-legged fold.
      arms.stoop?.(16 * low2);
      k.turnBody(k.spine, v(1, 0, 0), -0.48 * low2);
      for (const [side, s, f, h] of GRIPS[name]) {
        at.copy(thing.position).add(b.set(s, h, -f));
        k.reach(side, at, side === 'R' ? k.wrapR : k.wrapL, hands, { relax: 0.35, tuck: 0.3 * hands });
        arms.grip(side, (name === 'cup' ? 0.66 : 0.3) * hands);
        const p = palm(side, low);
        if (p && beat.held > 0.99 && hands > 0.99) off = p.distanceTo(at);
      }
    });
    prop.group.userData.off = [off];
  }

  // A folded cloth. Its centre sits under the right palm; the narrow hem stays visible.
  function buildWipe(group) {
    const cloth = new T.Group();
    cloth.name = 'wipe-cloth'; group.add(cloth);
    part(cloth, new T.BoxGeometry(12, 0.9, 16), 0x73a9a2);
    part(cloth, new T.BoxGeometry(11.8, 0.35, 15.7), 0x90bdb4, 0, 0.55, 0);
    part(cloth, new T.BoxGeometry(11.5, 0.12, 0.45), 0x527f79, 0, 0.76, 7.1);
    return { group, cloth };
  }
  const flat = Q().setFromRotationMatrix(new T.Matrix4().makeBasis(v(1,0,0), v(0,0,-1), v(0,1,0)));
  const pitch = Q(), orient = Q(), wrist = v(), contact = v(), palmOffset = v(0,5,-2.2);
  const limits = { flexion: 74.5, extension: 69.5, side: 29.5 };
  const direction = v(), elbow = v(), aligned = Q(), yawQ = Q();
  // Turn the palm on the surface toward the forearm. The heel stays over the same point.
  function layPalm(side, point, weight, contactAmount = 1) {
    aligned.copy(flat);
    for (let n = 0; n < 3; n++) {
      wrist.copy(point).sub(a.copy(palmOffset).applyQuaternion(aligned));
      k.reach(side, wrist, aligned, weight, { relax: .65 });
      const limb = arms.sides[side];
      root.worldToLocal(limb.fore.getWorldPosition(elbow));
      root.worldToLocal(limb.palm.getWorldPosition(direction));
      direction.sub(elbow);
      const turn = Math.atan2(-direction.x, -direction.z);
      aligned.copy(flat).premultiply(yawQ.setFromAxisAngle(UP, turn * contactAmount));
      aligned.premultiply(pitch.setFromAxisAngle(v(1,0,0), -.85 * (1-contactAmount)));
    }
    wrist.copy(point).sub(a.copy(palmOffset).applyQuaternion(aligned));
    k.reach(side, wrist, aligned, weight, { relax: .65, wristLimits: limits });
    return aligned;
  }
  function wipe(prop, pose, weight) {
    const { stop, i, t } = stopAt(pose);
    if (!stop) return;
    const last = i === pose.stops.length - 1;
    const press = smooth((t - .35)/1.55) * (1-smooth((t-7.8)/1.3));
    const tuck = Math.max(i===0 ? 1-smooth(t/.8) : 0, last ? smooth((t-9.0)/1.9) : 0);
    const exit = pose.stow == null ? 0 : clamp(pose.stow/2.2);
    const retract = smooth(exit/.56), pocket = Math.max(tuck, smooth((exit-.48)/.52));
    const bend = press * (1-retract) * weight;
    // The feet stay planted as the knees bend. The hips rise before the cloth is pocketed.
    arms.stoop?.(17 * bend, null, 0, true);
    k.turnBody(k.spine, v(1,0,0), -1.12 * bend);
    k.turnBody(k.head, v(1,0,0), -0.12 * bend);
    // Three slow passes, offset across the strip. Cosine eases both ends of each stroke.
    const phase = Math.max(0, Math.min(1, (t-1.9)/5.9));
    const wave = -Math.cos((phase + .25*(1-smooth((t-1.9)/2.1))) * Math.PI * 4);
    const angle = stop.yaw, right = { x: Math.cos(angle), y: Math.sin(angle) };
    const forward = { x: Math.sin(angle), y: -Math.cos(angle) };
    const spot = { x: stop.spot.x + right.x*14*wave + forward.x*(phase-.5)*12,
      y: stop.spot.y + right.y*14*wave + forward.y*(phase-.5)*12 };
    k.turnBody(k.spine, UP, .065 * wave * press * (1-retract) * weight);
    k.turnBody(k.head, UP, .12 * wave * press * (1-retract) * weight);
    // Plan coordinates are stationary even if the root shifts as the knees bend.
    const surface = planned(pose, spot, stop.height + 2.05, contact);
    // The left hand rests on the clear edge while the right makes contact.
    const support = planned(pose, stop.support, stop.height + 1.5, low);
    const down = smooth((t-1.05)/.85) * (1-smooth((t-7.8)/.85));
    const lift = Math.max(1-down, retract);
    support.y += 10 * lift + 30 * retract;
    const clearCloth = 12 * smooth(exit/.4);
    support.x -= right.x * clearCloth;
    support.z -= right.y * clearCloth;
    support.z += 4 * smooth((t-6.4)/.6);
    const leftWeight = smooth((t-.15)/.9) * (1-smooth((t-8.05)/.9)) *
      (1-smooth(exit)) * weight;
    if (leftWeight > .001) layPalm('L', support, leftWeight, 1-lift*.9);
    arms.grip('L', 0);
    const amount = press * (1-retract);
    const carryQ = orient.copy(flat).premultiply(pitch.setFromAxisAngle(v(1,0,0), -.85));
    const centre = local(v(), 16, 18, 102).add(a.copy(palmOffset).applyQuaternion(carryQ));
    centre.lerp(surface, amount);
    const pocketQ = carryQ;
    centre.lerp(local(at, 15, 2, 91).add(a.copy(palmOffset).applyQuaternion(pocketQ)), pocket);
    layPalm('R', centre, weight * (1-smooth((pocket-.85)/.15)), amount);
    arms.grip('R', 0);
    const p = palm('R', low);
    if (p) {
      const q = arms.sides.R.palm.getWorldQuaternion(hand);
      const localQ = root.getWorldQuaternion(Q()).invert().multiply(q);
      prop.cloth.quaternion.copy(localQ).multiply(flat.clone().invert());
      prop.cloth.position.copy(p).add(a.set(0,9,-2.2).applyQuaternion(localQ));
      // When pocketed the cloth is entirely inside the body and no longer drawn.
      prop.cloth.scale.setScalar(Math.max(.001, (1-smooth((pocket-.65)/.35))*smooth(weight/.25)));
      prop.cloth.visible = pocket < .995 && weight > .001;
    }
  }

  return { tidy: [buildTidy, tidy], wipe: [buildWipe, wipe] };
}
