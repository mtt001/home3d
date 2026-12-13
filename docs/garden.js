// Landscape and pedestrian approach only; site.js supplies roads and site base.
// Shared local centimeters: northwest origin, +X east, +Z south, Y=0 grade.
export function buildGarden(THREE, root) {
  const mat=(c,extra={})=>new THREE.MeshLambertMaterial({color:c,...extra});
  const stone=mat(0x777a73), pale=mat(0xc6c2b7), ivory=mat(0xeee9dc), green=[0x345d38,0x467443,0x62864b].map(c=>mat(c));
  const add=(geo,m,x,y,z)=>{const o=new THREE.Mesh(geo,m);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;root.add(o);return o;};
  const box=(w,h,d,x,y,z,m)=>add(new THREE.BoxGeometry(w,h,d),m,x,y,z);
  // Rounded north-west garden edge, kept within the parcel and clear of the ramp opening.
  const bed=new THREE.Shape(); bed.moveTo(110,-2720); bed.lineTo(670,-2720); bed.quadraticCurveTo(250,-2680,105,-2310); bed.quadraticCurveTo(55,-2130,130,-1970); bed.lineTo(72,-1970); bed.quadraticCurveTo(-24,-2200,110,-2720); bed.closePath();
  const soilGeo=new THREE.ShapeGeometry(bed,32); soilGeo.rotateX(-Math.PI/2); add(soilGeo,mat(0x403b31),0,1,0);
  // Curved low edging follows the garden boundary.
  const edgePts=bed.getPoints(64).map(p=>new THREE.Vector3(p.x,8,-p.y));
  add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(edgePts,true),96,5,6,true),pale,0,0,0);
  // Continuous, gently angled paver walk from west pedestrian gate toward north lobby x=1100,z=-340.
  const centers=[];
  for(let i=0;i<=18;i++){const t=i/18; centers.push([300+800*t,-1595+1255*t]);}
  const left=[],right=[];
  centers.forEach((p,i)=>{const a=centers[Math.max(0,i-1)],b=centers[Math.min(centers.length-1,i+1)],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz);left.push([p[0]-dz/l*62,p[1]+dx/l*62]);right.push([p[0]+dz/l*62,p[1]-dx/l*62]);});
  const path=new THREE.Shape(); path.moveTo(left[0][0],-left[0][1]);left.slice(1).forEach(p=>path.lineTo(p[0],-p[1]));right.reverse().forEach(p=>path.lineTo(p[0],-p[1]));path.closePath();
  const base= new THREE.ShapeGeometry(path,24);base.rotateX(-Math.PI/2);add(base,stone,0,2,0);
  const pgeo=new THREE.BoxGeometry(114,5,114), pmat=ivory;
  centers.forEach(([x,z],i)=>{const p=add(pgeo,pmat,x,5,z);p.rotation.y=(i%2?-.035:.035);});
  // Restrained low clipped hedge accents; leave the office doorway and walk unobstructed.
  const hedgeGeo=new THREE.DodecahedronGeometry(1,0), dummy=new THREE.Object3D(), placements=[];
  for(let i=0;i<9;i++) placements.push([135+i*48,-2140,40]);
  for(let i=0;i<8;i++) placements.push([120+i*52,-2670,36]);
  const hedge=new THREE.InstancedMesh(hedgeGeo,green[1],placements.length);
  placements.forEach(([x,z,s],i)=>{dummy.position.set(x,s*.75,z);dummy.scale.set(s*1.3,s*.85,s);dummy.rotation.y=i*1.9;dummy.updateMatrix();hedge.setMatrixAt(i,dummy.matrix);});hedge.instanceMatrix.needsUpdate=true;hedge.castShadow=true;root.add(hedge);
  // Small groundcover pockets outside the clear path and vehicle ramp.
  const shrubGeo=new THREE.IcosahedronGeometry(1,0), shrubs=new THREE.InstancedMesh(shrubGeo,green[0],18);
  for(let i=0;i<18;i++){const x=90+(i%6)*82,z=-2360+Math.floor(i/6)*90;dummy.position.set(x,28+(i%3)*4,z);dummy.scale.set(25,34,22);dummy.rotation.y=i*1.3;dummy.updateMatrix();shrubs.setMatrixAt(i,dummy.matrix);}shrubs.instanceMatrix.needsUpdate=true;shrubs.castShadow=true;root.add(shrubs);
  return root;
}
