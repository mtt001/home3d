import { applyBodyFit } from './body_fit.js';
import {spineShares} from './avatar_spine.js';
import { softenNape } from './face_nape.js';
import { cutArmholes, stitchSleeve, swingBone, sleeveWeights, LIFT, SHARES, SWING_RINGS } from './shirt_armhole.js';
import { hairCards } from './face_strands.js';
import { facePerformance } from './face_performance.js';
import { makeApron } from './outfit_apron.js';
import { finishGreenShirt,neckWidth } from './shirt_r1.js';
import { throatPanel } from './shirt_neck.js';
import { pocketProfile } from './shirt_r1_data.js';
/** Recolor the GLB outfit and attach limb-following clothing and a stylized face. */
const HEAD_FIT = 0.78, HEAD_LIFT = 0.16;

// and how far the kneecap stands out, as a share of the thigh.
const KNEE_SPAN = .055, KNEE_CAP = .16;
export function attachAvatarOutfit({ THREE, normalized, bones, home = false, cmPerUnit = 0 }) {
  const tailored = home && !new URLSearchParams(globalThis.location?.search).has('legacyStance');
  const bone = (pattern) => Object.entries(bones).find(([name]) => pattern.test(name))?.[1];
  const material = (name) => {
    let found;
    normalized.traverse((node) => {
      if (!node.isMesh) return;
      for (const item of (Array.isArray(node.material) ? node.material : [node.material])) {
        if (item.name === name) found = item;
      }
    });
    return found;
  };

  material('Shirt')?.color.set(0xc2b59d);
  const skin = material('Skin');
  if (skin) { skin.color.set(0xd9aa8b); skin.roughness = 0.98; }
  material('Pants')?.color.set(0x63666b);

  const add = (parent, geometry, surface, name) => {
    if (!parent) return null;
    const mesh = new THREE.Mesh(geometry, surface);
    mesh.name = `outfit-${name}`;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const loft = (rings, sides, point) => {
    const positions = [], indices = [];
    for (let i = 0; i <= rings; i++) for (let j = 0; j < sides; j++) positions.push(...point(i / rings, 2 * Math.PI * j / sides));
    for (let i = 0; i < rings; i++) for (let j = 0; j < sides; j++) {
      const a = i * sides + j, b = i * sides + (j + 1) % sides;
      indices.push(a, b, a + sides, b, b + sides, a + sides);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices); geometry.computeVertexNormals();
    return geometry;
  };
  const squircle = (angle, power = 3) => {
    const c = Math.cos(angle), s = Math.sin(angle);
    return [Math.sign(c) * Math.abs(c) ** (2 / power), Math.sign(s) * Math.abs(s) ** (2 / power)];
  };
  const rounded = (t, front, back) => Math.sqrt(Math.max(0, Math.min(1, t / front, (1 - t) / back)));
  const sleeveMaterial = new THREE.MeshStandardMaterial({ color: 0xc2b59d, roughness: 0.74 });
  const sleeveShaded = sleeveMaterial.clone(); sleeveShaded.vertexColors = true;
  const trouserMaterial = new THREE.MeshStandardMaterial({ color: 0x63666b, roughness: 0.92 });
  const shoeMaterial = new THREE.MeshStandardMaterial({ color: home ? 0xede4ce : 0x303336, roughness: 0.76 });
  const shoeDetailMaterial = new THREE.MeshStandardMaterial({ roughness: 0.85, vertexColors: true });
  const soleMaterial = new THREE.MeshStandardMaterial({ color: 0xd4d2c9, roughness: 0.9 });
  const hairMaterial = new THREE.MeshStandardMaterial({ color: 0x342f2c, roughness: 0.64, vertexColors: true });
  const faceMaterial = new THREE.MeshStandardMaterial({ color: 0xd9aa8b, roughness: 0.9 });
  const earMaterial = new THREE.MeshStandardMaterial({ color: 0xb67c64, roughness: 0.9 });
  const eyeMaterial = new THREE.MeshStandardMaterial({ color: 0x39251e, roughness: 0.19 });
  const glintMaterial = new THREE.MeshBasicMaterial({ color: 0xfff8ee });
  const browMaterial = new THREE.MeshStandardMaterial({ color: 0x33261f, roughness: 0.9 });
  const creaseMaterial = new THREE.MeshStandardMaterial({ color: 0xbb8569, roughness: 0.95 });
  const smileMaterial = new THREE.MeshStandardMaterial({ color: 0x8a4f47, roughness: 0.9 });   // nostril shadows
  const upperLipMaterial = new THREE.MeshStandardMaterial({ color: 0xb98471, roughness: 0.85 });

  const mergeColored = (list) => {
    const positions = [], normals = [], colors = [], indices = [];
    for (const { geometry, color, matrix } of list) {
      const g = geometry.clone();
      if (matrix) g.applyMatrix4(matrix);
      if (!g.attributes.normal) g.computeVertexNormals();
      const p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color, base = positions.length / 3;
      for (let i = 0; i < p.count; i++) {
        positions.push(p.getX(i), p.getY(i), p.getZ(i)); normals.push(n.getX(i), n.getY(i), n.getZ(i));
        colors.push(color.r * (c ? c.getX(i) : 1), color.g * (c ? c.getY(i) : 1), color.b * (c ? c.getZ(i) : 1));
      }
      if (g.index) for (let i = 0; i < g.index.count; i++) indices.push(g.index.getX(i) + base);
      else for (let i = 0; i < p.count; i++) indices.push(base + i);
      g.dispose();
    }
    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    merged.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    merged.setIndex(indices);
    return merged;
  };
  const place = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) =>
    new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
  const gear = {};
  normalized.userData.gear = gear;
  const originalHair = material('Hair');
  if (originalHair) originalHair.visible = false;

  // A single indexed surface per sleeve. Its bind pose is measured in torso
  // space, with a tapered root buried in the shirt and a smooth elbow bend.
  const torso = bone(/^torso$/i);
  const sleeveSides = 18;
  // The bare wrist and the heel of the hand share a contour, normals,
  // skin tone and palm bone. Match in palm space in every pose.
  const wristEdge = (a) => [.071*Math.cos(a), .014, -.044*Math.sin(a)];
  const wristNormal = (a) => new THREE.Vector3(Math.cos(a)/.071, 0, -Math.sin(a)/.044).normalize();
  for (const side of ['l', 'r']) {
    const joint = (name) => bone(new RegExp(`^${name}[._]?${side}$`, 'i'));
    const upper = joint('upperarm'), lower = joint('lowerarm'), palm = joint('palm');
    if (!torso || !upper || !lower || !palm) continue;
    torso.updateWorldMatrix(true, true);
    const inTorso = (node) => torso.worldToLocal(node.getWorldPosition(new THREE.Vector3()));
    const shoulder = inTorso(upper), elbow = inTorso(lower), wrist = inTorso(palm);
    const inward = shoulder.clone().negate();
    inward.y = 0;
    inward.z = 0;
    inward.normalize();
    const root = shoulder.clone().addScaledVector(inward, 0.4);
    const curve = new THREE.CatmullRomCurve3([root, shoulder, elbow, wrist]);
    const bodyRings = 27, cuffRings = 5, rings = bodyRings + cuffRings, sides = sleeveSides;
    const wristBone = tailored && wristHinge(lower, palm, `sleeve-wrist-${side}`);
    const positions = [], indices = [], skinIndices = [], weights = [], shade = [];
    const smooth = (a, b, x) => {
      const u = Math.max(0, Math.min(1, (x - a) / (b - a)));
      return u * u * (3 - 2 * u);
    };
    const palmNormal = new THREE.Vector3(0,0,1).transformDirection(palm.matrixWorld)
      .transformDirection(torso.matrixWorld.clone().invert());
    const palmToTorso = torso.matrixWorld.clone().invert().multiply(palm.matrixWorld);
    const clothRGB = sleeveMaterial.color.toArray();
    const skinTint = faceMaterial.color.toArray().map((v,k) => v / clothRGB[k]);
    let previousTangent, normal;
    for (let ring = 0; ring < rings; ring++) {
      // Pack the last cloth and first skin rings together on the forearm.
      // The fold and its underside share an elbow weight, even at full flexion.
      const turn = tailored && ring>=17 && ring<=20;
      const t = turn ? [.657,.700,.717,.720][ring-17] : Math.min(1, ring / (bodyRings - 1));
      const cuffT = Math.max(0, (ring - bodyRings + 1) / cuffRings);
      const center = curve.getPoint(t);
      center.y -= .045 * Math.exp(-(((t-.35)/.14)**2));
      // The cap of the sleeve sits on the joint, so the shoulder has a corner and is his widest point.
      // Drawn further in and down (.09/.066) the shirt sloped like a bottle neck to the elbows.
      center.addScaledVector(inward, .04 * Math.exp(-(((t-.36)/.15)**2)));
      const tangent = curve.getTangent(t).normalize();
      // Continue into the palm with a rounded, closed end.
      if (tailored) center.addScaledVector(tangent, .077 * cuffT);
      else center.addScaledVector(tangent, 0.13 * cuffT);
      if (!normal) {
        const axis = Math.abs(tangent.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1);
        normal = new THREE.Vector3().crossVectors(tangent, axis).normalize();
      } else {
        normal.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(previousTangent, tangent)).normalize();
      }
      const binormal = new THREE.Vector3().crossVectors(tangent, normal).normalize();
      previousTangent = tangent.clone();
      // Slimmer than the stock puffy sleeve: a lean arm with a loose forearm and a buttoned cuff band.
      const cuffBand = smooth(0.80, 0.84, t) * (1 - smooth(0.985, 1, t));
      const roll = home && ring >= 17 && ring <= 19;
      // Deltoid, elbow constriction and the extensor mass below the elbow.
      const muscle = (mid, spread) => Math.exp(-(((t-mid)/spread)**2));
      const contour = 1 - .12*muscle(.65,.055)
        + .19*muscle(.77,.075) - .21*smooth(.8,.99,t);
      const rollRadius = tailored ? [.146,.149,.142][ring-17] : .158;
      const upperMass = tailored ? 1 + (.185-.15*smooth(.42,.52,t))*muscle(.40,.13) - .02*muscle(.61,.06)
          + (.035+.088*smooth(.72,.75,t))*muscle(.77,.09) - .025*muscle(.92,.055) : 1;
      const radius = upperMass * contour * (roll ? rollRadius : home && ring > 19 ? .104 : 0.148 - 0.024 * smooth(0.48, 1, t) + 0.006 * Math.sin(Math.PI * smooth(0.45, 0.95, t)) + 0.006 * cuffBand) *
        (1 - 0.1 * (1 - smooth(0.12, 0.5, t))) * Math.sin(Math.PI / 2 * Math.min(1, t / 0.4)) *
        Math.sqrt(Math.max(0, 1 - cuffT * cuffT));
      const shoulderBlend = smooth(0.02, 0.39, t) * smooth(.10, .39, t)
        * (tailored ? .64+.36*smooth(.30,.45,t) : 1);
      let elbowBlend = smooth(0.53, 0.80, t);
      if (turn && ring===20) elbowBlend = smooth(.53, .80, .717);
      const wristBlend = smooth(0.88, 1, t);
      // Round the elbow: the rings on the joint ride a bone that turns half as far as the forearm.
      // Blended straight from upper arm to forearm the sleeve shut to a quarter at a full bend.
      const intoElbow = smooth(.52, .655, t), outOfElbow = turn ? .5 : smooth(.72, .83, t);
      for (let sideIndex = 0; sideIndex < sides; sideIndex++) {
        const angle = 2 * Math.PI * sideIndex / sides;
        const extensor = .09*muscle(.766,.105)*Math.sin(angle+.55);
        const point = center.clone().addScaledVector(normal, radius * (1+extensor) * Math.cos(angle))
          .addScaledVector(binormal, radius * Math.sin(angle));
        if (tailored && t < .55) {
          // Taper the upper sleeve into the shoulder seam.
          const dome = smooth(.10,.37,t) * (1-smooth(.37,.55,t));
          const top = Math.max(0, point.y-center.y);
          point.y -= dome * (0.037 + 0.16*top);
        }
        // Flatten the wrist into the dorsal plane instead of ending in a bulb.
        if (tailored && t>.86) {
          const depth = point.dot(palmNormal)-center.dot(palmNormal);
          point.addScaledVector(palmNormal,-depth*smooth(.86,1,t)*(.27+.26*cuffT));
        }
        if (tailored && ring >= bodyRings-1) {
          // Replace the buried end cap with a short taper. The last
          // forearm section leads into the oval at the palm base.
          const u = 1-cuffT;
          const a = angle - (side==='l' ? .41 : -.325)*u;
          const [x,y,z] = wristEdge(a);
          point.set(x*(1+.118*u*u), y-.08*u, z*(1+.25*u*u)).applyMatrix4(palmToTorso);
        }
        positions.push(point.x, point.y, point.z);
        const crease = (0.07 * Math.exp(-(((t - 0.56) / 0.045) ** 2)) * (0.5 + 0.5 * Math.cos(angle)) + 0.035 * Math.max(0, Math.sin(angle * 4 + t * 20)) * smooth(0.5, 0.8, t));   // elbow crook and forearm wrinkles
        const tone = 1 - .19*muscle(.31,.014) - crease - 0.09 * cuffBand - 0.05 * Math.max(0, Math.cos(angle)) * smooth(0, 0.3, t) * (1 - smooth(0.3, 0.5, t));
        if (home && ring > 19) {
          const skinTone =  .98 + (tailored ? .02*cuffT : 0);
          shade.push(skinTint[0]*skinTone, skinTint[1]*skinTone, skinTint[2]*skinTone);
        } else {
          const fold = turn ? [.88,1.22,.76][ring-17] : roll ? (ring === 18 ? 1.38 : .85) : home ? 1 - 2 * crease : 1;
          shade.push(tone * fold, tone * fold, tone * fold);
        }
        if (intoElbow && shoulderBlend === 1 && outOfElbow < 1) {
          // Upper arm - elbow - forearm. The torso has no share this far down the arm, and the elbow
          // takes whichever arm slot is empty (the armhole fitting reads slot 0 as the torso).
          const past = outOfElbow > 0;
          skinIndices.push(0, past ? 4 : 1, past ? 2 : 4, 3);
          if (past) weights.push(0, 1 - outOfElbow, outOfElbow * (1 - wristBlend), outOfElbow * wristBlend);
          else weights.push(0, 1 - intoElbow, intoElbow, 0);
        } else if (wristBone && t > .88) {
          // Forearm - wrist - hand. Bent back flat on the floor (push-up, plank) the forearm blended
          // straight into the hand shut to a point. The forearm stays straight down to the joint, the bend takes
          // the last few centimetres, by way of a bone that turns half as far.
          const into = smooth(.93, 1, t), past = smooth(0, .92, cuffT);
          skinIndices.push(0, 5, 2, 3);
          weights.push(0, into * (1 - past), 1 - into, into * past);
        } else {
          skinIndices.push(0, 1, 2, 3);
          weights.push(1 - shoulderBlend, shoulderBlend * (1 - elbowBlend),
            shoulderBlend * elbowBlend * (1 - wristBlend), shoulderBlend * elbowBlend * wristBlend);
        }
        if (ring < rings - 1) {
          const a = ring * sides + sideIndex, b = ring * sides + (sideIndex + 1) % sides;
          indices.push(a, b, a + sides, b, b + sides, a + sides);
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setIndex(indices);
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
    geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(shade, 3));
    geometry.userData.rolled = home;
    geometry.computeVertexNormals();
    if (tailored) for (let j=0;j<sides;j++) {
      const n = wristNormal(2*Math.PI*j/sides).transformDirection(palmToTorso);
      geometry.attributes.normal.setXYZ((rings-1)*sides+j,n.x,n.y,n.z);
    }
    if (tailored) for (let ring=rings-4;ring<rings;ring++) {
      const blend=THREE.MathUtils.smoothstep(ring,rings-4,rings-1);
      for(let j=0;j<sides;j++){
        const i=ring*sides+j, n=new THREE.Vector3().fromBufferAttribute(geometry.attributes.normal,i);
        n.lerp(wristNormal(2*Math.PI*j/sides).transformDirection(palmToTorso),blend).normalize();
        geometry.attributes.normal.setXYZ(i,n.x,n.y,n.z);
        const c=geometry.attributes.color;
        c.setXYZ(i,THREE.MathUtils.lerp(c.getX(i),skinTint[0],blend),
          THREE.MathUtils.lerp(c.getY(i),skinTint[1],blend),THREE.MathUtils.lerp(c.getZ(i),skinTint[2],blend));
      }
    }
    const sleeve = new THREE.SkinnedMesh(geometry, sleeveShaded);
    sleeve.name = `outfit-continuous-sleeve-${side}`;
    sleeve.castShadow = sleeve.receiveShadow = true;
    torso.add(sleeve);
    sleeve.updateWorldMatrix(true, false);
    sleeve.bind(new THREE.Skeleton([torso, upper, lower, palm, kneeBone(upper, lower, palm, `sleeve-elbow-${side}`, .07), ...(wristBone ? [wristBone] : [])]), sleeve.matrixWorld);
    sleeve.frustumCulled = false;
    // Legacy cap covers the sleeve joint.
    const cap = !tailored && add(torso, new THREE.SphereGeometry(1, 10, 7), sleeveMaterial, `shoulder-cap-${side}`);
    if (cap) { cap.position.copy(shoulder).addScaledVector(inward, 0.12); cap.position.y -= .107; cap.scale.set(.213, .169,.196); }
  }

  // Hide the angular base shirt under one continuously tapered lathe shell.
  if (torso) {
    const originalShirt = material('Shirt');
    if (originalShirt) originalShirt.visible = false;
    const shirtProfile = [
      // A lean, untucked hiking shirt: the tail hangs over the hips, the waist is slim.
      // One thin turned edge, hanging just clear of the waist: no ribbing.
      [0,-0.86],[.452,-.836],[.469,-.852],[.468,-.824],[.467,-.79],[.465,-.72],[.461,-.55],[0.44,-0.32],
      [0.42,-0.10],[0.452,0.13],[0.472,0.27],[0.485,0.40],[0.494,0.52],[0.494,0.60],[0.458,0.685],
      [.424,.728],[.396,.748],[.364,.772],[.29,.821],[.213,.858],[0,.867]
    ].map(([radius,y]) => new THREE.Vector2(radius,y));
    // Cloth folds in relief and colour: diagonal drag creases across the belly from the hip, soft
    // vertical creases under the chest, and a darker hem, baked into vertex colours.
    const shirtGeometry = new THREE.LatheGeometry(shirtProfile, 24);
    {
      const pos = shirtGeometry.getAttribute('position'), cols = [];
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), a = Math.atan2(x, pos.getZ(i) / .72);
        const belly = Math.max(0, Math.sin(a * 4 + y * 7 + 1.2)) * Math.max(0, Math.min(1, (.25 - y) / .5)) * Math.max(0, Math.min(1, (y + .75) / .3));
        const chest = Math.pow(Math.max(0, Math.sin(a * 6 - 1)), 2) * Math.max(0, Math.min(1, (y - .1) / .25)) * Math.max(0, Math.min(1, (.62 - y) / .25));
        const hem = Math.max(0, Math.min(1, (-.7 - y) / .16));
        // A shirt tail curves: longest front and back, a little shorter over the hips.
        const tail = Math.max(0, Math.min(1, (-.72 - y) / .1)) * (.062*Math.sin(a)**2 - .012);
        const back = Math.max(0,-Math.cos(a));
        const blade = Math.exp(-(((Math.abs(x)-.245)/.146)**2 + ((y-.47)/.28)**2));
        const drape = .019*belly + .011*chest + .043*back*blade;
        // Thoracic convexity above a recessed lumbar spine. Leave the hem
        // on the waistband and blend the upper back into the trapezius.
        const lumbar = Math.exp(-(((y+.17)/.36)**2));
        const rib = Math.exp(-(((y-.34)/.26)**2));
        const fold = Math.sin(7*a+4*y+.65*Math.sin(3*a))*lumbar;
        const pleat=tailored?Math.sin(6*a+9*y+1.6)*THREE.MathUtils.smoothstep(-y,.38,.79):0;
        const shape = tailored ? .016*fold+.009*pleat+.070*back*lumbar-.025*back*rib
          + .038*Math.max(0,Math.cos(a))*rib : 0;
        const yoke = THREE.MathUtils.smoothstep(y,.22,.65);
        const waist = Math.exp(-(((y+.19)/.29)**2));
        const trap = THREE.MathUtils.smoothstep(y,.67,.861);
        const pec = Math.exp(-(((Math.abs(x)-.22)/.19)**2 + ((y-.37)/.24)**2));
        const chestDepth = (.032*blade+(tailored ? .038*pec : 0))*Math.max(0,Math.cos(a));
        const seam = back*Math.exp(-(((y-.754)/.006)**2)) + Math.exp(-(((y+.824)/.007)**2));
        pos.setXYZ(i,x*(1+drape+.05*yoke-(tailored ? .125 : .055)*waist),
          // The last term lifts the outer yoke to meet the sleeve cap without a dip.
          y+tail+trap*(.07-.126*Math.abs(x))+(tailored ? trap*(.080-.154*Math.abs(x))*(.28+.72*back) : 0)+(tailored ? .065*THREE.MathUtils.smoothstep(y,.58,.73)*Math.exp(-(((Math.abs(x)-.40)/.12)**2)) : 0),
          pos.getZ(i)*(1+drape*2-.035*seam-(tailored ? .075 : .043)*waist)+chestDepth
          + (tailored ? .025*Math.max(0,Math.cos(a))*rib : 0)
          // The second term takes the hump out from under the collar: deepest at the blades.
          - .059*back*Math.exp(-(((y-.57)/.27)**2)) + .033*back*Math.exp(-(((y-.66)/.13)**2))+shape);
        const t = home ? 1.08 - .29 * belly - .18 * chest - .07 * hem : 1 - .085 * belly - .05 * chest - .08 * hem;
        const tone = t*(1-.28*seam)*(tailored ? 1+.092*fold+.068*pleat-.065*back*lumbar : 1);
        cols.push(tone, tone, tone * 1.01);
      }
      shirtGeometry.computeVertexNormals();
      shirtGeometry.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    }
    const shirt = add(torso, shirtGeometry, sleeveShaded, 'smooth-shirt-torso');
    if (shirt) { shirt.scale.z = 0.72; shirt.position.set(0, 0, 0.035); }
    if (tailored && shirt) {
      for (const [name, side] of [['l', 1], ['r', -1]]) {
        const sleeve = torso.children.find(node => node.name === `outfit-continuous-sleeve-${name}`);
        if (sleeve) stitchSleeve(THREE, sleeve, shirt, side, sleeveSides);
      }
    }
    const originalPants = material('Pants');
    if (originalPants) originalPants.visible = false;
    const pelvis = add(torso, new THREE.SphereGeometry(1, 12, 8), trouserMaterial, 'round-trouser-pelvis');
    if (pelvis) { if (tailored) pelvis.scale.set(.34,.148,.20); else pelvis.scale.set(.43,.33,.30); pelvis.position.set(0, -0.76, 0.035); }
    const buttonMaterial = new THREE.MeshStandardMaterial({ color: 0x8a7458, roughness: 0.74 });
    const radiusAt = (y) => {
      for (let i = 1; i < shirtProfile.length; i += 1) {
        const a = shirtProfile[i - 1], b = shirtProfile[i];
        if (y >= a.y && y <= b.y) {
          const z = j => tailored ? shirtGeometry.attributes.position.getZ(j) : shirtProfile[j].x;
          return z(i-1)+(z(i)-z(i-1))*(y-a.y)/(b.y-a.y);
        }
      }
      return 0;
    };
    (home ? [-.70,-.425,-.15,.125,.40,.675] : [-0.70, -0.45, -0.20, 0.05, 0.30, 0.55]).forEach((y, index) => {
      const button = add(torso, new THREE.SphereGeometry(home ? .015 : .019, home ? 7 : 8, home ? 5 : 6), buttonMaterial, `shirt-button-${index}`);
      if (button) button.position.set(0, y, 0.035 + radiusAt(y) * 0.72 + 0.008);
    });
    // A small breast pocket sits just above the shirt. Pockets and flaps are one-sided and face forward: a
    // back copy lying on the shirt would cast striped self-shadow (acne) onto the pocket.
    const patch = (points, name, color) => {
      // Fit a small fabric panel to the actual triangulated chest, including
      // the chest relief. A flat quad cuts through when the shoulder widens.
      const g = new THREE.BufferGeometry(), vertices = [], faces = [];
      const chestPocket = home && /^breast-pocket/.test(name);
      // Concentrate samples along the edges. The flat centre needs
      // only two spans to follow the curve of the chest.
      const panel=chestPocket ? [0,.08,.23,.5,.77,.92,1] : null;
      const steps=panel ? panel.length-1 : 4, shading=[];
      const rows=name==='placket' ? 24 : steps, cols=name==='placket' ? 2 : steps;
      const corners = points.map(p=>new THREE.Vector3(...p));
      const ray = new THREE.Ray(new THREE.Vector3(),new THREE.Vector3(0,0,-1));
      const index = shirtGeometry.index, pos = shirtGeometry.attributes.position;
      const a = new THREE.Vector3(), b = a.clone(), c = a.clone(), hit = a.clone();
      const forward = b.subVectors(corners[1],corners[0]).cross(c.subVectors(corners[2],corners[0])).z>0;
      for(let row=0; row<=rows; row++) for(let col=0; col<=cols; col++){
        const u=panel ? panel[col] : col/cols, v=panel ? panel[row] : row/rows;
        const p=new THREE.Vector3().lerpVectors(corners[0],corners[1],u).lerp(b.lerpVectors(corners[3],corners[2],u),v);
        // A curved lower corner, folded welt and stitched edge, all in
        // the existing cloth batch so the pocket follows the moving shirt.
        if (chestPocket) {
          const edge = Math.abs(2*u-1);
          p.y+=.027*edge**5*v**8;
          const tone = row===0 ? 1.29 : row===1 ? .63 :
            col===0 || col===steps || row===steps ? .70 : 1-.09*edge;
          shading.push(tone,tone,tone);
        }
        ray.origin.set(p.x,p.y,1);
        for(let i=0;i<index.count;i+=3){
          if(!ray.intersectTriangle(a.fromBufferAttribute(pos,index.getX(i)),
            b.fromBufferAttribute(pos,index.getX(i+1)),c.fromBufferAttribute(pos,index.getX(i+2)),true,hit)) continue;
          const lift = chestPocket ? .010+.005*Math.sin(Math.PI*u)*(1-v)**3
            : .008;
          vertices.push(hit.x,hit.y,.035+.72*hit.z+lift);
          break;
        }
        const k=row*(cols+1)+col, next=k+cols+1;
        if(vertices.length===3*k) vertices.push(p.x,p.y,p.z);
        if(row<rows && col<cols) {
          if(forward) faces.push(k,k+1,next,next,k+1,next+1);
          else faces.push(k,next,k+1,next,next+1,k+1);
        }
      }
      g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
      g.setIndex(faces); g.computeVertexNormals();
      const mat = sleeveMaterial.clone(); mat.side = THREE.FrontSide;
      if (chestPocket) {
        g.setAttribute('color', new THREE.Float32BufferAttribute(shading,3));
        mat.vertexColors=true;
      }
      if (color !== undefined) mat.color.set(color);
      return add(torso, g, mat, name);
    };
    // A camp-shirt collar: a low stand round the neck and, at home, a leaf folded down over it.
    // Angle `a` runs round the neck in torso space; sin(a) > 0 is the front.
    const standTop = a => 1.012 - .096*Math.max(0,Math.sin(a))**2.5;
    const standRadius = a => .198 + .018*Math.cos(a)**2 + .016*Math.max(0,Math.sin(a))**2;
    {
      const bandMaterial = sleeveMaterial.clone(); bandMaterial.side = THREE.DoubleSide; bandMaterial.color.set(0xc9bda7);
      // Turn back into the opening so the edge has thickness even from above.
      add(torso, loft(4, 28, (t, a) => {
        const front = Math.max(0,Math.sin(a)), k = 4*t;
        let [r,y] = [[.282,.8],[.219,.944],[.217,.984],[.194,.988],[.177,.894]][k];
        // An oval opening hugs the sides while keeping room for the nape.
        r -= tailored ? [0,.011,.018,.018,.012][k] : 0;
        y += -.086*front**3 + (tailored ? .052*(1-.65*front**2) : 0);
        if (home && k>0 && k<4) [r,y] = [[standRadius(a)+.004,standTop(a)-.045],
          [standRadius(a),standTop(a)],[standRadius(a)-.022,standTop(a)-.005]][k-1];
        return [r*Math.cos(a), y, .022+r*Math.sin(a)];
      }), bandMaterial, 'collar');
    }
    // One leaf from point to point: its lower edge stands about 6 mm off the shirt, round the back
    // and into the two front points. It is fitted to the shirt's own triangles.
    const collarLeaf = () => {
      const index = shirtGeometry.index, pos = shirtGeometry.attributes.position;
      const triangles = [];
      for (let i = 0; i < index.count; i += 3) {
        const [a,b,c] = [0,1,2].map(k => {
          const v = new THREE.Vector3().fromBufferAttribute(pos, index.getX(i+k));
          v.z = .035 + .72*v.z;
          return v;
        });
        if (Math.max(a.y,b.y,c.y) > .5) triangles.push(new THREE.Triangle(a,b,c));
      }
      const hit = new THREE.Vector3(), near = new THREE.Vector3(), normal = new THREE.Vector3();
      // Keep a point at least `gap` outside the shirt, or put it exactly there.
      const offShirt = (p, gap, exact) => {
        let best = Infinity, face;
        for (const t of triangles) {
          const d = t.closestPointToPoint(p, hit).distanceToSquared(p);
          if (d < best) { best = d; near.copy(hit); face = t; }
        }
        face.getNormal(normal);
        // Outward from the middle of the upper chest, whichever way the lathe winds.
        if (normal.dot(hit.set(near.x, near.y-.5, near.z-.035)) < 0) normal.negate();
        if (exact || hit.subVectors(p, near).dot(normal) < gap) p.copy(near).addScaledVector(normal, gap);
        return p;
      };
      // Stations from the right point round the nape, mirrored for the left.
      const stand = degrees => {
        const a = THREE.MathUtils.degToRad(degrees), r = standRadius(a)-.014;
        return [r*Math.cos(a), standTop(a)-.008, .022+r*Math.sin(a)];
      };
      // The shirt straight below a point `r` out from the neck: how deep the leaf falls.
      const ray = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(0,-1,0));
      const round = (degrees, r) => {
        const a = THREE.MathUtils.degToRad(degrees);
        ray.origin.set(r*Math.cos(a), 2, .022+r*Math.sin(a));
        let y = .85;
        for (const t of triangles) if (ray.intersectTriangle(t.a,t.b,t.c,false,hit)) y = Math.max(y, hit.y);
        return [ray.origin.x, y, ray.origin.z];
      };
      const fold = [[.016,.845,.30],[.045,.906,.25],stand(58),stand(30),stand(4),stand(-26),stand(-58),stand(-90)];
      const edge = [[.122,.676,.41],[.178,.762,.36],[.232,.85,.25],round(25,.282),round(2,.28),round(-28,.272),round(-60,.266),round(-90,.264)];
      const curve = list => new THREE.CatmullRomCurve3([...list, ...list.slice(0,-1).reverse().map(([x,y,z]) => [-x,y,z])]
        .map(p => new THREE.Vector3(...p)), false, 'centripetal');
      const folds = curve(fold), edges = curve(edge), columns = 21, rows = 6;
      // The outermost columns and the row above the edge sit close to it, so hem and piping stay thin.
      const along = c => (c===1 ? .35 : c===columns-2 ? columns-1.35 : c)/(columns-1);
      const vertices = [], shading = [], faces = [];
      const grid = Array.from({length:columns}, (_, c) => {
        const F = folds.getPoint(along(c)), E = offShirt(edges.getPoint(along(c)), .021, true);
        const out = new THREE.Vector3(F.x, 0, F.z-.022).normalize();
        const between = (v, bulge) => offShirt(F.clone().lerp(E, v).addScaledVector(out, bulge), .022);
        // The last row lies on the shirt just past the edge: its shadow.
        return [F, between(.18,.014), between(.55,.006), between(.85,.001), E, offShirt(E.clone().addScaledVector(out, .007), .003, true)];
      });
      for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) {
        vertices.push(grid[c][r].x, grid[c][r].y, grid[c][r].z);
        const end = Math.min(c, columns-1-c);
        const tone = r===5 ? .52 : r===4 || (end===0 && r>0) ? .66 : r===0 ? 1.1 : end===1 || r>1 ? .96 : 1.04;
        shading.push(tone,tone,tone);
        if (r < rows-1 && c < columns-1) {
          const k = r*columns+c;
          faces.push(k,k+columns,k+1, k+1,k+columns,k+columns+1);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(vertices,3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(shading,3));
      g.setIndex(faces); g.computeVertexNormals();
      const mat = sleeveMaterial.clone(); mat.vertexColors = true; mat.color.set(0xc2b59d); // one-sided: the shirt hides its underside
      add(torso, g, mat, 'collar-leaf');
    };
    if (home) {
      // Folded collar, pearl-button placket and ribbed waistband.
      collarLeaf();
      patch([[-.034,.704,.32],[.034,.704,.32],[.034,-.83,.368],[-.034,-.83,.368]], 'placket', 0xb8ab92);
      // Wildland travel shirt: two flapped chest pockets.
      const [inner,outer,low,high]=pocketProfile;
      const xi=inner*.42,xo=outer*.42, yl=-.86+1.73*low, yh=-.86+1.73*high;
      for(const sign of [1,-1]){
        const panel=(a,b,c,d)=>sign>0?[a,b,c,d]:[b,a,d,c];
        patch(panel([sign*xi,yh,.39],[sign*xo,yh,.33],[sign*xo,yl,.33],[sign*xi,yl,.39]),
          sign>0?'breast-pocket':'breast-pocket-left',0xbbae95);
        patch(panel([sign*(xi-.005),yh+.016,.39],[sign*(xo+.005),yh+.016,.33],
          [sign*xo,yh-.045,.33],[sign*xi,yh-.045,.39]),'pocket-flap',0xb1a389);
      }
      // The home waistband is part of the trouser mesh.
      const band = !tailored && add(torso, new THREE.CylinderGeometry(.457,.449,.095,24,1,true),
        new THREE.MeshStandardMaterial({color:0x816046}), 'waistband');
      if (band) { band.position.set(0,-.88,.035); band.scale.z = .73; }
    } else {
      // Two flapped chest pockets, like the owner's hiking shirt.
      patch([[.18,.40,.365],[.36,.40,.285],[.34,.19,.29],[.19,.18,.35]], 'breast-pocket');
      patch([[-.18,.40,.365],[-.19,.18,.35],[-.34,.19,.29],[-.36,.40,.285]], 'breast-pocket-left');
      for (const sign of [-1, 1]) patch([[sign*.17,.43,.376],[sign*.37,.43,.294],[sign*.365,.37,.296],[sign*.175,.37,.374]],
        'pocket-flap', 0xb1a389);
    }

  }

  // The two trouser halves share the front rise, seat and saddle. From
  // the shirt down, the first seven strips wrap only the *outside* half
  // of each leg. At the saddle each loop closes over its own inseam.
  // [height, half width, half depth, tone] in torso bind coordinates.
  const rise = [
    [-.769,.406,.273,.83],[-.823,.432,.302,.83],[-.853,.442,.312,.69],
    [-.873,.453,.316,.87],[-.886,.454,.317,.98],[-.908,.460,.317,.86],
    [-.960,.464,.309,1],[-1.024,.465,.281,1]
  ];
  function cutRise(point, side, i, k) {
    const [y,w,d] = rise[Math.min(i,7)];
    const inside = Math.max(0,(Math.abs(k)-6)/3);
    const a = Math.min(6,Math.max(-6,k)) * Math.PI/12;
    const x = side*w*Math.cos(a);
    const crotch = THREE.MathUtils.smoothstep(Math.abs(k),2,6);
    const drop = (i<6 ? 0 : i===6 ? .018 : .049)*crotch;
    const z = .035 + d*Math.sin(a)*(1-inside);
    if (i<8) {
      point.set(x,y-drop-.078*inside,z);
      return 1 - .23*THREE.MathUtils.smoothstep(i,4,7)*(1-crotch);
    }
    // Ease over the hinge without carrying the raised knee through the
    // hem. Keep the matching centre seam entirely on the torso bone.
    const u=(i-7)/5, a0=u*u*(3-2*u);
    const a1=.23*(1-crotch);
    point.set(x+(point.x-x)*u-side*[0,.032,.058,.063][i-8]*inside,
      y-drop-.078*inside+(point.y-y+drop+.078*inside)*u-.042*Math.sin(Math.PI*u),
      z+(point.z-z)*u);
    return (1-a1)*(1-a0);
  }
  // A bone at the hip joint, on the torso, that turns half as far as the thigh does.
  const hems=[],skirt=new THREE.Bone();
  function hipHinge(torso, upper, lower, name) {
    const hem=new THREE.Bone(); hem.name='hem-'+hems.length; hems.push(hem);
    const hinge = new THREE.Bone(); hinge.name = name;
    const into = new THREE.Matrix4(), hip = new THREE.Vector3(), dir = new THREE.Vector3();
    const still = new THREE.Quaternion(), swing = new THREE.Quaternion(), half = new THREE.Quaternion();
    const read = () => {
      upper.updateWorldMatrix(true, false); lower.updateWorldMatrix(false, false);
      into.copy(torso.matrixWorld).invert();
      hip.setFromMatrixPosition(upper.matrixWorld).applyMatrix4(into);
      return dir.setFromMatrixPosition(lower.matrixWorld).applyMatrix4(into).sub(hip).normalize();
    };
    torso.updateWorldMatrix(true, false);
    const rest = read().clone();
    // Reckoned from a half raised thigh, which it never points straight away from. From the hanging
    // thigh, child's pose (a half turn) snapped the seat to the other side for a frame.
    const lifted = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -70 * Math.PI / 180);
    const lead = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -35 * Math.PI / 180);
    const middle = rest.clone().applyQuaternion(lifted);
    const update = () => {
      swing.setFromUnitVectors(middle, read());
      // Measure flexion against the pelvis so a bow alone cannot lift the hem.
      if(hem.parent){
        dir.applyQuaternion(half.copy(hem.parent.quaternion).invert());
        const a=Math.atan2(dir.z,-dir.y);
        hem.position.y=.35*THREE.MathUtils.smoothstep(a,1.25,2.17);
        hem.flex=a;
        if(hem===hems[1]){
          const high=Math.max(0,a,hems[0].flex);
          skirt.rotation.x=-Math.min(2,high*(.586+.324*THREE.MathUtils.smoothstep(high,.72,1.64)));
          skirt.scale.x=1+.57*THREE.MathUtils.smoothstep(high,.85,1.58);
          skirt.position.z=.4+.094*THREE.MathUtils.smoothstep(high,.12,.64)*(1-THREE.MathUtils.smoothstep(high,.8,1.4));
          skirt.position.y=Math.max(hem.position.y,hems[0].position.y)*1.27-.85;
        }
      }
      hinge.position.copy(hip);
      hinge.quaternion.copy(half.copy(still).slerp(swing, .5)).multiply(lead);
    };
    update();
    torso.add(hinge);
    const carry = hinge.updateMatrixWorld;
    hinge.updateMatrixWorld = function (force) { update(); carry.call(this, force); };
    hinge.updateWorldMatrix(true, false);
    return hinge;
  }
  // A knee (and an elbow) that reads as one: a helper bone at the joint turns half as far as the shin and moves
  // out towards the kneecap as the leg folds. Thigh and shin cloth then stay straight up to it, the
  // front comes to a point and the back folds tightly, where one wide blend bent like a hose.
  function kneeBone(upper, lower, foot, name, cap = KNEE_CAP) {
    const helper = new THREE.Bone(); helper.name = name;
    lower.updateWorldMatrix(true, false);
    const rest = lower.quaternion.clone(), undo = rest.clone().invert();
    const along = lower.worldToLocal(foot.getWorldPosition(new THREE.Vector3())).normalize();
    const thigh = new THREE.Vector3(), shin = new THREE.Vector3(), out = new THREE.Vector3(), turn = new THREE.Quaternion();
    const angle = () => shin.copy(along).applyQuaternion(lower.quaternion).angleTo(thigh.copy(lower.position).normalize());
    const straight = angle();
    const update = () => {
      const bend = Math.max(0, angle() - straight);
      // Away from the shin and on past the thigh: the way the kneecap points.
      out.copy(thigh).sub(shin).normalize();
      helper.position.copy(lower.position).addScaledVector(out, lower.position.length() * cap * Math.sin(bend / 2));
      helper.quaternion.identity().slerp(turn.copy(lower.quaternion).multiply(undo), .5);
    };
    update();
    upper.add(helper);
    const carry = helper.updateMatrixWorld;
    helper.updateMatrixWorld = function (force) { update(); carry.call(this, force); };
    helper.updateWorldMatrix(true, false);
    return helper;
  }
  // The same for the wrist: all of the hand's turn about the forearm, half of its bend.
  function wristHinge(lower, palm, name) {
    const helper = new THREE.Bone(); helper.name = name;
    const undo = palm.quaternion.clone().invert(), axis = palm.position.clone().normalize();
    const turn = new THREE.Quaternion(), twist = new THREE.Quaternion(), bend = new THREE.Quaternion();
    const update = () => {
      helper.position.copy(palm.position);
      turn.copy(palm.quaternion).multiply(undo);
      const about = turn.x * axis.x + turn.y * axis.y + turn.z * axis.z;
      if (Math.hypot(about, turn.w) < 1e-6) twist.identity();
      else twist.set(axis.x * about, axis.y * about, axis.z * about, turn.w).normalize();
      bend.copy(twist).invert().premultiply(turn);
      helper.quaternion.identity().slerp(bend, .5).multiply(twist);
    };
    update();
    lower.add(helper);
    const carry = helper.updateMatrixWorld;
    helper.updateMatrixWorld = function (force) { update(); carry.call(this, force); };
    helper.updateWorldMatrix(true, false);
    return helper;
  }
  // One tapered trouser surface per leg, skinned across the knee.
  for (const side of ['l', 'r']) {
    const joint = (name) => bone(new RegExp(`^${name}[._]?${side}$`, 'i'));
    const upper = joint('upperleg'), lower = joint('lowerleg'), foot = joint('foot');
    if (torso && upper && lower && foot) {
      torso.updateWorldMatrix(true, true);
      const local = (node) => torso.worldToLocal(node.getWorldPosition(new THREE.Vector3()));
      const hip = local(upper), knee = local(lower), ankle = local(foot);
      const upperDirection = knee.clone().sub(hip).normalize();
      const lowerDirection = ankle.clone().sub(knee).normalize();
      const curve = new THREE.CatmullRomCurve3([
        hip.clone().addScaledVector(upperDirection,-.28), hip, knee, ankle,
        ankle.clone().addScaledVector(lowerDirection,.18)
      ]);
      const positions = [], indices = [], si = [], sw = [];
      const sides = 18, rings = 30, cloth = [];
      // End the home trousers above the shoe, not past the ankle pivot.
      // Reuse the final rings for a stitched turn-up and a matte sock so
      // flexing the foot does not open a seam between shin and shoe.
      // distance up the shin, radius, tint (local bind units)
      const cuffProfile = [
        [.510,.176,1], [.390,.170,.98], [.282,.158,.91], [.246,.161,1],
        [.234,.162,.82], [.228,.165,1.08], [.200,.163,1], [.198,.137,.65],
        [.198,.099,.54], [.106,.096,.8], [.029,.080,.69]
      ];
      const sock = tailored && new THREE.Color(0xdbd5c5);
      // Only the final two sock rings enter the heel. They must follow
      // foot flexion, or the back of the ankle breaks through the shoe.
      const toHip = tailored && torso.matrixWorld.clone().invert().multiply(foot.matrixWorld);
      const kneecap = tailored && kneeBone(upper, lower, foot, `trouser-knee-${side}`);
      for (let i = 0; i < rings; i++) {
        // The same rings, drawn in towards the knee (t = .5) where the cloth has to fold.
        const even = i / (rings - 1), off = Math.abs(even - .5);
        const t = tailored && off < .12 ? .5 + Math.sign(even - .5) * off * (.6 + .4 * off / .12) : even;
        const cuff = tailored && cuffProfile[i - (rings - cuffProfile.length)];
        const center = cuff ? ankle.clone().addScaledVector(lowerDirection, -cuff[0]) : curve.getPoint(t);
        const endRound = Math.sqrt(Math.max(0, Math.min(1, t/.16, (1-t)/.12)));
        const radius = cuff ? cuff[1] : (.196 * (1 - t) + .15 * t + .014 * Math.sin(Math.PI * t)) * endRound * (home && i === 25 ? 1.065 : 1) * (home ? 1 + Math.min(1, Math.max(0, (i-8)/4))*(.09 - .06*Math.exp(-(((i-15.5)/1.6)**2))) : 1);
        const tangent = cuff ? lowerDirection : curve.getTangent(t).normalize();
        const right = new THREE.Vector3(1, 0, 0).projectOnPlane(tangent).normalize();
        const front = new THREE.Vector3().crossVectors(tangent, right).normalize();
        const u = Math.max(0, Math.min(1, (t - .37) / .26));
        // Ring by ring round the knee: thigh, then the knee helper at the joint (t = .5), then shin.
        const kneeShare = tailored ? Math.max(0, 1 - Math.abs(t - .5) / KNEE_SPAN) : 0;
        const blend = tailored ? (t < .5 ? 0 : 1 - kneeShare) : u*u*(3-2*u);
        for (let j = 0; j < sides; j++) {
          const angle = 2*Math.PI*j/sides;
          // Cut to the leg even when it is straight: drawn in just under the knee, so the joint and
          // the shin below it show as two forms. (A raised kneecap was tried: fingers caught in it.)
          const waist = tailored && !cuff ? .09 * Math.exp(-(((t-.575)/.04)**2)) : 0;
          const calf = tailored && !cuff ? .12*Math.exp(-(((t-.73)/.045)**2)) : 0;
          // Slanted folds gather behind the knee and above the turned hem.
          const fold=tailored && i>=13 && i<=21 ? Math.sin(2.6*i+1.6*Math.cos(2*angle)+(i<17?2.7:0))*
            (i<17 ? .015*Math.max(0,.18-Math.sin(angle)) : i>=19 ? .016 : 0) : 0;
          const p = center.clone().addScaledVector(right, (radius*(1-waist+calf)+fold)*Math.cos(angle))
            .addScaledVector(front, radius*((1-waist+calf)*1.07*Math.sin(angle)-.22*calf)+fold*Math.sin(angle));
          // Both sides index the centre seam from back (-6) to front
          // (+6). Mirror the angular index for the right leg.
          const k = side==='l' ? (j<=9 ? j : j-sides) : 9-j;
          const hipWeight = tailored && i<12 ? cutRise(p, side==='l'?1:-1, i, k) : 0;
          let shoeWeight=0;
          if (cuff) {
            if (i >= rings-2) {
              const end = i === rings-1;
              p.set(-.015-.082*Math.cos(angle), .036+.074*Math.sin(angle), end ? .064 : .132)
                .applyMatrix4(toHip);
              shoeWeight = end ? 1 : .82;
            }
            const rib = Math.sin(angle*3+.6)*.06 + Math.cos(angle*4)*.032;
            const v = cuff[2] * (1 + rib + 10*fold);
            if (i >= rings-3) {
              const base = trouserMaterial.color;
              cloth.push(v*sock.r/base.r, v*sock.g/base.g, v*sock.b/base.b);
            } else cloth.push(v,v,v);
          } else if (home) {
            const bend = Math.exp(-(((t-.52)/.1)**2));
            const light = .98 + .09*Math.sin(3*angle) + bend*.065*Math.sin(4*angle+i*2)+10*fold
              + (i === 25 ? .16 : i === 24 || i === 26 ? -.24 : 0);
            const crease = .98+.06*Math.cos(2.2*k) - .12*(Math.abs(k)===6);
            const tint = tailored && i<8 ? rise[i][3]*crease : light;
            // Wildland hiking trousers: cargo pocket on the left outer
            // thigh and a zipped slash pocket on the right front thigh.
            let detail = 1;
            const outer = side==='l' ? Math.min(j, sides-j) : Math.abs(j-9);
            if (side==='l' && i>=10 && i<=14 && outer<=2) detail = i===10 ? .7 : (i===14||outer===2) ? .8 : 1.05;
            if (side==='r' && i>=9 && i<=11 && Math.abs(j-13)<=0) detail = .62;

            // Subtle stitched finish on the visible front rise, encoded only
            // in existing vertices. k=6 is mirrored to the center front.
            if (tailored) {
              if (i===4) detail *= .785;
              else if (i===3 || i===5) detail *= 1.035;
              if (k===6 && i>=4 && i<=7) detail *= .90;
            }

            cloth.push(tint*detail,tint*detail,tint*detail);
          }
          positions.push(p.x,p.y,p.z);
          // Where the cloth is shared by hips and thigh, the shared part rides a bone that turns half
          // as far as the thigh: blended straight, the seat shut to 70% when he sat down.
          const hinge = tailored && blend === 0 ? Math.min(hipWeight, 1-kneeShare-hipWeight) : 0;
          si.push(0,hinge?5:1,shoeWeight?2:kneeShare?4:0,hipWeight?3:0);
          sw.push(1-blend-kneeShare-hipWeight-hinge,hinge?2*hinge:blend-shoeWeight,shoeWeight||kneeShare,hipWeight-hinge);
          const inner = side==='l' ? j>=6 && j<12 : j<3 || j>=15;
          if (i < rings-1 && !(tailored && i<7 && inner)) {
            const a = i*sides+j, b = i*sides+(j+1)%sides;
            indices.push(a,b,a+sides,b,b+sides,a+sides);
          }
        }
      }
      const g = new THREE.BufferGeometry(); g.setIndex(indices);
      g.setAttribute('position', new THREE.Float32BufferAttribute(positions,3));
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si,4));
      g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw,4)); g.computeVertexNormals();
      if (tailored) {
        const normals=g.attributes.normal;
        for (let r=0;r<=7;r++) for(let j=0;j<sides;j++) {
          const k=side==='l' ? (j<=9?j:j-sides) : 9-j;
          if (Math.abs(k)<6) continue;
          const v=r*sides+j;
          if (Math.abs(k)>6) normals.setXYZ(v,0,-1,0);
          else {
            const tilt=r===7 ? -.52 : r===6 ? -.22 : 0;
            normals.setXYZ(v,0,tilt,Math.sign(k)*Math.sqrt(1-tilt*tilt));
          }
        }
      }
      const chino = home ? trouserMaterial.clone() : trouserMaterial;
      if (home) {
        chino.vertexColors = true;
        g.setAttribute('color', new THREE.Float32BufferAttribute(cloth,3));
      }
      const leg = new THREE.SkinnedMesh(g, chino);
      leg.name = `outfit-continuous-trouser-${side}`; torso.add(leg);
      leg.castShadow = leg.receiveShadow = true; leg.updateWorldMatrix(true,false);
      const legBones = tailored ? new THREE.Skeleton([upper, lower, foot, torso, kneecap, hipHinge(torso, upper, lower, `trouser-hip-${side}`)]) : new THREE.Skeleton([upper,lower]);
      leg.bind(legBones, leg.matrixWorld);
      leg.frustumCulled = false;
    }
    if (foot) {
      // Foot-bone space: +y runs heel to toe, -z is down. A flat outsole with a little toe spring, and a
      // boxy upper that is high at the heel collar (under the trouser hem) and low over a rounded toe.
      const heel = -.10, toe = .60, span = toe - heel;
      const footWidth = t => .118 + .062 * Math.sin(Math.PI * Math.min(1, t / .72)) ** .7 - .02 * Math.max(0, (t - .8) / .2);
      const spring = t => .032 * Math.max(0, (t - .78) / .22) ** 2;
      const sneaker = add(foot, loft(16, 16, (t, a) => {
        const [u, v] = squircle(a, 2.55), e = rounded(t, .105, .215);
        const bottom = -.075 + spring(t), top = .145 - .105 * Math.min(1, Math.max(0, (t - .3) / .7)) ** .85;
        const mid = (top + bottom) / 2, half = (top - bottom) / 2;
        return [-.015 + footWidth(t) * .93 * e * u, heel + .005 + (span - .01) * t, mid + half * (v < 0 ? v : v * e)];
      }), shoeMaterial, `round-sneaker-${side}`);
      // Laces: five pale bars across the instep with a tongue above them, and a heel pull tab.
      {
        const topAt = t => .145 - .105 * Math.min(1, Math.max(0, (t - .3) / .7)) ** .85;
        const lace = new THREE.Color(0xd9d6cc), tongue = new THREE.Color(home ? 0x849996 : 0x45484b), pieces = [];
        if (tailored) {
          // Fit the tongue and laces to the slope of the upper at each
          // end. The slight alternating angle gives the laces a weave.
          const run = span - .01;
          const instep = (t, width, len, thick, color, turn, height) => {
            const g = new THREE.BoxGeometry(width, len, thick);
            const pos = g.attributes.position;
            for (let j=0; j<pos.count; j++) {
              const x=pos.getX(j), s=t+(pos.getY(j)+turn*x)/run;
              const fall = Math.pow(Math.abs(x)/(.93*footWidth(s)),2.55);
              const z = topAt(s) - (topAt(s)+.075)*.5*(1-Math.pow(1-fall,1/2.55));
              pos.setXYZ(j,x-.015,heel+.005+run*s,z+height+pos.getZ(j));
            }
            g.computeVertexNormals();
            pieces.push({geometry:g, color});
          };
          instep(.451,.096,.225,.017,tongue,0,.003);
          for (let k=0; k<5; k++)
            instep(.345+.058*k,.149,.017,.016,lace,k%2 ? .105 : -.105,.014);
          pieces.push({geometry:new THREE.BoxGeometry(.044,.03,.043),color:tongue,
            matrix:place(-.015,heel+.056,.135,-.28)});
        } else {
          for (let k = 0; k < 5; k++) {
            const t = .32 + .06 * k, tilt = -.42 * (.145 - topAt(t + .02) - (.145 - topAt(t - .02))) / .04 * .04;
            pieces.push({ geometry: new THREE.BoxGeometry(.13, .017, .013), color: lace, matrix: place(-.015, heel + .005 + (span - .01) * t, topAt(t) + .006, tilt, 0, 0) });
          }
          pieces.push({ geometry: new THREE.BoxGeometry(.09, .2, .012), color: tongue, matrix: place(-.015, heel + .005 + (span - .01) * .42, topAt(.42) + .002, -.22, 0, 0) });
          pieces.push({ geometry: new THREE.BoxGeometry(.04, .03, .05), color: lace, matrix: place(-.015, heel + .012, .12, 0, 0, 0) });
        }
        add(foot, mergeColored(pieces), shoeDetailMaterial, `sneaker-laces-${side}`);
      }
      const sole = add(foot, loft(16, 16, (t, a) => {
        const [u, v] = squircle(a, 4), e = rounded(t, .05, .1);
        return [-.015 + footWidth(t) * e * u, heel + span * t, -.092 + spring(t) * 1.15 + .024 * v * Math.max(e, .4)];
      }), soleMaterial, `sneaker-sole-${side}`);
    }
    const palm = joint('palm');
    if (palm) {
      // Palm space: +Y points to the fingers, -Z is the palm face.
      const sign = side === 'l' ? 1 : -1, knuckleY = .241;
      const middle = palm.children.find((b) => b.isBone && /^middlehand/i.test(b.name));
      const smooth = (a,b,x) => THREE.MathUtils.smoothstep(x,a,b);
      const palmLoft = loft(tailored ? 10 : 9, tailored ? sleeveSides : 12, (t, a) => {
        if (tailored && t===0) return wristEdge(a);
        const h=tailored ? .17+.83*t : t;
        const [u,v] = squircle(-a, 2.35), e=rounded(h,.12,.05);
        const end=smooth(.79,1,h);
        const width=(.065+.04*smooth(0,.65,h))*e*(1-.20*end);
        const depth=(.038+.015*Math.sin(Math.PI*h)-.017*h**4)*e;
        const thenar=Math.max(0,-v)*Math.exp(-(((sign*u-.52)/.48)**2))*Math.sin(Math.PI*h)*.001;
        const x=width*u;
        const arch=(.010-.026*((sign*u-.12)/1.12)**2)*end;
        const bumps=[.069,.024,-.023,-.067].reduce((n,c)=>n+Math.exp(-(((sign*x-c)/.019)**2)),0);
        return [x, -.035+(.303-.023*u*u)*h+arch,
          depth*v*.98*(1-.63*end)-thenar + Math.max(0,v)*.003*end*bumps];
      });
      if (tailored) for (let j=0;j<sleeveSides;j++) {
        const n = wristNormal(2*Math.PI*j/sleeveSides);
        palmLoft.attributes.normal.setXYZ(j,n.x,n.y,n.z);
      }
      add(palm, palmLoft, faceMaterial, `smooth-hand-${side}`);
      const fingerSpec = [[.069, .218, .025, .065], [.024, .244, .026, .082], [-.023, .227, .024, .096], [-.067, .18, .021, .115]];
      const webGeometry=loft(10,28,(t,a)=>{
        const [u,v]=squircle(-a,2.2), end=smooth(.75,1,t);
        const x=.103*u*(1-.08*end), sx=sign*x;
        const arch=.009-.025*((sign*u-.12)/1.12)**2;
        const y=.153+.11*t+arch*t**3;
        const knuckles=[.069,.024,-.023,-.067].reduce((n,c)=>n+Math.exp(-(((sx-c)/.019)**2)),0);
        const valley=1-Math.min(1,knuckles);
        // The web falls between the knuckles and ends below their crests.
        const webY=y-.006*valley*t**5;
        const depth=(.039-.018*t)*(1-.88*end);
        return [x,webY,depth*v+Math.max(0,v)*.003*knuckles*t];
      });
      // Both overlapping surfaces use the same field over the knuckles.
      // This keeps the lighting continuous as the palm rolls into the web.
      const blendKnuckles = (geometry) => {
        const p=geometry.attributes.position, n=geometry.attributes.normal;
        const normal=new THREE.Vector3(), shared=new THREE.Vector3();
        for(let i=0;i<p.count;i++){
          const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
          const blend=smooth(.145,.19,y)*(1-smooth(.252,.272,y))*smooth(.002,.014,Math.abs(z));
          if(!blend) continue;
          shared.set(x*2.8, .08, Math.sign(z)).normalize();
          normal.fromBufferAttribute(n,i).lerp(shared,blend*.85).normalize();
          n.setXYZ(i,normal.x,normal.y,normal.z);
        }
      };
      blendKnuckles(palmLoft);
      blendKnuckles(webGeometry);
      const nail = new THREE.MeshStandardMaterial({color:0xe5b8a2, roughness:.61});
      // The thumb begins inside the thenar pad. Its dorsal frame is rotated
      // toward the radial side so the pad faces the index finger.
      const thumbFrame = t => {
        const y=.065+.145*t, u=y/.21, web=1-smooth(0,.45,t);
        const center=new THREE.Vector3(sign*(.063+.081*u-.045*web),y,
          -.007-.027*u*u+.004*web);
        const tangent=new THREE.Vector3(0,1,0);
        const dorsal=new THREE.Vector3(sign*.819152,0,.573576);
        const across=new THREE.Vector3().crossVectors(new THREE.Vector3(0,1,0),dorsal).normalize();
        return {center,tangent,dorsal,across};
      };
      const thumbGeometry = loft(8, 8, (t,a) => {
        const {center,dorsal,across}=thumbFrame(t);
        const u=(.065+.145*t)/.21;
        const width=.035*(1-.15*u)*rounded(u,.1,.14)*(.48+.52*smooth(0,.32,t))*(1+.025*smooth(.7,.85,t));
        return center.addScaledVector(across,width*Math.cos(a))
          .addScaledVector(dorsal,-width*Math.sin(a)*(Math.sin(a)<0 ? .90 : 1)).toArray();
      });
      const fingers = add(palm, webGeometry, faceMaterial, `hand-fingers-${side}`);
      const thumb = add(palm, thumbGeometry, faceMaterial, `thumb-${side}`);
      if (middle && fingers) {
        palm.updateWorldMatrix(true, true);
        middle.attach(fingers);
        const FRACTIONS = [.42, .33, .25];
        fingerSpec.forEach(([x, length, radius, curl], finger) => {
          let parentBone = null;
          FRACTIONS.forEach((fraction, k) => {
            const bone = new THREE.Bone(); bone.name = `fseg-${side}-${finger}-${'abc'[k]}`;
            const segment = length * fraction;
            if (k === 0) { bone.position.set(sign * x + sign * .006 * (x / .068), knuckleY, 0); palm.add(bone); palm.updateWorldMatrix(true, true); middle.attach(bone); }
            else { bone.position.set(0, length * FRACTIONS[k - 1], 0); parentBone.add(bone); }
            if(k===0) bone.rotateZ(-sign * [0.045,0,-.035,-.065][finger]);
            bone.rotateX(-Math.min(.5, curl * 1.92 * (k === 0 ? .6 : 1)));
            bone.updateMatrix();
            // Dorsal joint prominence narrows into the shaft of each phalanx.
            const r = .85*radius;
            const rings = k===2 ? 7 : 4;
            add(bone, loft(rings, 10, (t, a) => {
              // A quarter circle revolves around the distal shaft. No conical tip.
              const i = Math.round((1-t)*rings);
              const theta = k===2 ? Math.max(0,i-4)*Math.PI/6 : 0;
              const f = Math.min(1,i/4);
              const y = k===2 ? (segment-r)*f+r*Math.sin(theta) : segment*f;
              const u = (k===0 ? 0 : k===1 ? .42 : .75) + fraction*f;
              const jointBulge=1+.043*Math.cos(2*Math.PI*f);
              const rr = radius*(1-.20*u)*jointBulge*Math.cos(theta);
              return [rr*Math.cos(a),y,rr*Math.sin(a)*.95];
            }), faceMaterial, `finger-${side}-${finger}-${'abc'[k]}`);
            if (k===2) {
              const plate = add(bone,new THREE.SphereGeometry(1,7,4),nail,'nail-'+side+'-'+finger);
              plate.scale.set(.60*r,.25*segment,.12*r);
              plate.position.set(0,.54*segment,.80*r);
              plate.rotation.x=-.08;
            }
            parentBone = bone;
          });
        });
        palm.updateWorldMatrix(true, true);
        const thumbBone = [...palm.children, ...middle.children].find((b) => b.isBone && /^thumb1/i.test(b.name));
        if (thumbBone && thumb) {
          thumbBone.userData.handTip=thumbBone.worldToLocal(palm.localToWorld(thumbFrame(1).center)).toArray();
          thumbBone.attach(thumb);
          // Fit the nail to the curved dorsal surface of the distal thumb.
          const nailGeometry=new THREE.SphereGeometry(1,7,4);
          const np=nailGeometry.attributes.position;
          for(let i=0;i<np.count;i++){
            const x=np.getX(i), y=np.getY(i), z=np.getZ(i);
            const t=.72+.115*y, angle=-sign*.36+.46*x;
            const {center,dorsal,across}=thumbFrame(t);
            const u=(.065+.145*t)/.21, r=.035*(1-.15*u)*rounded(u,.1,.14)*(1+.025*smooth(.7,.85,t));
            center.addScaledVector(across,r*Math.sin(angle))
              .addScaledVector(dorsal,r*.90*Math.cos(angle)*.97+.0006+.0006*z);
            np.setXYZ(i,center.x,center.y,center.z);
          }
          nailGeometry.computeVertexNormals();
          const plate = add(thumb,nailGeometry,nail,'nail-'+side+'-thumb');
          thumbBone.attach(plate);
        }
      }
    }
  }

  // Recolor the real GLB skin surface from its skinning weights, so trousers
  // and shoes follow the animated legs without covering the feet with tubes.
  const trouserColor = new THREE.Color(0x63666b);
  const shirtColor = new THREE.Color(0xc2b59d);
  const shoeColor = new THREE.Color(home ? 0xe6dcc5 : 0x262727);
  const white = new THREE.Color(0xffffff);
  const outsoleColor = new THREE.Color(0x3b3d3f), laceColor = new THREE.Color(0x9a9b98);
  const skinColor = material('Skin')?.color.clone() ?? white;
  const recoloredGeometry = new Set();
  normalized.traverse((node) => {
    if (!node.isSkinnedMesh) return;
    const surfaces = Array.isArray(node.material) ? node.material : [node.material];
    if (!surfaces.some((surface) => surface?.name === 'Skin')) return;

    // Strip the stock faces that the tailored outfit replaces.
    const source = node.geometry;
    const sourceIndex = source.getIndex();
    if (sourceIndex && node.skeleton) {
      const covered = new Set();
      node.skeleton.bones.forEach((joint, i) => {
        if (/^(?:upperarm|lowerarm|palm|middlehand|fingers|thumb[12]|upperleg|lowerleg)[._]?[lr]$/i.test(joint.name) || /^head$/i.test(joint.name)) covered.add(i);
      });
      const si = source.getAttribute('skinIndex'), sw = source.getAttribute('skinWeight');
      if (covered.size && si && sw) {
        const coverage = (v) => {
          let value = 0;
          for (let k = 0; k < si.itemSize; k++) {
            const get = [si.getX, si.getY, si.getZ, si.getW][k];
            if (covered.has(get.call(si, v))) value += [sw.getX, sw.getY, sw.getZ, sw.getW][k].call(sw, v);
          }
          return value;
        };
        const geometry = source.clone(), kept = [], groups = [];
        const ranges = source.groups.length ? source.groups : [{ start: 0, count: sourceIndex.count, materialIndex: 0 }];
        for (const group of ranges) {
          const start = kept.length;
          for (let i = group.start; i + 2 < group.start + group.count; i += 3) {
            const a = sourceIndex.getX(i), b = sourceIndex.getX(i + 1), c = sourceIndex.getX(i + 2);
            if ((coverage(a) + coverage(b) + coverage(c)) / 3 < 0.55) kept.push(a, b, c);
          }
          groups.push({ start, count: kept.length - start, materialIndex: group.materialIndex });
        }
        // Skin bounds and contact probes inspect every vertex, even when no
        // triangle draws it. Discard the unused stock limbs (including the old
        // glove). Keep the skull as a contact proxy for pillows during sleep.
        if (tailored && !Object.keys(geometry.morphAttributes).length) {
          covered.delete(node.skeleton.bones.findIndex(b => /^head$/i.test(b.name)));
          const referenced = new Set(kept);
          const remap = new Uint32Array(si.count), retained = [];
          for (let v = 0; v < si.count; ++v) {
            if (!referenced.has(v) && coverage(v) >= .55) continue;
            remap[v] = retained.length;
            retained.push(v);
          }
          if (retained.length < si.count) {
            for (const [name, attr] of Object.entries(geometry.attributes)) {
              // Preserve integer skin indices and packed, interleaved normals.
              const n = attr.itemSize, stride = attr.data?.stride ?? n;
              const data = new attr.array.constructor(retained.length * n);
              for (let j = 0; j < retained.length; j++) {
                const from = retained[j] * stride + (attr.offset ?? 0);
                for (let k = 0; k < n; k++) data[n*j+k] = attr.array[from+k];
              }
              geometry.setAttribute(name, new THREE.BufferAttribute(data, n, attr.normalized));
            }
            for (let j = 0; j < kept.length; j++) kept[j] = remap[kept[j]];
            geometry.boundingBox = geometry.boundingSphere = null;
          }
        }
        geometry.setIndex(kept);
        geometry.clearGroups();
        if (source.groups.length) groups.forEach(g => geometry.addGroup(g.start, g.count, g.materialIndex));
        node.geometry = geometry;
      }
    }
    const geometry = node.geometry;
    const skinIndex = geometry.getAttribute('skinIndex');
    const skinWeight = geometry.getAttribute('skinWeight');
    if (!skinIndex || !skinWeight || recoloredGeometry.has(geometry)) return;
    recoloredGeometry.add(geometry);

    const legBones = new Set();
    const footBones = new Set();
    const armBones = new Set();
    node.skeleton.bones.forEach((joint, index) => {
      if (/^(?:upperleg|lowerleg)[._]?[lr]$/i.test(joint.name)) legBones.add(index);
      else if (/^foot[._]?[lr]$/i.test(joint.name)) footBones.add(index);
      else if (/^(?:upperarm|lowerarm|shoulder)[._]?[lr]$/i.test(joint.name)) armBones.add(index);
    });

    const colors = geometry.getAttribute('color');
    const colorArray = new Float32Array(geometry.getAttribute('position').count * 3).fill(1);
    if (colors) {
      for (let vertex = 0; vertex < colors.count; vertex += 1) {
        colorArray[vertex * 3] = colors.getX(vertex);
        colorArray[vertex * 3 + 1] = colors.getY(vertex);
        colorArray[vertex * 3 + 2] = colors.getZ(vertex);
      }
    }
    let recoloredVertices = 0;
    for (let vertex = 0; vertex < skinIndex.count; vertex += 1) {
      let legWeight = 0;
      let footWeight = 0;
      let armWeight = 0;
      for (let slot = 0; slot < skinIndex.itemSize; slot += 1) {
        const component = [skinIndex.getX, skinIndex.getY, skinIndex.getZ, skinIndex.getW][slot];
        const joint = component.call(skinIndex, vertex);
        const weight = component.call(skinWeight, vertex);
        if (legBones.has(joint)) legWeight += weight;
        else if (footBones.has(joint)) footWeight += weight;
        else if (armBones.has(joint)) armWeight += weight;
      }
      if (legWeight <= 0 && footWeight <= 0 && armWeight <= 0) {
        colorArray[vertex * 3] *= skinColor.r;
        colorArray[vertex * 3 + 1] *= skinColor.g;
        colorArray[vertex * 3 + 2] *= skinColor.b;
        continue;
      }
      const color = footWeight > 0 ? shoeColor : legWeight > 0 ? trouserColor : shirtColor;
      colorArray[vertex * 3] = color.r;
      colorArray[vertex * 3 + 1] = color.g;
      colorArray[vertex * 3 + 2] = color.b;
      recoloredVertices += 1;
    }
    if (!recoloredVertices) return;

    geometry.setAttribute('color', new THREE.BufferAttribute(colorArray, 3));
    for (const surface of surfaces) {
      if (surface?.name !== 'Skin') continue;
      surface.color.copy(white);
      surface.vertexColors = true;
      surface.needsUpdate = true;
    }
  });

  // Turn the GLB's sock material into simple sneakers with a light sole band.
  const soleColor = new THREE.Color(0xb8b6ad);
  const recoloredShoes = new Set();
  normalized.traverse((node) => {
    if (!node.isSkinnedMesh || !node.skeleton) return;
    const surfaces = Array.isArray(node.material) ? node.material : [node.material];
    const socks = surfaces.filter(surface => surface?.name === 'Socks');
    if (!socks.length || recoloredShoes.has(node.geometry)) return;
    recoloredShoes.add(node.geometry);
    const index = node.geometry.getAttribute('skinIndex'), weight = node.geometry.getAttribute('skinWeight'), position = node.geometry.getAttribute('position');
    if (!index || !weight || !position) return;
    const footBones = new Set();
    node.skeleton.bones.forEach((joint, i) => { if (/^foot[._]?[lr]$/i.test(joint.name)) footBones.add(i); });
    let minY = Infinity, maxY = -Infinity;
    for (let v = 0; v < index.count; v++) {
      let footWeight = 0;
      for (let slot = 0; slot < index.itemSize; slot++) {
        const get = [index.getX,index.getY,index.getZ,index.getW][slot];
        if (footBones.has(get.call(index,v))) footWeight += [weight.getX,weight.getY,weight.getZ,weight.getW][slot].call(weight,v);
      }
      if (footWeight > 0.2) { minY = Math.min(minY, position.getY(v)); maxY = Math.max(maxY, position.getY(v)); }
    }
    if (!Number.isFinite(minY)) return;
    const span = Math.max(1e-6, maxY - minY), colors = new Float32Array(position.count * 3);
    for (let v = 0; v < index.count; v++) {
      let footWeight = 0;
      for (let slot = 0; slot < index.itemSize; slot++) {
        const get = [index.getX,index.getY,index.getZ,index.getW][slot];
        if (footBones.has(get.call(index,v))) footWeight += [weight.getX,weight.getY,weight.getZ,weight.getW][slot].call(weight,v);
      }
      const rel = (position.getY(v) - minY) / span;
      // A pale rubber sole with a thin dark outsole line, and light lace bars across the instep (vertex colours only).
      let color = shoeColor;
      if (footWeight > 0.2) {
        if (rel < 0.07) color = outsoleColor;
        else if (rel < 0.24) color = soleColor;
        else if (rel > 0.5 && Math.sin(position.getZ(v) * 70) > 0.45) color = laceColor;
      }
      colors[v*3] = color.r; colors[v*3+1] = color.g; colors[v*3+2] = color.b;
    }
    node.geometry.setAttribute('color', new THREE.BufferAttribute(colors,3));
    socks.forEach(surface => { surface.color.set(0xffffff); surface.vertexColors = true; surface.needsUpdate = true; });
  });

  // Sculpt a gently tapered face and a swept, asymmetric scalp surface.
  let mouthSurface;
  const head = bone(/^head$/i);
  const detailed = head && !new URLSearchParams(globalThis.location?.search).has('flatBody');
  if (head) {
    // The sole remaining stock Skin island is a broad, flat neck bridge.
    if (skin && torso) skin.visible = false;
    // Front landmark medians (four portraits), relative to cheek width: iris .47,
    // jaw .77, mouth .38. Compress the nose wings for the painted treatment.
    // Fit the stock sculpt to a 170 cm adult: the old head was about 1.6x the GLB's own, which read as a big-head toy.
    // A fitting group scales the whole head (face, hair, cap) together and sets it on a visible neck.
    const hp = new THREE.Group(); hp.name = 'head-fit';
    // Uncalibrated mannequin previews retain the original asset units.
    // The live rig supplies its measured scale. Include the crest in the 1.23 unit span.
    const fitScale = cmPerUnit > 0 ? 22.3 / (1.23 * cmPerUnit) : HEAD_FIT;
    hp.scale.set(fitScale, fitScale, fitScale*1.09);
    hp.position.set(0, HEAD_LIFT-(tailored ? .062 : 0), .03); head.add(hp);
    // Flared clavicular insertion, paired sternomastoid ridges and deeper nape.
    // Rings run downwards for outward winding. Weights are baked below.
    const neck = loft(8, 24, (u,a) => {
      const t = 1-u, x = Math.cos(a), z = Math.sin(a);
      const tendon = Math.exp(-(((z-.83+.94*t)/.24)**2));
      const r = .131 + .066*u**2 + .024*t**3 + .019*tendon
        + (tailored ? .005*Math.sin(Math.PI*t)-.015*u+.022*u**4-.009*Math.sin(Math.PI*t)**2 : 0);
      // Not a tube: narrowest under the jaw, then the trapezius runs out to the collar at the sides and
      // the nape, and the whole neck leans forward towards the head.
      const slope = tailored ? THREE.MathUtils.smoothstep(u,.34,.80)*(1-THREE.MathUtils.smoothstep(u,.80,1)) : 0, waist = tailored ? Math.exp(-(((u-.36)/.17)**2)) : 0;
      // The bottom ring is buried in the chest. Start the profile above
      // that anchor so shoulder rotation cannot pull it outside the yoke.
      const flare=tailored ? (neckWidth(t)-1)/(neckWidth(0)-1)*Math.sin(Math.PI*t)*THREE.MathUtils.smoothstep(t,.24,.55) : 0;
      const wide = r + .020*slope*x*x - .007*waist + .018*flare, deep = r + (z<0 ? .010*slope : 0) - .006*waist + .009*flare;
      return [1.14*wide*x, -.414+.54*t, (tailored ? -.036+.026*t : -.045)+.077*t*t-.013*Math.sin(Math.PI*t)+deep*z*(z<0 ? 1.08 : .94)];
    });
    // Match the portrait face (owner_portrait.js, `complexion`), a touch deeper than the arms, so the
    // neck does not read as a separate tube between the jaw and the collar. Linear-light tint.
    const neckSkin=faceMaterial.clone();
    neckSkin.color.multiply(new THREE.Color().setRGB(1.0,1.07,1.18));
    const napeTone=neckSkin.color.clone();
    if (detailed) {
      // Diffuse occlusion under the jaw and occiput, fading down to the collar.
      const tones=[], p=neck.attributes.position;
      for(let i=0;i<p.count;i++){
        const shade=THREE.MathUtils.smoothstep(p.getY(i),-.27,-.05);
        tones.push(1-.10*shade,1-.13*shade,1-.15*shade);
      }
      neck.setAttribute('color',new THREE.Float32BufferAttribute(tones,3));
      neckSkin.vertexColors=true;
    }
    const neckMesh=add(head, neck, neckSkin, 'neck');
    if(tailored){
      const skin=neckSkin.clone();skin.vertexColors=false;
      add(torso,throatPanel(THREE),skin,'throat');
    }
    const originalEyes = material('Eyes'); if (originalEyes) originalEyes.visible = false;
    // Adult, still stylised face: a broad brow and cheekbones that narrow to a firm round jaw (photo 03).
    const FACE = { cy: .07, cz: .045, rx: .443, ry: .58, rz: .413 };
    // Widen the mandibular angles below the cheek plane, retaining a rounded chin.
    const taper = v => 1 + .039*Math.exp(-(((v+.1)/.247)**2))
      + .178*Math.exp(-(((v+.815)/.298)**2));
    const faceGeometry = new THREE.SphereGeometry(1, 36, 26);
    const fp = faceGeometry.getAttribute('position');
    // Relief from the frontal portraits: a broad brow ridge, high cheekbones over soft hollows, deep-set
    // narrow eyes, and a square, firm chin. It is a z-displacement of the front of the sphere, a function of (x, y) only,
    // so the features placed with surface(x, y) below sit exactly on it.
    const G = (x, y, cx, cy, sx, sy) => Math.exp(-(((x - cx) / sx) ** 2 + ((y - cy) / sy) ** 2));
    const relief = (x, y) => .062 * G(Math.abs(x), y, .284, .018, .115, .095)   // cheekbones
      - .018 * (G(x, y, -.25, -.19, .1, .07) + G(x, y, .25, -.19, .1, .07))                         // cheek hollows
      + .031 * G(x, y, 0, .237, .36, .05)                                                              // brow ridge
      - .016 * (G(x, y, -.204, .15, .08, .05) + G(x, y, .204, .15, .08, .05))                       // eye sockets
      + .084 * G(x, y, 0, -.4, .215, .105) - .012 * G(x, y, 0, -.31, .13, .03)                         // chin and the groove above it
      + .024 * G(x, y, 0, -.43, .29, .07);                                                           // jaw line
    const skinColors = [];
    for (let i=0;i<fp.count;i++) {
      const vy = fp.getY(i), vz = fp.getZ(i);
      const vx = fp.getX(i) * taper(vy) * (1-.24*Math.max(0,-vz)*Math.max(0,-vy));
      // Flatten temporal planes and raise the rear mandibular angle toward the ear.
      fp.setX(i, vx);
      fp.setY(i, vy + .17*Math.max(0,-vz)*Math.max(0,-vy-.24));
      const px = vx * FACE.rx, py = FACE.cy + vy * FACE.ry, w = Math.max(0, Math.min(1, vz / .3));
      fp.setZ(i, vz*(1+.105*Math.max(0,-vz)) + relief(px, py) * w * w * (3 - 2 * w) / FACE.rz);
      // Front hemisphere only. The rear and all clothing sample the white margin.
      faceGeometry.attributes.uv.setXY(i, .5 + Math.atan2(vx, Math.max(0, vz)) / Math.PI, vz < -.1 ? 0 : (vy+1)/2);
      const cheekPlane = G(Math.abs(px), py, .28, .055, .125, .055)
        - .75*G(Math.abs(px), py, .314, -.102, .085, .105);
      const flush = .4*G(Math.abs(px),py,.276,-.04,.13,.13)+.4*G(px,py,0,-.09,.065,.06);
      const light = w * (.16 + .12 * G(px, py, 0, .05, .34, .42) + .093*cheekPlane);
      skinColors.push(1 + light + .053*w*flush, 1 + light * .92, 1 + light - .06*w*flush);
    }
    faceGeometry.setAttribute('color', new THREE.Float32BufferAttribute(skinColors, 3));
    faceGeometry.computeVertexNormals();
    const faceSkin = faceMaterial.clone(); faceSkin.vertexColors = true;
    const face = add(hp, faceGeometry, faceSkin, 'oval-face');
    face.scale.set(FACE.rx, FACE.ry, FACE.rz); face.position.set(0, FACE.cy, FACE.cz);
    const surface = (x,y) => {
      const v=(y-FACE.cy)/FACE.ry;
      return FACE.cz+FACE.rz*Math.sqrt(Math.max(0,1-v*v-(x/(FACE.rx*taper(v)))**2)) + relief(x, y);
    };
    const stroke = (points, radius, mat, name, lift = .006) => {
      const curve = new THREE.CatmullRomCurve3(points.map(([x,y]) =>
        new THREE.Vector3(x,y,surface(x,y)+lift)));
      add(hp,new THREE.TubeGeometry(curve,12,radius,5,false),mat,name);
    };
    const lidDetail=detailed && !new URLSearchParams(globalThis.location?.search).has('legacyLids');
    // Tapered, face-conforming cards. The lower edge is the lash line;
    // the upper band is the warm fold that follows it during a blink.
    function ribbon(sign, name, span, profile, widths, shades) {
      const pos=[], rgb=[], tris=[], n=14, stride=widths.length;
      for(let i=0;i<=n;i++){
        const t=i/n, x=sign*(span[0]+(span[1]-span[0])*t);
        const falloff=.09+.91*Math.sin(Math.PI*t)**.62;
        for(let j=0;j<stride;j++){
          const y=profile(t)+widths[j]*falloff;
          const z=surface(x,y)+(name==='lower-lid'
            ? .002+[-.009,.015,.027,.031][j]*falloff
            : .006+(.025-.004*j)*falloff);
          pos.push(x,y,z);
          rgb.push(...new THREE.Color(shades[j]).toArray());
          if(i<n && j+1<stride){
            const a=i*stride+j,b=a+stride;
            if(sign>0) tris.push(a,b,a+1,b,b+1,a+1);
            else tris.push(a,a+1,b,b,a+1,b+1);
          }
        }
      }
      const g=new THREE.BufferGeometry();
      g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
      g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
      g.setIndex(tris); g.computeVertexNormals();
      if(name==='lower-lid'){
        // Follow the cheek lighting across the short folded edge. Its
        // geometric normals alone would cast a dark crescent under the eye.
        const normal=new THREE.Vector3();
        for(let i=0;i<pos.length;i+=3){
          normal.set(pos[i],.58*(pos[i+1]-.07),pos[i+2]-.045).normalize();
          g.attributes.normal.setXYZ(i/3,normal.x,normal.y,normal.z);
        }
      }
      add(hp,g,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.96}),name);
    }
    const scleraMaterial = new THREE.MeshStandardMaterial({ color: 0xe8e1d6, roughness: .5 });
    const lipMaterial = new THREE.MeshStandardMaterial({ color: 0xc58f7c, roughness: .7 })   // muted skin-toned rose, barely darker than the face;
    for (const sign of [-1,1]) {
      // Narrow almond eyes: a pale sclera, a dark iris that the lids slightly cover, and a tiny catch-light.
      const x=sign*.204, y=.15, base=surface(x,y), yaw=sign*.49, nx=Math.sin(yaw), nz=Math.cos(yaw);
      const white=add(hp,new THREE.SphereGeometry(1,14,8),scleraMaterial,'eye-white');
      white.scale.set(.079,.027,.017); white.position.set(x,y,base+.004*nz); white.rotation.set(0,yaw,sign*.08);
      const iris=mergeColored([
        {geometry:new THREE.SphereGeometry(1,12,8), color:new THREE.Color(1,1,1)},
        {geometry:new THREE.SphereGeometry(1,8,5),color:new THREE.Color(.22,.19,.18),
          matrix:place(0,0,.84,0,0,0,.48,.65,.26)}
      ]);
      eyeMaterial.vertexColors=true;
      const eye=add(hp,iris,eyeMaterial,'almond-eye');
      eye.scale.set(.031,.023,.014); eye.position.set(x+nx*.011,y-.002,base+.011*nz); eye.rotation.set(0,yaw,0);
      const glint=add(hp,new THREE.SphereGeometry(.007,8,6),glintMaterial,'eye-glint');
      glint.position.set(x-.009+nx*.029,y+.006,base+.031*nz);
      ribbon(sign,'eyelid',[.124,.283],t=>.141+.01*t+.024*Math.sin(Math.PI*t),
        [-.003,.004,.009,.023],[0x422c25,0x35231b,0xb78066,0xe3b394]);
      ribbon(sign,'brow',[.104,.309],t=>.229+.023*Math.sin(Math.PI*t)-.011*t,
        [-.009,.002,.012],[0x573c30,0x332722,0x6a5041]);
      // A tapered wet margin, rolling into the cheek under the iris.
      if(lidDetail)ribbon(sign,'lower-lid',[.124,.283],t=>.141+.01*t-.017*Math.sin(Math.PI*t),
        [-.020,-.007,-.002,0],[0xeec09e,0xf0c19f,0xe1a185,0xb37a62]);
      else stroke([[sign*.263,.134],[sign*.278,.14],[sign*.29,.148]],.003,creaseMaterial,'smile-crinkle',.008);
    }
    // A continuous bridge with a soft triangular tip. Sink the perimeter into the cheek.
    const nose = new THREE.PlaneGeometry(.171,.326,12,16);
    const np = nose.attributes.position;
    const noseAt = (x,y) => surface(x,y) - .014
      + .073*G(x,y,0,.035,.045,.128) + .074*G(x,y,0,-.076,.054,.055)
      + .039*G(Math.abs(x),y,.062,-.09,.032,.029);
    for (let i=0;i<np.count;i++) {
      const x=np.getX(i), y=np.getY(i)+.018;
      np.setXYZ(i,x,y,noseAt(x,y) - .067*Math.max((Math.abs(x)/.0855)**8,(Math.abs(y-.018)/.163)**8));
    }
    nose.computeVertexNormals();
    // Match the wash on the surrounding skin and feather the highlight into the bridge.
    const noseSkin = faceMaterial.clone();
    noseSkin.color.multiplyScalar(1.13);
    const normal = new THREE.Vector3();
    for (let i=0;i<np.count;i++) {
      const x=np.getX(i), y=np.getY(i);
      normal.fromBufferAttribute(nose.attributes.normal,i)
        .lerp(new THREE.Vector3(x*2,y-.07,1), .33+.48*G(x,y,0,.11,.1,.09)).normalize();
      nose.attributes.normal.setXYZ(i,normal.x,normal.y,normal.z);
    }
    add(hp,nose,noseSkin,'nose');
    for (const sign of [-1,1]) {
      const nostril=add(hp,new THREE.SphereGeometry(1,8,6),smileMaterial,'nostril');
      nostril.scale.set(.012,.006,.009);
      nostril.position.set(sign*.049,-.11,noseAt(.049,-.11));
    }
    stroke([[-.156,-.201],[-.085,-.225],[-.035,-.226],[0,-.23],[.035,-.226],[.085,-.225],[.156,-.201]],.005,upperLipMaterial,'smile',.001);
    // Collapsed at rest. The two edges separate only during a close yawn.
    // Keep it inside the existing sparse eye-to-lip upload interval.
    const opening=new THREE.PlaneGeometry(.182,1,18,4);
    const mouthPoints=opening.attributes.position, tones=[];
    const palette=[0x814d40,0x432123,0x522627,0x8d4941,0xad6955];
    for(let i=0;i<mouthPoints.count;i++){
      const x=mouthPoints.getX(i);
      tones.push(...new THREE.Color(palette[Math.floor(i/19)]).toArray());
      mouthPoints.setXYZ(i,x,-.229,surface(x,-.229)-.018);
    }
    opening.setAttribute('color',new THREE.Float32BufferAttribute(tones,3));
    add(hp,opening,new THREE.MeshBasicMaterial({vertexColors:true}),'mouth-opening');
    mouthSurface=surface;
    const lip=add(hp,new THREE.SphereGeometry(1,12,8),lipMaterial,'lip');
    lip.scale.set(.093,.016,.012); lip.position.set(0,-.24,surface(0,-.24)-.004);
    // ---- Hair (photos 02, 03): short, dark, greying at the temples, with a real hairline, sideburns, the ears free and
    // a tapered nape. One scalp shell whose edge follows the hairline, per-strand colour and clump relief (procedural,
    // no texture), plus a few tapered locks that break the silhouette.
    const smooth01 = (e0, e1, x) => { const u = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return u * u * (3 - 2 * u); };
    const hairEdge = (az) => {   // polar angle (from the crown) where the hair ends, by azimuth (0 = straight ahead)
      const a = Math.abs(Math.atan2(Math.sin(az), Math.cos(az)));
      // Shallow M: round forelock, recessed corners, a short point at each temple.
      return .76 - .129*Math.exp(-(((a-.69)/.27)**2))
        + .66*smooth01(.72,1.36,a) + 1.01*smooth01(1.49,2.54,a) - .074*smooth01(2.78,3.14,a)
        + .214*Math.exp(-(((a-1.21)/.129)**2))
        + .032*Math.sin(19*az+.7) + .012*Math.sin(31*az);
    };
    // The shell and every painted lock follow the same scalp, including the
    // rolled-under edge. Swept ridges run with the grain from crown to temple.
    function scalp(az,u,lift=0) {
      const theta = hairEdge(az)*u, v = Math.cos(theta);
      const flow = az + .32*(1-u)*Math.sin(az) + .19*u;
      const ridge = .49*Math.cos(17*flow) + .32*Math.sin(31*flow+1) + .19*Math.cos(43*flow);
      // Cut the crown against the grain. At the fade, approach the actual skull
      // surface (including jaw taper) instead of rolling an unrelated ball inward.
      const crest = (1-smooth01(.3,.96,u))*(.081+.033*Math.sin(az+.7)*u+.016*ridge*u);
      const volume = 1.018+crest+lift-.054*smooth01(.935,1,u);
      const radial = Math.sin(theta), z = radial*Math.cos(az);
      return [.443*radial*Math.sin(az)*taper(v)*volume*(1-.24*Math.max(0,-z)*Math.max(0,-v)),
        .07+.58*(v*volume+.17*Math.max(0,-z)*Math.max(0,-v-.24)),
        .045+.413*z*volume*(1+.105*Math.max(0,-z))];
    }
    const rows=12, cols=78, positions=[], colors=[], indices=[];
    const scalpSkin=faceMaterial.color.clone().multiplyScalar(.92);
    const base=hairMaterial.color, tint=new THREE.Color();
    const silver=new THREE.Color(0xd3d1c7), charcoal=new THREE.Color(0x2b2928);
    function pigment(az,u){
      const a=Math.abs(Math.atan2(Math.sin(az),Math.cos(az)));
      const side=smooth01(.68,1.2,a)*(1-.94*smooth01(1.65,2.4,a));
      const grain=.5+.31*Math.sin(23*az+u*2)+.19*Math.sin(33*az-u);
      const grey=side*smooth01(.51,.81,u)*(.61+.06*grain);
      tint.copy(charcoal).lerp(silver,grey).multiplyScalar(.93+.14*grain);
      const fade=smooth01(.69+.15*(1-side)-.15*smooth01(2,2.7,a),.92,u);
      tint.lerp(scalpSkin,fade);
      return [tint.r/base.r,tint.g/base.g,tint.b/base.b];
    }
    for(let r=0;r<=rows;r++) for(let c=0;c<cols;c++){
      // Spend the last three rings on the hairline roll, where the silhouette changes.
      const az=2*Math.PI*c/cols, u=r<9 ? .8*r/9 : .8+.2*(r-9)/(rows-9);
      colors.push(...pigment(az,u));
      positions.push(...scalp(az,u));
      if(r<rows){
        const i=r*cols+c, j=r*cols+(c+1)%cols;
        indices.push(i,i+cols,j,j,i+cols,j+cols);
      }
    }
    const g = new THREE.BufferGeometry(); g.setIndex(indices);
    g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    g.computeVertexNormals();
    // Match the underlying skin normal at the clipping fringe.
    const fringe = g.attributes.normal, nape = new THREE.Vector3();
    for (let i=(rows-2)*cols;i<fringe.count;i++) {
      const j=i*3;
      nape.set(positions[j],.62*(positions[j+1]-.07),positions[j+2]-.045).normalize();
      fringe.setXYZ(i,nape.x,nape.y,nape.z);
    }
    const scalpMesh=add(hp,g,hairMaterial,'swept-side-part');
    if(detailed && !new URLSearchParams(globalThis.location?.search).has('legacyNape'))
      softenNape(THREE,hp,napeTone,neckMesh,face,scalpMesh);
    const outerHair=hairMaterial.clone();
    outerHair.side=THREE.DoubleSide;
    hairCards(THREE,scalp,pigment,detailed,(card,k,outer)=>{
      add(hp,card,outer ? outerHair : hairMaterial,'swept-lock-'+k);
    });
    for (const sign of [-1, 1]) {
      // Ears: a rim, a darker inner bowl and a lobe, tucked against the temporal plane.
      // A curled helix returns into the concha. Wider upper rim, narrow lobule.
      const ear = loft(6, 16, (t,a) => {
        const [x,r] = [[.39,0],[.422,.92],[.462,1],[.486,.86],[.476,.68],[.455,.53],[.451,0]][6*t];
        const y = r*Math.cos(a);
        return [sign*(x+.013*y), .063+.139*y, .006+sign*.078*r*Math.sin(a)*(1+.21*y)-.019*y];
      });
      add(hp,ear,faceMaterial,'ear');
      const inner = add(hp, new THREE.SphereGeometry(1, 9, 6), earMaterial, 'ear-inner');
      inner.scale.set(.012,.055,.031); inner.position.set(sign*.455,.053,.018);
      // A low antihelix folds around the darker ear canal, joining the rim
      // at the top and sinking into the lobule below.
      if (detailed) {
        const path=new THREE.CatmullRomCurve3([
          [.45,-.006,.015],[.466,.034,-.012],[.472,.1,-.022],
          [.474,.134,.003],[.464,.114,.032]
        ].map(([x,y,z])=>new THREE.Vector3(sign*x,y,z)));
        add(hp,new THREE.TubeGeometry(path,12,.010,5,false),faceMaterial,'antihelix');
      }
      const burn = add(hp, new THREE.SphereGeometry(1, 8, 6), new THREE.MeshStandardMaterial({color:0xaca9a0}), 'sideburn');   // a little body to the sideburn
      burn.scale.set(.013, .066, .028); burn.position.set(sign * .413, .168, .112); burn.rotation.set(0, sign * .3, sign * -.13);
      const lobe = add(hp, new THREE.SphereGeometry(1, 8, 6), faceMaterial, 'ear-lobe');
      lobe.scale.set(.036,.040,.038); lobe.position.set(sign*.429,-.039,.024);
    }

    // White baseball cap for walks outside (owner 12/22: 「出門散步時要帶白色帽子」; shape from photo 01): six-panel crown with a darker sweatband, a curved bill, a top button and a small
    // badge. It is its own mesh (not baked into the outfit) so avatar.setGear({ cap: false }) can take it off.
    {
      const k = 1.075, tall = .575, full = (t) => Math.sin(t) ** .78, edge = (az) => 1.36 - 0.13 * Math.cos(az);   // low at the back, up over the brow at the front
      const crownRows = 12, crownCols = 36, cpos = [], ccol = [], cidx = [];
      for (let r = 0; r <= crownRows; r++) for (let c = 0; c < crownCols; c++) {
        const az = 2 * Math.PI * c / crownCols, theta = edge(az) * r / crownRows;
        cpos.push(.462 * k * full(theta) * Math.sin(az), .10 + tall * Math.cos(theta), .045 + .444 * k * full(theta) * Math.cos(az));
        const seam = c % 6 === 0 && r > 1 ? 0.93 : 1, band = r > crownRows - 2 ? 0.93 : 1;
        ccol.push(seam * band, seam * band, seam * band);
        if (r < crownRows) {
          const a = r * crownCols + c, b = r * crownCols + (c + 1) % crownCols;
          cidx.push(a, a + crownCols, b, b, a + crownCols, b + crownCols);
        }
      }
      const crown = new THREE.BufferGeometry();
      crown.setAttribute('position', new THREE.Float32BufferAttribute(cpos, 3));
      crown.setAttribute('color', new THREE.Float32BufferAttribute(ccol, 3));
      crown.setIndex(cidx); crown.computeVertexNormals();
      // Bill: a curved visor fanned out from the front rim, drooping at the sides.
      const billCols = 24, billRows = 4, bpos = [], bidx = [];
      for (let i = 0; i <= billCols; i++) {
        const u = -1 + 2 * i / billCols, az = u * 0.78, theta = edge(az);
        const bx = .462 * k * full(theta) * Math.sin(az), by = .10 + tall * Math.cos(theta), bz = .045 + .444 * k * full(theta) * Math.cos(az);
        for (let j = 0; j <= billRows; j++) {
          const v = j / billRows, length = .38 * Math.sqrt(1 - u * u);
          bpos.push(bx + Math.sin(az) * length * v, by - .015 * v - .055 * v * v * (0.3 + 1.0 * u * u), bz + Math.cos(az) * length * v);
          if (i < billCols && j < billRows) { const a = i * (billRows + 1) + j; bidx.push(a, a + 1, a + billRows + 1, a + 1, a + billRows + 2, a + billRows + 1); }
        }
      }
      const bill = new THREE.BufferGeometry();
      bill.setAttribute('position', new THREE.Float32BufferAttribute(bpos, 3));
      bill.setIndex(bidx); bill.computeVertexNormals();
      const capWhite = new THREE.Color(0xf3f1eb), badgeColor = new THREE.Color(0xb23a34), buttonColor = new THREE.Color(0xe4e1d9);
      const badgeTheta = .86, badgeAt = (t) => [.462 * k * Math.sin(t) * 0, .10 + tall * Math.cos(t), .045 + .444 * k * full(t)];
      const [, badgeY, badgeZ] = badgeAt(badgeTheta);
      const capGeometry = mergeColored([
        { geometry: crown, color: capWhite },
        { geometry: bill, color: capWhite.clone().multiplyScalar(.97) },
        { geometry: new THREE.SphereGeometry(1, 8, 6), color: buttonColor, matrix: place(0, .10 + tall + .004, .045, 0, 0, 0, .04, .028, .04) },
        { geometry: new THREE.SphereGeometry(1, 10, 6), color: badgeColor, matrix: place(0, badgeY + .004, badgeZ + .004, badgeTheta - Math.PI / 2, 0, 0, .055, .03, .012) }
      ]);
      const capMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: .92, side: THREE.DoubleSide });
      const capMesh = new THREE.Mesh(capGeometry, capMaterial);
      capMesh.name = 'hike-cap'; capMesh.castShadow = capMesh.receiveShadow = true;
      hp.add(capMesh);
      gear.cap = capMesh;
    }

  }

  // Black hiking day pack (photos 01 and 02): a soft body lying along the back, a front pocket, side mesh
  // pockets with a bottle, a top handle, padded shoulder straps back to the lower corners and one buckled
  // strap across the front. Every strap point is laid on the shirt and takes the weights of the shirt
  // under it (aCarry 0); the body rides a bone of its own on the chest that lags a little (aCarry 1).
  let packBind = null;
  if (torso) {
    const colour = hex => new THREE.Color(hex);
    const ink = colour(0x26292f), side = colour(0x383c43), webbing = colour(0x17191d), mesh = colour(0x454a52),
      zip = colour(0x08090a), pull = colour(0x8d939b), plastic = colour(0x41464d), orange = colour(0xe2641f),
      steel = colour(0x93a3ae);
    // The shirt as it is worn, in torso space, with its smooth normals.
    torso.updateWorldMatrix(true, true);
    const intoTorso = torso.matrixWorld.clone().invert(), skin = [];
    for (const node of torso.children) {
      if (!/smooth-shirt-torso|breast-pocket|pocket-flap|placket/.test(node.name)) continue;
      const local = intoTorso.clone().multiply(node.matrixWorld), turn = new THREE.Matrix3().getNormalMatrix(local);
      const p = node.geometry.attributes.position, n = node.geometry.attributes.normal, index = node.geometry.index;
      for (let i = 0; i < index.count; i += 3) {
        const at = [0, 1, 2].map(k => index.getX(i + k));
        const tri = new THREE.Triangle(...at.map(v => new THREE.Vector3().fromBufferAttribute(p, v).applyMatrix4(local)));
        const normals = at.map(v => new THREE.Vector3().fromBufferAttribute(n, v).applyMatrix3(turn).normalize());
        const centre = tri.getMidpoint(new THREE.Vector3());
        skin.push({ tri, normals, centre, radius: Math.max(centre.distanceTo(tri.a), centre.distanceTo(tri.b), centre.distanceTo(tri.c)) });
      }
    }
    const near = new THREE.Vector3(), bary = new THREE.Vector3();
    // The nearest point of the cloth and the way out of it there.
    const onShirt = point => {
      let best = Infinity, found;
      const hit = new THREE.Vector3();
      for (const face of skin) {
        if (point.distanceTo(face.centre) - face.radius > best) continue;
        face.tri.closestPointToPoint(point, near);
        const d = near.distanceTo(point);
        if (d < best) { best = d; found = face; hit.copy(near); }
      }
      found.tri.getBarycoord(hit, bary);
      const out = new THREE.Vector3().addScaledVector(found.normals[0], bary.x).addScaledVector(found.normals[1], bary.y)
        .addScaledVector(found.normals[2], bary.z).normalize();
      if (out.x * hit.x + out.z * (hit.z - .035) < 0 && Math.abs(out.y) < .8) out.negate();
      return { at: hit, out };
    };
    // How far back the shirt reaches at (x, y).
    const ray = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(0, 0, 1)), struck = new THREE.Vector3();
    const backAt = (x, y) => {
      for (const reach of [1, .9, .75, .55, .3, 0]) {
        ray.origin.set(x * reach, Math.min(.82, Math.max(-.82, y)), -3);
        let z = Infinity;
        for (const { tri } of skin) if (ray.intersectTriangle(tri.a, tri.b, tri.c, false, struck)) z = Math.min(z, struck.z);
        if (z < Infinity) return z;
      }
      return -.25;
    };
    // The back as the pack feels it: it bridges the hollow of the waist instead of following it in.
    const rows = Array.from({ length: 33 }, (_, i) => -.8 + i * .05);
    const columns = [-.42, -.28, -.14, 0, .14, .28, .42];
    const depths = columns.map(x => rows.map(y => backAt(x, y)));
    const bridged = depths.map(list => list.map((z, i) => {
      const hull = Math.min(...list.slice(Math.max(0, i - 7), i + 8));
      return z * .3 + hull * .7;
    }).map((z, i, all) => Math.min(z, (all[Math.max(0, i - 1)] + z + all[Math.min(all.length - 1, i + 1)]) / 3)));
    const contact = (x, y) => {
      const u = Math.max(0, Math.min(columns.length - 1.001, (x + .42) / .14)), v = Math.max(0, Math.min(rows.length - 1.001, (y + .8) / .05));
      const i = Math.floor(u), j = Math.floor(v), mix = THREE.MathUtils.lerp;
      return mix(mix(bridged[i][j], bridged[i + 1][j], u - i), mix(bridged[i][j + 1], bridged[i + 1][j + 1], u - i), v - j) - .012;
    };
    const pieces = [];
    const straps = [];
    const add = (geometry, color, carry = 1, matrix) => {
      if (matrix) geometry.applyMatrix4(matrix);
      pieces.push({ geometry, color });
      const n = geometry.attributes.position.count;
      geometry.userData.carry ??= new Array(n).fill(carry);
    };
    // Cloth shading in the vertex colours, so black still shows its form in daylight.
    const shade = (geometry, tone) => {
      geometry.computeVertexNormals();
      const p = geometry.attributes.position, n = geometry.attributes.normal, colors = [];
      for (let i = 0; i < p.count; i++) {
        const k = tone(p.getX(i), p.getY(i), p.getZ(i), n.getY(i), n.getZ(i), i);
        colors.push(k, k, k);
      }
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      return geometry;
    };
    const daylight = (x, y, z, ny) => 1 + .42 * ny + .09 * Math.sin(17 * y + 9 * x) * Math.sin(11 * x - 5 * y) - .12 * THREE.MathUtils.smoothstep(-y, .3, .55);

    // The body: 0.80 wide (28 cm), 1.26 high (44 cm), up to 0.43 deep (15 cm), heavier low down.
    const LOW = -.56, HIGH = .70;
    const half = t => .40 * (1 - .14 * t) * Math.pow(rounded(t, .13, .2), .55);
    const deep = t => .40 * (1 + .14 * Math.exp(-(((t - .25) / .2) ** 2)) - .2 * t) * Math.pow(rounded(t, .12, .24), .7);
    // A point of the outer face at height y, u from -1 (his right) to 1.
    const outer = (u, y, lift = 0) => {
      const t = Math.max(0, Math.min(1, (y - LOW) / (HIGH - LOW))), x = half(t) * u;
      return new THREE.Vector3(x, y, contact(0, y) - deep(t) * Math.pow(Math.max(0, 1 - Math.abs(u) ** 3), 1 / 3) - lift);
    };
    const body = loft(12, 18, (t, a) => {
      const [u, v] = squircle(a, 3), y = LOW + (HIGH - LOW) * t, x = half(t) * u, near = contact(x, y), far = contact(0, y) - deep(t);
      const w = (1 + v) / 2;   // 0 on the outer face, 1 against the back
      const fold = (1 - w) * (.014 * Math.sin(21 * y + 4 * u) * Math.exp(-(((t - .3) / .22) ** 2)) + .008 * Math.sin(9 * u + 6 * y));
      return [x, y - .025 * Math.exp(-((t / .2) ** 2)) * (1 - u * u), Math.min(near, far + (near - far) * w) - fold];
    });
    add(shade(body, (x, y, z, ny) => daylight(x, y, z, ny) * (Math.abs(x) > .31 ? side.r / ink.r : 1)), ink);
    const line = (points, width, color, lift = .012) => {
      const curve = new THREE.CatmullRomCurve3(points.map(([u, y]) => outer(u, y, lift)));
      add(new THREE.TubeGeometry(curve, 18, width, 3), color);
    };
    // Main compartment zip, arching over the top.
    line([[-.86, -.12], [-.82, .3], [-.5, .55], [0, .62], [.5, .55], [.82, .3], [.86, -.12]], .012, zip);
    for (const u of [-.86, .86]) { const p = outer(u, -.14, .035); add(new THREE.BoxGeometry(.028, .07, .018), pull, 1, place(p.x, p.y, p.z)); }
    // Front pocket, standing proud of the lower half, with its own zip.
    const front = loft(6, 12, (t, a) => {
      const [u, v] = squircle(a, 3.2), y = -.45 + .58 * t, e = Math.pow(rounded(t, .16, .16), .6);
      const skinAt = outer(u * .7 * e, y);
      return [skinAt.x, y, skinAt.z + .03 - Math.max(0, -v) * .11 * e];
    });
    add(shade(front, daylight), side);
    const lip = [-.6, -.3, 0, .3, .6].map(u => { const p = outer(u, .03, .098 - .03 * Math.abs(u)); return p; });
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(lip), 10, .011, 3), zip);
    add(new THREE.BoxGeometry(.03, .07, .018), pull, 1, place(lip[3].x, lip[3].y - .04, lip[3].z - .014));
    // Side pockets of stretch mesh, open at the top; a bottle stands in the right one.
    for (const sign of [-1, 1]) {
      const at = -.36, x = sign * half((at - LOW) / (HIGH - LOW)) * .93, z = contact(x, at) - .21;
      const pocket = new THREE.CylinderGeometry(.105, .085, .34, 10, 2, true);
      add(shade(pocket, (px, py, pz, ny, nz, i) => (i % 2 ? .72 : 1.12) * (py > .15 ? .6 : 1)), mesh, 1, place(x, at, z, 0, 0, 0, .9, 1, 1.25));
    }
    {
      const x = -half(.16) * .95, z = contact(x, -.25) - .21;
      add(new THREE.CylinderGeometry(.075, .075, .40, 10), steel, 1, place(x, -.27, z, 0, 0, .04));
      add(new THREE.CylinderGeometry(.05, .062, .08, 8), zip, 1, place(x - .009, -.035, z, 0, 0, .04));
    }
    // Top handle.
    {
      const z = contact(0, .62) - .12;
      add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-.11, .66], [-.07, .76], [0, .785], [.07, .76], [.11, .66]]
        .map(([x, y]) => new THREE.Vector3(x, y, z))), 10, .022, 4), webbing);
    }

    // A strap laid on the shirt along `guide`; each corner of its section finds the cloth for itself.
    const strap = (guide, width, thick, steps, color, ends = 0) => {
      const curve = new THREE.CatmullRomCurve3(guide.map(([x, y, z]) => new THREE.Vector3(x, y, z)), false, 'centripetal');
      let path = Array.from({ length: steps + 1 }, (_, i) => onShirt(curve.getPoint(i / steps)));
      let line3 = path.map(p => p.at.clone().addScaledVector(p.out, .02));
      for (let pass = 0; pass < 2; pass++) line3 = line3.map((p, i) => i && i < steps
        ? p.clone().multiplyScalar(2).add(line3[i - 1]).add(line3[i + 1]).multiplyScalar(.25) : p);
      const positions = [], indices = [], carry = [], colors = [], along = new THREE.Vector3(), across = new THREE.Vector3();
      for (let i = 0; i <= steps; i++) {
        const c = onShirt(line3[i]);
        along.copy(line3[Math.min(steps, i + 1)]).sub(line3[Math.max(0, i - 1)]).normalize();
        across.crossVectors(along, c.out).normalize();
        const w = typeof width === 'function' ? width(i / steps) : width, h = typeof thick === 'function' ? thick(i / steps) : thick;
        // Section: two under corners on the cloth and a narrower padded top.
        for (const [s, lift, tone] of [[-.5, .006, .8], [.5, .006, .8], [.34, .006 + h, 1.4], [-.34, .006 + h, 1.4]]) {
          const under = onShirt(c.at.clone().addScaledVector(across, s * w).addScaledVector(c.out, .02));
          const p = under.at.addScaledVector(under.out, lift);
          positions.push(p.x, p.y, p.z);
          colors.push(tone, tone, tone);
          const fromEnd = Math.min(i, steps - i);
          carry.push(ends && fromEnd < ends ? 1 - fromEnd / ends : 0);
        }
        if (i < steps) for (let j = 0; j < 4; j++) {
          const a = i * 4 + j, b = i * 4 + (j + 1) % 4;
          indices.push(a, a + 4, b, b, a + 4, b + 4);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setIndex(indices);
      g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      g.computeVertexNormals();
      g.userData.carry = carry;
      straps.push({ start: pieces.reduce((n, piece) => n + piece.geometry.attributes.position.count, 0), steps });
      add(g, color);
      return path;
    };
    for (const s of [-1, 1]) {
      // Padded shoulder strap: out of the top of the pack, over the shoulder, down the chest.
      strap([[s * .19, .62, -.55], [s * .27, .80, -.40], [s * .31, .98, 0], [s * .31, .78, .45], [s * .30, .48, .60], [s * .32, .16, .55], [s * .37, -.10, .45]],
        t => .15 - .03 * THREE.MathUtils.smoothstep(t, .75, 1), .036, 26, ink, 4);
      // Thin webbing from its end, under the arm, back to the lower corner of the pack.
      strap([[s * .37, -.10, .45], [s * .44, -.25, .22], [s * .46, -.36, 0], [s * .40, -.44, -.22], [s * .30, -.47, -.42]], .06, .014, 12, webbing, 0);
    }
    // The strap across the front, with its buckle and the loose end.
    strap([[-.36, -.09, .48], [-.18, -.11, .55], [0, -.12, .58], [.18, -.11, .55], [.36, -.09, .48]], .065, .014, 14, webbing);
    const buckle = onShirt(new THREE.Vector3(0, -.12, .6)).at;
    add(new THREE.BoxGeometry(.12, .085, .03), plastic, 0, place(0, buckle.y, buckle.z + .03));
    strap([[.09, -.14, .55], [.10, -.22, .55], [.12, -.31, .55]], .032, .008, 4, webbing);
    const clip = onShirt(new THREE.Vector3(.31, .56, .6));
    add(new THREE.BoxGeometry(.05, .10, .028), orange, 0, place(clip.at.x, clip.at.y, clip.at.z + .058));

    const carry = pieces.flatMap(piece => piece.geometry.userData.carry);
    const geometry = mergeColored(pieces);
    geometry.setAttribute('aCarry', new THREE.Float32BufferAttribute(carry, 1));
    geometry.userData.straps = straps;   // four vertices a step; the first two lie on the cloth
    const packMesh = new THREE.SkinnedMesh(geometry, new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: .72, side: THREE.DoubleSide }));
    packMesh.name = 'hike-pack'; packMesh.castShadow = packMesh.receiveShadow = true;
    packMesh.frustumCulled = false;
    torso.add(packMesh);
    gear.pack = packMesh;
  }

  // Bake every outfit piece (rigid ones on torso, head, hands and feet, and the skinned
  // sleeves and trousers) into ONE skinned, vertex-coloured mesh. Rigid pieces get weight 1
  // on the bone they used to hang from, so they move exactly as before. Colour and roughness
  // of each source material are baked into vertex attributes (aRough, aGlow for the unlit
  // eye glints); two-sided pieces become front and back copies. userData.parts keeps the
  // name, bone, source colour and ranges of every piece.
  if (torso) {
    const pieces = [];
    normalized.traverse((node) => { if (node.isMesh && node.name.startsWith('outfit-') && node.parent) pieces.push(node); });
    torso.updateWorldMatrix(true, true);
    const toTorso = new THREE.Matrix4().copy(torso.matrixWorld).invert();
    const boneList = [torso], boneSlot = (joint) => {
      let at = boneList.indexOf(joint); if (at < 0) { at = boneList.length; boneList.push(joint); } return at;
    };
    const positions = [], normals = [], colors = [], rough = [], glow = [], skinIndices = [], skinWeights = [], indices = [], parts = [];
    const tint = new THREE.Color(), portraitUV = [], sewn = [];
    const shirtPanel = /^outfit-(smooth-shirt-torso|collar|collar-leaf|breast-pocket.*|pocket-flap|placket)$/;
    const shoulders = [bone(/^upperarm[._]?r$/i), bone(/^upperarm[._]?l$/i)];
    // A shoulder blade translates the fabric before the upper arm rotates.
    // Give only the outer yoke that translation, without twisting the collar.
    // These two anchors stay identical to the torso outside shoulder rolls.
    const yokes = tailored && shoulders.every(Boolean) && ['r','l'].map(side => {
      const anchor = new THREE.Bone();
      anchor.name = 'shirt-yoke-' + side;
      torso.add(anchor);
      anchor.updateWorldMatrix(true, false); // take the same bind transform as the torso
      return boneSlot(anchor);
    });
    // Right arm first, like the yokes: index 0 is the right side.
    const swings = tailored && ['r','l'].map(side => {
      const upper = bone(new RegExp(`^upperarm[._]?${side}$`, 'i')), lower = bone(new RegExp(`^lowerarm[._]?${side}$`, 'i'));
      return upper && lower && [...SHARES.map((share, i) => boneSlot(swingBone(THREE, torso, upper, lower, share, `shirt-swing-${side}-${i}`))),
        // The underarm rides up on a shrug and follows a little of a forward
        // reach too. A stationary underarm leaves a pointed fold at the back.
        boneSlot(swingBone(THREE, torso, upper, lower, .05, `shirt-lift-${side}`, LIFT))];
    });
    // Skin weights of the torso cloth, which the armhole edge of each sleeve copies exactly.
    const panelWeights = (x, y) => {
      // Only the yoke, above the armpit, moves with the shoulder: the side of the shirt stays put.
      const pull = .15 * THREE.MathUtils.smoothstep(Math.abs(x), .26, .53) * THREE.MathUtils.smoothstep(y, .38, .68);
      const glide = yokes ? pull * 3.55 : 0, side = Number(x > 0);
      // Under a raised arm the ribs side of the shirt rides up a little, fading out ~18 cm below the armpit.
      const rise = swings && swings[side] ? Math.min(1 - pull - glide, THREE.MathUtils.smoothstep(Math.abs(x), .24, .44)
        * THREE.MathUtils.smoothstep(y, -.12, .36) * (1 - THREE.MathUtils.smoothstep(y, .45, .66))) : 0;
      return [[0, 1 - pull - glide - rise], [boneSlot(shoulders[side]), pull], [yokes ? yokes[side] : 0, glide],
        [rise ? swings[side][3] : 0, rise]];
    };
    let shirtBind;
    const sleeveAt = (geometry, v) => new THREE.Vector3().fromBufferAttribute(geometry.attributes.position, v);
    const joints = shoulders.every(Boolean) && shoulders.map(joint => torso.worldToLocal(joint.getWorldPosition(new THREE.Vector3())));
    const push = (geometry, mesh, lookup, flip) => {
      const sleeve = yokes && /^outfit-continuous-sleeve-([lr])$/.exec(mesh.name);
      const source = mesh.material, base = positions.length / 3;
      const p = geometry.attributes.position, n = geometry.attributes.normal, c = geometry.attributes.color;
      const si = geometry.attributes.skinIndex, sw = geometry.attributes.skinWeight;
      for (let i = 0; i < p.count; i++) {
        if (sleeve && i < sleeveSides && mesh.userData.armhole)
          sewn.push([base+i, mesh.userData.armhole[i], base, i]);
        if (mesh.name === 'outfit-oval-face') portraitUV.push(geometry.attributes.uv.getX(i), geometry.attributes.uv.getY(i));
        else portraitUV.push(0, 0);
        positions.push(p.getX(i), p.getY(i), p.getZ(i));
        normals.push(flip ? -n.getX(i) : n.getX(i), flip ? -n.getY(i) : n.getY(i), flip ? -n.getZ(i) : n.getZ(i));
        if (source.vertexColors && c) tint.setRGB(c.getX(i), c.getY(i), c.getZ(i)).multiply(source.color); else tint.copy(source.color);
        if (/^outfit-(ear|ear-lobe|nose)$/.test(mesh.name)) {
          tint.g*=.94; tint.b*=.92;
        }
        colors.push(tint.r, tint.g, tint.b);
        const nape=geometry.attributes.napeSkin?.getX(i) || 0;
        rough.push(source.isMeshBasicMaterial ? 1 : THREE.MathUtils.lerp(source.roughness,faceMaterial.roughness,nape));
        glow.push(source.isMeshBasicMaterial ? 1 : 0);
        if (si) {
          const ix = [si.getX(i), si.getY(i), si.getZ(i), si.getW(i)], wx = [sw.getX(i), sw.getY(i), sw.getZ(i), sw.getW(i)];
          const side = sleeve && Number(sleeve[1]==='l');
          const fitted = sleeve && swings && swings[side] && (() => {
            const ring = Math.floor(i/sleeveSides), v = mesh.userData.armhole?.[i % sleeveSides];
            if (v === undefined) return null;
            const edge = panelWeights(shirtBind.getX(v), shirtBind.getY(v)).filter(([,w]) => w > 0);
            // Rings lie evenly spaced along the cloth (stitchSleeve), so the ring number is the distance.
            const under = 1 - THREE.MathUtils.smoothstep(shirtBind.getY(v), .42, .70);
            return sleeveWeights(ring, edge, under, ring / SWING_RINGS, swings[side], boneSlot(lookup[1]), boneSlot(lookup[ix[2]]), boneSlot(lookup[3]), wx);
          })();
          if (fitted) {
            for (let k = 0; k < 4; k++) { skinIndices.push(fitted[k]?.[1] > 0 ? fitted[k][0] : 0); skinWeights.push(fitted[k]?.[1] || 0); }
          } else if (sleeve && wx[0] && !wx[3]) {
            const guide = yokes[Number(sleeve[1]==='l')];
            const share = wx[0] * THREE.MathUtils.smoothstep(Math.floor(i/sleeveSides), 1, 9);
            skinIndices.push(0, boneSlot(lookup[ix[1]]), boneSlot(lookup[ix[2]]), guide);
            skinWeights.push(wx[0]-share, wx[1], wx[2], share);
          } else {
            for (let k = 0; k < 4; k++) { skinIndices.push(wx[k] > 0 ? boneSlot(lookup[ix[k]]) : 0); skinWeights.push(wx[k]); }
          }
        } else if (shirtPanel.test(mesh.name) && shoulders.every(Boolean)) {
          // A little sleeve tension lifts the outer yoke. Keep the collar and hem fixed.
          for (const [slot, w] of panelWeights(p.getX(i), p.getY(i))) { skinIndices.push(w > 0 ? slot : 0); skinWeights.push(w); }
        } else if (mesh.name === 'outfit-neck') {
          const w = THREE.MathUtils.smoothstep(p.getY(i), tailored ? .93 : .85, tailored ? 1.23 : 1.11);
          const neck = bone(/^neck$/i);
          const side = bone(new RegExp('^shoulder[._]?' + (p.getX(i)>0?'l':'r') + '$','i'));
          const share = tailored && side ? (1-w)*.24*THREE.MathUtils.smoothstep(p.getY(i),.77,.9)*THREE.MathUtils.smoothstep(Math.abs(p.getX(i)),.10,.28) : 0;
          const nw=neck && tailored ? (1-w-share)*THREE.MathUtils.smoothstep(p.getY(i),.88,1.08)*.65 : 0;
          skinIndices.push(0,boneSlot(lookup),share?boneSlot(side):0,nw?boneSlot(neck):0);
          skinWeights.push(1-w-share-nw,w,share,nw);
        } else {
          skinIndices.push(boneSlot(lookup), 0, 0, 0); skinWeights.push(1, 0, 0, 0);
        }
      }
      const index = geometry.index;
      for (let i = 0; i < index.count; i += 3) {
        const a = index.getX(i) + base, b = index.getX(i + 1) + base, d = index.getX(i + 2) + base;
        if (flip) indices.push(a, d, b); else indices.push(a, b, d);
      }
      return p.count;
    };
    const shirtPiece = pieces.find(mesh => mesh.name === 'outfit-smooth-shirt-torso');
    if (shirtPiece) {
      // The armhole edge copies the weights of these lathe vertices, in torso space.
      shirtPiece.updateMatrix();
      shirtBind = shirtPiece.geometry.attributes.position.clone().applyMatrix4(shirtPiece.matrix);
      if (tailored) cutArmholes(shirtPiece.geometry, shirtPiece.geometry.attributes.position.count / 25);
    }
    for (const mesh of pieces) {
      const parent = mesh.parent, skinned = mesh.isSkinnedMesh;
      const geometry = mesh.geometry.clone();
      if (!skinned) {
        mesh.updateMatrix(); parent.updateWorldMatrix(true, false);
        geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(toTorso, parent.matrixWorld).multiply(mesh.matrix));
      }
      let joint = parent; while (joint && !joint.isBone) joint = joint.parent;
      const lookup = skinned ? mesh.skeleton.bones : joint;
      const vertexStart = positions.length / 3, indexStart = indices.length;
      const count = push(geometry, mesh, lookup, false);
      // Blend across the finger joints over a short length of shaft. The
      // stitched ring is shared and has equal weight on either side.
      const fingerPart = /^outfit-finger-([lr]-[0-3])-([abc])$/.exec(mesh.name);
      const thumbPart = /^outfit-thumb-([lr])$/.exec(mesh.name);
      const blendHandVertex = (i, a, b, w) => {
        const at = (vertexStart+i)*4;
        skinIndices[at] = boneSlot(a); skinIndices[at+1] = boneSlot(b);
        skinIndices[at+2] = 0; skinIndices[at+3] = 0;
        skinWeights[at] = 1-w; skinWeights[at+1] = w;
        skinWeights[at+2] = 0; skinWeights[at+3] = 0;
      };
      if (/^outfit-(smooth-hand|hand-fingers)-[lr]$/.test(mesh.name)) {
        const side=mesh.name.slice(-1), palm=bone(new RegExp(`^palm[._]?${side}$`,'i'));
        const digits=[];
        palm.traverse(b=>{const m=/^fseg-[lr]-(\d)-a$/.exec(b.name);if(m)digits[+m[1]]=b;});
        const local=mesh.geometry.attributes.position, inv=palm.matrixWorld.clone().invert();
        for(let i=0;i<count;i++){
          const p=new THREE.Vector3().fromBufferAttribute(geometry.attributes.position,i)
            .applyMatrix4(torso.matrixWorld).applyMatrix4(inv);
          const amount=.5*THREE.MathUtils.smoothstep(p.y,.195,.258);
          if(!amount || digits.length!==4)continue;
          const near=digits.map(b=>{
            const q=palm.worldToLocal(b.getWorldPosition(new THREE.Vector3()));
            return [b,Math.exp(-(((p.x-q.x)/.026)**2))];
          }).sort((a,b)=>b[1]-a[1]).slice(0,3);
          const sum=near.reduce((n,e)=>n+e[1],0)||1, at=(vertexStart+i)*4;
          skinIndices[at]=boneSlot(palm);skinWeights[at]=1-amount;
          for(let k=0;k<3;k++){
            skinIndices[at+k+1]=boneSlot(near[k][0]);
            skinWeights[at+k+1]=amount*near[k][1]/sum;
          }
        }
      }
      if (/^outfit-(smooth-hand|hand-fingers|finger-[lr]-[0-3]-a)/.test(mesh.name)) {
        const side=/-(?:([lr]))(?:-|$)/.exec(mesh.name)?.[1];
        const palm=side && bone(new RegExp(`^palm[._]?${side}$`,'i'));
        if(palm){
          const inv=palm.matrixWorld.clone().invert();
          const toPalm=inv.clone().multiply(torso.matrixWorld);
          const normalToTorso=toPalm.clone().invert();
          normalToTorso.setPosition(0,0,0);
          for(let i=0;i<count;i++){
            const p=new THREE.Vector3().fromBufferAttribute(geometry.attributes.position,i).applyMatrix4(toPalm);
            const w=THREE.MathUtils.smoothstep(p.y,.18,.23)*(1-THREE.MathUtils.smoothstep(p.y,.245,.265));
            if(!w)continue;
            const n=new THREE.Vector3(p.x*2,0,p.z>=0?1:-1).transformDirection(normalToTorso);
            const at=(vertexStart+i)*3, old=new THREE.Vector3(normals[at],normals[at+1],normals[at+2]);
            old.lerp(n,w*.85).normalize();
            normals[at]=old.x;normals[at+1]=old.y;normals[at+2]=old.z;
          }
        }
      }
      if (fingerPart) {
        const joint = mesh.parent, next = joint.children.find(b => b.isBone && /^fseg-/.test(b.name));
        const pos = mesh.geometry.attributes.position;
        let length = 0;
        for (let i=0;i<count;i++) length = Math.max(length,pos.getY(i));
        for (let i=0;i<count;i++) {
          const t = pos.getY(i)/length;
          const start = 1-THREE.MathUtils.smoothstep(t,0,.32);
          const end = next ? THREE.MathUtils.smoothstep(t,.68,1) : 0;
          if (start>0) blendHandVertex(i,joint.parent,joint,1-.5*start);
          else if (end>0) blendHandVertex(i,joint,next,.5*end);
        }
      } else if (thumbPart) {
        const side=thumbPart[1], palm=bone(new RegExp(`^palm[._]?${side}$`,'i'));
        for (let i=0;i<count;i++) {
          const t=Math.floor(i/8)/8;
          blendHandVertex(i,palm,mesh.parent,THREE.MathUtils.smoothstep(t,.05,.48));
        }
      }
      const doubleSided = mesh.material.side === THREE.DoubleSide;
      if (doubleSided) push(geometry, mesh, lookup, true);
      parts.push({
        name: mesh.name, bone: skinned ? 'skinned' : joint.name, skinned, vertexStart, vertexCount: count,
        indexStart, indexCount: indices.length - indexStart, doubleSided,
        color: mesh.material.color.getHex(), roughness: mesh.material.isMeshBasicMaterial ? 1 : mesh.material.roughness,
        unlit: !!mesh.material.isMeshBasicMaterial, rolled: !!mesh.geometry.userData.rolled,
        position: skinned ? null : mesh.position.toArray(), geometryType: mesh.geometry.type
      });
      geometry.dispose();
    }
    // Stitch each two adjacent shafts to ONE indexed ring. This ring is carried
    // by the distal joint, so it stays closed even at full knuckle flexion.
    for (const p of parts) {
      const finger=/^outfit-finger-([lr]-[0-3])-([ab])$/.exec(p.name);
      if(!finger)continue;
      const next=parts.find(q=>q.name==='outfit-finger-'+finger[1]+'-'+(finger[2]==='a'?'b':'c'));
      const shared=next.vertexStart+next.vertexCount-10;
      for(let i=p.indexStart;i<p.indexStart+p.indexCount;i++){
        const offset=indices[i]-p.vertexStart;
        if(offset<10)indices[i]=shared+offset;
      }
    }
    normalized.userData.twists = addTwist(THREE, bone, parts, sleeveSides, skinIndices, skinWeights, boneList, boneSlot);
    // The pack straps are weighted as the shirt under them, so they are skinned along with it here.
    const clothCount = positions.length / 3, packAt = gear.pack?.geometry.attributes.position;
    for (let i = 0; i < (packAt?.count || 0); i++) {
      positions.push(packAt.getX(i), packAt.getY(i), packAt.getZ(i));
      const mine = shoulders.every(Boolean) ? panelWeights(packAt.getX(i), packAt.getY(i)) : [[0, 1], [0, 0], [0, 0], [0, 0]];
      for (const [slot, w] of mine) { skinIndices.push(w > 0 ? slot : 0); skinWeights.push(w); }
    }
    addSpine(THREE, torso, positions, skinIndices, skinWeights, boneSlot);
    if(hems.length===2){
      const base=torso.getObjectByName('spine-base'), slots=hems.map(h=>{h.flex=0;base.add(h);h.updateWorldMatrix(true,false);return boneSlot(h)});
      skirt.name='bib';base.add(skirt);skirt.position.set(0,-.85,.4);
      skirt.updateWorldMatrix(true,false);boneSlot(skirt);
      const smooth=THREE.MathUtils.smoothstep;
      const a=parts.find(p=>p.name==='outfit-smooth-shirt-torso');
      for(let i=a.vertexStart;i<a.vertexStart+a.vertexCount;i++){
        const x=positions[i*3],y=positions[i*3+1],z=positions[i*3+2];
        if(y>-.40||z<.09)continue;
        const k=smooth(-y,.22,.86)*smooth(z,.10,.32)*(.79+.21*smooth(Math.abs(x),0,.24));
        const side=smooth(x,-.19,.19),w=skinWeights[4*i]*k;
        skinIndices[4*i+2]=slots[0];skinWeights[4*i+2]=w*side;
        skinIndices[4*i+3]=slots[1];
        skinWeights[4*i+3]=w*(1-side);
        skinWeights[4*i]*=1-k;
      }
    }
    if (packAt) {
      const bob = boneSlot(packBone(THREE, torso)), carried = gear.pack.geometry.attributes.aCarry;
      const slots = skinIndices.splice(clothCount * 4), weights = skinWeights.splice(clothCount * 4);
      positions.length = clothCount * 3;
      for (let i = 0; i < packAt.count; i++) {
        const share = carried.getX(i), list = [0, 1, 2, 3].map(k => [slots[i * 4 + k], weights[i * 4 + k]]).sort((a, b) => b[1] - a[1]).slice(0, 3);
        const sum = list.reduce((n, [, w]) => n + w, 0) || 1;
        list.push([bob, share]);
        for (let k = 0; k < 3; k++) list[k][1] *= (1 - share) / sum;
        for (let k = 0; k < 4; k++) { slots[i * 4 + k] = list[k][1] > 0 ? list[k][0] : 0; weights[i * 4 + k] = list[k][1]; }
      }
      gear.pack.geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(slots, 4));
      gear.pack.geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
    }
    const merged = new THREE.BufferGeometry();
    merged.setAttribute('uv', new THREE.Float32BufferAttribute(portraitUV, 2));
    merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    merged.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    merged.setAttribute('aRough', new THREE.Float32BufferAttribute(rough, 1));
    merged.setAttribute('aGlow', new THREE.Float32BufferAttribute(glow, 1));
    merged.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
    merged.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
    merged.setIndex(indices);
    const material = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 1 });
    // A shared white texel survives failed loads and early toon material creation.
    // Trilinear mip selection fades the wash to flat vertex colour at distance.
    if (head && typeof Image !== 'undefined' && typeof document !== 'undefined' && !new URLSearchParams(globalThis.location?.search).has('flatFace')) {
      const white = document.createElement('canvas');
      white.width = white.height = 1;
      const ctx = white.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, 1, 1);
        const map = material.map = new THREE.CanvasTexture(white);
        map.colorSpace = THREE.SRGBColorSpace;
        const image = new Image();
        // WebGL2 allocates immutable storage for the 1x1 fallback on first draw.
        // Release it before uploading the larger wash, preserving shared map identity.
        image.onload = () => { map.dispose(); map.image = image; map.needsUpdate = true; };
        image.src = new URL('./assets/owner-wash.webp', import.meta.url).href;
      }
    }
    // Body grain uses bind-space coordinates so it sticks to the cloth and scalp.
    // Reuse the portrait distance and one draw. No new texture or frame uploads.
    const grain = { value: 0 };
    if (detailed) {
      const mask = new Uint8Array(positions.length/3);
      for (const part of parts) {
        const kind = part.name.startsWith('outfit-swept-lock-') ? 3 : part.name === 'outfit-swept-side-part' ? 2
          : part.name === 'outfit-smooth-shirt-torso' || part.name.startsWith('outfit-continuous-sleeve-') ? 1 : 0;
        if (!kind) continue;
        for (let i=part.vertexStart; i<part.vertexStart+part.vertexCount*(part.doubleSided?2:1); i++) {
          if (kind===1 && home && colors[3*i]>colors[3*i+1]) continue; // bare forearm
          // Store the 2x6 ribbon coordinate in the existing byte. Decode
          // before interpolation so the portrait UV and draw count stay intact.
          mask[i]=kind===3 ? 3+(i-part.vertexStart)%part.vertexCount : kind;
        }
      }
      merged.setAttribute('bodyRegion',new THREE.BufferAttribute(mask,1));
    }
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aRough;\nattribute float aGlow;\nattribute vec4 aShirtFollow;\nvarying float vRough;\nvarying float vGlow;')
        .replace('#include <skinnormal_vertex>', `
          #include <skinnormal_vertex>
          objectNormal = normalize(mix(objectNormal, aShirtFollow.xyz, aShirtFollow.w));`)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRough = aRough; vGlow = aGlow;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vRough;\nvarying float vGlow;')
        .replace('#include <map_fragment>', `#include <map_fragment>
          #ifdef USE_MAP
            vec2 cheek = (vec2(abs(vMapUv.x-.5),vMapUv.y)-vec2(.214,.414))/vec2(.18,.18);
            float wash = 1.0-smoothstep(.35,1.25,length(cheek));
            diffuseColor.rgb = mix(diffuseColor.rgb,vec3(1.0),.60*wash);
          #endif`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(vRough, 0.04, 1.0);')
        .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, diffuseColor.rgb, vGlow);\n#include <opaque_fragment>');
      if (!detailed) return;
      shader.uniforms.bodyDetail = grain;
      shader.vertexShader = 'attribute float bodyRegion; varying vec4 vBody; varying vec3 vFiber;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>', `#include <begin_vertex>
          vBody = vec4(position,bodyRegion);
          if (bodyRegion == 255.0) {
            vBody.w = 1.25;
          } else if (bodyRegion == 254.0) {
            vBody.w = 1.26;
          } else if (bodyRegion > 2.5) {
            float id = bodyRegion-3.0;
            vBody = vec4(mod(id,2.0), floor(id*.5)*.2, 0., 3.);
          }`);
      // Transport the comb direction with the head, including turns and nods.
      shader.vertexShader=shader.vertexShader.replace('#include <skinnormal_vertex>', `#include <skinnormal_vertex>
        vec3 comb = vec3(0.23,-1.0,-0.14);
        #ifdef USE_SKINNING
          comb = mat3(skinMatrix)*comb;
        #endif
        vFiber = normalMatrix*comb;`);
      shader.fragmentShader = 'uniform float bodyDetail; varying vec4 vBody; varying vec3 vFiber;\n' + shader.fragmentShader.replace(
        '#include <color_fragment>', `#include <color_fragment>
        if (vBody.w > 1.255 && vBody.w < 1.27 && vBody.z > .035) {
          float x = abs(vBody.x);
          float aa = max(fwidth(vBody.x), .0001);
          float zip = 1.-smoothstep(.008-aa, .008+aa, x);
          diffuseColor.rgb *= 1.-.48*zip;
        }
        if (vBody.w > 1.24 && vBody.w < 1.255) {
          float y = vBody.y;
          float d = min(abs(y-.27)-.055, abs(y-.49)-.045);
          float aa = max(fwidth(y), .0001);
          float band = 1.-smoothstep(-aa, aa, d);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.753,.687,.509), band);
        }
        if (bodyDetail > 0.0 && vBody.w > 0.5) {
          float relief;
          if (vBody.w > 2.5) {
            vec2 uv = vBody.xy;
            float feather = smoothstep(0.,.25,min(uv.x,1.-uv.x))*sin(3.14159*uv.y);
            float strand = 20.*uv.x+1.7*sin(4.*uv.y+uv.x);
            float ridge = sin(6.28*uv.x+1.2*uv.y);
            float fine = 1.-smoothstep(1.2,3.1,fwidth(strand));
            relief = feather*(.52+.63*ridge+fine*(.42*sin(strand)+.18*sin(strand*1.73)));
          } else if (vBody.w > 1.5) {
            vec2 radial = vBody.xz - vec2(0.0,0.05);
            float angle = atan(radial.x,radial.y+0.0001);
            float flow = angle + 0.47*vBody.y + 0.058*sin(5.0*angle+5.0*vBody.y);
            float lock = sin(37.0*flow+3.0*sin(angle*11.0));
            relief = (1.0-smoothstep(.05,.29,diffuseColor.g))*smoothstep(0.10,0.28,length(radial))*(0.10*sin(94.0*flow+lock)+0.065*sin(151.0*flow)+0.055*lock);
          } else {
            float warp = 149.0*(vBody.x+0.32*vBody.z);
            relief = 0.055*sin(warp)*sin(170.0*vBody.y+0.45*cos(warp));
          }
          diffuseColor.rgb *= 1.0 + bodyDetail*relief;
        }`);
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>', `
        if (bodyDetail > 0.0) {
          vec3 eyeDir = normalize(vViewPosition);
          float rim = 1.0-clamp(dot(normal,eyeDir),0.0,1.0);
          if (vBody.w > 1.5) {
            vec3 fiber = normalize(vFiber-normal*dot(normal,vFiber)+vec3(0.00001));
            float along = dot(eyeDir,fiber);
            float sheen = pow(max(0.0,1.0-along*along),12.0);
            outgoingLight += bodyDetail*(1.-smoothstep(.64,.90,vRough))*sheen*(0.026+0.08*rim)*sqrt(max(outgoingLight,vec3(0.0)));
          } else if (vBody.w > 0.5) {
            outgoingLight += bodyDetail*0.095*rim*rim*diffuseColor.rgb;
          } else if ((abs(vRough-0.9)<0.005 || abs(vRough-.86)<.001) && diffuseColor.r>diffuseColor.g) {
            // Warm diffuse fill on shadowed skin and thin edges.
            vec3 wrap = diffuseColor.rgb*vec3(.42,.33,.28);
            outgoingLight += bodyDetail*(.34*max(wrap-outgoingLight,vec3(0.0))
              +vec3(.075,.026,.013)*rim*rim);
          }
        }
        #include <opaque_fragment>`);
    };
    material.customProgramCacheKey = () => detailed ? 'home3d-avatar-grain-v9' : 'home3d-avatar-outfit-baked-v3';
    applyBodyFit(merged, parts, gear.pack?.geometry);
    if(tailored)finishGreenShirt(THREE,merged,parts,gear.pack?.geometry);
    // The fitted shirt and sleeve were draped independently. Sew their
    // shared edge again after fitting, including its skin weights and normals.
    // Ease the normal into the sleeve so the seam cannot make a hard ridge.
    const shirtPart=parts.find(p=>p.name==='outfit-smooth-shirt-torso');
    const shirtFollow=new Int8Array(4*merged.attributes.position.count);
    if(shirtPart)for(const [v,edge,base,j] of sewn){
      const at=shirtPart.vertexStart+edge, p=merged.attributes.position,
        n=merged.attributes.normal, si=merged.attributes.skinIndex, sw=merged.attributes.skinWeight;
      for(let k=0;k<3;k++)p.setComponent(v,k,p.getComponent(at,k));
      for(let k=0;k<4;k++){
        si.setComponent(v,k,si.getComponent(at,k));sw.setComponent(v,k,sw.getComponent(at,k));
      }
      const edgeNormal=new THREE.Vector3().fromBufferAttribute(n,at), normal=new THREE.Vector3();
      // The underarm is a broad continuation of the shirt. Carry its normal
      // farther into the sleeve than at the shoulder crown.
      const under=1-THREE.MathUtils.smoothstep(p.getY(at),.42,.70), fade=5+6*under;
      // Ease the first underarm rings into a shallow concave curve instead
      // of leaving the fitted sleeve's outward corner below a raised arm.
      const start=new THREE.Vector3().fromBufferAttribute(p,v);
      const end=new THREE.Vector3().fromBufferAttribute(p,base+6*sleeveSides+j);
      const point=new THREE.Vector3(), arc=new THREE.Vector3();
      for(let ring=1;ring<6;ring++){
        const q=base+ring*sleeveSides+j, t=ring/6;
        point.fromBufferAttribute(p,q);
        arc.copy(start).lerp(end,t);
        arc.x-=Math.sign(arc.x)*.012*Math.sin(Math.PI*t);
        point.lerp(arc,.5*under);
        p.setXYZ(q,point.x,point.y,point.z);
      }
      // Round the sharp lip where the cut sleeve joins its full-width tube.
      for(let r=7;r<=9;r++){
        const q=base+r*sleeveSides+j;
        arc.fromBufferAttribute(p,base+6*sleeveSides+j);
        point.fromBufferAttribute(p,base+10*sleeveSides+j);
        arc.lerp(point,(r-6)/4);
        point.fromBufferAttribute(p,q).lerp(arc,.21*(r-6)*under);
        p.setXYZ(q,point.x,point.y,point.z);
      }
      // Underarm normals follow the shirt's torso space while the sleeve
      // turns. Fade back to the sleeve's skinned normal along the cloth.
      // A folded strip has reversed normals in bind space. Use the normal of
      // the sewn edge instead, even after a wardrobe change rebuilds the sleeve.
      const sidewall=1-THREE.MathUtils.smoothstep(p.getY(at),.60,.84);
      for(let ring=1;ring<12;ring++){
        const at=4*(base+ring*sleeveSides+j);
        for(let k=0;k<3;k++)shirtFollow[at+k]=Math.round(127*edgeNormal.getComponent(k));
        shirtFollow[at+3]=Math.round(127*sidewall*(1-THREE.MathUtils.smoothstep(ring,8,12)));
      }
      for(let ring=0;ring<fade;ring++){
        const q=base+ring*sleeveSides+j;
        normal.fromBufferAttribute(n,q).lerp(edgeNormal,1-THREE.MathUtils.smoothstep(ring,0,fade)).normalize();
        n.setXYZ(q,normal.x,normal.y,normal.z);
      }
    }
    merged.setAttribute('aShirtFollow',new THREE.BufferAttribute(shirtFollow,4,true));
    const outfit = new THREE.SkinnedMesh(merged, material);
    outfit.name = 'outfit-baked';
    outfit.userData.parts = parts;
    outfit.castShadow = outfit.receiveShadow = true;
    for (const mesh of pieces) { mesh.parent.remove(mesh); mesh.geometry.dispose(); }
    torso.add(outfit);
    outfit.updateWorldMatrix(true, false);
    outfit.bind(new THREE.Skeleton(boneList), outfit.matrixWorld);
    const apron=makeApron(THREE,outfit);
    if(apron){torso.add(apron);apron.bind(outfit.skeleton,outfit.bindMatrix);}
    // Cull by a generous pose-independent sphere (the bind pose can undersell a swinging arm or leg) so the baked
    // outfit (about 22k triangles) is skipped when the walker is outside the view; the old unconditional draw never was.
    merged.computeBoundingSphere();
    merged.boundingSphere.radius = merged.boundingSphere.radius * 1.9 + 0.35;
    // three.js culls a skinned mesh by the mesh's own sphere, which it computes once, in whatever pose the first frame
    // has; left to that, his body dropped out of the picture in later poses and only the cap and backpack stayed.
    outfit.boundingSphere = merged.boundingSphere.clone();
    outfit.frustumCulled = true;
    // three.js refreshes a skeleton once per frame number, which it raises between listing the scene and the shadow pass.
    // After a frame that redrew the shadows, a frame that does not draws the body in the previous pose: one frame behind
    // the cap and backpack, or somewhere else entirely after a jump in time.
    outfit.onBeforeRender = () => outfit.skeleton.update();
    if (gear.pack?.geometry.attributes.skinIndex) {
      gear.pack.updateWorldMatrix(true, false);
      gear.pack.bind(outfit.skeleton, outfit.bindMatrix);
      gear.pack.onBeforeRender = () => outfit.skeleton.update();
    }
    const fit = head?.getObjectByName('head-fit');
    if (fit) return facePerformance(THREE, outfit, fit, detailed ? grain : null, mouthSurface);
  }
}

// The cloth that hung rigidly on the chest bone, shared out by height between three frames so
// the back can curve (avatar_spine.js): the pelvis, the small of the back and the chest. The two
// new bones stay where the chest is until a spine bend is asked for, so nothing moves before that.
// A turned hand twists the whole forearm a little at a time: each sleeve ring past the elbow
// shares its forearm weight between bones that turn none, a third, two thirds and all of it.
// All at the wrist, the sleeve pinched shut when the arms went up.
function addTwist(THREE, bone, parts, sides, skinIndices, skinWeights, boneList, boneSlot) {
  const settles = [];
  for (const part of parts) {
    const side = /^outfit-continuous-sleeve-([lr])$/.exec(part.name)?.[1];
    if (!side) continue;
    const lower = bone(new RegExp(`^lowerarm[._]?${side}$`, 'i')), palm = bone(new RegExp(`^palm[._]?${side}$`, 'i'));
    if (!lower || !palm) continue;
    const slot = boneList.indexOf(lower);
    const twist = twistBones(THREE, lower, palm, side);
    settles.push(twist.settle);
    const turned = [slot, ...twist.joints.map(boneSlot)];
    for (let i = 0; i < part.vertexCount; i++) {
      // Rings of the sleeve from shoulder to wrist: the turn starts below the elbow. On a rolled sleeve it
      // starts below the cuff (lip 19, skin 20): turning the cuff opens it or cuts the arm when the elbow bends.
      const step = 3 * THREE.MathUtils.smoothstep(Math.floor(i / sides) / 26, part.rolled ? 20 / 26 : .6, .97);
      if (!step) continue;
      const k = (part.vertexStart + i) * 4, all = [0, 1, 2, 3];
      const fore = all.find(j => skinIndices[k + j] === slot && skinWeights[k + j]), free = all.find(j => !skinWeights[k + j]);
      if (fore === undefined || free === undefined) continue;
      const low = Math.min(2, Math.floor(step)), next = step - low, weight = skinWeights[k + fore];
      skinIndices[k + fore] = turned[low]; skinWeights[k + fore] = weight * (1 - next);
      skinIndices[k + free] = turned[low + 1]; skinWeights[k + free] = weight * next;
    }
  }
  return settles;
}
// Three bones along a forearm that follow a third, two thirds and all of the hand's turn about it.
// Each reads the hand as the matrices are updated, so no pose code has to know of them.
function twistBones(THREE, lower, palm, side) {
  const rest = palm.quaternion.clone().invert(), axis = palm.position.clone().normalize();
  const turned = new THREE.Quaternion();
  // The turn the sleeve had on the last frame. This frame counts on from it, so it cannot
  // jump when the hand crosses half a turn (brushing teeth, getting up: 120 degrees at once).
  // The rig moves the hand about while posing, so only `settle`, between frames, takes it over.
  const held = new THREE.Quaternion();
  let last = null, next = null;
  const settle = (keep) => { last = keep ? next : null; held.copy(palm.quaternion); };
  const joints = [1, 2, 3].map((share) => {
    const joint = new THREE.Bone();
    joint.name = `forearm-twist-${side}-${share}`;
    const update = joint.updateMatrixWorld;
    joint.updateMatrixWorld = function (force) {
      turned.copy(palm.quaternion).multiply(rest);
      let angle = 2 * Math.atan2(turned.x * axis.x + turned.y * axis.y + turned.z * axis.z, turned.w);
      // Arms overhead take the hand just past half a turn, inwards on each side: count on
      // from there, so the forearm does not flip over on the way up.
      // Only with the hand up past the shoulder: centred there with the hands low (washing,
      // stroking a dog) the forearm twisted 250 degrees the wrong way round.
      const m = lower.matrixWorld.elements, v = palm.position;
      const lift = (m[1] * v.x + m[5] * v.y + m[9] * v.z + m[13] - lower.parent.matrixWorld.elements[13])
        / (2 * v.length() * Math.hypot(m[0], m[1], m[2]));
      const centre = (side === 'l' ? -Math.PI / 2 : Math.PI / 2) * THREE.MathUtils.smoothstep(lift, 0, .5);
      const nearest = to => angle - 2 * Math.PI * Math.round((angle - to) / (2 * Math.PI));
      // From the pose alone after a scene change or a long frame (the hand is somewhere else
      // entirely), and once it has gone most of the way round.
      next = last === null || held.angleTo(palm.quaternion) > 1 ? nearest(centre) : nearest(last);
      if (Math.abs(next - centre) > 1.4 * Math.PI) next = nearest(centre);
      // A quick turn of the hand reaches the sleeve a frame later: 24 degrees at most.
      else if (last !== null && held.angleTo(palm.quaternion) <= 1) next = THREE.MathUtils.clamp(next, last - .42, last + .42);
      angle = next;
      this.quaternion.setFromAxisAngle(axis, angle * share / 3);
      update.call(this, force);
    };
    lower.add(joint);
    joint.updateWorldMatrix(true, false);
    return joint;
  });
  return { joints, settle };
}
// The bone the pack body rides: on the chest, a little behind it in time, so it settles with each step.
function packBone(THREE, torso) {
  const joint = new THREE.Bone(); joint.name = 'hike-pack-bob';
  torso.add(joint); joint.updateWorldMatrix(true, false);
  const update = joint.updateMatrixWorld;
  let lag = null;
  joint.updateMatrixWorld = function (force) {
    const e = torso.matrixWorld.elements, y = e[13], unit = Math.hypot(e[0], e[1], e[2]);
    lag = lag === null || Math.abs(lag - y) > unit ? y : lag + (y - lag) * .3;
    this.position.y = Math.max(-.022, Math.min(.022, (lag - y) / unit * .8));
    this.updateMatrix();
    update.call(this, force);
  };
  return joint;
}
function addSpine(THREE, torso, positions, skinIndices, skinWeights, boneSlot) {
  const slots = ['spine-base', 'spine-mid'].map(name => {
    const joint = new THREE.Bone(); joint.name = name; torso.add(joint); joint.updateWorldMatrix(true, false);
    return boneSlot(joint);
  });
  for (let v = 0; v < positions.length / 3; v++) {
    const list = [];
    let chest = 0;
    for (let k = v * 4; k < v * 4 + 4; k++) {
      if (!skinWeights[k]) continue;
      if (skinIndices[k] === 0) chest += skinWeights[k]; else list.push([skinIndices[k], skinWeights[k]]);
    }
    if (!chest) continue;
    const [base, mid, top] = spineShares(positions[v * 3 + 1]);
    const split = [[slots[0], base * chest], [slots[1], mid * chest], [0, top * chest]].filter(([, w]) => w > 1e-4);
    if (!split.length || split.length === 1 && split[0][0] === 0) continue;
    // Four bones at most: the smallest spine share joins the largest one.
    while (list.length + split.length > 4 && split.length > 1) {
      split.sort((a, b) => b[1] - a[1]);
      split[0][1] += split.pop()[1];
    }
    const all = list.concat(split), sum = all.reduce((n, [, w]) => n + w, 0),
      total = list.reduce((n, [, w]) => n + w, chest);
    for (let k = 0; k < 4; k++) {
      skinIndices[v * 4 + k] = all[k]?.[0] ?? 0;
      skinWeights[v * 4 + k] = all[k] ? all[k][1] * total / sum : 0;
    }
  }
}
