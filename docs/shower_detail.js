// Quiet procedural finish for the existing shower footprint. Dimensions are cm;
// the tiled tray surface stays exactly at the dog bath's 3 cm standing height.
export const SHOWER_DETAIL=Object.freeze({
  trayTop:3,
  colors:Object.freeze({tray:0xe8e9e6,grout:0xbfc3c2,drain:0x777e80,chrome:0xc8ced0}),
  mount:Object.freeze({x:-6,y:112,wallInset:9}),
  meshLimit:5,
});

export function createShowerDetail(T,group,f){
  if(!T?.Group||!group?.add||!f||!(f.w>0)||!(f.d>0)||!(f.h>SHOWER_DETAIL.trayTop))return false;
  const {w,d,h}=f,top=SHOWER_DETAIL.trayTop,C=SHOWER_DETAIL.colors;
  const make=(geometry,color,name)=>{
    const mesh=new T.Mesh(geometry,new T.MeshLambertMaterial({color}));
    mesh.name=name;mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);return mesh;
  };
  // This slab retains the original width and depth with its top at exactly 3 cm.
  const tray=make(new T.BoxGeometry(w,top,d),C.tray,'shower-tiled-tray');
  // Offset only the depth buffer; grout and drain stay flush with the tray.
  Object.assign(tray.material,{polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:2});
  tray.position.y=top/2;
  tray.userData.top=top;

  // Fine, understated grout lines are one batched line object over the tile face.
  const grout=[];
  const nx=5,nz=5,gap=.55;
  for(let i=1;i<nx;i++){
    const x=-w/2+w*i/nx;
    grout.push(x,top,-d/2+gap,x,top,d/2-gap);
  }
  for(let i=1;i<nz;i++){
    const z=-d/2+d*i/nz;
    grout.push(-w/2+gap,top,z,w/2-gap,top,z);
  }
  const groutGeometry=new T.BufferGeometry();
  groutGeometry.setAttribute('position',new T.Float32BufferAttribute(grout,3));
  const groutLines=new T.LineSegments(groutGeometry,new T.LineBasicMaterial({color:C.grout}));
  groutLines.name='shower-tray-grout';group.add(groutLines);

  // Small flush drain: its face is coplanar with the tiled tray.
  const drainX=0,drainZ=d*.22,drainR=2.6;
  const drain=make(new T.CircleGeometry(drainR,16),C.drain,'shower-flush-drain');
  drain.rotation.x=-Math.PI/2;drain.position.set(drainX,top,drainZ);
  const rim=make(new T.TorusGeometry(drainR,0.45,5,16),C.chrome,'shower-drain-rim');
  rim.rotation.x=-Math.PI/2;rim.position.set(drainX,top,drainZ);

  // Riser and overhead head. The riser sits over the existing dog-bath holder.
  const unit=new T.CylinderGeometry(1,1,1,8),steel=new T.MeshLambertMaterial({color:C.chrome});
  const riserX=SHOWER_DETAIL.mount.x,riserZ=d/2-SHOWER_DETAIL.mount.wallInset;
  const details=new T.InstancedMesh(unit,steel,4);details.name='shower-chrome-fittings';
  const p=new T.Vector3(),q=new T.Quaternion(),s=new T.Vector3(),up=new T.Vector3(0,1,0),m=new T.Matrix4();
  const put=(i,a,b,r)=>{
    const start=new T.Vector3(...a),end=new T.Vector3(...b),axis=end.clone().sub(start),len=axis.length();
    q.setFromUnitVectors(up,axis.normalize());p.copy(start).add(end).multiplyScalar(.5);s.set(r,len,r);
    m.compose(p,q,s);details.setMatrixAt(i,m);
  };
  put(0,[riserX,top,riserZ],[riserX,h-8,riserZ],1.25);
  put(1,[riserX, h-17, riserZ],[riserX, h-17, riserZ-12],1.15);
  put(2,[riserX, h-17, riserZ-12],[riserX, h-17, riserZ-20],5.6);
  put(3,[-w/2+5,h-3,d/2-4],[w/2-5,h-3,d/2-4],1.05);
  details.instanceMatrix.needsUpdate=true;details.castShadow=true;details.receiveShadow=true;group.add(details);
  details.userData.mount={x:riserX,y:SHOWER_DETAIL.mount.y,z:riserZ};
  return true;
}
