import {emitBeam} from './road-geometry.js';

// Shared building geometry used by the walking scene and the outdoor world.
// Stable per-feature colours survive eviction and reload.
export function featureHash(value){
  let h=2166136261;
  for(const c of String(value))h=Math.imul(h^c.charCodeAt(0),16777619);
  return h>>>0;
}

export function createFacade(T) {
  const cv=document.createElement('canvas');
  cv.width=cv.height=128;
  const ctx=cv.getContext('2d');
for(const [c,x,y,w,d] of [
  ['#fff',0,0,128,128],['#ceccca',0,120,128,8],['#777879',23,24,82,66],
  ['#557384',27,29,74,58],['#93adba',27,29,74,15],['#ece9de',62,28,4,59],
  ['#ddd9cf',20,87,88,7],['#a9a6a1',20,94,88,3]
]){ctx.fillStyle=c;ctx.fillRect(x,y,w,d);}
const facade=new T.CanvasTexture(cv);
facade.colorSpace=T.SRGBColorSpace;
facade.wrapS=facade.wrapT=T.RepeatWrapping;
  return facade;
}

export function createBuildingBuilder(T, ground, facade) {
  let details;
  function beam(a,b,width,height,color){emitBeam(details,a,b,width,height,color);}
  const up=([x,y,z],dy)=>[x,y+dy,z];
class Batch{
  pos=[];rgb=[];uv=[];
  tri(a,b,c,color){
    this.pos.push(...a,...b,...c);
    const rgb=new T.Color(color).toArray();
    this.rgb.push(...rgb,...rgb,...rgb);
  }
  quad(a,b,c,d,color,u,v){
    this.tri(a,b,c,color);this.tri(a,c,d,color);
    if(u)this.uv.push(0,0,u,0,u,v,0,0,u,v,0,v);
  }
  finish(opts={},material){
    const geo=new T.BufferGeometry();
    for(const [name,arr,n] of [['position',this.pos,3],['color',this.rgb,3],['uv',this.uv,2]])
      if(arr.length)geo.setAttribute(name,new T.Float32BufferAttribute(arr,n));
    geo.computeVertexNormals();
    const obj=new T.Mesh(geo,material||new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,...opts}));
    this.pos=this.rgb=this.uv=null;
    return obj;
  }
}
function polygon(p){
  return new T.ShapeGeometry(new T.Shape(p.map(([x,z])=>new T.Vector2(x,-z)))).rotateX(-Math.PI/2);
}
function inside(x,z,p){
  let hit=false;
  for(let i=0,j=p.length-1;i<p.length;j=i++){
    const [a,b]=p[i],[c,d]=p[j];
    if((b>z)!=(d>z)&&x<(c-a)*(z-b)/(d-b)+a)hit=!hit;
  }
  return hit;
}
const buildingTints=[0xd5d1c9,0xebdaca,0xc9caca,0xd9bba6,0xd8cec2];
const buildingRoofs=[0x7c9290,0xaca9a1,0x9e705d,0x777d80];
function buildBuildings(items){
  const walls=new Batch();
  details=new Batch();
  for(const b of items){
  if(['495675423','495675424'].includes(b.osm_id)){
    const x=b.p.reduce((s,p)=>s+p[0],0)/b.p.length;
    const z=b.p.reduce((s,p)=>s+p[1],0)/b.p.length;
    const corners=b.p.map(([a,c])=>[a,16.73,c]);
    details.quad(...corners,0xab815d);
    corners.forEach((p,i)=>{
      const q=corners[(i+1)%4];
      beam(up(p,3),[p[0]+.25,19.73,p[2]],.25,5,0x943b28);
      beam(p,q,.25,.4,0x966743);
      details.tri(up(p,3),up(q,3),[x,21.85,z],0x405969);
    });
    continue;
  }
  const home=b.osm_id==='480862188'; // nearest footprint to the anchor
  const hash=featureHash(b.id);
  const tint=home?0xffbe57:buildingTints[hash%buildingTints.length];
  const roof=home?0xbf6734:buildingRoofs[(hash>>>8)%buildingRoofs.length];
  const base=Math.min(b.b,...b.p.map(p=>ground(...p)))-.3;
  const top=Math.max(b.b,...b.p.map(p=>ground(...p)))+b.h;
  const levels=b.levels||Math.max(1,Math.round(b.h/3.1));
  b.p.forEach(([x,z],i)=>{
    const [X,Z]=b.p[(i+1)%b.p.length];
    walls.quad([x,base,z],[X,base,Z],[X,top,Z],[x,top,z],tint,
      Math.max(1,Math.round(Math.hypot(X-x,Z-z)/3.4)),levels);
    beam([x,top+.27,z],[X,top+.27,Z],.23,.36,roof);
  });
  const cap=polygon(b.p),pos=cap.attributes.position;
  const pt=i=>[pos.getX(cap.index.getX(i)),top,pos.getZ(cap.index.getX(i))];
  for(let i=0;i<cap.index.count;i+=3)details.tri(pt(i),pt(i+1),pt(i+2),roof);
  if(levels>=3){
    const [x,z]=b.p.reduce(([a,c],[u,v])=>[a+u/b.p.length,c+v/b.p.length],[0,0]);
    if(inside(x,z,b.p))beam([x-1,top+1.5,z],[x+1,top+1.5,z],2.1,1.5,tint);
  }
  cap.dispose();
  }
  const objects=[];
  if(walls.pos.length)objects.push(walls.finish({map:facade}));
  if(details.pos.length)objects.push(details.finish());
  return objects;
}
  return buildBuildings;
}
