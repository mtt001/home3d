// Pure automatic-shot fitting shared by the viewer and shot_check. Coordinates use
// Three's world convention (x right, y up, z depth). Manual views are never changed.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const mix=(a,b,t)=>a+(b-a)*t;
const norm=v=>{const n=Math.hypot(v.x,v.y,v.z)||1;return{x:v.x/n,y:v.y/n,z:v.z/n};};
export function fitActivityShot(view,origin,targets,{fov=73,aspect=4/3,margin=.84,dt=.1,manual=false,state=null,clear=()=>true}={}){
  if(manual||!targets?.length)return view;
  const aim0={x:origin.x+(view.targetX||0),y:view.targetY??91,z:origin.z+(view.targetZ||0)};
  const eye0={x:origin.x+view.dx,y:view.y,z:origin.z+view.dz};
  const axis=norm({x:eye0.x-aim0.x,y:eye0.y-aim0.y,z:eye0.z-aim0.z});
  const right=norm({x:axis.z,y:0,z:-axis.x}),up=norm({x:-axis.y*right.z,y:axis.z*right.x-axis.x*right.z,z:axis.y*right.x});
  const center={x:targets.reduce((s,p)=>s+p.x,0)/targets.length,y:targets.reduce((s,p)=>s+p.y,0)/targets.length,z:targets.reduce((s,p)=>s+p.z,0)/targets.length};
  const tanVMargin=Math.tan(fov*Math.PI/360)*margin,tanHMargin=tanVMargin*aspect;
  let distance=110;
  for(const p of targets){const x=p.x-center.x,y=p.y-center.y,z=p.z-center.z;distance=Math.max(distance,Math.abs(x*right.x+y*right.y+z*right.z)/tanHMargin+80,Math.abs(x*up.x+y*up.y+z*up.z)/tanVMargin+80);}
  distance=clamp(distance,110,2200);
  const tanV=Math.tan(fov*Math.PI/360),tanH=tanV*aspect;
  let best=null;
  // Check real sight-line constraints as well as framing. A geometrically wide shot
  // through a wall is not a valid automatic composition.
  for(let turn=-6;turn<=6;turn++)for(const scale of [1,1.35,1.8]){
    const a=turn*Math.PI/12,c=Math.cos(a),s=Math.sin(a),v={x:axis.x*c+axis.z*s,y:axis.y,z:-axis.x*s+axis.z*c};
    const d=Math.min(2200,distance*scale),eye={x:center.x+v.x*d,y:center.y+v.y*d,z:center.z+v.z*d};
    const f=norm({x:center.x-eye.x,y:center.y-eye.y,z:center.z-eye.z}),r=norm({x:f.z,y:0,z:-f.x}),u=norm({x:f.y*r.z-f.z*r.y,y:f.z*r.x-f.x*r.z,z:f.x*r.y-f.y*r.x});
    let score=0;
    for(const p of targets){const q={x:p.x-eye.x,y:p.y-eye.y,z:p.z-eye.z},depth=q.x*f.x+q.y*f.y+q.z*f.z,x=(q.x*r.x+q.y*r.y+q.z*r.z)/(depth*tanH),y=(q.x*u.x+q.y*u.y+q.z*u.z)/(depth*tanV);if(depth>0&&Math.abs(x)<=margin&&Math.abs(y)<=margin&&clear(p,eye))score++;}
    const cost=score*1000-Math.abs(d-distance)*.01-Math.abs(turn)*.1;
    if(!best||cost>best.cost)best={cost,eye};
  }
  const goalEye=best?.eye??{x:center.x+axis.x*distance,y:center.y+axis.y*distance,z:center.z+axis.z*distance};
  const k=1-Math.exp(-Math.max(0,dt)*3.5),prior=state?.eye??eye0,priorAim=state?.aim??aim0;
  const eye={x:mix(prior.x,goalEye.x,k),y:mix(prior.y,goalEye.y,k),z:mix(prior.z,goalEye.z,k)};
  const aim={x:mix(priorAim.x,center.x,k),y:mix(priorAim.y,center.y,k),z:mix(priorAim.z,center.z,k)};
  if(state){state.eye=eye;state.aim=aim;}
  return{...view,dx:eye.x-origin.x,y:eye.y,dz:eye.z-origin.z,targetX:aim.x-origin.x,targetY:aim.y,targetZ:aim.z-origin.z};
}
