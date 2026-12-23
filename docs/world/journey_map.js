import {fetchJson} from './fetch_retry.js';
import {buildCorePlan} from '../world_core_nav.js';
import {CORE} from '../building_core.js';
import {gridHeight} from '../walk3d/terrain_minimap.js';

// North-up projection shared by the floor plan and the outdoor route.
export function mapProjection(points,width,height,pad=12){
  const xs=points.map(p=>p[0]),zs=points.map(p=>p[1]);
  const x0=Math.min(...xs),x1=Math.max(...xs),z0=Math.min(...zs),z1=Math.max(...zs);
  const scale=Math.min((width-2*pad)/Math.max(1,x1-x0),(height-2*pad)/Math.max(1,z1-z0));
  return ([x,z])=>[width/2+(x-(x0+x1)/2)*scale,height/2+(z-(z0+z1)/2)*scale];
}
export function pickMapRoute(points,project,pixel,tolerance=24){
  let best=null;
  const projected=points.map(project);
  for(let i=1;i<points.length;i++){
    const a=projected[i-1],b=projected[i],dx=b[0]-a[0],dy=b[1]-a[1];
    const t=Math.max(0,Math.min(1,((pixel[0]-a[0])*dx+(pixel[1]-a[1])*dy)/(dx*dx+dy*dy||1)));
    const d=Math.hypot(pixel[0]-a[0]-t*dx,pixel[1]-a[1]-t*dy);
    if(d<=tolerance&&(!best||d<best.distance))best={distance:d,
      point:points[i-1].map((v,k)=>v+(points[i][k]-v)*t)};
  }
  return best?.point??null;
}

// ---- Outdoor minimap background (baked once per route) --------------------
export function invertProjection(project){
  const [x0,y0]=project([0,0]),[x1]=project([1,0]),k=x1-x0||1;
  return ([px,py])=>[(px-x0)/k,(py-y0)/k];
}
// Hillshaded relief with a green height ramp and a 10 m contour line.
// Returns RGBA bytes; pixels outside the DEM stay transparent.
export function renderTerrainPixels(grid,toWorld,width,height,contour=10){
  const out=new Uint8ClampedArray(width*height*4),lo=8,hi=131;
  const inside=([x,z])=>x>=grid.x0&&z>=grid.z0&&x<=grid.x0+(grid.nx-1)*grid.step&&z<=grid.z0+(grid.nz-1)*grid.step;
  const H=(px,py)=>{const w=toWorld([px,py]);return inside(w)?gridHeight(grid,w[0],w[1]):null;};
  const row=new Array(width+1);
  let next=new Array(width+1);
  for(let x=0;x<=width;x++)row[x]=H(x,0);
  for(let y=0;y<height;y++){
    for(let x=0;x<=width;x++)next[x]=H(x,y+1);
    for(let x=0;x<width;x++){
      const h=row[x];if(h===null)continue;
      const t=Math.max(0,Math.min(1,(h-lo)/(hi-lo)));
      // low: pale green, high: dark green
      let r=214-t*150,g=230-t*95,b=178-t*115;
      const e=row[x+1]??h,s=next[x]??h;
      const shade=1+Math.max(-.45,Math.min(.45,((h-e)*.9+(h-s)*.9)/6));
      r*=shade;g*=shade;b*=shade;
      if(Math.floor(h/contour)!==Math.floor(e/contour)||Math.floor(h/contour)!==Math.floor(s/contour)){r*=.82;g*=.86;b*=.8;}
      const i=(y*width+x)*4;out[i]=r;out[i+1]=g;out[i+2]=b;out[i+3]=255;
    }
    for(let x=0;x<=width;x++)row[x]=next[x];
  }
  return out;
}
const ROAD_STYLE={secondary:[6,'#ffffff'],primary:[7,'#ffffff'],tertiary:[5,'#ffffff'],residential:[3.6,'#fbfbf4'],
  unclassified:[3.2,'#fbfbf4'],service:[2.2,'#efefe6'],pedestrian:[2.2,'#efefe6'],track:[1.6,'#c9b48a'],
  footway:[1.2,'#b99a6e'],path:[1.2,'#b99a6e']};
const MAIN_ROADS=new Set(['secondary','primary','tertiary','residential','unclassified']);
// Paints terrain, water, roads, home, summit and north arrow into `ctx`.
export function paintMinimapBackground(ctx,world,project,width,height,makeImage=(w,h)=>ctx.createImageData(w,h)){
  if(!world)return;
  const poly=(pts,close)=>{ctx.beginPath();pts.map(project).forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));if(close)ctx.closePath();};
  if(world.grid){
    const img=makeImage(width,height);
    img.data.set(renderTerrainPixels(world.grid,invertProjection(project),width,height));
    ctx.putImageData(img,0,0);
  }
  ctx.lineJoin='round';ctx.lineCap='round';
  for(const w of world.water??[]){poly(w.p,true);ctx.fillStyle='#7bb6e0';ctx.fill();ctx.strokeStyle='#4f93c4';ctx.lineWidth=1.5;ctx.stroke();}
  const roads=(world.roads??[]).filter(r=>ROAD_STYLE[r.k]).sort((a,b)=>ROAD_STYLE[a.k][0]-ROAD_STYLE[b.k][0]);
  for(const r of roads){const [w]=ROAD_STYLE[r.k];if(w<=1.2)continue;poly(r.p);ctx.strokeStyle=MAIN_ROADS.has(r.k)?'#7d7f78':'#a8a99f';ctx.lineWidth=w+1.6;ctx.stroke();}
  for(const r of roads){const [w,c]=ROAD_STYLE[r.k];poly(r.p);ctx.strokeStyle=c;ctx.lineWidth=w;ctx.stroke();}
  ctx.textAlign='center';ctx.textBaseline='middle';
  const label=(text,[x,y],color='#173c32',size=20)=>{
    ctx.font='600 '+size+'px sans-serif';ctx.lineWidth=4;ctx.strokeStyle='#ffffffd0';ctx.strokeText(text,x,y);ctx.fillStyle=color;ctx.fillText(text,x,y);};
  const lake=(world.water??[]).filter(w=>w.n).sort((a,b)=>b.p.length-a.p.length)[0];
  if(lake){const xs=lake.p.map(p=>p[0]),zs=lake.p.map(p=>p[1]);
    label(lake.n,project([(Math.min(...xs)+Math.max(...xs))/2,(Math.min(...zs)+Math.max(...zs))/2]),'#1f5f8f',18);}
  for(const poi of world.poi??[]){
    if(poi.k!=='peak')continue;
    const [x,y]=project(poi.p);
    ctx.beginPath();ctx.moveTo(x,y-9);ctx.lineTo(x+8,y+6);ctx.lineTo(x-8,y+6);ctx.closePath();
    ctx.fillStyle='#5b3b24';ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.stroke();
    label(poi.n,[x,y-22],'#4a2f1a',20);
  }
  const [hx,hy]=project([0,0]);
  ctx.fillStyle='#f08a24';ctx.fillRect(hx-7,hy-7,14,14);ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.strokeRect(hx-7,hy-7,14,14);
  label('家',[hx+20,hy],'#a2490a',18);
  // north arrow
  ctx.save();ctx.translate(width-26,34);
  ctx.beginPath();ctx.moveTo(0,-20);ctx.lineTo(9,10);ctx.lineTo(0,4);ctx.lineTo(-9,10);ctx.closePath();
  ctx.fillStyle='#173c32';ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.stroke();
  ctx.restore();label('N',[width-26,58],'#173c32',18);
}
// Builds each key once and hands back the same canvas afterwards.
function defaultWorldLoader(){
  return fetchJson(new URL('../walk3d/world.json',import.meta.url)).catch(()=>null);
}
export function createBakeCache(){
  const store=new Map();
  return {builds:0,get(key,build){
    if(!store.has(key)){this.builds++;store.set(key,build());}
    return store.get(key);
  },has:key=>store.has(key),clear:()=>store.clear()};
}
export function createJourneyMap({model,cx,cy,onSeek=()=>{},loadWorld=defaultWorldLoader,storage=(()=>{try{return globalThis.localStorage;}catch{return null;}})()}){
  const panel=document.createElement('aside');
  panel.className='journey-map';
  panel.style.cssText='position:fixed;right:max(12px,env(safe-area-inset-right));top:max(12px,env(safe-area-inset-top));z-index:44;background:#fffffff2;color:#1f2328;padding:6px;border:1px solid #0000000f;border-radius:12px;box-shadow:0 2px 10px #0f1e3a26;width:220px;pointer-events:none;transition:width .15s';
  panel.hidden=true;
  panel.innerHTML='<div style="display:flex;align-items:center;min-height:44px;margin-bottom:4px;font-size:14px;font-weight:600;line-height:20px;padding:0 6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"></div><button type="button" data-expand aria-label="放大小地圖" style="position:absolute;right:2px;top:2px;width:44px;height:44px;border:1px solid #d5dde8;border-radius:12px;background:#fff;color:#1f2328;font:inherit;font-size:20px;line-height:1;pointer-events:auto;touch-action:manipulation;display:none">⤢</button><canvas width="440" height="320" style="width:100%;display:block;border-radius:8px"></canvas>';
  document.body.append(panel);
  const title=panel.querySelector('div'),expand=panel.querySelector('[data-expand]'),canvas=panel.querySelector('canvas'),ctx=canvas.getContext('2d');
  const base=document.createElement('canvas');base.width=440;base.height=320;
  const bg=base.getContext('2d'),plan=buildCorePlan(model.buildingCore);
  let key='',project,currentRoute,world=null,large=false;
  try{large=storage?.getItem('home3d.journey.map2x')==='1';}catch{}
  const sizePanel=()=>{panel.style.width=large?'440px':'220px';expand.textContent=large?'⤡':'⤢';
    expand.setAttribute('aria-label',large?'縮小小地圖':'放大小地圖');expand.setAttribute('aria-pressed',String(large));};
  sizePanel();
  expand.onclick=e=>{e.stopPropagation();large=!large;sizePanel();try{storage?.setItem('home3d.journey.map2x',large?'1':'0');}catch{}};
  const cache=createBakeCache();
  Promise.resolve().then(()=>loadWorld()).then(w=>{if(w){world=w;key='';cache.clear();}}).catch(()=>{});
  canvas.addEventListener('click',e=>{
    if(key!=='outdoor'||!currentRoute)return;
    const r=canvas.getBoundingClientRect();
    const point=pickMapRoute(currentRoute.p,project,[(e.clientX-r.left)*440/r.width,(e.clientY-r.top)*320/r.height],48);
    if(point)onSeek(point);
  });
  function polygon(context,points,fill,stroke){
    if(!points.length)return;
    context.beginPath();points.map(project).forEach(([x,y],i)=>i?context.lineTo(x,y):context.moveTo(x,y));
    context.closePath();context.fillStyle=fill;context.fill();
    if(stroke){context.strokeStyle=stroke;context.stroke();}
  }
  const rect=(a,b,c,d)=>[[a,c],[b,c],[b,d],[a,d]];
  function update(s,route,transform){
    const outdoor=s.type==='outdoor-route';
    currentRoute=outdoor?route:null;
    canvas.style.pointerEvents=outdoor?'auto':'none';expand.style.display=outdoor?'block':'none';
    canvas.style.cursor=outdoor?'pointer':'default';
    if(outdoor){canvas.setAttribute('aria-label','點選步道路段以跳轉');}
    else canvas.removeAttribute('aria-label');
    const floor=CORE.floorHeights.reduce((best,y,i)=>Math.abs(y-s.position[1])<Math.abs(CORE.floorHeights[best]-s.position[1])?i:best,3);
    const next=outdoor?'outdoor':'floor'+floor;
    if(next!==key){
      key=next;title.style.paddingRight=outdoor?'50px':'6px';bg.clearRect(0,0,440,320);bg.fillStyle='#f5f5e9';bg.fillRect(0,0,440,320);
      if(outdoor){
        project=mapProjection(route.p,440,320);
        const baked=cache.get((route.id??route.name)+':'+route.p.length+':'+(world?1:0),()=>{
          const c=document.createElement('canvas');c.width=440;c.height=320;
          const cc=c.getContext('2d');paintMinimapBackground(cc,world,project,440,320);return c;});
        bg.drawImage(baked,0,0);
        bg.lineJoin='round';bg.lineCap='round';
        bg.beginPath();route.p.map(project).forEach(([x,y],i)=>i?bg.lineTo(x,y):bg.moveTo(x,y));
        bg.strokeStyle='#ffffffe0';bg.lineWidth=8;bg.stroke();
        bg.strokeStyle='#d8432b';bg.lineWidth=4;bg.stroke();title.textContent='路線地圖';
      }else{
        const rooms=floor===3?model.rooms:[];
        const surfaces=plan.surfaces.filter(r=>Math.abs(r.height((r.x0+r.x1)/2,(r.z0+r.z1)/2)-CORE.floorHeights[floor])<35);
        const points=[...rooms.flatMap(r=>r.points),...surfaces.flatMap(r=>rect(r.x0,r.x1,r.z0,r.z1))];
        project=mapProjection(points.length?points:rect(0,1400,-1300,750),440,320);
        for(const r of surfaces)polygon(bg,rect(r.x0,r.x1,r.z0,r.z1),'#ddd9c8','#888d83');
        for(const r of rooms)polygon(bg,r.points,r.color||'#e5dfcf','#777d74');
        for(const w of plan.walls)if(w.y0<=CORE.floorHeights[floor]+10&&w.y1>CORE.floorHeights[floor]+20)
          polygon(bg,rect(w.x0,w.x1,w.z0,w.z1),'#59655e');
        title.textContent=(floor+1)+'F 平面圖';
      }
    }
    ctx.clearRect(0,0,440,320);ctx.drawImage(base,0,0);
    const p=outdoor?transform.sceneToWorld(s.position[0]-cx,s.position[1],s.position[2]-cy,cx,cy):[s.position[0],0,s.position[2]];
    const [x,y]=project(outdoor?[p[0],p[2]]:[p[0],p[2]]);
    if(outdoor&&s.direction){
      const q=transform.sceneToWorld(s.position[0]-cx+s.direction[0]*50,s.position[1],s.position[2]-cy+s.direction[2]*50,cx,cy);
      const a=Math.atan2(q[2]-p[2],q[0]-p[0]);
      ctx.save();ctx.translate(x,y);ctx.rotate(a);ctx.beginPath();ctx.moveTo(18,0);ctx.lineTo(6,-7);ctx.lineTo(6,7);ctx.closePath();
      ctx.fillStyle='#173c32';ctx.fill();ctx.restore();
    }
    ctx.beginPath();ctx.arc(x,y,7,0,Math.PI*2);ctx.fillStyle='#2468d8';ctx.fill();ctx.strokeStyle='white';ctx.lineWidth=2.5;ctx.stroke();
  }
  return {update,show(on){panel.hidden=!on;}};
}
