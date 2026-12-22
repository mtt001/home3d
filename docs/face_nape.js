// Three intersecting surfaces meet below the hairline. Evaluate a common
// soft normal and skin tone in head-fit space before the skinned mesh bake.
// Their native radii, UVs, joint weights and silhouette stay unchanged.
export function softenNape(T, fit, skin, neck, skull, scalp) {
  const smooth=T.MathUtils.smoothstep;
  const point=new T.Vector3(), normal=new T.Vector3(), target=new T.Vector3();
  const toFit=new T.Matrix4(), inverse=new T.Matrix3(), forward=new T.Matrix3();
  const pigment=new T.Color();
  fit.updateMatrix();
  for(const mesh of [neck,skull,scalp]){
    mesh.updateMatrix();
    toFit.copy(mesh.matrix);
    if(mesh===neck)toFit.premultiply(fit.matrix.clone().invert());
    forward.getNormalMatrix(toFit);
    inverse.copy(forward).invert();
    const {position,normal:n,color}=mesh.geometry.attributes;
    const border=mesh===scalp ? new Float32Array(position.count) : null;
    for(let i=0;i<position.count;i++){
      point.fromBufferAttribute(position,i).applyMatrix4(toFit);
      const {x,y,z}=point;
      const rear=smooth(.04-z,.065,.23);
      const mix=rear*smooth(-y,.08,.245)*(1-smooth(-y,.44,.75));
      if(!mix)continue;
      // Round the occipital break into a cylinder. Use the same downward
      // bias on the neck and skull so a high key light can't outline the join.
      target.set(x,-.035,z-.02).normalize();
      normal.fromBufferAttribute(n,i).applyNormalMatrix(forward)
        .lerp(target,mix).normalize().applyNormalMatrix(inverse);
      n.setXYZ(i,normal.x,normal.y,normal.z);
      const skinWeight=mesh===scalp ? mix*smooth(-y,.13,.235) : mix;
      const shade=1-smooth(-y,.30,.72);
      pigment.copy(skin).multiplyScalar(1-.14*shade);
      pigment.g*=1-.03*shade;
      pigment.b*=1-.05*shade;
      const base=mesh.material.color;
      color.setXYZ(i,T.MathUtils.lerp(color.getX(i),pigment.r/base.r,skinWeight),
        T.MathUtils.lerp(color.getY(i),pigment.g/base.g,skinWeight),
        T.MathUtils.lerp(color.getZ(i),pigment.b/base.b,skinWeight));
      if(border)border[i]=skinWeight;
    }
    if(border)mesh.geometry.setAttribute('napeSkin',new T.BufferAttribute(border,1));
  }
}
