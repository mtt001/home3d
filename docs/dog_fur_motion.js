// Drive the visible coat and its instanced roots with the same curve.
// Shoulder and pelvis stay aligned with the planted-leg solver at the ends.
export const bendCoat=`
  uniform float flexion,settle,sideCurl;
  vec3 coatCurve(vec3 p){
    float waist=1.-smoothstep(1.,17.,abs(p.x+2.));
    float underside=1.-smoothstep(12.,24.,p.y);
    p.z+=waist*flexion+sideCurl*(1.-waist)*2.25;
    p.z*=1.+settle*.105*underside;
    p.y-=settle*.13*max(0.,p.y-12.);
    return p;
  }`;

export function posture(sara,uniforms){
  const sign=sara?-1:1;
  return (head,tail,gait,trot,travel,folded,curl,roll,h)=>{
    const stride=trot*travel*(sara?.84:1);
    const rest=folded*(1-roll);
    const sleep=curl*(1-roll);
    uniforms.flexion.value=1.35*stride*Math.sin(gait+.28);
    uniforms.settle.value=rest;
    uniforms.sideCurl.value=-sign*sleep;
    uniforms.sleep.value=sleep;
    // The head lags the shoulders by a fraction of a stride. Counterbalance
    // with the tail, then lay the muzzle across the tucked paws at rest.
    head.position.y+=h*(.028*stride*Math.sin(2*gait-.4)-.19*rest+.045*sleep);
    head.rotation.z+=.061*stride*Math.sin(2*gait-1.2)-.22*rest+.14*sleep;
    head.rotation.x+=sign*.26*sleep;
    head.rotation.y+=sign*.56*sleep;
    head.position.z-=sign*3.2*sleep;
    tail.rotation.y-=.41*stride*Math.sin(gait-.54)+sign*.42*sleep;
    tail.rotation.z+=.24*stride*Math.cos(gait-.46)+.27*rest;
  };
}
