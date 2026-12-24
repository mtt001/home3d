import {measurePath,projectPath} from './mobility_paths.js';
import {parkFeatures} from './layers/park.js';

// Use names and coordinates from the same OSM data as the world.
export function landmarkSites(world){
  const sites=[];
  function add(name,points,radius=24){
    if(!points.length)return;
    sites.push({name,points,path:points.length>1?measurePath(points):null,radius});
  }
  const park=parkFeatures(world);
  for(const f of park){
    if(f.kind==='bridge')add('錦帶橋',f.ends);
    if(f.kind==='pavilion')add('大湖涼亭',[f.p],22);
    if(f.kind==='paving'){
      const road=world.roads.find(r=>r.id===f.source);
      add('大湖湖畔步道',road?.p??f.line,18);
    }
    if(f.kind==='boardwalk')add('白鷺鷥山步道',f.line,18);
    if(f.kind==='rest')add('白鷺鷥山觀景休憩區',[f.p],20);
    if(f.kind==='gate'){
      const mapped=(world.details?.points??[]).find(p=>p.name?.includes('登山口')&&
        Math.hypot(p.p[0]-f.p[0],p.p[1]-f.p[1])<20);
      add(mapped?.name??'白鷺鷥山登山口',[f.p],22);
    }
  }
  for(const p of world.details?.points??[]){
    const name=p.name??p.n??'';
    if(name==='大湖公園')add(name,[p.p],28);
    else if(name.includes('白鷺鷥山')&&name.includes('登山口'))add(name,[p.p],25);
  }
  for(const b of world.buildings??[])if(/^AIT/i.test(b.n??''))add(b.n,[...b.p,b.p[0]],30);
  return sites;
}

// The same sites, worked out off the main thread from the route file at `url`. Without a module worker (or if it
// fails) they are built here, as before.
export function planLandmarks(world,url,{Worker=globalThis.Worker,timeout=20000}={}){
  if(!Worker)return Promise.resolve(landmarkSites(world));
  return new Promise((resolve,reject)=>{
    let worker=null,timer=null,settled=false;
    const finish=sites=>{
      if(settled)return;
      settled=true;clearTimeout(timer);worker?.terminate();
      try{resolve(sites??landmarkSites(world));}catch(error){reject(error);}
    };
    try{
      worker=new Worker(new URL('./landmark_worker.js',import.meta.url),{type:'module'});
      worker.onmessage=e=>finish(e.data?.sites);
      worker.onerror=worker.onmessageerror=()=>finish();
      timer=setTimeout(finish,timeout);
      worker.postMessage(url);
    }catch{finish();}
  });
}

export function createLandmarkHints(sites){
  let remaining=0,current='',nearNames=new Set(),queue=[];
  function reset(){remaining=0;current='';nearNames.clear();queue=[];}
  function update(position,dt,outdoors){
    remaining=Math.max(0,remaining-Math.max(0,dt));
    if(!outdoors){reset();return '';}
    const [x,z]=position,near=new Set(),candidates=[];
    for(const site of sites){
      const d=site.path?projectPath(site.path,position).distance:
        Math.hypot(x-site.points[0][0],z-site.points[0][1]);
      if(d<site.radius+14)near.add(site.name);
      if(d<site.radius&&!nearNames.has(site.name))candidates.push({site,d});
    }
    nearNames=near;
    candidates.sort((a,b)=>a.d-b.d);
    for(const {site} of candidates)
      if(!queue.includes(site.name)&&!(remaining&&current===site.name))queue.push(site.name);
    if(!remaining&&queue.length){current=queue.shift();remaining=2;}
    return remaining>0?current:'';
  }
  return {update,reset};
}
