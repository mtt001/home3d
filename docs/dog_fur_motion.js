// Drive the visible coat and its instanced roots with the same curve.
// Shoulder and pelvis stay aligned with the planted-leg solver at the ends.
export const bendCoat=`
  uniform float flexion,settle,sideCurl,neckDown;
  vec3 coatCurve(vec3 p){
    float waist=1.-smoothstep(1.,17.,abs(p.x+2.));
    float underside=1.-smoothstep(12.,24.,p.y);
    p.z+=waist*flexion+sideCurl*(1.-waist)*2.25;
    p.z*=1.+settle*.105*underside;
    p.y-=settle*.13*max(0.,p.y-12.);
    // The sculpt's neck stub lies down with a lowered head; left standing it was a hump on the shoulders.
    p.y-=neckDown*.88*smoothstep(1.,16.,p.x)*max(0.,p.y-30.5);
    return p;
  }`;

export function posture(sara,uniforms){
  const sign=sara?-1:1;
  return (head,tail,gait,trot,travel,folded,curl,roll,h,bendTurn=0)=>{
    const stride=trot*travel*(sara?.84:1);
    const rest=folded*(1-roll);
    const sleep=curl*(1-roll);
    uniforms.flexion.value=bendTurn+1.35*stride*Math.sin(gait+.28);
    uniforms.settle.value=rest;
    uniforms.sideCurl.value=0;   // the side-lying sleep rolls the whole dog; no C-curl
    uniforms.sleep.value=sleep;
    // The head lags the shoulders by a fraction of a stride. Counterbalance
    // with the tail, then lay the muzzle across the tucked paws at rest.
    head.position.y+=h*(.028*stride*Math.sin(2*gait-.4)-.19*rest);
    head.rotation.z+=.061*stride*Math.sin(2*gait-1.2)-.22*rest;
    tail.rotation.y-=.41*stride*Math.sin(gait-.54);
    tail.rotation.z+=.24*stride*Math.cos(gait-.46)+.27*rest;
  };
}
