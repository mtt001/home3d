import {indoorFinish} from './living_finish.js?v=wood1';
export function makeLivingTable(THREE, g, w = 122, d = 84, h = 52) {
  const wood = new THREE.MeshStandardMaterial({ color: 0x98643a, roughness: 0.55 });
  const edge = new THREE.MeshStandardMaterial({ color: 0x754827, roughness: 0.58 });
  const darkWood = new THREE.MeshStandardMaterial({ color: 0x67442c, roughness: 0.7 });
  const ceramic = new THREE.MeshStandardMaterial({ color: 0xb8a88e, roughness: 0.42 });
  const cream = new THREE.MeshStandardMaterial({ color: 0xe0d5bf, roughness: 0.8 });
  const amber = new THREE.MeshStandardMaterial({ color: 0x9b572b, roughness: 0.25, metalness: 0.06 });
  const black = new THREE.MeshStandardMaterial({ color: 0x343431, roughness: 0.35 });
  const addBox = (x,y,z,sx,sy,sz,mat) => {
    const geo = new THREE.BoxGeometry(sx,sy,sz);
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
  addBox(0,h-2,0,w,4,d,indoorFinish(THREE,'wood','#ad7140'));
  // Lower display shelf and books.
  const shelfY=19;
  addBox(0,shelfY,0,w-18,3,d-18,darkWood);
  for(let i=0;i<4;i++) addBox(-23+i*13,shelfY+3,-6,11,3,24,[cream,wood,black,ceramic][i]);
  // Medicine bottles in a compact stable cluster; each has a broad label and ribbed cap.
  const bottle=(x,z,r,hh,bodyColor,labelColor)=>{
    const body=new THREE.Mesh(new THREE.CylinderGeometry(r*.82,r,hh,12),new THREE.MeshStandardMaterial({color:bodyColor,roughness:.34}));
    body.position.set(x,h+hh/2,z);g.add(body);
    addCylinder(x,h+hh+1.2,z,r*.5,r*.5,2.4,cream,10);
    addCylinder(x,h+hh+2.5,z,r*.56,r*.56,.5,ceramic);
    addBox(x,h+hh*.47,z+r*.86,r*1.35,hh*.26,.45,new THREE.MeshStandardMaterial({color:labelColor,roughness:.82}));
  };
  bottle(-35,-19,4.3,11,0xd6cbb2,0xe9dfca); bottle(-25,-18,3.7,9,0xe3d8c2,0x8e9a85); bottle(-35,-8,3.2,8,0xb9c1b1,0xe9dfca);
  // Amber mug and loop handle.
  addCylinder(4,h+5.5,-19,5.7,5.1,11,amber,16);
  const handle=new THREE.Mesh(new THREE.TorusGeometry(4,1.15,8,16,Math.PI),amber); handle.rotation.z=-Math.PI/2; handle.position.set(8.8,h+5.5,-19);g.add(handle);
  // A glazed rim above the drink, rather than a flat black lid.
  const lip=new THREE.Mesh(new THREE.TorusGeometry(5.4,.36,6,24),amber);
  lip.rotation.x=Math.PI/2;lip.position.set(4,h+11,-19);g.add(lip);
  addCylinder(4,h+11.02,-19,5.06,5.06,.08,darkWood,24);
  // Tissue carton, folded tissue, and small buttoned remote.
  addBox(34,h+3,-20,18,6,13,ceramic);
  addBox(34,h+6,-20,11,.15,3,darkWood);
  const paper=new THREE.PlaneGeometry(9,6,12,3);
  const pos=paper.attributes.position;
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i),t=(y+3)/6;
    pos.setXYZ(i,x*(.8+.32*t),y+t*Math.sin(x)*.55,Math.sin(2*x)*(.35+t*.5)+t*t*1.3);
  }
  paper.computeVertexNormals();
  const tissue=new THREE.Mesh(paper,cream);
  tissue.position.set(34,h+9,-20);g.add(tissue);
  const back=new THREE.Mesh(paper,cream);back.rotation.y=Math.PI;back.position.copy(tissue.position);g.add(back);
  addBox(17,h+1,4,23,2,7,black);
  const key=new THREE.SphereGeometry(1,8,4);
  for(let i=0;i<7;i++)for(const row of [-1,0,1]){
    const b=new THREE.Mesh(key,i===0&&row===-1?amber:ceramic);
    b.scale.set(.84,.32,.56);b.position.set(8+i*3,h+2,4+row*1.8);g.add(b);
  }
  // Closed notebook with page block and slim spine.
  addBox(-5,h+1,23,28,2,19,edge); addBox(-5,h+2.1,23,27,1.4,18,cream); addBox(-18.5,h+2,23,1,2,18,wood);
}
