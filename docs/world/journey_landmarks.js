import {measurePath,projectPath} from './mobility_paths.js';

// Use names and coordinates from the same OSM data as the world.
export function landmarkSites(world){
  const sites=[];
  function add(name,points,radius=24){
    if(!points.length)return;
    sites.push({name,points,path:points.length>1?measurePath(points):null,radius});
  }
  for(const r of world.roads??[])if(r.n==='錦帶橋')add(r.n,r.p);
  for(const p of world.details?.points??[]){
    const name=p.name??p.n??'';
    if(name==='大湖公園')add(name,[p.p],28);
    else if(name.includes('白鷺鷥山')&&name.includes('登山口'))add(name,[p.p],25);
  }
  for(const b of world.buildings??[])if(/^AIT/i.test(b.n??''))add(b.n,[...b.p,b.p[0]],30);
  return sites;
}

export function createLandmarkHints(sites){
  let remaining=0,current='',nearNames=new Set();
  function reset(){remaining=0;current='';nearNames.clear();}
  function update(position,dt,outdoors){
    remaining=Math.max(0,remaining-Math.max(0,dt));
    if(!outdoors){current='';remaining=0;return '';}
    const [x,z]=position,near=new Set(),candidates=[];
    for(const site of sites){
      const d=site.path?projectPath(site.path,position).distance:
        Math.hypot(x-site.points[0][0],z-site.points[0][1]);
      if(d<site.radius+14)near.add(site.name);
      if(d<site.radius&&!nearNames.has(site.name))candidates.push({site,d});
    }
    nearNames=near;
    if(!remaining&&candidates.length){
      candidates.sort((a,b)=>a.d-b.d);current=candidates[0].site.name;remaining=2;
    }
    return remaining>0?current:'';
  }
  return {update,reset};
}
