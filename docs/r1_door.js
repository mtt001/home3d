// Bedroom 1 door calibration from reference photos 1 and 2.
export function applyBedroom1Door(model) {
  const wall = model.walls.find(w => Math.abs(w.y0 - 287.5) < .01 && Math.abs(w.y1 - 287.5) < .01 && Math.abs(w.x0 + 15) < .01 && Math.abs(w.x1 - 290) < .01);
  if (wall) {
    model.walls.splice(model.walls.indexOf(wall), 1,
      {...wall, x1:246}, {...wall, x0:330, x1:337.5});
  }
  // Short return beside the wardrobe: footprint x=237..246, y=220..280.
  if (!model.walls.some(w => w.r1DoorReturn)) model.walls.push({x0:241.5,y0:220,x1:241.5,y1:280,t:9,h:280,r1DoorReturn:true});
  const door = (model.openings || []).find(o => o.name === '臥室1門');
  if (door) Object.assign(door,{x0:246,x1:330,side:-1,hinge:'end',top:210,style:'bedroom1',openAngle:90,src:'照片1、2＋共同座標'});
  const hook = (model.furniture || []).find(f => f.id === '臥室1-17');
  if (hook) Object.assign(hook,{x:250,y:250,w:42,d:8,h:90,elev:105,angle:Math.PI/2,name:'衣鉤（西裝）'});
  const bar = (model.furniture || []).find(f => f.id === '臥室1-18');
  if (bar) Object.assign(bar,{x:288,y:280,w:80,d:8,h:6,elev:220,angle:0});
}
export function migrateBedroom1Legacy(items, defaults) {
  for (const id of ['臥室1-17','臥室1-18']) {
    const item=items.find(f=>f.id===id), next=defaults.find(f=>f.id===id);
    if (!item || !next) continue;
    const old = id.endsWith('-17') ? {x:326,y:250,w:45,d:8,h:95,elev:85,angle:-1.5708} : {x:310,y:276,w:78,d:30,h:6,elev:196,angle:0};
    if (Object.keys(old).every(k=>Math.abs((item[k]||0)-old[k])<.02)) Object.assign(item,next);
  }
}
export function makeBedroom1Accessory(THREE, f) {
  const g=new THREE.Group();
  const box=(w,h,d,color,x,y,z)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshLambertMaterial({color}));m.position.set(x,y,z);m.castShadow=true;g.add(m);return m;};
  if (f.id==='臥室1-18') {
    // Slim metal doorway bar with dark foam grips and mounting sockets.
    box(f.w,2.2,2.2,'#bfc4c5',0,0,0);
    for(const x of [-f.w*.32,f.w*.32]) box(17,5,6,'#292b2d',x,0,0);
    for(const x of [-f.w/2+3,f.w/2-3]) {box(5,8,5,'#37393a',x,-3,0);box(6,7,6,'#d8dadd',x,2,0);}
  } else {
    // Wall plate and three rounded dark coat hooks with short hanging straps.
    box(f.w,3,3,'#eeeae2',0,f.h-2,0);
    for(const x of [-f.w*.32,0,f.w*.32]) {box(3,13,3,'#272727',x,f.h-10,0);box(3,3,9,'#272727',x,f.h-17,4);}
    box(21,48,2,'#202020',-5,26,1);box(12,33,2,'#343434',9,19,1);
  }
  return g;
}
export function buildBedroom1Door(THREE, scene, cx, cy, opening, wallHeight) {
  if (!opening) return;
  const mat=c=>new THREE.MeshLambertMaterial({color:c});
  const frame=mat('#f2f0e9'), leaf=mat('#fbfaf7'), inset=mat('#f4f2ec'), hardware=mat('#aaa69d');
  const add=(w,h,d,m,x,y,z)=>{const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);o.position.set(x-cx,y,z-cy);o.castShadow=o.receiveShadow=true;scene.add(o);return o;};
  const y=287.5,t=15,top=210;
  // Recessed threshold, casing and header make the cut wall legible in 3D.
  add(84,2,17,frame,288,1,y); add(4,top,5,frame,247.5,top/2,y); add(4,top,5,frame,328.5,top/2,y); add(84,4,5,frame,288,top-2,y);
  add(84,Math.max(1,wallHeight-top),15,mat('#fbfaf7'),288,(wallHeight+top)/2,y);
  // Recessed entrance bulkhead: its lowered soffit is visible above the frame.
  add(110,16,68,mat('#e9e7e1'),288,252,255);
  // East hinge; 90 degree swing toward bedroom (negative plan y). Free end reaches y≈203.5.
  const length=80, hx=330, hy=y, leafGroup=new THREE.Group();
  leafGroup.position.set(hx-cx,top/2,hy-cy); leafGroup.rotation.y=Math.PI/2;
  const panel=new THREE.Mesh(new THREE.BoxGeometry(length,top-6,4),leaf); panel.position.set(-length/2,0,0); leafGroup.add(panel);
  for(const z of [-2.3,2.3]) {
    const insetMesh=new THREE.Mesh(new THREE.BoxGeometry(length-18,top-36,0.7),inset); insetMesh.position.set(-length/2,0,z); leafGroup.add(insetMesh);
    for(const yy of [-top*.22,top*.22]) {const rail=new THREE.Mesh(new THREE.BoxGeometry(length-26,2,1),frame);rail.position.set(-length/2,yy,z*1.18);leafGroup.add(rail);}
  }
  const knob=new THREE.Mesh(new THREE.SphereGeometry(2.3,10,8),hardware);knob.position.set(-length+8,0,3);leafGroup.add(knob);
  // Turn the leaf from its closed span to open parallel with the east wall.
  leafGroup.rotation.y=0; leafGroup.position.set(hx-cx,top/2,hy-cy); leafGroup.rotateY(-Math.PI/2);
  scene.add(leafGroup);
  // Small switch on the west return face.
  add(2,12,7,mat('#e7e4dc'),247.5,112,254); add(1,7,2,hardware,246.8,112,254);
}
