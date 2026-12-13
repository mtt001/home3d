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
    const p = (x,z) => s.currentPoint ? s.lineTo(x,-z) : s.moveTo(x,-z);
    draw(s,p); s.closePath();
    const m=add(new THREE.ShapeGeometry(s),material,0,y,0); m.rotation.x=-Math.PI/2; return m;
  };
  // Parcel: R481.4 true circular west corners and a square northeast notch.
  const land = new THREE.Shape();
  land.moveTo(387,2725); land.lineTo(2546,2725); land.lineTo(2546,-2074);
  land.lineTo(387,-2074); land.absarc(387,-1592.6,481.4,-Math.PI/2,-Math.PI,true);
  land.lineTo(-94,2243.6); land.absarc(387,2243.6,481.4,Math.PI,Math.PI/2,true);
  land.lineTo(387,2725); land.closePath();
  const rampHole=new THREE.Path();
  rampHole.moveTo(910,2525); rampHole.lineTo(1340,2525); rampHole.lineTo(1340,1340); rampHole.lineTo(910,1340); rampHole.closePath();
  land.holes.push(rampHole);
  const ground=add(new THREE.ShapeGeometry(land),paving,0,0,0); ground.rotation.x=-Math.PI/2;

  // Public streets meet parcel edges without extending over the stated road limits.
  planShape((s,p)=>{p(-894,-3525);p(2546,-3525);p(2546,-2725);p(-894,-2725);},asphalt,-1);
  planShape((s,p)=>{p(-894,-2725);p(-94,-2725);p(-94,2074);p(-894,2074);},asphalt,-1);
  planShape((s,p)=>{p(-94,2074);p(2546,2074);p(2546,4074);p(-94,4074);},asphalt,-1);
  // Asphalt infill follows the outside of the two rounded parcel corners.
  planShape((s,p)=>{p(-94,-2725);p(387,-2725);p(387,-2243.6);p(-94,-2243.6);},asphalt,-1);
  planShape((s,p)=>{p(-94,1592.6);p(387,1592.6);p(387,2074);p(-94,2074);},asphalt,-1);

  // Raised edge runs stop at the north driveway and west pedestrian gate.
  box(1800,12,20,curb,10,5,-2735); box(1206,12,20,curb,1943,5,-2735);
  box(2640,12,20,curb,1226,5,2084);
  box(20,12,1405,curb,-104,5,-2022.5); box(20,12,2984,curb,-104,5,582);
  // Break the north and west curbs at both access openings.
  for(let x=-800;x<2450;x+=260){box(120,2,8,line,x,.5,-2795);box(120,2,8,line,x,.5,2150);}

  // Vehicle opening is continuous with the road for its first 200 cm.
  const width=430, center=1125, left=center-width/2, right=center+width/2;
  // Ramp profile: level apron, first descent, then a second descent to B1 (-300).
  const profile=[[-2525,0],[-2325,0],[-1900,-165],[-1340,-300]];
  const vertices=[];
  for(let i=0;i<profile.length;i++){
    const [z,y]=profile[i]; vertices.push(left,y,z,right,y,z);
  }
  const indices=[];
  for(let i=0;i<profile.length-1;i++){const a=i*2,b=a+2;indices.push(a,b,a+1,a+1,b,b+1);}
  const geo=new THREE.BufferGeometry(); geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3)); geo.setIndex(indices); geo.computeVertexNormals();
  add(geo,mat('#777a77'),0,0,0);
  // Vertical retaining walls rise from each profile point to grade.
  for(const x of [left-11,right+11]) for(let i=0;i<profile.length-1;i++){
    const [z0,y0]=profile[i],[z1,y1]=profile[i+1], v=[x,0,z0,x,y0,z0,x,0,z1,x,y1,z1];
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));g.setIndex([0,2,1,1,2,3]);g.computeVertexNormals();
    add(g,wallMat,0,0,0);
  }
  // Dark garage opening at the lower end, aligned to the ramp and basement.
  box(390,230,16,mat('#302f2d'),center,-185,-1332);
  box(350,190,6,mat('#514f4b'),center,-185,-1342);
  box(430,8,30,drain,center,-298,-1350);
}
