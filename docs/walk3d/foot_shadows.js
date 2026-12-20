// One transparent batch for both shoes and eight paws. Reuse the walk's
// radial mask, with vertex alpha driven by clearance above the walking plane.
export function footShadows(T,scene,mask,dogs){
  const geometry=new T.BufferGeometry(),uv=[],indices=[];
  const xyz=new T.BufferAttribute(new Float32Array(10*4*3),3).setUsage(T.DynamicDrawUsage);
  const rgba=new T.BufferAttribute(new Float32Array(10*4*4).fill(1),4).setUsage(T.DynamicDrawUsage);
  for(let i=0;i<40;i+=4){
    uv.push(0,0,1,0,1,1,0,1);
    indices.push(i,i+1,i+2,i,i+2,i+3);
  }
  geometry.setIndex(indices);
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setAttribute('position',xyz);
  geometry.setAttribute('color',rgba);
  const batch=new T.Mesh(geometry,new T.MeshBasicMaterial({
    map:mask,transparent:true,depthWrite:false,vertexColors:true
  }));
  batch.name='Sole and paw contact';batch.frustumCulled=false;batch.visible=false;scene.add(batch);
  // Read the pad centres once, in the leg frame shared with the streamed
  // sculpt. The rear pads follow their hocks even when a dog folds its legs.
  const pads=[];
  for(const dog of dogs)dog.traverse(node=>{
    const ranges=node.userData.mergedRanges;
    if(!ranges)return;
    const name=Object.keys(ranges).find(key=>key.endsWith('-dark-paw-pad'));
    if(!name)return;
    const [a,b]=ranges[name],pos=node.geometry.attributes.position;
    const box=new T.Box3(),point=new T.Vector3();
    for(let i=a;i<b;i++)box.expandByPoint(point.fromBufferAttribute(pos,i));
    pads.push({dog,node,center:box.getCenter(point)});
  });
  const point=new T.Vector3();
  let count=0;
  function shade(y,dx,dz,length,width,lift,key,shoe=false,plane){
    onContact?.(key,point,dx,dz,lift,shoe);
    const w=Math.max(0,Math.min(1,1-lift));
    if(w===0)return;
    const opacity=w*w*(3-2*w);
    for(let i=0;i<4;i++){
      const along=(i===0||i===3?-1:1)*length,across=(i<2?-1:1)*width;
      const x=along*dx+across*dz,z=along*dz-across*dx;
      xyz.setXYZ(count,point.x+x,y+.006+(plane?plane.x*x+plane.z*z:0),point.z+z);
      rgba.setW(count++,opacity);
    }
  }
  let onContact;
  return (enabled,owner,direction,contact,hideShoes=false)=>{
    onContact=contact;
    count=0;
    if(enabled){
      if(!hideShoes&&owner.root.visible&&owner.feet){
        for(const foot of owner.feet){
          point.setFromMatrixPosition(foot.matrixWorld);
          point.addScaledVector(direction,.052);
          const slope=foot.userData.shoePlane;
          const base=slope?.floor??owner.root.position.y;
          const y=base+(slope ? .052*(direction.x*slope.x+direction.z*slope.z):0);
          shade(y,direction.x,direction.z,.235,.115,(point.y-base-.085)/.09,foot,true,slope);
        }
      }
      for(const {dog,node,center} of pads){
        if(!dog.visible)continue;
        node.localToWorld(point.copy(center));
        const plane=dog.userData.pawPlane,yaw=dog.rotation.y;
        const y=dog.position.y+Math.min(.006,plane?.drop??0)+(plane?plane.x*(point.x-dog.position.x)+plane.z*(point.z-dog.position.z):0);
        shade(y,Math.cos(yaw),-Math.sin(yaw),.096,.076,(point.y-y-.005)/.046,node,false,plane);
      }
    }
    batch.visible=count>0;
    geometry.setDrawRange(0,count/4*6);
    if(count)xyz.needsUpdate=rgba.needsUpdate=true;
  };
}
