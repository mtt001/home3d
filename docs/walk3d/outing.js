import {measurePath,projectPath,pathPoint} from '../world/mobility_paths.js';

// Follow the existing 326 / 45 lane junctions and the recorded park approach.
export function outings(world){
  const home=world.routes[0].p[0],ait=world.routes[1];
  const bridge=ait.wps.find(([name])=>name.includes('錦帶橋'));
  const end=ait.p.findIndex(([x,z])=>x===bridge?.[1]&&z===bridge?.[2]);
  if(end<1)return [];
  return [
    {name:'街廓一圈・Block loop',color:'#ad5235',p:[home,[-38.4,-27.5],[-37.3,-72.1],[80.2,-68],
      [91.5,-67.6],[88.4,-29.2],[84.8,-25.7],home],wps:[['成功路五段45巷・Lane 45',-37.3,-72.1]]},
    {name:'大湖公園・Dahu Park',park:true,color:'#007760',p:ait.p.slice(end).reverse(),wps:[]}
  ];
}

export function crossings(points,walks){
  const path=measurePath(points),out=[];
  for(const {p} of walks){
    const a=projectPath(path,p[0]),b=projectPath(path,p[1]);
    if(Math.max(a.distance,b.distance)>2||Math.abs(a.at-b.at)<3)continue;
    out.push({at:Math.min(a.at,b.at)-1.4,end:Math.max(a.at,b.at)+1});
  }
  const merged=[];
  for(const c of out.sort((a,b)=>a.at-b.at)){
    if(merged.length&&merged.at(-1).end+3>c.at)merged.at(-1).end=Math.max(c.end,merged.at(-1).end);
    else merged.push(c);
  }
  return merged;
}
export function signalStep(zones,before,next,time){
  const zone=zones.find(c=>Math.max(before,next)>=c.at-4&&Math.min(before,next)<=c.end+4);
  if(!zone)return {distance:next,heel:0};
  const forward=next>=before,edge=forward?zone.at:zone.end;
  const inside=before>zone.at&&before<zone.end;
  const clock=time%12,green=inside||clock>=5;
  const wait=!green&&(forward?before<=edge&&next>=edge:before>=edge&&next<=edge);
  const distance=wait?edge:next;
  return {distance,green,wait,zone,clock,seconds:green?0:Math.ceil(5-clock),heel:Math.max(0,1-Math.max(zone.at-distance,distance-zone.end,0)/4)};
}

// Blend forward pull, close heel and separate play arcs in the owner's frame.
export function formation(p,dir,k,time,heel,play,scent){
  const side=k?1:-1,beat=Math.sin(time*1.7+k*2.8);
  const lead=(.73+.38*beat)*(1-heel)+play*(.22+.38*Math.sin(time*3+k));
  const width=.58+.11*beat*(1-heel)+play*(.34+.26*Math.cos(time*3+k));
  let x=p.x+dir.x*lead-dir.z*side*width,z=p.z+dir.z*lead+dir.x*side*width;
  let dx=dir.x,dz=dir.z;
  if(scent?.dog===k){
    const vx=scent.x-p.x,vz=scent.z-p.z,l=Math.hypot(vx,vz)||1;
    dx=vx/l;dz=vz/l;
    // Approach on the forward side of the post. Leave room for the
    // muzzle plus the 15 cm trunk instead of burying the nose in it.
    const sideStep=(dir.x*dz-dir.z*dx>0?1:-1)*.34;
    const reach=Math.min(1.70,l-.34);
    x=p.x+reach*dx+sideStep*dz;z=p.z+reach*dz-sideStep*dx;
    const gap=Math.hypot(scent.x-x,scent.z-z)||1;
    dx=(scent.x-x)/gap;dz=(scent.z-z)/gap;
  }
  return {x,z,dx,dz};
}

export function scentAhead(path,points){
  const stops=[];
  for(const p of points){
    const hit=projectPath(path,p);
    if(hit.distance<.94||hit.distance>2.1)continue;
    const q=pathPoint(path,hit.at);
    stops.push({at:hit.at,x:p[0],z:p[1],dog:(p[1]-q.z)*q.dx-(p[0]-q.x)*q.dz>0?1:0});
  }
  return stops;
}

// Raise the lens until the entire sightline to paw height is clear of the
// triangulated sidewalk. Sample the edges too, as the pavement has crossfall.
export function lensFloor(camera,p,surface){
  const vx=camera.x-p.x,vz=camera.z-p.z,length=Math.hypot(vx,vz)||1;
  const n=Math.min(30,Math.ceil(length/.32));
  let y=p.y+1.9;
  for(let i=1;i<=n;i++){
    const f=i/n,x=p.x+vx*f,z=p.z+vz*f;
    for(const offset of [-.34,0,.34]){
      const ground=surface(x-offset*vz/length,z+offset*vx/length);
      y=Math.max(y,p.y+.32+(ground+.09+f*.68-p.y-.32)/f);
    }
  }
  return y;
}

// Rig view targets are in centimetres relative to the metre-space root.
// The sniff pose needs an explicit excitement value for breath and tail motion.
export function streetAttention(dog,target,investigating,greeting){
  return {
    excitement:investigating?.38:greeting?.72:undefined,
    viewTarget:{x:dog.x+(target.x-dog.x)*100,z:dog.z+(target.z-dog.z)*100}
  };
}

// Keep the last part of red free for the rig's spring-driven rise. A late
// arrival skips the sit, and each dog waits for her own feet to settle.
export function curbPose(k,elapsed,clock){
  const seatedAt=k ? .82 : .34,riseAt=k ? 4.03 : 4.19;
  const t=elapsed-seatedAt;
  if(!(t>=0&&clock<riseAt&&clock-t<=riseAt-1.1+1e-8))return;
  const ease=x=>x<=0?0:x>=1?1:x*x*(3-2*x);
  const weight=ease((t-.14)/.58)*ease((riseAt-clock)/.5);
  return {weight,nod:weight*(.31+.045*Math.sin(t*4)),
    tilt:weight*(k?-.19:.14),wag:weight*.22*Math.sin(t*(k?10:12))};
}
