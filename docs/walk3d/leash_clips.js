// Two spring hooks in one draw. Each eye sits on the rig's published buckle
// and the webbing starts at the swivel, 4.6 cm above the eye.
export const SWIVEL_HEIGHT=.046;
// The v3 sculpt has its own baked D-ring. Use the holder transform so
// Sara's 40/42 height scale is applied only once. Keep the rig tip for
// procedural dogs and unknown replacement assets.
export function attachSwivel(dog,tip){
  const url=dog.userData.sculpt;
  if(url==='assets/dogs/maji-sculpt-v3.glb'||url==='assets/dogs/sara-sculpt-v3.glb'){
    const body=dog.getObjectByName('sculpt-body');
    if(body)body.localToWorld(tip.set(4.6,url.includes('sara')?33.5:33.7,0));
  }
  tip.y+=SWIVEL_HEIGHT;
}
export function leashClips(T,scene){
  const geometry=new T.TorusGeometry(.011,.0034,5,12);
  geometry.scale(.84,2.12,1);
  geometry.translate(0,.009,0);
  const stem=new T.CylinderGeometry(.007,.005,.022,8);
  stem.translate(0,.038,0);
  const points=[];
  for(const g of [geometry,stem]){
    const flat=g.toNonIndexed();
    points.push(...flat.attributes.position.array);
    flat.dispose();g.dispose();
  }
  const combined=new T.BufferGeometry();
  combined.setAttribute('position',new T.Float32BufferAttribute(points,3));
  combined.computeVertexNormals();
  const clips=new T.InstancedMesh(combined,new T.MeshStandardMaterial({color:0xeec887,roughness:.38,metalness:.22}),2);
  clips.frustumCulled=false;clips.name='Leash swivels';scene.add(clips);
  const transform=new T.Object3D();
  return (leashes,dogs,tips)=>{
    clips.count=0;
    for(let i=0;i<2;i++){
      if(!leashes?.[i].visible)continue;
      transform.position.copy(tips[i]);
      transform.position.y-=SWIVEL_HEIGHT;
      transform.rotation.y=dogs[i].rotation.y;
      transform.updateMatrix();
      clips.setMatrixAt(clips.count++,transform.matrix);
    }
    clips.visible=clips.count>0;
    clips.instanceMatrix.needsUpdate=true;
  };
}
