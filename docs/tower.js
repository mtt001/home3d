// Upper apartment floors and roof massing. Coordinates follow lower_floors.js:
// northwest corner (0, 0), +X east, +Z south; the north stair core projects to z=-340.
export function buildTower(THREE, scene, cx, cy) {
  const root = new THREE.Group();
  root.name = 'Tower · 4F–9F and roof';
  root.visible = false;
  scene.add(root);

  const wall = new THREE.MeshLambertMaterial({ color: '#b38c72' });
  const band = new THREE.MeshLambertMaterial({ color: '#c9aa8c' });
  const stair = new THREE.MeshLambertMaterial({ color: '#997c80' });
  const frame = new THREE.MeshLambertMaterial({ color: '#49362f' });
  const glass = new THREE.MeshLambertMaterial({ color: '#849ca2', side: THREE.DoubleSide });
  const grille = new THREE.MeshLambertMaterial({ color: '#554b48' });
  const roof = new THREE.MeshLambertMaterial({ color: '#79665e' });
  const boxes = new Map();
  const box = (w,h,d,mat,x,y,z) => {
    if (w <= 0 || h <= 0 || d <= 0) return;
    const a=boxes.get(mat)||[]; a.push([w,h,d,x-cx,y,z-cy]); boxes.set(mat,a);
  };
  const wallX=(a,b,z,y,h,t=18,m=wall)=>box(b-a,h,t,m,(a+b)/2,y+h/2,z);
  const wallZ=(x,a,b,y,h,t=18,m=wall)=>box(t,h,b-a,m,x,y+h/2,(a+b)/2);

  // 4F datum is zero. Six 300 cm residential storeys; the roof/parapet starts at 1800.
  const x0=0,x1=2536,z0=0,z1=1714;
  const floors=6, storey=300;
  for(let f=0;f<floors;f++){
    const y=f*storey;
    // Main rectangular plan with shallow bay projections and recessed returns from the plan.
    wallX(x0,x1,z0,y,storey); wallX(x0,x1,z1,y,storey);
    wallZ(x0,z0,z1,y,storey); wallZ(x1,z0,z1,y,storey);
    // Tiled wall piers and varied window bays across the south elevation.
    const bays=[0,330,675,945,1339,1650,1990,2240,2536];
    for(let i=0;i<bays.length-1;i++){
      const a=bays[i],b=bays[i+1],w=b-a;
      if(w<100) continue;
      const winW=Math.min(w-56, i===3||i===4?250:205);
      const cxw=(a+b)/2, sill=y+83, winH=142;
      // Recessed dark glazing, split into sash lights, with deep jambs and sill.
      box(winW,winH,5,glass,cxw,y+154,z1+11);
      box(8,winH+18,24,frame,cxw-winW/2-4,y+154,z1+18);
      box(8,winH+18,24,frame,cxw+winW/2+4,y+154,z1+18);
      box(winW+20,12,38,band,cxw,sill-6,z1+26);
      box(winW+24,10,36,band,cxw,y+233,z1+26);
      const mullions=winW>220?3:2;
      for(let k=1;k<mullions;k++) box(5,winH,10,frame,cxw-winW/2+winW*k/mullions,y+154,z1+22);
      // Existing security grilles: paired uprights and two restrained cross rails.
      for(let gx=-1;gx<=1;gx++) box(3,winH-8,5,grille,cxw+gx*winW/3,y+154,z1+31);
      for(const gy of [y+105,y+205]) box(winW-8,3,5,grille,cxw,gy,z1+31);
      // Projecting bay/balcony ledges repeat with restrained variation across apartments.
      if(i===1||i===3||i===4||i===6){
        box(winW+70,12,82,band,cxw,y+44,z1+45);
        box(winW+62,8,7,frame,cxw,y+96,z1+88);
        for(let q=0;q<=5;q++) box(3,47,3,frame,cxw-(winW+56)/2+q*(winW+56)/5,y+72,z1+88);
      }
    }
    // North elevation has the central stair tower; flank windows follow the plan's bays.
    for(const [a,b] of [[170,520],[560,890],[1390,1720],[1780,2110],[2180,2450]]){
      const wx=(a+b)/2, ww=Math.min(150,b-a-45);
      box(ww,148,5,glass,wx,y+157,z0-11);
      for(const s of [-1,1]) box(6,164,20,frame,wx+s*(ww/2+3),y+157,z0-16);
      box(ww+20,10,30,band,wx,y+70,z0-22);
      box(ww+20,9,30,band,wx,y+242,z0-22);
      for(let q=1;q<3;q++) box(4,145,9,frame,wx-ww/2+ww*q/3,y+157,z0-22);
    }
    // West and east end walls: narrow paired windows and a pronounced outer pilaster.
    for(const x of [x0,x1]) for(const z of [300,690,1080,1450]){
      box(5,138,170,glass,x+(x===x0?-11:11),y+155,z);
      for(const s of [-1,1]) box(20,157,6,frame,x+(x===x0?-20:20),y+155,z+s*88);
      box(35,9,198,band,x+(x===x0?-21:21),y+76,z);
    }
    // Horizontal belt courses unify each 300 cm level; corner blocks create relief.
    for(const z of [z0,z1]) box(x1-x0+34,22,48,band,(x0+x1)/2,y+12,z+(z===z0?-5:5));
    for(const x of [x0,x1]) box(48,22,z1-z0+36,band,x+(x===x0?-5:5),y+12,(z0+z1)/2);
    // Continuous intermediate floor edge and inset fascia.
    box(x1-x0,12,56,band,(x0+x1)/2,y+storey-8,z1+18);
    box(16,storey,16,band,24,y+storey/2,z1+22);
    box(16,storey,16,band,x1-24,y+storey/2,z1+22);
  }

  // North projecting stair core (394 cm wide, outer face z=-340), continuous to roof.
  const tx0=945,tx1=1339,tz0=-340,tz1=0;
  const towerTop=1980;
  box(tx1-tx0,towerTop,22,stair,(tx0+tx1)/2,towerTop/2,tz0);
  wallZ(tx0,tz0,tz1,0,towerTop,24,stair);
  wallZ(tx1,tz0,tz1,0,towerTop,24,stair);
  // Recessed central strip with small vertically stacked stair windows and strong uprights.
  box(126,1740,8,frame,(tx0+tx1)/2,900,tz0-14);
  for(const x of [990,tx0+44,tx1-44,1294]) box(20,1890,30,band,x,945,tz0-12);
  for(let f=0;f<6;f++){
    const y=f*300+142;
    box(72,112,7,glass,(tx0+tx1)/2,y,tz0-20);
    box(80,8,28,band,(tx0+tx1)/2,y-60,tz0-26);
    box(80,8,28,band,(tx0+tx1)/2,y+60,tz0-26);
    box(5,112,9,frame,(tx0+tx1)/2-24,y,tz0-24);
    box(5,112,9,frame,(tx0+tx1)/2+24,y,tz0-24);
    // Stair tower side slit windows visible on both flanks.
    for(const x of [tx0+14,tx1-14]) box(5,94,74,glass,x,y,tz0+105);
    box(tx1-tx0+44,20,46,band,(tx0+tx1)/2,f*300+12,tz0-7);
  }
  // Roof deck, stepped parapet and central gabled stair head.
  box(2580,26,1760,roof,1268,1813,857);
  for(const z of [-8,1722]){
    box(2580,92,34,band,1268,1868,z);
    box(2580,12,48,band,1268,1920,z);
  }
  for(const x of [-8,2544]){
    box(34,92,1730,band,x,1868,857);
    box(48,12,1730,band,x,1920,857);
  }
  box(460,34,390,stair,1142,1843,-158);
  // Gable face built as a triangular prism, ridge centered over the stair core.
  const shape=new THREE.Shape(); shape.moveTo(-220,0); shape.lineTo(220,0); shape.lineTo(0,128); shape.closePath();
  const geo=new THREE.ExtrudeGeometry(shape,{depth:22,bevelEnabled:false});
  const gable=new THREE.Mesh(geo,stair); gable.position.set(1142-cx,1858,tz0-40-cy); root.add(gable);
  box(18,148,34,band,930,1932,tz0-20);
  box(18,148,34,band,1354,1932,tz0-20);
  box(116,68,7,glass,1142,1848,tz0-54);
  box(126,10,24,band,1142,1886,tz0-60);
  box(14,68,9,frame,1112,1848,tz0-59); box(14,68,9,frame,1172,1848,tz0-59);

  // Batch box details by material to keep the facade to a small number of draw calls.
  for(const [material,parts] of boxes){
    const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),material,parts.length);
    const dummy=new THREE.Object3D();
    parts.forEach(([w,h,d,x,y,z],i)=>{dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);});
    mesh.instanceMatrix.needsUpdate=true; mesh.castShadow=true; mesh.receiveShadow=true; root.add(mesh);
  }
  return root;
}
