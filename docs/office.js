import { buildGuardhouse } from './world/layers/guardhouse.js';
import * as fence from './world/layers/gate_fence.js';
// Office, entrance gates and perimeter fence for the Home3D yard.
// Local coordinates are centimeters: ground y=0; street is toward -Z.
// The front facade faces -Z. No ground plane or garden planting is included.
function buildOriginalOffice(THREE, group) {
  const mat = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });
  // A single reusable grain tile for the four exposed granite piers.
  const grain=new Uint8Array(64*64*4);
  let seed=183;
  for(let i=0;i<grain.length;i+=4){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const v=seed>>>24;
    grain.fill(v<25?60:v>224?255:145+(v>>2),i,i+3);
    grain[i+3]=255;
  }
  const aggregate=new THREE.DataTexture(grain,64,64);
  aggregate.magFilter=THREE.LinearFilter;
  aggregate.minFilter=THREE.LinearMipmapLinearFilter;
  aggregate.generateMipmaps=true;
  aggregate.needsUpdate=true;
  const granite = mat(0xb1b1aa,{map:aggregate}), graniteTop = mat(0x92938f), iron = mat(0xf0eee7);
  const ironShade = mat(0xc9c8c2), doorMat = mat(0xe8e5dc);
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const addBox = (w, h, d, x, y, z, material, target = group) => {
    const m = new THREE.Mesh(boxGeo, material);
    m.position.set(x, y, z); m.scale.set(w, h, d); m.castShadow = true; m.receiveShadow = true; target.add(m); return m;
  };
  const instanced = (geometry, material, items) => {
    if (!items.length) return;
    const mesh = new THREE.InstancedMesh(geometry, material, items.length);
    const dummy = new THREE.Object3D();
    items.forEach((p, i) => { dummy.position.set(p.x, p.y, p.z); dummy.rotation.set(p.rx || 0, p.ry || 0, p.rz || 0); dummy.scale.set(p.sx || 1, p.sy || 1, p.sz || 1); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); });
    mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh);
  };

  // The old tiled hut and arched canopy are replaced by the photographed guard house (world/layers/guardhouse.js),
  // which buildOffice() adds in plan coordinates.

  // The boundary wall and railing along the street line are the planter wall with ferns and the small-arch white railing
  // (world/layers/gate_fence.js); only the four gate piers remain granite.
  fence.buildGateFence?.(THREE, group);
  // Main gate piers and intermediate granite posts, with broad capstones.
  const pier = (x, h = 205) => {
    addBox(48, h, 54, x, h / 2, -730, granite);
    addBox(58, 11, 64, x, h + 5.5, -730, graniteTop);
    addBox(52, 13, 58, x, 6.5, -730, graniteTop);
  };
  for (const x of [-510, -160, -30, 300]) pier(x, x === -30 ? 260 : 205);

  // Small ornate pedestrian leaf, white solid center and decorative side grille.
  addBox(118, 174, 10, -95, 92, -730, doorMat);
  for (let y = 18; y <= 166; y += 24) addBox(112, 2, 12, -95, y, -738, ironShade);
  const scrollGeo = new THREE.TorusGeometry(17, 2.3, 5, 12, Math.PI * 1.5);
  for (const x of [-144, -46]) {
    const scroll = new THREE.Mesh(scrollGeo, iron); scroll.position.set(x, 181, -738); scroll.rotation.z = Math.PI; group.add(scroll);
  }
  for (const x of [-149, -41]) addBox(3, 132, 3, x, 90, -739, iron);
  addBox(6, 72, 8, -63, 94, -740, mat(0xb17932));

  // The two vehicle gate leaves rotate around the adjacent piers.
  const leaves = [];
  for (const [hinge, sign] of [[-502, 1], [-168, -1]]) {
    const pivot = new THREE.Group(), leaf = new THREE.Group();
    pivot.position.set(hinge, 0, -730);
    leaf.position.set(-hinge, 0, 730);
    pivot.userData.gatePivot = true;   // render batching keeps this swinging subtree apart
    pivot.add(leaf); group.add(pivot); leaves.push([pivot, sign]);
    const center = hinge + sign * 83;
    for (const y of [18, 158]) addBox(166, 8, 11, center, y, -730, ironShade, leaf);
    for (let k = 0; k <= 11; k++)
      addBox(3, 132, 3, hinge + sign * k * 15, 83, -737, iron, leaf);
    for (const rz of [-Math.PI / 4, Math.PI / 4]) {
      for (const offset of [-42, 0, 42]) {
        const bar = addBox(2.1, 82, 2, center + offset, 86, -742, iron, leaf);
        bar.rotation.z = rz;
      }
    }
    const arch = [];
    for (let k = 0; k <= 16; k++) {
      const u = (center - 83 + 166 * k / 16 + 500) / 330;
      arch.push(new THREE.Vector3(center - 83 + 166 * k / 16, 164 + 48 * Math.sin(Math.PI * u), -744));
    }
    leaf.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(arch), 24, 3.2, 7, false), iron));
    for(let k=-2;k<=2;k++){
      const x=center+k*28,y=164+21*Math.sin(Math.PI*(x+500)/330);
      const scroll=new THREE.Mesh(scrollGeo,iron);
      scroll.position.set(x,y,-744);scroll.scale.setScalar(.65);
      scroll.rotation.z=k%2?Math.PI:0;leaf.add(scroll);
    }
    addBox(2.5, 26, 5, center - sign * 75, 78, -742, granite, leaf);
    for (let k = 0; k < 5; k++) {
      const loop = new THREE.Mesh(new THREE.TorusGeometry(10, 1.8, 5, 12, Math.PI), iron);
      loop.position.set(center - 60 + k * 30, 24, -740); leaf.add(loop);
    }
  }
  group.userData.gatePivotsTagged = true;
  group.userData.setGateOpen = amount => {
    for (const [pivot, sign] of leaves) pivot.rotation.y = -sign * Math.PI / 2 * amount;
  };

  // Return the caller-owned group for convenient scene composition.
  return group;
}


// Preserve the original management office and its details as one transformed unit.
export function buildOffice(THREE, group) {
  buildGuardhouse(THREE, group);
  const office = new THREE.Group();
  buildOriginalOffice(THREE, office);
  office.rotation.y = Math.PI / 2;
  office.scale.set(288 / 330, 1, 425 / 385);
  office.position.set(730 * 425 / 385, 0, -1332 - 30 * 288 / 330);
  group.add(office);
  group.userData.setOfficeGateOpen = office.userData.setGateOpen;
  return group;
}
