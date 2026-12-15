import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

// Validate source coordinates against the projected centerline and the
// sidewalk-adjusted waypoint indices. The checked-in source works offline.
export function validateWalkRoutes(source,world){
  const fail=message=>{throw Error(message);};
  const {lat,lon}=world.origin,k=111320*Math.cos(lat*Math.PI/180);
  const project=([x,y])=>[(x-lon)*k,(lat-y)*110540];
  const matches=(a,b,tolerance=.051)=>a.length===b.length&&a.every((v,i)=>Math.abs(v-b[i])<=tolerance);
  if(source.routes.length!==world.routes.length)fail('Route count differs');
  for(let r=0;r<source.routes.length;r++){
    const s=source.routes[r],w=world.routes[r],prefix=s.name+' ';
    if(s.name!==w.name||s.color!==w.color||
      s.legs.reduce((n,leg)=>n+leg[2],0)!==s.total)fail(prefix+'metadata differs');
    if(s.coords.length!==w.p_centerline.length||s.coords.length!==w.p.length)
      fail(prefix+'vertex count differs');
    for(let i=0;i<s.coords.length;i++){
      if(!matches(project(s.coords[i]),w.p_centerline[i]))fail(prefix+'centerline '+i);
      if(!w.p[i].every(Number.isFinite))fail(prefix+'invalid sidewalk '+i);
    }
    const length=w.p.slice(1).reduce((n,p,i)=>n+Math.hypot(p[0]-w.p[i][0],p[1]-w.p[i][1]),0);
    if(Math.abs(length-w.total)>.51)fail(prefix+'sidewalk length differs');
    if(s.wps.length!==w.wps.length)fail(prefix+'waypoint count differs');
    let previous=-1;
    for(let j=0;j<s.wps.length;j++){
      const [name,x,y]=s.wps[j];
      const i=s.coords.findIndex(([a,b],n)=>n>previous&&a===x&&b===y);
      if(i<0||w.wps[j][0]!==name||!matches(w.p[i],w.wps[j].slice(1),1e-8))
        fail(prefix+'waypoint '+name);
      previous=i;
    }
    if(!matches(project(source.home),w.p_centerline[0])||
      !matches(project(source.home),w.p_centerline.at(-1)))fail(prefix+'home differs');
  }
  return source.routes.length;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const source=JSON.parse(readFileSync(process.argv[2]||new URL('../tests/fixtures/walk-routes.source.json',import.meta.url)));
  const world=JSON.parse(readFileSync(process.argv[3]||new URL('../docs/walk3d/world.json',import.meta.url)));
  console.log('Validated '+validateWalkRoutes(source,world)+' routes');
}
