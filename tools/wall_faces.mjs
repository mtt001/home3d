// Offline audit of the boxes drawn by index.html. Coordinates are x, height, plan y.
const add=(a,b)=>a.map((v,i)=>v+b[i]);
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const mul=(a,k)=>a.map(v=>v*k);
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const cross2=(a,b)=>a[0]*b[1]-a[1]*b[0];
const up=[0,1,0];
function box(id,w,lo,hi,colour,pier=false){
  const dx=w.x1-w.x0,dy=w.y1-w.y0,L=Math.hypot(dx,dy);
  if(!L||hi<=lo)return null;
  const u=pier?[1,0,0]:[dx/L,0,dy/L],z=pier?[0,0,1]:[-dy/L,0,dx/L];
  const c=[(w.x0+w.x1)/2,(hi+lo)/2,(w.y0+w.y1)/2];
  const axes=[u,up,z], half=pier?[dx/2,(hi-lo)/2,dy/2]:[L/2,(hi-lo)/2,w.t/2];
  const faces=[];
  for(let k=0;k<3;k++)for(const sign of [1,-1]){
    const n=mul(axes[k],sign),a=(k+1)%3,b=(k+2)%3;
    const p=add(c,mul(n,half[k]));
    faces.push({id,face:k*2+(sign<0?1:0),n,p,u:axes[a],v:axes[b],hu:half[a],hv:half[b],colour});
  }
  return {id,c,axes,half,faces};
}
export function wallBoxes(m){
  const out=m.walls.map((w,i)=>box('wall'+i,w,0,w.h,w.h<200?'low wall':'wall / room tile'));
  m.openings.forEach((o,i)=>{
    if(o.type==='pier')out.push(box('pier'+i,o,0,m.wallHeight,'wall',true));
    else if(o.style!=='bedroom1'&&!['canopy','slide'].includes(o.type))
      out.push(box('header'+i,o,o.top,m.wallHeight,'wall'));
  });
  for(const [id,x0,y0,x1,y1] of [['extension',659.2,35,668,62],['endfill',644.2,61.2,659.2,62]])
    out.push(box(id,{x0,y0,x1,y1},0,m.wallHeight,'wall',true));
  return out.filter(Boolean);
}
function contains(b,p){
  const d=sub(p,b.c);
  return b.axes.every((a,i)=>Math.abs(dot(d,a))<b.half[i]-1e-5);
}
function polygon(f){
  return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>add(f.p,add(mul(f.u,x*f.hu),mul(f.v,y*f.hv))));
}
function clip(poly,axis,origin,limit,sign){
  const dist=p=>limit-sign*dot(sub(p,origin),axis);
  const out=[];
  for(let i=0;i<poly.length;i++){
    const a=poly[i],b=poly[(i+1)%poly.length],da=dist(a),db=dist(b);
    if(da>=-1e-8)out.push(a);
    if((da<0)!==(db<0))out.push(add(a,mul(sub(b,a),da/(da-db))));
  }
  return out;
}
function roomAt(rooms,x,y){
  return rooms.filter(r=>{
    let inside=false;
    for(let i=0,j=r.points.length-1;i<r.points.length;j=i++){
      const [a,b]=r.points[i],[c,d]=r.points[j];
      if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)inside=!inside;
    }
    return inside;
  }).map(r=>r.name);
}
export function auditWalls(m){
  const boxes=wallBoxes(m),result=[];
  for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++)
    for(const a of boxes[i].faces)for(const b of boxes[j].faces){
      if(Math.abs(dot(a.n,b.n))<1-1e-8)continue;
      const gap=Math.abs(dot(sub(b.p,a.p),a.n));
      if(gap>0.30000001)continue;
      let poly=polygon(b);
      for(const [axis,lim] of [[a.u,a.hu],[a.v,a.hv]])for(const sign of [1,-1])poly=clip(poly,axis,a.p,lim,sign);
      if(poly.length<3)continue;
      let area=0;
      for(let k=0;k<poly.length;k++){
        const p=sub(poly[k],a.p),q=sub(poly[(k+1)%poly.length],a.p);
        area+=cross2([dot(p,a.u),dot(p,a.v)],[dot(q,a.u),dot(q,a.v)]);
      }
      area=Math.abs(area)/2;
      if(area<=20)continue;
      const center=mul(poly.reduce(add,[0,0,0]),1/poly.length);
      const visible=[a,b].some(f=>[center,...poly.map(p=>add(mul(p,.8),mul(center,.2)))].some(p=>{
        const probe=add(p,mul(f.n,.31));
        return !boxes.some(box=>box.id!==f.id&&contains(box,probe)) &&
          (f.n[1]>.5||roomAt(m.rooms,probe[0],probe[2]).length);
      }));
      if(!visible)continue;
      const rooms=[...new Set(poly.flatMap(p=>[...roomAt(m.rooms,p[0]+a.n[0]*9,p[2]+a.n[2]*9),...roomAt(m.rooms,p[0]-a.n[0]*9,p[2]-a.n[2]*9)]))];
      result.push({a:a.id+':'+a.face,b:b.id+':'+b.face,gap:+gap.toFixed(3),area:+area.toFixed(2),center:center.map(v=>+v.toFixed(2)),rooms,colour:a.colour===b.colour?'same base; tile may differ':a.colour+' / '+b.colour});
    }
  return result;
}
