import {matchLeashHands} from '../avatar_leashes.js';

// Two spring hooks in one draw. Each eye sits on the rig's published buckle
// and the webbing starts at the swivel, 4.6 cm from the eye.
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
  const points=[],colors=[],tint=new T.Color();
  const brass=0xf1bc64,steel=0xe2eef3,bronze=0x87502a;
  function part(g,color){
    const flat=g.toNonIndexed();
    points.push(...flat.attributes.position.array);
    tint.setHex(color);
    for(let i=0;i<flat.attributes.position.count;i++)colors.push(tint.r,tint.g,tint.b);
    flat.dispose();g.dispose();
  }
  // Oval snap, silver sliding gate, thumb lever and two swivel collars.
  part(new T.TorusGeometry(.010,.0031,6,16).scale(1,1.55,1).translate(0,.010,0),brass);
  part(new T.CylinderGeometry(.003,.0038,.016,8).translate(.0095,.010,0),steel);
  part(new T.BoxGeometry(.008,.004,.007).translate(.013,.016,0),brass);
  part(new T.CylinderGeometry(.005,.004,.013,10).translate(0,.029,0),bronze);
  part(new T.CylinderGeometry(.008,.007,.012,12).translate(0,.040,0),steel);
  for(const y of [.034,.045])part(new T.CylinderGeometry(.009,.009,.003,12).translate(0,y,0),brass);
  const combined=new T.BufferGeometry();
  combined.setAttribute('position',new T.Float32BufferAttribute(points,3));
  combined.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  combined.computeVertexNormals();
  const clips=new T.InstancedMesh(combined,new T.MeshStandardMaterial({vertexColors:true,roughness:.38,metalness:.22}),2);
  clips.frustumCulled=false;clips.name='Leash swivels';scene.add(clips);
  const transform=new T.Object3D();
  const up=new T.Vector3(0,1,0),pull=new T.Vector3(),tilt=new T.Quaternion();
  const axes=[up.clone(),up.clone()];
  function update(leashes,dogs,tips){
    clips.count=0;
    for(let i=0;i<2;i++){
      if(!leashes?.[i].visible)continue;
      transform.position.copy(tips[i]);
      transform.position.addScaledVector(axes[i],-SWIVEL_HEIGHT);
      transform.rotation.set(0,dogs[i].rotation.y,0);
      transform.quaternion.premultiply(tilt.setFromUnitVectors(up,axes[i]));
      transform.updateMatrix();
      clips.setMatrixAt(clips.count++,transform.matrix);
    }
    clips.visible=clips.count>0;
    clips.instanceMatrix.needsUpdate=true;
  }
  // Tilt around the D-ring before the rope is solved. A slack lead hangs
  // more upright. Limit the lean to keep the ferrule clear of the coat.
  update.aim=(hands,tips,dt)=>{
    const assignment=matchLeashHands(hands,tips);
    const blend=-Math.expm1(-17*Math.min(dt,.05));
    for(let i=0;i<2;i++){
      const tip=tips[i],axis=axes[i];
      tip.y-=SWIVEL_HEIGHT;
      pull.subVectors(hands[assignment[i]],tip);
      const reach=Math.hypot(pull.x,pull.z);
      pull.y=Math.max(.25,pull.y+.45*Math.max(0,1.4-reach),reach*.55);
      axis.lerp(pull.normalize(),blend).normalize();
      tip.addScaledVector(axis,SWIVEL_HEIGHT);
    }
  };
  return update;
}
