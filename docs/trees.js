// Four courtyard trees built from instanced geometry for a light mobile draw call budget.
// Local units are centimeters; ground is y=0. Usage: buildTrees(THREE, group).
export function buildTrees(THREE, group) {
  const bark = new THREE.MeshStandardMaterial({ color: 0x625044, roughness: 1 });
  const barkLight = new THREE.MeshStandardMaterial({ color: 0x79634f, roughness: 1 });
  const leafMats = [
    new THREE.MeshStandardMaterial({ color: 0x365d35, roughness: 1 }),
    new THREE.MeshStandardMaterial({ color: 0x477044, roughness: 1 }),
    new THREE.MeshStandardMaterial({ color: 0x597d4b, roughness: 1 }),
    new THREE.MeshStandardMaterial({ color: 0x6d8953, roughness: 1 }),
  ];
  const woodGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 5, 1);
  const leafGeo = new THREE.IcosahedronGeometry(1, 0);
  const woods = [];
  const leaves = leafMats.map(() => []);
  const up = new THREE.Vector3(0, 1, 0);
  const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vDir = new THREE.Vector3();
  const rnd = (seed) => { const n = Math.sin(seed * 127.1 + 311.7) * 43758.5453; return n - Math.floor(n); };

  function branch(a, b, radius, matIndex = 0) {
    woods.push({ a: [...a], b: [...b], radius, matIndex });
  }
  function tuft(x, y, z, sx, sy, sz, seed) {
    const q = rnd(seed);
    leaves[Math.min(3, Math.floor(q * 4))].push({ x, y, z, sx, sy, sz, seed });
  }

  // Small-leaf fig trees: a high, straight leader with gently rising scaffold limbs;
  // irregular overlapping sprays make layered crowns without hard circular tiers.
  const terminalia = [
    { x: 155, z: -2390, h: 1550, seed: 11 },
    { x: 405, z: -2110, h: 1580, seed: 29 },
    { x: 700, z: -1815, h: 1540, seed: 47 },
  ];
  // The wood cylinder has a 0.5 cm radius, so these numbers are diameters. At
  // half girth a 15 m tree stood as a broom stick once its leaves dropped.
  const limb = (a, b, size, matIndex) => branch(a, b, size * 1.9, matIndex);
  for (const tree of terminalia) {
    const { x, z, h, seed } = tree;
    // Short flared root buttresses terminate just below grade; visible trunk begins at grade.
    for (let k = 0; k < 5; k++) {
      const a = k * Math.PI * 2 / 5 + seed;
      limb([x, -14, z], [x + Math.cos(a) * 30, 5, z + Math.sin(a) * 30], 8, 1);
    }
    let px = x, pz = z;
    const bends = 13;
    for (let i = 0; i < bends; i++) {
      const y0 = i * h / bends, y1 = (i + 1) * h / bends;
      const nx = x + Math.sin(i * 0.53 + seed) * (i / bends) * 12;
      const nz = z + Math.cos(i * 0.47 + seed) * (i / bends) * 10;
      const radius = 20 - 11 * i / bends;
      limb([px, y0, pz], [nx, y1, nz], radius, i % 4 === 0 ? 1 : 0);
      px = nx; pz = nz;
    }
    // Five nonuniform tiers of ascending, tapered limbs with secondary twigs.
    const tiers = [
      { y: h * 0.57, r: 220, count: 7, rise: 48 },
      { y: h * 0.67, r: 188, count: 8, rise: 42 },
      { y: h * 0.77, r: 152, count: 8, rise: 36 },
      { y: h * 0.87, r: 112, count: 7, rise: 30 },
      { y: h * 0.96, r: 68, count: 6, rise: 23 },
    ];
    for (let t = 0; t < tiers.length; t++) {
      const tier = tiers[t];
      for (let j = 0; j < tier.count; j++) {
        const ang = (j / tier.count) * Math.PI * 2 + seed * 0.19 + t * 0.47;
        const jitter = (rnd(seed + t * 31 + j * 7) - 0.5) * 42;
        const reach = tier.r * (0.72 + rnd(seed + j * 13 + t) * 0.42) + jitter;
        const yBase = tier.y + (rnd(seed + j * 3 + t * 9) - 0.5) * 42;
        const sx = x + Math.sin(t * 0.53) * 7, sz = z + Math.cos(t * 0.51) * 6;
        const mid = [sx + Math.cos(ang) * reach * 0.52, yBase + tier.rise * 0.48, sz + Math.sin(ang) * reach * 0.52];
        const end = [sx + Math.cos(ang) * reach, yBase + tier.rise, sz + Math.sin(ang) * reach];
        limb([sx, yBase, sz], mid, 6.5 - t * 0.7, 1);
        limb(mid, end, 3.8 - t * 0.35, 0);
        const twigReach = 52 + rnd(seed + 19 * j + t) * 50;
        const twig = [end[0] + Math.cos(ang + 0.55) * twigReach, end[1] + 27, end[2] + Math.sin(ang + 0.55) * twigReach];
        limb(end, twig, 2.2, 1);
        tuft(twig[0], twig[1], twig[2], 39, 21, 35, seed + t * 1700 + j * 37);
        // Small offset leaf sprays trace the limb, softening the silhouette.
        for (let m = 0; m < 4; m++) {
          const u = 0.35 + m * 0.16, side = (m % 2 ? 1 : -1) * (24 + rnd(seed + m * 23 + j) * 27);
          const cx = sx + Math.cos(ang) * reach * u + Math.cos(ang + Math.PI / 2) * side;
          const cz = sz + Math.sin(ang) * reach * u + Math.sin(ang + Math.PI / 2) * side;
          const cy = yBase + tier.rise * u + (rnd(seed + m + j * 5) - 0.5) * 38;
          tuft(cx, cy, cz, 38 + rnd(seed + m * 7) * 17, 20 + rnd(seed + m * 11) * 12, 34 + rnd(seed + m * 13) * 16, seed + t * 1000 + j * 31 + m);
        }
      }
    }
    // Five broken horizontal sprays leave open sightlines between tiers.
    for (let t = 0; t < tiers.length; t++) {
      const tier = tiers[t];
      const count = 23 + t * 2;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + seed * 0.23 + t * 0.31;
        const radial = tier.r * (0.73 + rnd(seed + i * 7 + t * 19) * 0.40);
        const y = tier.y + tier.rise * 0.5 + (rnd(seed + i * 13 + t * 23) - 0.5) * 34;
        const cx = x + Math.cos(a) * radial;
        const cz = z + Math.sin(a) * radial;
        tuft(cx, y, cz, 34 + rnd(seed + i * 3 + t) * 20, 18 + rnd(seed + i * 9) * 12, 30 + rnd(seed + i * 11) * 18, seed + 3000 + t * 100 + i);
      }
    }
    // Keep the slender leader crowned, with no bare pointed tip.
    tuft(px, h - 18, pz, 47, 30, 43, seed + 9999);
  }

  const almondCounts=leaves.map(items=>items.length);
  // Mature camphor: a broad, slightly leaning trunk, forked upper scaffold and a round crown.
  {
    const x = 610, z = -2290, seed = 83, h = 1500;
    const trunk = [[x, -18, z], [x - 5, 180, z + 1], [x + 12, 430, z + 8], [x + 26, 690, z + 14], [x + 18, 900, z + 20]];
    for (let i = 0; i < trunk.length - 1; i++) branch(trunk[i], trunk[i + 1], [43, 39, 32, 24][i], 1);
    const forks = [
      { a: [x + 17, 680, z + 14], b: [x - 90, 850, z + 20], c: [x - 210, 1070, z + 8], d: [x - 275, 1145, z - 15] },
      { a: [x + 20, 750, z + 16], b: [x + 140, 900, z + 22], c: [x + 320, 1060, z + 5], d: [x + 390, 1110, z - 20] },
      { a: [x + 22, 805, z + 18], b: [x + 12, 1000, z + 25], c: [x - 10, 1200, z + 10], d: [x + 25, h, z - 5] },
      { a: [x + 18, 700, z + 15], b: [x + 12, 850, z - 130], c: [x - 25, 1050, z - 280], d: [x - 80, 1120, z - 330] },
      { a: [x + 18, 710, z + 15], b: [x + 22, 885, z + 150], c: [x + 10, 1055, z + 290], d: [x - 30, 1120, z + 365] },
    ];
    for (const f of forks) {
      branch(f.a, f.b, 19, 1); branch(f.b, f.c, 11, 0); branch(f.c, f.d, 6, 1);
      // Small crown sprays around each fork tip.
      for (let k = 0; k < 9; k++) {
        const q = k / 8, offset = (rnd(seed + k * 11 + f.d[0]) - 0.5) * 150;
        tuft(f.d[0] + offset, f.d[1] - 45 + q * 100, f.d[2] + (rnd(seed + k * 17) - 0.5) * 135,
          70 + rnd(seed + k) * 50, 46 + rnd(seed + k * 2) * 32, 62 + rnd(seed + k * 3) * 45, seed + k + f.d[2]);
      }
    }
    // Uneven rounded envelope, approximately 650 cm wide and 430 cm deep.
    for (let i = 0; i < 205; i++) {
      const u = rnd(seed + i * 3.1), v = rnd(seed + i * 7.3 + 4), a = rnd(seed + i * 11.7 + 23) * Math.PI * 2;
      const y = 970 + u * 350;
      const shell = Math.sqrt(Math.max(0.08, 1 - ((y - 1145) / 225) ** 2));
      const radius = (100 + v * 210) * shell;
      const xx = x + 10 + Math.cos(a) * radius + Math.sin(u * 7) * 20;
      const zz = z + 12 + Math.sin(a) * radius * 0.59;
      tuft(xx, y, zz, 45 + rnd(seed + i * 2) * 46, 32 + rnd(seed + i * 5) * 33, 42 + rnd(seed + i * 9) * 42, seed + 4000 + i);
    }
  }

  const temp = new THREE.Object3D();
  function makeWoodInstance(item, index, mesh) {
    vA.set(...item.a); vB.set(...item.b); vDir.subVectors(vB, vA);
    const length = vDir.length();
    temp.position.copy(vA).add(vB).multiplyScalar(0.5);
    temp.quaternion.setFromUnitVectors(up, vDir.normalize());
    temp.scale.set(item.radius * (0.94 + rnd(index + 5) * 0.12), length, item.radius * (0.94 + rnd(index + 9) * 0.12));
    temp.updateMatrix(); mesh.setMatrixAt(index, temp.matrix);
  }
  for (let m = 0; m < 2; m++) {
    const items = woods.filter(w => w.matIndex === m);
    const mesh = new THREE.InstancedMesh(woodGeo, m ? barkLight : bark, items.length);
    mesh.name = m ? 'courtyard-tree-wood-light' : 'courtyard-tree-wood';
    mesh.castShadow = true; mesh.receiveShadow = true;
    items.forEach((item, i) => makeWoodInstance(item, i, mesh));
    mesh.instanceMatrix.needsUpdate = true; group.add(mesh);
  }
  for (let m = 0; m < leafMats.length; m++) {
    const items = leaves[m];
    const mesh = new THREE.InstancedMesh(leafGeo, leafMats[m], items.length);
    mesh.name = `courtyard-tree-foliage-${m}`;
    mesh.castShadow = true; mesh.receiveShadow = true;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      temp.position.set(item.x, item.y, item.z);
      const s = 0.82 + rnd(item.seed + 55) * 0.38;
      temp.scale.set(item.sx * s, item.sy * s, item.sz * s);
      temp.rotation.set(rnd(item.seed + 3) * 0.65, rnd(item.seed + 7) * Math.PI * 2, rnd(item.seed + 13) * 0.65);
      temp.updateMatrix(); mesh.setMatrixAt(i, temp.matrix);
    }
    const full=mesh.instanceMatrix.array.slice(), count=almondCounts[m];
    mesh.userData.setLeafSeason=season=>{
      const size=season==='winter'?0:season==='spring'?.54:1;
      const a=mesh.instanceMatrix.array;
      a.set(full);
      // Keep evergreen camphor instances while the three deciduous trees are bare.
      if(!size)a.copyWithin(0,count*16);
      else if(size!==1)for(let i=0;i<count;i++)for(let j=0;j<12;j++)a[i*16+j]*=size;
      mesh.count=items.length-(size?0:count);
      mesh.boundingBox=mesh.boundingSphere=null;
      mesh.instanceMatrix.needsUpdate=true;
    };
    mesh.instanceMatrix.needsUpdate = true; group.add(mesh);
  }
  return group;
}
