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

// The neck: the front top of the body sculpt turns down about the shoulder as the head is lowered, so the
// surface and its markings go with the head. neckFold is the same turn for the fur fins (body cm).
// drop: the crest behind the head also sinks, or a turned neck leaves a dome standing above the shoulders.
const NECK={x:5,y:25,turn:.95,x0:2,x1:20,y0:17,y1:29,drop:.62,top:26};
const ease=(a,b,v)=>{const t=Math.min(1,Math.max(0,(v-a)/(b-a)));return t*t*(3-2*t);};
export function neckTurn(x,y,amount){return -NECK.turn*amount*ease(NECK.x0,NECK.x1,x)*ease(NECK.y0,NECK.y1,y);}
export function bendNeck(geometry,amount){
  const p=geometry.attributes.position,n=geometry.attributes.normal,{rest,restNormal}=geometry.userData;
  for(let i=0;i<p.count;i++){
    const x=rest[3*i],y=rest[3*i+1],a=neckTurn(x,y,amount),c=Math.cos(a),s=Math.sin(a),dx=x-NECK.x,dy=y-NECK.y;
    let v=a?NECK.y+dx*s+dy*c:y;
    v-=NECK.drop*amount*ease(-4,9,x)*Math.max(0,v-NECK.top);
    p.setXY(i,a?NECK.x+dx*c-dy*s:x,v);
    if(n){const u=restNormal[3*i],v=restNormal[3*i+1];n.setXY(i,u*c-v*s,u*s+v*c);}
  }
  p.needsUpdate=true;if(n)n.needsUpdate=true;geometry.computeBoundingSphere();
}
export const neckFold=`
  uniform float neck;
  vec3 neckFold(vec3 p){
    float a=-${NECK.turn}*neck*smoothstep(${NECK.x0}.,${NECK.x1}.,p.x)*smoothstep(${NECK.y0}.,${NECK.y1}.,p.y);
    vec2 d=p.xy-vec2(${NECK.x}.,${NECK.y}.);
    float x=p.x;
    p.xy=vec2(${NECK.x}.,${NECK.y}.)+vec2(d.x*cos(a)-d.y*sin(a),d.x*sin(a)+d.y*cos(a));
    p.y-=${NECK.drop}*neck*smoothstep(-4.,9.,x)*max(0.,p.y-${NECK.top}.);
    return p;
  }`;

export function posture(sara,uniforms){
  const sign=sara?-1:1;
  return (head,tail,gait,trot,travel,folded,curl,roll,h,bendTurn=0,round=0)=>{
    const stride=trot*travel*(sara?.84:1);
    const rest=folded*(1-roll);
    const sleep=curl*(1-roll);
    uniforms.flexion.value=bendTurn+1.35*stride*Math.sin(gait+.28);
    uniforms.settle.value=rest;
    uniforms.sideCurl.value=sign*round*6.5;   // curled up asleep; the side-lying sleep rolls the whole dog instead
    uniforms.sleep.value=sleep;
    // The head lags the shoulders by a fraction of a stride. Counterbalance
    // with the tail, then lay the muzzle across the tucked paws at rest.
    head.position.y+=h*(.028*stride*Math.sin(2*gait-.4)-.19*rest);
    head.rotation.z+=.061*stride*Math.sin(2*gait-1.2)-.22*rest;
    tail.rotation.y-=.41*stride*Math.sin(gait-.54);
    tail.rotation.z+=.24*stride*Math.cos(gait-.46)+.27*rest;
  };
}
