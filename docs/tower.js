// Upper apartment floors and roof massing. Coordinates follow lower_floors.js:
// northwest origin, +X east, +Z south. The upper plan follows the surveyed 2042 x 1510 outline.
export function buildTower(THREE, scene, cx, cy) {
  const root = new THREE.Group();
  root.name = 'Tower · 4F–9F and roof';
  root.visible = false;
  scene.add(root);

  const wall = new THREE.MeshLambertMaterial({ color: '#b68d72' });
  // World-space, low-cost 10 cm tile joints. The grid is evaluated per fragment, without a texture.
  wall.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFacadeWorld;');
    shader.vertexShader = shader.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvFacadeWorld = worldPosition.xyz;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFacadeWorld;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec2 tileUv = vFacadeWorld.xz * 0.01;
      vec2 tileCell = abs(fract(tileUv) - 0.5);
      float tileJoint = 1.0 - smoothstep(0.465, 0.49, max(tileCell.x, tileCell.y));
      float tileVariation = 0.975 + 0.025 * fract(sin(dot(floor(tileUv), vec2(17.13, 41.71))) * 43758.5);
      diffuseColor.rgb *= mix(0.78, tileVariation, tileJoint);`);
  };
  wall.customProgramCacheKey = () => 'facade-10cm-tile-v1';
  const band = new THREE.MeshLambertMaterial({ color: '#d0b395' });
  const stair = new THREE.MeshLambertMaterial({ color: '#a18480' });
  const frame = new THREE.MeshLambertMaterial({ color: '#493a35' });
  const glass = new THREE.MeshLambertMaterial({ color: '#81999e', side: THREE.DoubleSide });
  const grille = new THREE.MeshLambertMaterial({ color: '#514946' });
  const roof = new THREE.MeshLambertMaterial({ color: '#79665e' });
  const metal = new THREE.MeshLambertMaterial({ color: '#777773' });
  const boxes = new Map();
  const box = (w,h,d,mat,x,y,z) => {
    if (w <= 0 || h <= 0 || d <= 0) return;
    const a=boxes.get(mat)||[]; a.push([w,h,d,x-cx,y,z-cy]); boxes.set(mat,a);
  };
  const wallX=(a,b,z,y,h,t=20,m=wall)=>box(b-a,h,t,m,(a+b)/2,y+h/2,z);
  const wallZ=(x,a,b,y,h,t=20,m=wall)=>box(t,h,b-a,m,x,y+h/2,(a+b)/2);
  const poly = [[0,0],[1339,0],[1339,420],[2042,420],[2042,1510],[945,1510],[945,0]];
  const edges = poly.map((p,i)=>[p[0],p[1],poly[(i+1)%poly.length][0],poly[(i+1)%poly.length][1]]);
  const floors=6, storey=300, top=floors*storey;

  // Segmented perimeter preserves the north-west 4C wing and the set-back north-east wing.
  for(let f=0;f<floors;f++){
    const y=f*storey;
    for(const [ax,az,bx,bz] of edges){
      if(Math.abs(az-bz)<1) wallX(Math.min(ax,bx),Math.max(ax,bx),az,y,storey);
      else wallZ(ax,Math.min(az,bz),Math.max(az,bz),y,storey);
    }
    // South elevation: broad grouped sash windows, substantial iron grilles, and projecting bays.
    for(const [a,b,kind] of [[35,315,'pair'],[360,610,'wide'],[650,900,'wide'],[970,1210,'pair'],[1395,1635,'wide'],[1690,1980,'pair']]){
      const ww=b-a, z=1510+16, winW=kind==='wide'?ww-48:ww-70, h=kind==='wide'?158:142, wx=(a+b)/2;
      box(winW,h,7,glass,wx,y+163,z);
      for(const s of [-1,1]) box(10,h+22,30,frame,wx+s*(winW/2+5),y+163,z+10);
      box(winW+35,14,50,band,wx,y+82,z+24); box(winW+28,12,42,band,wx,y+246,z+20);
      const n=kind==='wide'?4:3;
      for(let k=1;k<n;k++) box(5,h,12,frame,wx-winW/2+winW*k/n,y+163,z+19);
      for(let q=0;q<=5;q++) box(4,h-10,7,grille,wx-winW/2+q*winW/5,y+163,z+32);
      for(const yy of [y+112,y+213]) box(winW-4,4,7,grille,wx,yy,z+32);
      if(kind==='wide' || iBay(f,a)) {
        box(winW+72,16,112,band,wx,y+49,z+50);
        box(winW+64,8,8,frame,wx,y+104,z+105);
        for(let q=0;q<=6;q++) box(3,51,4,frame,wx-(winW+58)/2+q*(winW+58)/6,y+77,z+105);
      }
    }
    // North elevation: large windows and the stair head occupy separate plan intervals.
    for(const [a,b] of [[40,310],[350,610],[1370,1630],[1670,1980]]){
      const wx=(a+b)/2, ww=b-a-36;
      box(ww,158,7,glass,wx,y+163,-11);
      for(const s of [-1,1]) box(12,178,34,frame,wx+s*(ww/2+5),y+163,-18);
      box(ww+32,13,44,band,wx,y+79,-25); box(ww+32,12,42,band,wx,y+246,-22);
      for(let q=0;q<=6;q++) box(4,150,7,grille,wx-ww/2+q*ww/6,y+163,-30);
      for(const yy of [y+118,y+210]) box(ww-8,4,7,grille,wx,yy,-30);
      // A few realistic condenser units, with brackets and visible refrigerant pipe runs.
      if(f===1 || f===3 || (f===4 && a===40)) {
        const ux=wx+ww/2-34, uy=y+38;
        box(92,52,54,metal,ux,uy,-49); box(62,4,4,frame,ux,uy-8,-78);
        box(4,55,4,metal,ux-33,uy,-76); box(4,55,4,metal,ux+33,uy,-76);
        box(5,storey-65,5,metal,wx+ww/2+20,y+storey/2,-28);
        box(4,4,42,metal,wx+ww/2+10,y+storey-35,-28);
      }
    }
    // East end: deep central bay with flanking brick piers and narrow, pale sash strips.
    for(const zc of [610,930,1250]){
      box(7,178,188,glass,2042+16,y+164,zc);
      for(const s of [-1,1]) box(34,207,26,wall,2042+26,y+164,zc+s*104);
      box(46,14,226,band,2042+34,y+76,zc); box(50,12,230,band,2042+34,y+253,zc);
    }
    // West facade keeps the narrow vertical window rhythm and heavy brick pilasters.
    for(const zc of [180,500,820,1140,1390]){
      box(7,172,112,glass,-12,y+160,zc);
      for(const s of [-1,1]) box(26,202,18,wall,-25,y+160,zc+s*70);
      box(36,12,154,band,-31,y+74,zc);
      for(const z of [zc-70,zc+70]) box(34,22,18,wall,-26,y+160,z);
    }
    // Fine floor courses trace the stepped footprint instead of bridging the recess.
    for(const [ax,az,bx,bz] of edges){
      if(Math.abs(az-bz)<1) box(Math.abs(bx-ax)+32,18,42,band,(ax+bx)/2,y+12,az+(az===0?-4:4));
      else box(42,18,Math.abs(bz-az)+32,band,ax+(ax===0?-4:4),y+12,(az+bz)/2);
    }
  }
  function iBay(f,a){ return f%2===0 && (a===360 || a===1395); }

  // Stair tower, 394 cm wide, centered at x=1142, north edge z=-50 and 750 cm deep.
  // Closed shaft rises above the apartment roof; tall openings continue into the roof head.
  const tx0=945,tx1=1339,tz0=-50,tz1=700,towerTop=2680;
  wallX(tx0,tx1,tz0,0,towerTop,30,stair);
  wallZ(tx0,tz0,tz1,0,towerTop,30,stair); wallZ(tx1,tz0,tz1,0,towerTop,30,stair);
  wallX(tx0,tx1,tz1,0,towerTop,30,stair);
  // Broad recessed vertical window strip across all floors, with substantial frame and grille.
  box(188,top+240,10,frame,1142,top/2+28,tz0-20);
  box(148,top+190,8,glass,1142,top/2+28,tz0-27);
  for(const x of [1000,1040,1244,1284]) box(20,towerTop-80,38,band,x,towerTop/2,tz0-23);
  for(let f=0;f<6;f++){
    const wy=f*300+156;
    box(140,170,9,glass,1142,wy,tz0-33);
    for(const x of [1070,1142,1214]) box(6,170,12,frame,x,wy,tz0-40);
    for(const yy of [wy-88,wy+88]) box(154,12,38,band,1142,yy,tz0-46);
    for(let q=0;q<=5;q++) box(4,162,6,grille,1074+q*27.2,wy,tz0-51);
    for(const yy of [wy-48,wy+48]) box(134,4,6,grille,1142,yy,tz0-51);
    box(tx1-tx0+58,22,54,band,1142,f*300+12,tz0-6);
    // Tower side windows add depth and daylight to the stair flights.
    for(const x of [tx0-17,tx1+17]) {
      box(9,140,106,glass,x,wy,300);
      box(28,166,15,frame,x,wy,242); box(28,166,15,frame,x,wy,358);
    }
  }
  // Stepped cap, raised attic stage and paired sloping roof planes, all following the narrow tower footprint.
  for(const [w,h,d,y,z] of [[470,35,824,1817,325],[432,52,770,1859,325],[396,28,730,1899,325],[360,34,686,1930,325]])
    box(w,h,d,band,1142,y,z);
  box(360,620,330,stair,1142,2245,190);
  // Tall paired attic windows and a diamond lattice in the upper gable opening.
  box(176,490,12,frame,1142,2240,20);
  box(146,452,8,glass,1142,2240,11);
  for(const x of [1092,1142,1192]) box(6,450,14,band,x,2240,3);
  for(const y of [2035,2140,2245,2350,2455]) box(164,7,12,frame,1142,y,2);
  // Stepped shoulders and triangular pediment at y=2680.
  for(const [x,w,h,y] of [[936,32,270,2520],[1348,32,270,2520],[960,26,190,2585],[1330,26,190,2585]])
    box(w,h,40,band,x,y,6);
  const gableShape=new THREE.Shape();
  gableShape.moveTo(-190,0); gableShape.lineTo(190,0); gableShape.lineTo(0,145); gableShape.closePath();
  const gableGeo=new THREE.ExtrudeGeometry(gableShape,{depth:28,bevelEnabled:false});
  const gable=new THREE.Mesh(gableGeo,stair); gable.position.set(1142-cx,2540,tz0-54-cy); root.add(gable);
  // Diamond cutout motif, drawn as crossed diagonal bars within the pediment.
  for(let i=-4;i<=4;i++){
    const len=150-Math.abs(i)*30, x=1142+i*28;
    box(5,len,8,band,x,2590+len/2,tz0-75);
  }
  box(7,140,8,band,1142,2600,tz0-77);
  for(const s of [-1,1]) box(170,6,10,band,1142,2550+s*4,tz0-77);

  // Shaped roof slab follows the L-shaped upper floor perimeter.
  const roofShape=new THREE.Shape();
  roofShape.moveTo(0,0); roofShape.lineTo(1339,0); roofShape.lineTo(1339,420); roofShape.lineTo(2042,420);
  roofShape.lineTo(2042,1510); roofShape.lineTo(945,1510); roofShape.lineTo(945,0); roofShape.closePath();
  const roofGeo=new THREE.ShapeGeometry(roofShape);
  const roofMesh=new THREE.Mesh(roofGeo,roof); roofMesh.rotation.x=Math.PI/2; roofMesh.position.set(-cx,top-12,-cy); roofMesh.receiveShadow=true; root.add(roofMesh);
  // Stair roof covers the full 750 cm depth with two sloping planes and raised ridge.
  box(430,20,790,roof,1142,top+16,325);
  const roofWingGeo=new THREE.BoxGeometry(230,18,790);
  const leftRoof=new THREE.Mesh(roofWingGeo,roof); leftRoof.position.set(1060-cx,top+66,325-cy); leftRoof.rotation.z=-0.17; root.add(leftRoof);
  const rightRoof=new THREE.Mesh(roofWingGeo,roof); rightRoof.position.set(1224-cx,top+66,325-cy); rightRoof.rotation.z=0.17; root.add(rightRoof);

  // Batch box details by material to keep draw calls low despite the architectural relief.
  for(const [material,parts] of boxes){
    const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),material,parts.length);
    const dummy=new THREE.Object3D();
    parts.forEach(([w,h,d,x,y,z],i)=>{dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);});
    mesh.instanceMatrix.needsUpdate=true; mesh.castShadow=true; mesh.receiveShadow=true; root.add(mesh);
  }
  return root;
}
