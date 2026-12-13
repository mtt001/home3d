// Lightweight site paving and street context. Coordinates are the shared plan cm:
// (0,0) is the 4C northwest corner, +X east, +Z south, grade Y=0.
export function buildSite(THREE, root) {
  const mat = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });
  const paving = mat('#aaa99f'), walk = mat('#c4c1b6'), asphalt = mat('#454847');
  const curb = mat('#d5d1c5'), line = mat('#e7dfc6'), drain = mat('#555853');
  const add = (geo, material, x, y, z, target = root) => {
    const m = new THREE.Mesh(geo, material); m.position.set(x, y, z);
    m.receiveShadow = true; target.add(m); return m;
  };
  const box = (w, h, d, material, x, y, z, target = root) => add(new THREE.BoxGeometry(w, h, d), material, x, y, z, target);
  const flat = (points, material, y = 0.5) => {
    const shape = new THREE.Shape();
    points.forEach(([x, z], i) => i ? shape.lineTo(x, -z) : shape.moveTo(x, -z)); shape.closePath();
    const mesh = add(new THREE.ShapeGeometry(shape), material, 0, y, 0); mesh.rotation.x = -Math.PI / 2; return mesh;
  };
  // Parcel paving, with rounded west corners and the northeast clipped corner.
  const land = new THREE.Shape();
  land.moveTo(387, 2725); land.lineTo(1485, 2725); land.lineTo(1485, 338);
  land.lineTo(2546, -2074); land.lineTo(387, -2074);
  land.quadraticCurveTo(-94, -2074, -94, -1593); land.lineTo(-94, 2244);
  land.quadraticCurveTo(-94, 2725, 387, 2725); land.closePath();
  const rampHole = new THREE.Path();
  rampHole.moveTo(910, 2525); rampHole.lineTo(1340, 2525); rampHole.lineTo(1340, 1340); rampHole.lineTo(910, 1340); rampHole.closePath();
  land.holes.push(rampHole);
  const ground = add(new THREE.ShapeGeometry(land), paving, 0, 0, 0); ground.rotation.x = -Math.PI / 2;

  // Three surrounding public roads and their continuous junctions.
  flat([[-1040,-3700],[2650,-3700],[2650,-2725],[-1040,-2725]], asphalt, -1);
  flat([[-1040,-2725],[-94,-2725],[-94,2074],[-1040,2074]], asphalt, -1);
  flat([[-1040,2074],[2650,2074],[2650,4140],[-1040,4140]], asphalt, -1);
  // Sidewalk bands, rounded-corner curb runs, and understated road markings.
  for (const [x,z,w,d] of [[780,-2754,3650,58],[ -1200,-3250,58,4830],[780,2105,3650,58]]) {
    box(w, 12, d, curb, x, 5, z);
  }
  box(3650, 2, 7, line, 780, 0.5, -3360);
  box(3650, 2, 7, line, 780, 0.5, 3460);
  for (let x=-900; x<2450; x+=260) {
    box(120, 2, 8, line, x, 0.5, -2795);
    box(120, 2, 8, line, x, 0.5, 2150);
  }
  // Sidewalk apron and tactile crossing at the north driveway mouth.
  box(430, 10, 230, walk, 1125, 4, -2635);
  for (let x=936; x<=1314; x+=27) box(14, 1.5, 150, curb, x, 9.5, -2630);
  // 4.3 m clear ramp: the visible descent terminates at the basement entry level.
  const ramp = new THREE.Group(); root.add(ramp);
  const length = 1185, drop = 330, angle = Math.atan2(drop, length);
  const deck = box(430, 18, length, mat('#777a77'), 1125, -drop/2, -1932.5, ramp);
  deck.rotation.x = angle;
  for (const x of [896, 1354]) {
    const wall = box(22, 92, length, mat('#a5a49d'), x, -drop/2 + 38, -1932.5, ramp);
    wall.rotation.x = angle;
    box(28, 5, 18, curb, x, 5, -2520, ramp);
    box(24, 8, 30, drain, x, -drop + 18, -1360, ramp);
  }
  // Mouth wing walls taper the open cut cleanly into grade.
  for (const x of [884,1366]) {
    const wing=box(58,56,180,mat('#b2b0a8'),x,-18,-2615); wing.rotation.y=x<1000?-.12:.12;
  }
}
