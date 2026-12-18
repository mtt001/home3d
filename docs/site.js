// Site paving and street context in shared plan centimeters. (0,0) is 4C NW;
// +X east, +Z south, Y=0 grade. The containing yard applies the world offset.
export function buildSite(THREE, root) {
  const mat = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });
  const paving = mat('#aaa99f'), asphalt = mat('#454847'), curb = mat('#d5d1c5');
  const line = mat('#e7dfc6'), drain = mat('#555853'), wallMat = mat('#a5a49d',{side:THREE.DoubleSide});
  const add = (geo, material, x, y, z, target = root) => {
    const m = new THREE.Mesh(geo, material); m.position.set(x, y, z);
    m.receiveShadow = true; target.add(m); return m;
  };
  const box = (w,h,d,material,x,y,z,target=root) => add(new THREE.BoxGeometry(w,h,d),material,x,y,z,target);
  const planShape = (draw, material, y=0) => {
    const s = new THREE.Shape();
    let first = true;
    const p = (x,z) => { if (first) { s.moveTo(x,-z); first=false; } else s.lineTo(x,-z); };
    draw(s,p); s.closePath();
    const m=add(new THREE.ShapeGeometry(s),material,0,y,0); m.rotation.x=-Math.PI/2; return m;
  };
  // Parcel: R481.4 west corners and a square northeast notch.
  const land = new THREE.Shape();
  land.moveTo(387.4,2725); land.lineTo(1485,2725); land.lineTo(1485,338);
  land.lineTo(2546,338); land.lineTo(2546,-2074); land.lineTo(387.4,-2074);
  land.absarc(387.4,-1592.6,481.4,-Math.PI/2,-Math.PI,true);
  land.lineTo(-94,2243.6); land.absarc(387.4,2243.6,481.4,Math.PI,Math.PI/2,true);
  land.lineTo(387.4,2725); land.closePath();
  const rampHole=new THREE.Path();
  rampHole.moveTo(910,2525); rampHole.lineTo(1340,2525); rampHole.lineTo(1340,1340); rampHole.lineTo(910,1340); rampHole.closePath();
  land.holes.push(rampHole);
  const ground=add(new THREE.ShapeGeometry(land),paving,0,0,0); ground.rotation.x=-Math.PI/2;

  // 8 m north/west streets and the 20 m south street; west-corner asphalt follows the arcs.
  planShape((s,p)=>{p(-894,-3525);p(2546,-3525);p(2546,-2725);p(-894,-2725);},asphalt,-1);
  planShape((s,p)=>{p(-894,-2725);p(-94,-2725);p(-94,2074);p(-894,2074);},asphalt,-1);
  planShape((s,p)=>{p(-894,2074);p(2546,2074);p(2546,4074);p(-894,4074);},asphalt,-1);
  // 8 m paved shoulders around the rounded southwest and northwest corners.
  planShape((s,p)=>{p(-94,-2725);p(387.4,-2725);p(387.4,-2074);p(-94,-2074);},asphalt,-1);
  planShape((s,p)=>{p(-94,1592.6);p(387.4,1592.6);p(387.4,2074);p(-94,2074);},asphalt,-1);

  // Split straight curbs leave the north vehicle opening and west gate clear.
  box(522.6,12,20,curb,648.7,5,-2735); box(145,12,20,curb,1412.5,5,-2735);
  box(20,12,923.6,curb,-104,5,-1781.8); box(20,12,2502.6,curb,-104,5,341.3);
  box(2158.6,12,20,curb,1467.7,5,2084);
  // Tangent curb segments follow the two outside quarter-circle edges (R491.4).
  const curbRadius=491.4, curbSegments=12, arcStep=Math.PI/2/curbSegments;
  const arcLength=2*curbRadius*Math.sin(arcStep/2), chordRadius=curbRadius*Math.cos(arcStep/2);
  for (let i=0;i<curbSegments;i++) {
    const a=-Math.PI/2-i*arcStep, b=a-arcStep;
    const mid=(a+b)/2, angle=Math.PI/2-mid;
    const x=387.4+chordRadius*Math.cos(mid), zn=-2243.6+chordRadius*Math.sin(mid);
    const north=box(arcLength,12,20,curb,x,5,zn); north.rotation.y=angle;

    const sa=Math.PI-i*arcStep, sb=sa-arcStep;
    const smid=(sa+sb)/2, sangle=Math.PI/2-smid;
    const sx=387.4+chordRadius*Math.cos(smid), sz=1592.6+chordRadius*Math.sin(smid);
    const south=box(arcLength,12,20,curb,sx,5,sz); south.rotation.y=sangle;
  }
  for(let x=-800;x<2450;x+=260){box(120,2,8,line,x,.5,-2795);box(120,2,8,line,x,.5,2150);}

  // South frontage: raised white entry tiles, two shallow steps, then patterned sidewalk.
  // Instancing keeps the repeated paving and road details inexpensive to draw.
  const instancedTiles = (material, specs) => {
    const geo = new THREE.BoxGeometry(1,1,1), mesh = new THREE.InstancedMesh(geo,material,specs.length);
    const dummy = new THREE.Object3D();
    specs.forEach(([x,y,z,w,h,d,angle=0],i)=>{dummy.position.set(x,y,z);dummy.rotation.set(0,angle,0);dummy.scale.set(w,h,d);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);});
    mesh.instanceMatrix.needsUpdate=true; mesh.receiveShadow=true; root.add(mesh); return mesh;
  };
  const tileWhite=mat('#e5e2d9'), tileGray=mat('#aaa9a2'), tileRed=mat('#a66c63'), tileWarm=mat('#c08a79');
  const southArcEdgeX = z => (z>1592.6 && z<2084)
    ? 387.4+Math.sqrt(Math.max(0,491.4*491.4-(z-1592.6)*(z-1592.6))) : 387.4;
  // The outdoor world lays its own +30 / +15 balcony and yard paving here (shopfront.js, street_front.js). These
  // tiles are +45, so with the world on they stood 16 cm proud of it from the arc corner east (a raised white patch
  // across the middle and east bays): only the first row (the shop floor edge) stays; the rest and the steps hide.
  const entryTiles=[],entryFar=[],localFront=[];
  for(let x=14;x<2536;x+=32) for(let z=1718;z<1818;z+=32) if(x+31>=southArcEdgeX(z+16)) (z<1744?entryTiles:entryFar).push([x+16,46,z+16,31,3,31]);
  instancedTiles(tileWhite,entryTiles);
  localFront.push(instancedTiles(tileWhite,entryFar));
  // Two tiled risers and treads transition the 45 cm entry platform to street grade.
  const stepTiles=[];
  for(let x=14;x<2536;x+=40) for(const [z,y] of [[1835,34],[1863,14]]) if(x+39>=southArcEdgeX(z)) stepTiles.push([x+20,y,z,39,3,25]);
  localFront.push(instancedTiles(tileWhite,stepTiles));
  const walkGray=[], walkColor=[];
  for(let x=14;x<2536;x+=48) for(let z=1884;z<2070;z+=48){
    if(x+46<southArcEdgeX(z+24)) continue;
    const row=Math.floor((z-1884)/48), col=Math.floor((x-14)/48);
    (row<2 ? walkGray : ((row+col)%5===0 ? walkColor : walkGray)).push([x+24,2,z+24,46,3,46]);
  }
  instancedTiles(tileGray,walkGray); instancedTiles(tileRed,walkColor);
  // Subtle warm inserts break up the red/gray paving in the outer sidewalk courses.
  const warmPavers=[];
  for(let x=34;x<2536;x+=192) if(x+23>=southArcEdgeX(2020)) warmPavers.push([x,2.2,2020,46,2,46]);
  instancedTiles(tileWarm,warmPavers);

  // Road-edge drain channel stays on the straight curb run, clear of the southwest arc.
  box(1960,8,34,drain,1530,1,2061);
  const grateBars=[];
  for(let x=550;x<2510;x+=12) grateBars.push([x,6,2061,3,3,28]);
  instancedTiles(mat('#858780'),grateBars);
  // Red curb paint follows the rounded southwest corner and continues along the south edge.
  const redLine=mat('#b7443f');
  box(2000,5,12,redLine,1505,3,2070);
  for(let i=0;i<12;i++){
    const a=Math.PI-i*Math.PI/24, b=a-Math.PI/24, mid=(a+b)/2;
    const radius=491.4, len=2*radius*Math.sin(Math.PI/48);
    const m=box(len,5,12,redLine,387.4+radius*Math.cos(mid),3,1592.6+radius*Math.sin(mid));
    m.rotation.y=Math.PI/2-mid;
  }

  // In the standalone model retain the small junction. The world layer
  // supplies terrain-aligned crossings, signals and hydrant when enabled.
  const startJunction=root.children.length;
  // Crosswalks: across the west alley mouth and across Jinhu Road near x=350.
  const stripeMat=mat('#e8e5dc'), crosswalk=[];
  for(let x=-894;x<-94;x+=72) crosswalk.push([x+23,1,2118,46,3,300]);
  // Jinhu Road runs along X; its zebra bars span the full north-south road width.
  for(let x=70;x<630;x+=72) crosswalk.push([x+23,1,3074,46,3,2000]);
  instancedTiles(stripeMat,crosswalk);
  // South-road lane guides, stop bars and two directional arrowheads.
  const laneMarkings=[];
  for(let x=-760;x<2520;x+=260) if(x<0||x>700) laneMarkings.push([x,1,2670,122,2,12],[x,1,3470,122,2,12]);
  instancedTiles(line,laneMarkings);
  const arrowMat=mat('#e4dfd0');
  const arrow=(x,z,dir=1)=>{
    const shape=new THREE.Shape();
    shape.moveTo(x,-z-32); shape.lineTo(x,-z+32); shape.lineTo(x+70*dir,-z+32);
    shape.lineTo(x+70*dir,-z+58); shape.lineTo(x+132*dir,-z); shape.lineTo(x+70*dir,-z-58);
    shape.lineTo(x+70*dir,-z-32); shape.closePath();
    const m=add(new THREE.ShapeGeometry(shape),arrowMat,0,1,0);m.rotation.x=-Math.PI/2;
  };
  arrow(1000,2800,1); arrow(1920,3480,-1);

  // Raised concrete median on the east half of the avenue.
  const islandMat=mat('#b9b8b0');
  box(1120,24,110,islandMat,1940,12,3074);
  box(1080,8,72,mat('#d1cec4'),1940,28,3074);
  for(let x=1410;x<=2470;x+=160) box(18,3,76,curb,x,34,3074);
  // Diagonal yellow keep-clear hatch connects to the west management-room door at z=-1115.
  const yellow=mat('#e0c13b'), grid=[];
  const hatchZ=-1115, hatchHalf=190, hatchLo=-894, hatchHi=-94;
  for(let offset=-360;offset<=360;offset+=76) {
    const centerX=(hatchLo+hatchHi)/2+offset*0.707, centerZ=hatchZ;
    grid.push([centerX,2,centerZ,500,2,7,-Math.PI/4]);
    grid.push([centerX,2,centerZ,500,2,7,Math.PI/4]);
  }
  instancedTiles(yellow,grid);

  // South-west corner signal pole, pedestrian signal, fire hydrant and green lane sign.
  const poleMat=mat('#454a49'), signalMat=mat('#303534'), green=mat('#26734b');
  box(18,480,18,poleMat,80,240,1950);
  const arm=box(16,16,250,poleMat,80,455,2075); arm.rotation.y=Math.PI/2;
  box(46,92,34,signalMat,80,405,2195);
  for(const y of [377,405,433]) add(new THREE.SphereGeometry(9,8,6),mat(y===405?'#e4bb37':'#48534a'),80,y,2176);
  box(28,150,24,poleMat,-42,80,1992); box(48,70,20,signalMat,-42,186,1992);
  for(const y of [168,188,208]) add(new THREE.SphereGeometry(7,8,6),mat('#5fbd7d'),-55,y,1979);
  box(48,88,34,mat('#df352e'),-32,44,2030); box(52,8,38,mat('#bcb7a7'),-32,8,2030);
  const localJunction=new THREE.Group();
  localJunction.name='Standalone junction';
  for(const child of root.children.slice(startJunction))localJunction.add(child);
  root.add(localJunction);
  root.userData.setWorldJunction=enabled=>{localJunction.visible=!enabled;for(const m of localFront)m.visible=!enabled;};
  // Green 358巷 street-name sign (real corner sign, restored): kept outside the standalone-junction
  // group so it also shows when the world layer supplies the crossings.
  box(14,102,14,poleMat,16,70,2010); box(78,98,12,green,16,142,2010);
  if(typeof document!=='undefined'){
    const signCanvas=document.createElement('canvas'); signCanvas.width=256; signCanvas.height=128;
    const signCtx=signCanvas.getContext('2d');
    if(signCtx){
      signCtx.fillStyle='#26734b'; signCtx.fillRect(0,0,256,128);
      signCtx.fillStyle='#fff'; signCtx.font='bold 76px sans-serif'; signCtx.textAlign='center'; signCtx.textBaseline='middle'; signCtx.fillText('358巷',128,64);
      const signTexture=new THREE.CanvasTexture(signCanvas), signTextMat=new THREE.MeshBasicMaterial({map:signTexture,transparent:true,side:THREE.DoubleSide});
      signTexture.colorSpace=THREE.SRGBColorSpace;
      const signText=add(new THREE.PlaneGeometry(72,36),signTextMat,16,142,2003); signText.rotation.y=Math.PI;
    }
  }


  // Fine gray aggregate flecks on the asphalt, generated deterministically and instanced.
  const gritMat=mat('#626562'), grit=[];
  let seed=358204;
  const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
  for(let i=0;i<1500;i++){
    const x=-880+rand()*3400, z=2100+rand()*1930;
    if(x>1380&&x<2500&&z>3015&&z<3135) continue;
    grit.push([x,0.4,z,1+rand()*2,0.8,1+rand()*2]);
  }
  instancedTiles(gritMat,grit);

  // Vehicle opening is continuous with the road for its first 200 cm.
  const width=430, center=1125, left=center-width/2, right=center+width/2;
  // Continuous gentle ramp reaches the hidden underground turn at -150 cm.
  const profile=[[-2525,0],[-1340,-150]];
  const vertices=[];
  for(let i=0;i<profile.length;i++){
    const [z,y]=profile[i]; vertices.push(left,y,z,right,y,z);
  }
  const indices=[];
  for(let i=0;i<profile.length-1;i++){const a=i*2,b=a+2;indices.push(a,b,a+1,a+1,b,b+1);}
  const geo=new THREE.BufferGeometry(); geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3)); geo.setIndex(indices); geo.computeVertexNormals();
  add(geo,mat('#777a77'),0,0,0);
  // Retaining walls align exactly to the opening edges; low guards run beside the descent.
  for(const x of [left,right]) for(let i=0;i<profile.length-1;i++){
    const [z0,y0]=profile[i],[z1,y1]=profile[i+1], v=[x,0,z0,x,y0,z0,x,0,z1,x,y1,z1];
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));g.setIndex([0,2,1,1,2,3]);g.computeVertexNormals();
    add(g,wallMat,0,0,0);
    const guard=box(12,48,Math.abs(z1-z0),wallMat,x,(y0+y1)/2+24,(z0+z1)/2);
    guard.rotation.x=Math.atan2(y0-y1,z1-z0);
  }
  // Entrance channel and subtle transverse markings remain outside the clear opening.
  box(width,8,26,drain,center,1,-2538);
  // Keep the sloped ramp surface clean; flat road markings here would float above it.
  // Garage opening at the below-grade end; the remaining turn to -300 is underground.
  box(390,230,16,mat('#302f2d'),center,-185,-1348);
  box(350,190,6,mat('#514f4b'),center,-185,-1358);
}
