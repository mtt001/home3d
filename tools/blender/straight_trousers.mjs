// Keep the fitted standing trouser centerline between the hip and ankle.
// The correction is stored in the same signed-byte field as the body drape.
export function straightenTrousers(data, mesh, T, step, fitted=false) {
  const at=mesh.geometry.attributes.position, unbind=mesh.bindMatrix.clone().invert();
  const joint=name=>{
    const i=mesh.skeleton.bones.findIndex(b=>new RegExp('^'+name+'$','i').test(b.name));
    return new T.Vector3().setFromMatrixPosition(mesh.skeleton.boneInverses[i].clone().invert()).applyMatrix4(unbind);
  };
  for(const side of ['l','r']){
    const p=mesh.userData.parts.find(p=>p.name==='outfit-continuous-trouser-'+side);
    const key=p.name+':0',bytes=Buffer.from(data[key],'base64');
    const a=joint('upperleg[._]?'+side),b=joint('foot[._]?'+side);
    for(let r=9;r<=22;r++){
      let x=0,y=0;
      for(let j=0;j<18;j++){
        const i=r*18+j,k=p.vertexStart+i;
        x+=(at.getX(k)+(fitted?0:bytes.readInt8(3*i)*step))/18;
        y+=(at.getY(k)+(fitted?0:bytes.readInt8(3*i+1)*step))/18;
      }
      const line=a.x+(b.x-a.x)*(y-a.y)/(b.y-a.y);
      const shift=(line-x)*T.MathUtils.smoothstep(r,8,12)*(1-T.MathUtils.smoothstep(r,20,23));
      for(let j=0;j<18;j++){
        const k=3*(r*18+j);bytes.writeInt8(bytes.readInt8(k)+Math.round(shift/step),k);
      }
    }
    data[key]=bytes.toString('base64');
  }
}

// Leave a little cloth on the inner knee. The outer seam stays on the
// fitted leg, while the inside tapers back into the thigh and shin.
export function easeInnerKnee(data, step) {
  for (const side of ['l','r']) {
    const key='outfit-continuous-trouser-'+side+':0', bytes=Buffer.from(data[key],'base64');
    const sign=side==='l'?1:-1;
    for(let r=12;r<=18;r++)for(let j=0;j<18;j++){
      const inner=Math.max(0,-sign*Math.cos(2*Math.PI*j/18));
      const ease=.043*Math.exp(-(((r-15)/2.4)**2))*inner*inner;
      const k=3*(r*18+j);
      bytes.writeInt8(bytes.readInt8(k)-sign*Math.round(ease/step),k);
    }
    data[key]=bytes.toString('base64');
  }
}
