// West-side management office, pedestrian gate and boundary details.
// Local centimeters: 4C northwest is (0,0), +X east, +Z south, grade Y=0.
export function buildOffice(THREE, group) {
  const mat = (c, extra = {}) => new THREE.MeshLambertMaterial({ color: c, ...extra });
  const stone = mat(0x777875), cap = mat(0x92938f), tile = mat(0x9b8064), tileLight = mat(0xb49a7b);
  const dark = mat(0x4b4540), glass = mat(0x536970, { transparent: true, opacity: .62, side: THREE.DoubleSide });
  const ivory = mat(0xe8e5dc), iron = mat(0xf0eee7), shade = mat(0xc9c8c2);
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const box = (w,h,d,x,y,z,m) => { const o=new THREE.Mesh(boxGeo,m); o.position.set(x,y,z); o.scale.set(w,h,d); o.castShadow=o.receiveShadow=true; group.add(o); return o; };
  const cyl = (r,h,x,y,z,m) => { const o=new THREE.Mesh(new THREE.CylinderGeometry(r,r,h,8),m); o.position.set(x,y,z); o.castShadow=true; group.add(o); return o; };
  // Office footprint x=0..425, z=-1620..-1332; long frontage faces west.
  box(425,278,288,212.5,139,-1476,tile);
  // Simple pitched roof ridge runs north-south.
  const roof = new THREE.Mesh(new THREE.BoxGeometry(455,18,318),stone); roof.position.set(212.5,286,-1476); roof.rotation.z=-.16; roof.castShadow=true; group.add(roof);
  // West-facing glazed entry and security grille, clear of the adjoining walk.
  box(5,112,178,-3,112,-1490,dark); box(3,96,158,-6,113,-1490,glass);
  for(let z=-1564;z<=-1416;z+=20) box(3,104,2,-9,113,z,iron);
  for(let y of [64,162]) box(8,3,178,-10,y,-1490,shade);
  // South-adjacent pedestrian door, opening toward the west lane.
  box(5,214,78,-3,107,-1375,dark); box(3,196,60,-6,105,-1375,ivory);
  box(86,10,112,42,229,-1375,stone);
  // Compact west-facing canopy over the door; supports stay on the office side.
  box(112,8,108,46,236,-1375,cap); box(7,226,7,91,113,-1375,iron);
  box(92,4,4,47,215,-1431,shade);
  // Short west boundary wall and return, with a dedicated pedestrian opening.
  const wall=(x,z,w,d)=>{box(w,92,d,x,46,z,stone);box(w+8,8,d+8,x,96,z,cap);};
  wall(18,-1900,36,560); // north-west return, stops well before road ramp zone
  wall(18,-1260,36,92); // south return beside office door
  wall(455,-1450,36,300);
  // Low west-side fence with gate opening aligned to the office entrance.
  for(let z=-2050;z<=-1680;z+=42){box(5,104,3,0,55,z,iron);box(5,5,3,0,18,z,shade);box(5,5,3,0,103,z,shade);}
  // Decorative pedestrian gate across the west access, never sized as a vehicle gate.
  box(7,112,82,-2,56,-1608,ivory);
  for(let z=-1644;z<=-1572;z+=18) box(4,104,2,-7,56,z,iron);
  for(const z of [-1660,-1556]) { box(34,134,34,14,67,z,stone); box(42,8,42,14,138,z,cap); }
  // Marker piers and short eastward return preserve a clear walk from gate to north lobby.
  for(const z of [-2070,-1325]) { box(42,132,42,38,66,z,stone); box(50,8,50,38,136,z,cap); }
  return group;
}
