import {matchLeashHands} from '../avatar_leashes.js';

// One indexed batch for both padded loops, the binding along each edge,
// a brass eye and the short keeper that passes through the closed hand.
export function leashCuffs(T,scene){
  const pieces=[],indices=[],colors=[],points=[],tint=new T.Color();
  function add(g,color,strap=false){
    const start=points.length/3;
    points.push(...g.attributes.position.array);
    for(const i of g.index.array)indices.push(start+i);
    tint.setHex(color);
    for(let i=0;i<g.attributes.position.count;i++)colors.push(tint.r,tint.g,tint.b);
    pieces.push({start,end:points.length/3,strap});
    g.dispose();
  }
  for(const color of [0x194b7a,0xa0b632]){
    add(new T.CylinderGeometry(.0375,.0395,.016,20,1,true),color);
    for(const sign of [-1,1])add(new T.TorusGeometry(sign>0 ? .0375 : .0395,.0011,5,20)
      .rotateX(Math.PI/2).translate(0,.007*sign,0),0xffdf98);
    add(new T.BoxGeometry(.013,.014,.015).translate(.041,0,0),color);
    add(new T.TorusGeometry(.008,.0023,6,14).translate(.050,0,0),0xf5bf69);
    add(new T.CylinderGeometry(.006,.007,1,7).translate(0,.5,0),color,true);
  }
  const geo=new T.BufferGeometry(),src=new T.Float32BufferAttribute(points,3);
  const pos=src.clone().setUsage(T.DynamicDrawUsage);
  geo.setAttribute('position',pos);geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.setIndex(indices);
  const mesh=new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:.66}));
  mesh.frustumCulled=false;mesh.visible=false;mesh.name='Leash wrist loops';scene.add(mesh);
  const center=new T.Vector3(),x=new T.Vector3(),axis=new T.Vector3(),z=new T.Vector3();
  const wrist=new T.Vector3(),p=new T.Vector3(),socket=new T.Vector3(),delta=new T.Vector3();
  const band=new T.Matrix4(),keeper=new T.Matrix4(),up=new T.Vector3(0,1,0),q=new T.Quaternion();
  const scale=new T.Vector3();
  return (palms,hands,tips,transfer,direction)=>{
    mesh.visible=!!palms;
    if(!palms)return;
    const assignment=matchLeashHands(hands,tips);
    for(let dog=0;dog<2;dog++){
      const side=assignment[dog],palm=palms[side];
      palm.getWorldPosition(wrist);
      palm.parent.getWorldPosition(axis);
      axis.subVectors(wrist,axis).normalize();
      center.copy(wrist).addScaledVector(axis,-.021);
      // Keep the eye on the outside of the sleeve when the palm rolls.
      const sign=side?-1:1;
      // Bias towards the back of the sleeve to clear the cupped ball
      // even at the bottom of the backswing. Rotate with the walker.
      const dx=direction?.x??0,dz=direction?.z??1;
      x.set(sign*dz-1.55*dx,0,-sign*dx-1.55*dz);
      x.addScaledVector(axis,-x.dot(axis)).normalize();
      z.crossVectors(x,axis).normalize();
      band.makeBasis(x,axis,z).setPosition(center);
      socket.copy(center).addScaledVector(x,.058);
      const hand=hands[side];
      if(transfer?.side===side)hand.lerp(socket,transfer.weight);
      delta.subVectors(hand,socket);
      const length=delta.length();
      if(length>.00001)q.setFromUnitVectors(up,delta.normalize());
      keeper.compose(socket,q,scale.set(1,length,1));
      const stride=pieces.length/2;
      for(let k=dog*stride;k<(dog+1)*stride;k++){
        const {start,end,strap}=pieces[k];
        for(let i=start;i<end;i++){
          p.fromBufferAttribute(src,i).applyMatrix4(strap?keeper:band);
          pos.setXYZ(i,p.x,p.y,p.z);
        }
      }
    }
    pos.needsUpdate=true;
  };
}
