export function makeLivingTable(THREE, g, w = 122, d = 84, h = 52) {
  const wood = new THREE.MeshStandardMaterial({ color: 0x98643a, roughness: 0.55 });
  const edge = new THREE.MeshStandardMaterial({ color: 0x754827, roughness: 0.58 });
  const darkWood = new THREE.MeshStandardMaterial({ color: 0x67442c, roughness: 0.7 });
  const ceramic = new THREE.MeshStandardMaterial({ color: 0xb8a88e, roughness: 0.42 });
  const cream = new THREE.MeshStandardMaterial({ color: 0xe0d5bf, roughness: 0.8 });
  const amber = new THREE.MeshStandardMaterial({ color: 0x9b572b, roughness: 0.25, metalness: 0.06 });
  const black = new THREE.MeshStandardMaterial({ color: 0x343431, roughness: 0.35 });
  const addBox = (x,y,z,sx,sy,sz,mat, bevel=0) => {
    let geo = new THREE.BoxGeometry(sx,sy,sz);
    if (bevel && THREE.EdgesGeometry) { /* keep box geometry light and crisp */ }
    const m = new THREE.Mesh(geo,mat); m.position.set(x,y,z); g.add(m); return m;
  };
  const addCylinder = (x,y,z,rt,rb,hh,mat,seg=12) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,hh,seg),mat); m.position.set(x,y,z); g.add(m); return m;
  };
  // Four subtly tapered legs, inset beneath the thick softly rounded apron.
  const legGeo = new THREE.CylinderGeometry(3.3, 4.1, h-5, 8);
  for (const x of [-w/2+9,w/2-9]) for (const z of [-d/2+9,d/2-9]) {
    const leg = new THREE.Mesh(legGeo,wood); leg.position.set(x,(h-5)/2,z); g.add(leg);
    addBox(x, h-10, z, 8, 5, 8, edge);
  }
  addBox(0,h-8,0,w-10,10,d-10,edge);
  addBox(0,h-2,0,w,d,4,wood);
  // Fine warm grain lines run along the tabletop; restrained contrast keeps them natural.
  const grainMat = new THREE.MeshStandardMaterial({color:0xb7824c,roughness:0.78});
  for(let i=-4;i<=4;i++) addBox(0,h+0.12,i*8,w-10,0.18,0.22,grainMat);
  // Lower display shelf and books.
  const shelfY=19;
  addBox(0,shelfY,0,w-18,d-18,3,darkWood);
  for(let i=0;i<4;i++) addBox(-23+i*13,shelfY+3,-6,11,3,24,[cream,wood,black,ceramic][i]);
  // Medicine bottles in a compact stable cluster; each has a broad label and ribbed cap.
  const bottle=(x,z,r,hh,bodyColor,labelColor)=>{
    const body=new THREE.Mesh(new THREE.CylinderGeometry(r*.82,r,hh,12),new THREE.MeshStandardMaterial({color:bodyColor,roughness:.34}));
    body.position.set(x,h+2+hh/2,z);g.add(body);
    addCylinder(x,h+2+hh+1.2,z,r*.5,r*.5,2.4,cream,10);
    for(let k=0;k<4;k++) addBox(x,h+2+hh+2.3+k*.42,z,r*1.08,.25,r*1.08,ceramic);
    addBox(x,h+2+hh*.47,z+r*.86,r*1.35,hh*.26,.45,new THREE.MeshStandardMaterial({color:labelColor,roughness:.82}));
  };
  bottle(-35,-19,4.3,11,0xd6cbb2,0xe9dfca); bottle(-25,-18,3.7,9,0xe3d8c2,0x8e9a85); bottle(-35,-8,3.2,8,0xb9c1b1,0xe9dfca);
  // Amber mug and loop handle.
  addCylinder(4,h+7,-19,5.7,5.1,11,amber,16);
  const handle=new THREE.Mesh(new THREE.TorusGeometry(4,1.15,8,16,Math.PI),amber); handle.rotation.y=Math.PI/2; handle.position.set(9,h+7,-19);g.add(handle);
  addCylinder(4,h+12.7,-19,5.6,5.6,.55,black,16);
  // Tissue carton, folded tissue, and small buttoned remote.
  addBox(34,h+3,-20,18,6,13,ceramic);
  addBox(34,h+6.5,-20,6,2,7,cream);
  const tissue=new THREE.Mesh(new THREE.BoxGeometry(4,5,7),cream); tissue.position.set(34,h+9,-20); tissue.rotation.z=.12;g.add(tissue);
  addBox(17,h+1,4,23,2,7,black);
  for(let i=0;i<6;i++) { const b=new THREE.Mesh(new THREE.SphereGeometry(.7,8,6),i===0?amber:ceramic); b.position.set(9+i*3.1,h+2.25,3+(i%2)*2);g.add(b); }
  // Closed notebook with page block and slim spine.
  addBox(-5,h+1,23,28,2,19,edge); addBox(-5,h+2.1,23,27,1.4,18,cream); addBox(-18.5,h+2,23,1,2,18,wood);
}
