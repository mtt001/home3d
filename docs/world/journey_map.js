import {buildCorePlan} from '../world_core_nav.js';
import {CORE} from '../building_core.js';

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
export function createJourneyMap({model,cx,cy,onSeek=()=>{}}){
  const panel=document.createElement('aside');
  panel.className='journey-map';
  panel.style.cssText='position:fixed;right:12px;top:12px;z-index:44;background:#f5f5e9;color:#173c32;padding:6px;border-radius:10px;width:220px;pointer-events:none';
  panel.hidden=true;
  panel.innerHTML='<div style="font-size:13px;font-weight:600"></div><canvas width="440" height="320" style="width:100%;display:block"></canvas>';
  document.body.append(panel);
  const title=panel.querySelector('div'),canvas=panel.querySelector('canvas'),ctx=canvas.getContext('2d');
  const base=document.createElement('canvas');base.width=440;base.height=320;
  const bg=base.getContext('2d'),plan=buildCorePlan(model.buildingCore);
  let key='',project,currentRoute;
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
    canvas.style.pointerEvents=outdoor?'auto':'none';
    canvas.style.cursor=outdoor?'pointer':'default';
    if(outdoor){canvas.setAttribute('aria-label','點選步道路段以跳轉');}
    else canvas.removeAttribute('aria-label');
    const floor=CORE.floorHeights.reduce((best,y,i)=>Math.abs(y-s.position[1])<Math.abs(CORE.floorHeights[best]-s.position[1])?i:best,3);
    const next=outdoor?'outdoor':'floor'+floor;
    if(next!==key){
      key=next;bg.clearRect(0,0,440,320);bg.fillStyle='#f5f5e9';bg.fillRect(0,0,440,320);
      if(outdoor){
        project=mapProjection(route.p,440,320);
        bg.beginPath();route.p.map(project).forEach(([x,y],i)=>i?bg.lineTo(x,y):bg.moveTo(x,y));
        bg.strokeStyle='#267b63';bg.lineWidth=4;bg.stroke();title.textContent='步道地圖';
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
    ctx.beginPath();ctx.arc(x,y,7,0,Math.PI*2);ctx.fillStyle='#b64d32';ctx.fill();ctx.strokeStyle='white';ctx.lineWidth=2;ctx.stroke();
  }
  return {update,show(on){panel.hidden=!on;}};
}
