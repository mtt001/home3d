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
  // Closed notebook with page block and slim spine. The +Z side stays open where
  // tidying picks up its cushion, magazine and cup (life_house.js).
  addBox(-9,h+1,-3,28,2,19,edge); addBox(-9,h+2.1,-3,27,1.4,18,cream); addBox(-22.5,h+2,-3,1,2,18,wood);
  // What else is always on it: a tray of small things, two drink bottles, a pen cup, a folded cloth.
  addBox(-28,h+.6,-33,30,1.2,14,darkWood);
  for(const [x,z,sx,sy,sz,mat] of [[-38,-36,8,5,6,cream],[-27,-31,11,3,8,ceramic],[-18,-36,6,8,6,amber],[-36,-30,9,2.4,5,black]])addBox(x,h+1.2+sy/2,z,sx,sy,sz,mat);
  const clear=new THREE.MeshStandardMaterial({color:0xbfd8e6,roughness:.2}), blue=new THREE.MeshStandardMaterial({color:0x3f78b5,roughness:.5});
  for(const [x,z,hh] of [[47,6,12],[53,15,10]]){
    addCylinder(x,h+hh/2,z,3.1,3.1,hh,clear,10);addCylinder(x,h+hh*.45,z,3.2,3.2,hh*.3,blue,10);addCylinder(x,h+hh+1.4,z,1.4,1.7,2.8,blue,8);
  }
  addCylinder(30,h+4.5,16,3.8,3.4,9,black,10);
  for(const [dx,lean,mat] of [[-1.4,.22,blue],[.4,-.1,cream],[1.8,-.28,amber]]){const pen=addCylinder(30+dx,h+10.5,16,.55,.55,12,mat,6);pen.rotation.z=lean;}
  addBox(49,h+1.4,30,21,2.8,15,ceramic);addBox(48,h+3.3,30,17,1,13,cream);
  addBox(4,h+1.6,13,15,3.2,6.5,wood);
  addBox(29,shelfY+6,4,30,10,32,wood);addBox(29,shelfY+11.3,4,25,1,27,cream);
  addBox(-34,shelfY+4,12,22,5,16,ceramic);
}
