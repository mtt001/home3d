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
    const mid=(a+b)/2, angle=mid+Math.PI/2;
    const x=387.4+chordRadius*Math.cos(mid), zn=-2243.6+chordRadius*Math.sin(mid);
    const north=box(arcLength,12,20,curb,x,5,zn); north.rotation.y=angle;

    const sa=Math.PI-i*arcStep, sb=sa-arcStep;
    const smid=(sa+sb)/2, sangle=smid+Math.PI/2;
    const sx=387.4+chordRadius*Math.cos(smid), sz=1592.6+chordRadius*Math.sin(smid);
    const south=box(arcLength,12,20,curb,sx,5,sz); south.rotation.y=sangle;
  }
  for(let x=-800;x<2450;x+=260){box(120,2,8,line,x,.5,-2795);box(120,2,8,line,x,.5,2150);}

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
  for(const z of [-2390,-2200,-2010,-1820,-1630,-1440]) box(width-24,2,12,line,center,.5,z);
  // Garage opening at the below-grade end; the remaining turn to -300 is underground.
  box(390,230,16,mat('#302f2d'),center,-185,-1348);
  box(350,190,6,mat('#514f4b'),center,-185,-1358);
}
