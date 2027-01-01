// Wrist goals in the standing avatar frame, in centimetres.
const smooth = x => { x=Math.max(0,Math.min(1,x)); return x*x*(3-2*x); };
const pulse = (t,a,b,r) => smooth((t-a)/r)*smooth((b-t)/r);
export function facewashTargets(t) {
  const tap=pulse(t,0,3,1), cup=pulse(t,2,13.8,1.2);
  const lift=Math.max(pulse(t,3.6,7.6,1.15),pulse(t,8.5,12.8,1.2));
  const towel=pulse(t,14.3,21.6,1.5);
  return [-1,1].map((s,i)=>{
    const rest=[s*20,10,85], water=[s*5,37,92];
    const p=rest.map((v,k)=>v+(water[k]-v)*cup);
    if(i) { p[1]+=(32-p[1])*tap; p[2]+=(100-p[2])*tap; }
    const face=[s*(7+0.8*Math.sin(t*3)),23,144+0.7*Math.cos(t*3)];
    for(let k=0;k<3;k++)p[k]+=(face[k]-p[k])*lift;
    const dry=[s*8,24,143+1.2*Math.sin(t*3)];
    for(let k=0;k<3;k++)p[k]+=(dry[k]-p[k])*towel;
    return p;
  });
}
