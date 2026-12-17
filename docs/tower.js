import {CORE} from './building_core.js';
// Upper apartment floors and roof massing. Coordinates follow lower_floors.js:
// northwest origin, +X east, +Z south. The upper plan follows the surveyed 2042 x 1510 outline.
export function buildTower(THREE, scene, cx, cy) {
  const root = new THREE.Group();
  root.name = 'Tower · 4F–9F and roof';
  root.visible = false;
  scene.add(root);

  const wall = createTowerTile(THREE);
  const band = new THREE.MeshLambertMaterial({ color: '#857d89' });
  const stair = new THREE.MeshLambertMaterial({ color: '#b89ea6' });
  const frame = new THREE.MeshLambertMaterial({ color: '#746d78' });
  const glass = new THREE.MeshLambertMaterial({ color: '#81999e', side: THREE.DoubleSide });
  const grille = new THREE.MeshLambertMaterial({ color: '#55545a' });
  const roof = new THREE.MeshLambertMaterial({ color: '#8a7b88' });
  const metal = new THREE.MeshLambertMaterial({ color: '#77777b' });
  const planter = new THREE.MeshLambertMaterial({ color: '#92746a' });
  const foliage = new THREE.MeshLambertMaterial({ color: '#567459' });
  const boxes = new Map();
  const box = (w,h,d,mat,x,y,z) => {
    if (w <= 0 || h <= 0 || d <= 0) return;
    const a=boxes.get(mat)||[]; a.push([w,h,d,x-cx,y,z-cy]); boxes.set(mat,a);
  };
  const wallX=(a,b,z,y,h,t=20,m=wall)=>box(b-a,h,t,m,(a+b)/2,y+h/2,z);
  const wallZ=(x,a,b,y,h,t=20,m=wall)=>box(t,h,b-a,m,x,y+h/2,(a+b)/2);
  const poly = [[0,0],[1339,0],[1339,420],[2042,420],[2042,1510],[0,1510]];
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
        // Slim metal balcony rail and long planted trough, repeated as instances.
        box(winW+58,4,5,grille,wx,y+104,z+105);
        box(5,54,5,grille,wx-(winW+58)/2,y+77,z+105);
        box(5,54,5,grille,wx+(winW+58)/2,y+77,z+105);
        for(let q=1;q<8;q++) box(3,48,4,grille,wx-(winW+58)/2+(winW+58)*q/8,y+77,z+105);
        box(winW-8,8,12,frame,wx,y+56,z+80);
        if(f===0 || f===2 || f===4) {
          box(winW-18,25,42,planter,wx,y+74,z+84);
          for(let q=0;q<Math.max(3,Math.floor(winW/42));q++) box(10,22+(q%3)*5,10,foliage,wx-(winW-30)/2+q*(winW-30)/Math.max(1,Math.floor(winW/42)-1),y+94,z+82);
        }
      }
      // A few discreet south-facing condenser units and pipe runs.
      if((f===1 || f===3 || f===5) && (a===360 || a===1395)) {
        box(78,48,58,metal,wx+winW/2+42,y+47,z+30);
        box(82,4,64,frame,wx+winW/2+42,y+20,z+30);
        box(4,50,4,metal,wx+winW/2+18,y+21,z+60);
      }
    }
    // North elevation: large windows and the stair head occupy separate plan intervals.
    for(const [a,b] of [[40,310],[350,610],[1370,1630],[1670,1980]]){
      const northBox=(w,h,d,mat,x,y,z)=>box(w,h,d,mat,x,y,z+(a>1339?420:0));
      const wx=(a+b)/2, ww=b-a-36;
      northBox(ww,158,7,glass,wx,y+163,-11);
      for(const s of [-1,1]) northBox(12,178,34,frame,wx+s*(ww/2+5),y+163,-18);
      northBox(ww+32,13,44,band,wx,y+79,-25); northBox(ww+32,12,42,band,wx,y+246,-22);
      for(let q=0;q<=6;q++) northBox(4,150,7,grille,wx-ww/2+q*ww/6,y+163,-30);
      for(const yy of [y+118,y+210]) northBox(ww-8,4,7,grille,wx,yy,-30);
      // A few realistic condenser units, with brackets and visible refrigerant pipe runs.
      if(f===1 || f===3 || (f===4 && a===40)) {
        const ux=wx+ww/2-34, uy=y+38;
        northBox(92,52,54,metal,ux,uy,-49); northBox(62,4,4,frame,ux,uy-8,-78);
        northBox(4,55,4,metal,ux-33,uy,-76); northBox(4,55,4,metal,ux+33,uy,-76);
        northBox(5,storey-65,5,metal,wx+ww/2+20,y+storey/2,-28);
        northBox(4,4,42,metal,wx+ww/2+10,y+storey-35,-28);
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
  const tx0=CORE.west,tx1=CORE.east,tz0=CORE.north,tz1=700,towerTop=2680, wallTop=2540;
  wallX(tx0,tx1,tz0,0,wallTop,30,stair);
  wallZ(tx0,tz0,tz1,0,wallTop,30,stair); wallZ(tx1,tz0,tz1,0,wallTop,30,stair);
  wallX(tx0,tx1,tz1,0,wallTop,30,stair);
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
  // Tall paired attic windows and a diamond lattice in the upper gable opening.
  box(176,490,12,frame,1142,2240,tz0-20);
  box(146,452,8,glass,1142,2240,tz0-28);
  for(const x of [1092,1142,1192]) box(6,450,14,band,x,2240,tz0-24);
  for(const y of [2035,2140,2245,2350,2455]) box(164,7,12,frame,1142,y,tz0-28);
  // Gable closes the tower above the full-height shaft at y=2540.
  const gableShape=new THREE.Shape();
  gableShape.moveTo(-190,0); gableShape.lineTo(190,0); gableShape.lineTo(0,145); gableShape.closePath();
  const gableGeo=new THREE.ExtrudeGeometry(gableShape,{depth:830,bevelEnabled:false});
  const gable=new THREE.Mesh(gableGeo,stair); gable.position.set(1142-cx,2540,-115-cy); root.add(gable);
  // Short crossed diagonal bars form diamonds wholly inside the gable triangle.
  const diamondGeo=new THREE.BoxGeometry(4,72,8);
  for(const xoff of [-58,0,58]) for(const angle of [-Math.PI/4,Math.PI/4]) {
    const bar=new THREE.Mesh(diamondGeo,band);
    bar.position.set(1142+xoff-cx,2582,tz0-112-cy); bar.rotation.z=angle; root.add(bar);
  }

  // Shaped roof slab follows the L-shaped upper floor perimeter.
  const roofShape=new THREE.Shape();
  roofShape.moveTo(0,0); roofShape.lineTo(1339,0); roofShape.lineTo(1339,-420); roofShape.lineTo(2042,-420);
  roofShape.lineTo(2042,-1510); roofShape.lineTo(0,-1510); roofShape.closePath();
  const roofGeo=new THREE.ShapeGeometry(roofShape);
  const roofMesh=new THREE.Mesh(roofGeo,roof); roofMesh.rotation.x=-Math.PI/2; roofMesh.position.set(-cx,top-12,-cy); roofMesh.receiveShadow=true; root.add(roofMesh);
  // Twin roof slopes rise from y=2540 to ridge y=2685.
  const roofWingGeo=new THREE.BoxGeometry(250,18,830);
  const roofSlope=Math.atan2(145,190);
  const leftRoof=new THREE.Mesh(roofWingGeo,roof); leftRoof.position.set(1047-cx,2612,300-cy); leftRoof.rotation.z=roofSlope; root.add(leftRoof);
  const rightRoof=new THREE.Mesh(roofWingGeo,roof); rightRoof.position.set(1237-cx,2612,300-cy); rightRoof.rotation.z=-roofSlope; root.add(rightRoof);
  // L-shaped parapet follows the roof boundary, with the open setback preserved.
  for(const [a,b,z] of [[0,1339,0],[1339,2042,420],[0,2042,1510]]) box(b-a,34,24,band,(a+b)/2,top+7,z);
  box(24,34,420,band,1339,top+7,210);
  box(24,34,1510,band,0,top+7,755); box(24,34,1090,band,2042,top+7,965);

  // Batch box details by material to keep draw calls low despite the architectural relief.
  for(const [material,parts] of boxes){
    const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),material,parts.length);
    const dummy=new THREE.Object3D();
    parts.forEach(([w,h,d,x,y,z],i)=>{dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);});
    mesh.instanceMatrix.needsUpdate=true; mesh.castShadow=true; mesh.receiveShadow=true; root.add(mesh);
  }
  return root;
}

export function createTowerTile(THREE) {
  const wall = new THREE.MeshLambertMaterial({ color: '#c1a7af' });
  // World-space, low-cost 60 cm tile joints. The grid is evaluated per fragment, without a texture.
  wall.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFacadeWorld;');
    shader.vertexShader = shader.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvec4 localPos = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nlocalPos = instanceMatrix * localPos;\n#endif\nvec4 worldPos = modelMatrix * localPos;\nvFacadeWorld = worldPos.xyz;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFacadeWorld;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec2 tileUv = vFacadeWorld.xz / 60.0;
      vec2 tileCell = abs(fract(tileUv) - 0.5);
      float tileJoint = 1.0 - smoothstep(0.465, 0.49, max(tileCell.x, tileCell.y));
      float tileVariation = 0.975 + 0.025 * fract(sin(dot(floor(tileUv), vec2(17.13, 41.71))) * 43758.5);
      diffuseColor.rgb *= mix(0.78, tileVariation, tileJoint);`);
  };
  wall.customProgramCacheKey = () => 'facade-60cm-pink-grey-tile-v2';
  return wall;
}
