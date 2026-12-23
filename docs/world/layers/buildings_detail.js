import {clipStaticBatch} from './clip_static.js';
import * as clock from './night_clock.js';
import {DUSK,hash01} from './dusk.js';
import * as shelterLib from '../shelter.js';
import {panelWall,facadeStyle,drawStyle,wallTop} from './neighbour_facades.js';
// Exterior detail inferred from streamed OSM footprints. 推估 applies to use,
// colours, window spacing and roof equipment where the stream has no tags.
// Residential tints follow typical Taipei walk-up and mid-rise tiles:
// brick red, salmon and pink mosaic, cream, grey and white tile.
const PALETTE={
  residential:[0xa65a45,0x94503f,0xc4907c,0xd3ada2,0xd4cbb6,0xc5bfb0,0xb2aea4,0xdcd9cf,0x8f877b,0xb89d82],
  commercial:[0xb8b5a8,0xaeb8b6,0xc2b3a2,0xb4b3ad],
  school:[0xc8b899,0xc3b6a0,0xb8bba8],
  public:[0xb6b7ac,0xc4bdb0,0xaeb7b8]
};
const ROOFS=[0x777f7b,0x92918a,0x877e70,0x788683];
// Floor bands and window frames: white, light grey or granite per building.
const TRIMS=[0xe2ded4,0xc9c6bd,0x9c958a,0xd8d2c4];
// Iron window grilles (鐵窗): dark iron, white-painted or weathered brown.
const GRILLES=[0x3a3d3b,0xd6d6cf,0x5b4b3d,0x4a5550];
// Rooftop sheds (頂樓加蓋): corrugated sheet in blue, green, grey or rust.
const SHEDS=[0x4f7891,0x5e8466,0x8e918c,0x9a5b3f,0x7a8a96];
// Centre of the home footprint (world metres): styled neighbours turn their roof frame toward it.
const HOME_CENTER=[5.65,14.05];
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const mix=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
export function buildingHash(id){
  let h=2166136261;
  for(const c of String(id))h=Math.imul(h^c.charCodeAt(0),16777619);
  return h>>>0;
}
// Deterministic dusk window: 0 = dark, else warm brightness 0.55..1. Each
// building lights 30-50% of its windows; floors of one unit tend to cluster.
export function windowLit(seed,edge,floor,i){
  const share=.3+.2*hash01(seed,7);
  if(hash01(seed,edge,floor,i)>=share)return 0;
  return .55+.45*hash01(seed,edge+11,floor,i+5);
}
function center(p){return p.reduce((a,q)=>[a[0]+q[0]/p.length,a[1]+q[1]/p.length],[0,0]);}
function area(p){return p.reduce((s,a,i)=>{const b=p[(i+1)%p.length];return s+a[0]*b[1]-b[0]*a[1];},0)/2;}
export function buildingEdges(p){
  const sign=area(p)>=0?1:-1;
  return p.map((a,i)=>{
    const b=p[(i+1)%p.length],len=dist(a,b);
    return {a,b,len,n:[sign*(b[1]-a[1])/(len||1),-sign*(b[0]-a[0])/(len||1)]};
  }).filter(e=>e.len>.05);
}
function project(p,a,b){
  const dx=b[0]-a[0],dz=b[1]-a[1];
  const t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/(dx*dx+dz*dz||1)));
  const q=mix(a,b,t);return {p:q,d:dist(p,q)};
}
function inside(p,poly){
  let hit=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const a=poly[i],b=poly[j];
    if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])hit=!hit;
  }
  return hit;
}
function touches(p,poly,r){
  return inside(p,poly)||poly.some((a,i)=>project(p,a,poly[(i+1)%poly.length]).d<r);
}
// The global index has real OSM roads and footprints even before a tile loads.
export function createBuildingStreetIndex(data){
  const cells=new Map(),size=40;
  for(const road of data.roads??[])for(let i=1;i<road.p.length;i++){
    const a=road.p[i-1],b=road.p[i];
    for(let x=Math.floor((Math.min(a[0],b[0])-32)/size);x<=Math.floor((Math.max(a[0],b[0])+32)/size);x++)
      for(let z=Math.floor((Math.min(a[1],b[1])-32)/size);z<=Math.floor((Math.max(a[1],b[1])+32)/size);z++){
        const key=x+','+z;if(!cells.has(key))cells.set(key,[]);
        cells.get(key).push({a,b,road});
      }
  }
  return {buildings:data.buildings??[],pois:data.poi??[],near(p){return cells.get(Math.floor(p[0]/size)+','+Math.floor(p[1]/size))??[];}};
}
export function describeBuilding(b,index){
  const seed=buildingHash(b.id??b.osm_id??JSON.stringify(b.p));
  const poi=index.pois.find(p=>p.p&&inside(p.p,b.p)&&
    /school|university|college|kindergarten|hospital|library|government|place_of_worship/.test(p.k??''));
  const name=b.n||poi?.n||'';
  const tags=b.tags??{},value=k=>String(tags[k]??b[k]??'').toLowerCase();
  const use=[value('building'),value('amenity'),value('shop'),value('office'),poi?.k??'',b.class??''].join(' ').toLowerCase();
  const explicitShop=!!value('shop')&&!['no','false'].includes(value('shop'))||
    /restaurant|cafe|fast_food|marketplace|food_court|bar/.test(value('amenity'));
  let kind=/school|university|college|kindergarten|dormitory/.test(use)||/學校|國小|國中|高中|大學|幼兒園|學生宿舍/.test(name)?'school':
    /government|public|civic|hospital|library|religious|place_of_worship|police|fire_station|station/.test(use)||/公所|辦公|辦事處|基金會|醫院|寺|宮|廟|閣|圖書館|派出所|分隊|捷運站/.test(name)?'public':
    explicitShop||/commercial|retail|shop|office/.test(use)||/食堂|餐|料理|蒸霸王|店|商場|百貨|市集/.test(name)?'commercial':'residential';
  const explicitUse=!!(value('building')||value('amenity')||value('shop')||value('office')||
    (b.class&&b.class!=='building')||name);
  const rawLevels=[tags['building:levels'],b['building:levels'],b.levels].map(Number).find(n=>Number.isFinite(n)&&n>0);
  const levels=Math.max(1,Math.min(60,Math.round(rawLevels??(b.h/3.1||1))));
  let front=null,best=Infinity;
  for(const edge of buildingEdges(b.p)){
    if(edge.len<3.2)continue;
    const mid=mix(edge.a,edge.b,.5);
    for(const s of index.near(mid)){
      const q=project(mid,s.a,s.b),gap=q.d-(s.road.w||5)/2;
      if(q.d>30||gap<.3||s.road.br||s.road.k==='steps')continue;
      const facing=((q.p[0]-mid[0])*edge.n[0]+(q.p[1]-mid[1])*edge.n[1])/(q.d||1);
      if(facing<.65)continue;
      const score=q.d+(1-facing)*8-edge.len*.015;
      if(score<best){best=score;front={...edge,road:s.road,gap,mid};}
    }
  }
  // 推估 street-facing ground-floor retail on a subset of untagged low-rise
  // buildings. E6 owns the named street arcades, so leave those edges clear.
  const arterial=front&&(front.road.w>=7||front.road.k==='primary'||front.road.k==='secondary');
  if(kind==='residential'&&!explicitUse&&arterial&&levels<=8&&seed%5===0)kind='commercial';
  let shop=null;
  if(kind==='commercial'&&front&&!/^(大湖街|成功路五段)/.test(front.road.n??'')){
    const depth=Math.min(1.35,front.gap-.35);
    if(depth>=.55){
      const {a}=front;
      const points=[.1,.5,.9].map(t=>{
        const p=mix(a,front.b,t);return [p[0]+front.n[0]*depth,p[1]+front.n[1]*depth];
      });
      if(!index.buildings.some(o=>o.id!==b.id&&points.some(p=>touches(p,o.p,.25))))
        shop={...front,depth};
    }
  }
  const p=center(b.p),roof=ROOFS[(seed>>>8)%ROOFS.length];
  // 推估 pitched roofs only on compact, simple four-sided low buildings.
  const boxArea=(Math.max(...b.p.map(q=>q[0]))-Math.min(...b.p.map(q=>q[0])))*
    (Math.max(...b.p.map(q=>q[1]))-Math.min(...b.p.map(q=>q[1])));
  const pitched=kind==='residential'&&levels<=3&&b.p.length===4&&Math.abs(area(b.p))<180&&
    Math.abs(area(b.p))>boxArea*.55&&seed%6===0;
  // 推估 騎樓 arcade on the street side of untagged residential blocks.
  let arcade=null;
  if(kind==='residential'&&!explicitUse&&front&&!shop&&levels>=3&&levels<=9&&front.len>=7&&
    (seed>>>4)%3!==0&&project(p,front.a,front.b).d>=6)arcade={a:front.a,b:front.b,len:front.len,n:front.n,depth:2.6};
  const r=n=>((seed>>>n)&1023)/1024;
  // Neighbours seen from the 4F window carry a photo-based facade style (neighbour_facades.js).
  const style=facadeStyle(b);
  if(style?.frontage)return {kind,levels:style.levels,seed,p,shop,arcade,pitched:false,
    roof:style.roof,tint:style.tint,trim:style.trim,grille:style.grille,
    grilleShare:style.grilleShare,acShare:style.acShare,shed:0,windowStep:2.6+r(19)*.5};
  if(style)return {kind:'residential',levels:style.levels??levels,seed,p,shop:null,pitched:false,roof,arcade:null,
    tint:style.tint,trim:style.trim,grille:style.grille,grilleShare:style.grilleShare,acShare:style.acShare,
    shed:0,windowStep:2.6+r(19)*.5,style};
  return {kind,levels,seed,p,shop,pitched,roof,arcade,
    tint:PALETTE[kind][seed%PALETTE[kind].length],
    trim:TRIMS[(seed>>>11)%TRIMS.length],
    grille:GRILLES[(seed>>>13)%GRILLES.length],grilleShare:kind==='residential'?.2+r(5)*.4:kind==='commercial'?.1:0,
    acShare:kind==='school'?.05:.18+r(9)*.3,
    shed:kind==='residential'&&!pitched&&levels>=3&&Math.abs(area(b.p))>60&&r(15)<.5?SHEDS[(seed>>>17)%SHEDS.length]:0,
    windowStep:(kind==='commercial'?3:2.5)+r(19)*.8};
}
function reservedFrontage(edge,index){
  const mid=mix(edge.a,edge.b,.5);
  return index.near(mid).some(s=>{
    if(!/^(大湖街|成功路五段)/.test(s.road.n??''))return false;
    const q=project(mid,s.a,s.b);
    return q.d<=30&&((q.p[0]-mid[0])*edge.n[0]+(q.p[1]-mid[1])*edge.n[1])/(q.d||1)>=.55;
  });
}

// Dusk windows add emissive light only. Detail geometry carries an aLit
// attribute per window pane; the base volume (visible beyond the 300 m detail
// range) paints the same kind of pattern procedurally on its walls. Both read
// the shared DUSK uniform, so tiles never need per-frame updates.
// aLit: 0 wall, negative shop fascia, 1..2 stable per-window random key.
// The time change is two shared uniforms, with no tile rebuild or extra draw.
const paneKey=(...key)=>1+hash01(...key);
const WARM='vec3(1.0, 0.70, 0.34)';
function patchBuildingMaterial(m,detail){
  // Per-fragment camera distance in metres. Detail fades over 35 m so
  // crossing a stream tile boundary never switches a whole tile's LOD.
  m.onBeforeCompile=shader=>{
    (shader.uniforms??={}).uDusk=DUSK;
    shader.uniforms.uCoverage=clock.windowCoverage??{value:.42};
    shader.uniforms.uSign=clock.signPower??{value:1};
    shader.vertexShader='varying float vBuildingDistance;\nvarying float vLit;\nvarying vec3 vWallPos;\nvarying vec3 vWallNormal;\n'+
      (detail?'attribute float aLit;\n':'')+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\n vLit = '+(detail?'aLit':'0.0')+'; vWallPos = position; vWallNormal = normal;')
      .replace('#include <project_vertex>',
        '#include <project_vertex>\n vBuildingDistance = length(mvPosition.xyz) / max(length(modelViewMatrix[0].xyz), 0.0001);');
    const glow=detail?
      `float paneSeed=vLit-1.0;
       float glowWindow=step(0.5,vLit)*step(paneSeed,uCoverage);
       totalEmissiveRadiance += ${WARM} * uDusk * glowWindow * (0.74+0.35*fract(paneSeed*29.7));
       totalEmissiveRadiance += diffuseColor.rgb * max(0.0,-vLit * uDusk) * uSign * 1.6;`:
      `float wallness = 1.0 - smoothstep(0.15, 0.4, abs(vWallNormal.y));
      vec2 tang = vec2(-vWallNormal.z, vWallNormal.x);
      float wu = dot(vWallPos.xz, tang) / 2.9, wv = vWallPos.y / 3.1;
      vec2 cell = floor(vec2(wu, wv));
      float plane = floor(dot(vWallPos.xz, vWallNormal.xz) * 0.37);
      float rnd = fract(sin(dot(cell + plane * 7.0, vec2(12.9898, 78.233))) * 43758.5453);
      vec2 ff = fract(vec2(wu, wv));
      float pane = step(0.2, ff.x) * step(ff.x, 0.8) * step(0.3, ff.y) * step(ff.y, 0.78);
      float lit = step(rnd, uCoverage) * (0.55 + 0.45 * fract(rnd * 37.1));
      float spread = smoothstep(380.0, 560.0, vBuildingDistance);
      float beyond = smoothstep(255.0, 300.0, vBuildingDistance);
      totalEmissiveRadiance += ${WARM} * mix(pane * lit, 0.15 * uCoverage, spread) * wallness * beyond * uDusk * 1.5;`;
    shader.fragmentShader='uniform float uDusk, uCoverage, uSign;\nvarying float vBuildingDistance;\nvarying float vLit;\nvarying vec3 vWallPos;\nvarying vec3 vWallNormal;\n'+
      shader.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n'+glow)
      // Walls are tiled: staggered joints and a little difference tile to tile, gone before they could shimmer.
      .replace('#include <color_fragment>','#include <color_fragment>\n'+(detail?
        `if(abs(vLit)<0.5 && abs(vWallNormal.y)<0.3){
           vec2 tile=vec2(dot(vWallPos.xz,vec2(-vWallNormal.z,vWallNormal.x))/0.6,vWallPos.y/0.3);
           tile.x+=0.5*mod(floor(tile.y),2.0);
           vec2 off=abs(fract(tile)-0.5);
           float near=1.0-smoothstep(0.08,0.3,max(fwidth(tile.x),fwidth(tile.y)));
           float joint=max(step(0.47,off.x),step(0.43,off.y));
           float tone=fract(sin(dot(floor(tile),vec2(12.9898,78.233)))*43758.5453)-0.5;
           diffuseColor.rgb*=1.0-near*(0.2*joint+0.12*tone);
         }`:''))
      .replace('#include <dithering_fragment>',detail?
        'float fade = smoothstep(265.0, 300.0, vBuildingDistance);\n'+
        'float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));\n'+
        'if (fade > noise) discard;\n#include <dithering_fragment>':'#include <dithering_fragment>');
  };
  m.customProgramCacheKey=()=> detail?'home3d-building-distance-v2-dusk':'home3d-building-base-v2-dusk';
}

class Batch{
  constructor(T){this.T=T;this.pos=[];this.rgb=[];this.lit=[];this.colors=new Map();}
  tri(a,b,c,col,lit=0){
    if(!this.colors.has(col)){const v=new this.T.Color(col);this.colors.set(col,[v.r,v.g,v.b]);}
    const rgb=this.colors.get(col);
    this.pos.push(...a,...b,...c);this.rgb.push(...rgb,...rgb,...rgb);this.lit.push(lit,lit,lit);
  }
  quad(a,b,c,d,col,lit=0){this.tri(a,b,c,col,lit);this.tri(a,c,d,col,lit);}
  finish(detail=false){
    if(!this.pos.length)return null;
    const T=this.T,g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.pos,3));
    g.setAttribute('color',new T.Float32BufferAttribute(this.rgb,3));
    if(detail)g.setAttribute('aLit',new T.Float32BufferAttribute(this.lit,1));
    g.computeVertexNormals();g.computeBoundingSphere();
    const m=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
    patchBuildingMaterial(m,detail);
    const mesh=new T.Mesh(g,m);
    if(detail){
      const v=new T.Vector3(),sphere=g.boundingSphere;
      mesh.onBeforeRender=(_renderer,_scene,camera)=>{
        camera.getWorldPosition(v);mesh.worldToLocal(v);
        g.setDrawRange(0,v.distanceTo(sphere.center)>300+sphere.radius?0:Infinity);
      };
    }
    return clipStaticBatch?.(T,mesh)??mesh;
  }
}
const pt=(p,y)=>[p[0],y,p[1]];
function face(batch,e,l,r,y,Y,v,col,lit=0){
  const pos=(t,h)=>[e.a[0]+(e.b[0]-e.a[0])*t+e.n[0]*v,h,e.a[1]+(e.b[1]-e.a[1])*t+e.n[1]*v];
  batch.quad(pos(l,y),pos(r,y),pos(r,Y),pos(l,Y),col,lit);
}
function edgeStrip(batch,e,y,Y,depth,col){
  const p=(q,h,d)=>[q[0]+e.n[0]*d,h,q[1]+e.n[1]*d];
  batch.quad(p(e.a,y,0),p(e.b,y,0),p(e.b,y,depth),p(e.a,y,depth),col);
  batch.quad(p(e.a,y,depth),p(e.b,y,depth),p(e.b,Y,depth),p(e.a,Y,depth),col);
  batch.quad(p(e.a,Y,depth),p(e.b,Y,depth),p(e.b,Y,0),p(e.a,Y,0),col);
}
function parapet(batch,e,y,col){
  const p=(q,h,d)=>[q[0]+e.n[0]*d,h,q[1]+e.n[1]*d];
  batch.quad(p(e.a,y,0),p(e.b,y,0),p(e.b,y+.42,0),p(e.a,y+.42,0),col);
  batch.quad(p(e.a,y+.42,0),p(e.b,y+.42,0),p(e.b,y+.42,-.22),p(e.a,y+.42,-.22),col);
  batch.quad(p(e.a,y+.42,-.22),p(e.b,y+.42,-.22),p(e.b,y,-.22),p(e.a,y,-.22),col);
}
function tank(batch,p,y){
  const n=8,r=.72,ring=(h)=>Array.from({length:n},(_,i)=>[p[0]+r*Math.cos(i*2*Math.PI/n),h,p[1]+r*Math.sin(i*2*Math.PI/n)]);
  const lo=ring(y+.18),hi=ring(y+1.65);
  for(let i=0;i<n;i++){
    const j=(i+1)%n;
    batch.quad(lo[i],lo[j],hi[j],hi[i],i%2?0xc3c8ca:0xb4b9bb);
    batch.tri(hi[i],hi[j],pt(p,y+1.84),0xd5d9da);
    batch.tri(pt(p,y),lo[i],lo[j],0x6d7470);
  }
}
function roofCap(T,batch,p,y,col){
  const contour=p.map(([x,z])=>new T.Vector2(x,z));
  for(const [a,b,c] of T.ShapeUtils.triangulateShape(contour,[]))
    batch.tri(pt(p[a],y),pt(p[b],y),pt(p[c],y),col);
}
function pitchedCap(batch,p,y,col){
  // Ridge joins midpoints of the shorter opposite edges.
  const i=dist(p[0],p[1])+dist(p[2],p[3])<dist(p[1],p[2])+dist(p[3],p[0])?0:1;
  const q=[0,1,2,3].map(k=>p[(i+k)%4]);
  const a=mix(q[0],q[1],.5),b=mix(q[2],q[3],.5);
  const h=Math.min(2,dist(q[0],q[1])*.23);
  const A=pt(a,y+h),B=pt(b,y+h),v=q.map(t=>pt(t,y));
  batch.quad(v[1],v[2],B,A,col);batch.quad(v[3],v[0],A,B,col);
  batch.tri(v[0],v[1],A,col);batch.tri(v[2],v[3],B,col);
}

// Iron window grille: a shallow cage in front of the window with a sloped top.
function grille(batch,e,l,r,low,high,col){
  const P=(t,h,v)=>[e.a[0]+(e.b[0]-e.a[0])*t+e.n[0]*v,h,e.a[1]+(e.b[1]-e.a[1])*t+e.n[1]*v];
  const out=.4,bar=.025;
  face(batch,e,l,r,low-.04,low+.03,out,col);
  face(batch,e,l,r,high-.03,high+.04,out,col);
  for(let k=1;k<4;k++){const t=l+(r-l)*k/4;face(batch,e,t-bar/e.len,t+bar/e.len,low,high,out+.005,col);}
  face(batch,e,l,r,(low+high)/2-.02,(low+high)/2+.02,out+.005,col);
  // Open return rails: a solid side panel filled the lens at the corner.
  for(const t of [l,r])for(const y of [low,high-.04])
    batch.quad(P(t,y,.05),P(t,y,out),P(t,y+.04,out),P(t,y+.04,.05),col);
  batch.quad(P(l,high+.04,out+.06),P(r,high+.04,out+.06),P(r,high+.22,.05),P(l,high+.22,.05),col);
}
// Split air conditioner hung under a window.
function acUnit(batch,e,t,y){
  const P=(u,h,v)=>[e.a[0]+(e.b[0]-e.a[0])*u+e.n[0]*v,h,e.a[1]+(e.b[1]-e.a[1])*u+e.n[1]*v];
  const half=.4/e.len,l=t-half,r=t+half,top=y+.55,d=.48;
  batch.quad(P(l,y,d),P(r,y,d),P(r,top,d),P(l,top,d),0xdcdcd5);
  batch.quad(P(l,top,.04),P(l,top,d),P(r,top,d),P(r,top,.04),0xe6e6df);
  for(const u of [l,r])batch.quad(P(u,y,.04),P(u,y,d),P(u,top,d),P(u,top,.04),0xc6c6bf);
}
// 騎樓: a recessed ground-floor arcade behind square columns. The recessed
// wall and soffit go in the base batch so the arcade still reads from afar.
function arcadeShell(base,e,bottom,ceiling,col,ground){
  face(base,e,0,1,bottom,ceiling,-e.depth,col);
  const P=(t,h,v)=>[e.a[0]+(e.b[0]-e.a[0])*t+e.n[0]*v,h,e.a[1]+(e.b[1]-e.a[1])*t+e.n[1]*v];
  base.quad(P(0,ceiling,0),P(1,ceiling,0),P(1,ceiling,-e.depth),P(0,ceiling,-e.depth),0xb9b4a8);
  // Tiled arcade floor, a step above the street.
  const g=t=>Math.max(ground(...P(t,0,0)),ground(...P(t,0,-e.depth)))+.12;
  const steps=Math.max(1,Math.ceil(e.len/6));
  for(let i=0;i<steps;i++){
    const l=i/steps,r=(i+1)/steps,y=Math.max(g(l),g(r));
    base.quad(P(l,y,0),P(r,y,0),P(r,y,-e.depth),P(l,y,-e.depth),i%2?0xa39b8c:0x9a9284);
    base.quad(P(l,bottom,.01),P(r,bottom,.01),P(r,y,.01),P(l,y,.01),0x8c877d);
  }
}
function arcadeDetail(detail,e,ground,ceiling,seed,col,trim){
  const bays=Math.max(2,Math.round(e.len/4.2)),w=.55/e.len;
  const P=(t,h,v)=>[e.a[0]+(e.b[0]-e.a[0])*t+e.n[0]*v,h,e.a[1]+(e.b[1]-e.a[1])*t+e.n[1]*v];
  for(let i=0;i<=bays;i++){
    const t=Math.min(1-w,Math.max(0,i/bays-w/2)),g=Math.min(ground(...P(t,0,0)),ground(...P(t+w,0,0)))-.1;
    detail.quad(P(t,g,0),P(t+w,g,0),P(t+w,ceiling,0),P(t,ceiling,0),col);
    detail.quad(P(t,g,0),P(t,g,-.55),P(t,ceiling,-.55),P(t,ceiling,0),col);
    detail.quad(P(t+w,g,0),P(t+w,g,-.55),P(t+w,ceiling,-.55),P(t+w,ceiling,0),col);
    detail.quad(P(t,g,.01),P(t+w,g,.01),P(t+w,g+.9,.01),P(t,g+.9,.01),trim);
  }
  for(let i=0;i<bays;i++){
    const l=i/bays+.12/bays,r=(i+1)/bays-.12/bays,y=Math.max(ground(...P(l,0,-e.depth)),ground(...P(r,0,-e.depth)));
    const glass=hash01(seed,i,31)<.45;
    face(detail,e,l,r,y,y+2.7,-e.depth+.05,glass?0x4f6164:0x8d908d,glass?paneKey(seed,61,0,i):0);
    if(!glass)for(let k=1;k<9;k++)face(detail,e,l,r,y+k*.3,y+k*.3+.03,-e.depth+.06,0x777a78);
    face(detail,e,l,r,y+2.75,y+3.05,-e.depth+.06,0x8a4b3a,-1);
  }
}
// 頂樓加蓋: a light rooftop room covering part of the flat roof.
function rooftopShed(base,b,e,top,center,col,wall){
  const inward=project(center,e.a,e.b).d,depth=Math.min(5.5,inward*1.3,inward+2);
  const P=(t,v)=>[e.a[0]+(e.b[0]-e.a[0])*t-e.n[0]*v,e.a[1]+(e.b[1]-e.a[1])*t-e.n[1]*v];
  const c=[P(.12,.6),P(.72,.6),P(.72,depth),P(.12,depth)];
  if(!c.every(q=>inside(q,b.p)))return null;
  const h=2.5,ridge=.35;
  for(let i=0;i<4;i++){
    const a=c[i],d=c[(i+1)%4],ya=top+h+(i>=2?0:ridge),yd=top+h+((i+1)%4>=2?0:ridge);
    base.quad(pt(a,top),pt(d,top),pt(d,yd),pt(a,ya),wall);
  }
  // Corrugated roof sloping to the back, with a small overhang.
  const o=.25,E=[P(.12-o/e.len,.6-o),P(.72+o/e.len,.6-o),P(.72+o/e.len,depth+o),P(.12-o/e.len,depth+o)];
  base.quad(pt(E[0],top+h+ridge+.06),pt(E[1],top+h+ridge+.06),pt(E[2],top+h-.04),pt(E[3],top+h-.04),col);
  return [(c[0][0]+c[2][0])/2,(c[0][1]+c[2][1])/2,top+h+ridge*.5];
}
export function shopBays(e,ground){
  const count=Math.max(1,Math.floor(e.len/3.8)),d=e.depth;
  const xy=(t,v)=>[e.a[0]+(e.b[0]-e.a[0])*t+e.n[0]*v,e.a[1]+(e.b[1]-e.a[1])*t+e.n[1]*v];
  return Array.from({length:count},(_,i)=>{
    const l=(i+.035)/count,r=(i+.965)/count;
    const samples=[l,(l+r)/2,r].flatMap(t=>[0,d].map(v=>ground(...xy(t,v))));
    return {l,r,y:Math.max(...samples)+.08,base:Math.min(...samples)-.15,
      columnBase:ground(...xy(l,d))-.1};
  });
}
function shopfront(batch,e,ground,ceiling,seed=0){
  const d=e.depth;
  for(const [bay,{l,r,y,base,columnBase}] of shopBays(e,ground).entries()){
    if(y+2.72>ceiling)continue;
    face(batch,e,l,r,base,y+.15,.055,0x9a9080);
    face(batch,e,l,r,y+.15,y+2.45,.055,0x596e70,paneKey(seed,97,0,bay));
    face(batch,e,l+(r-l)*.05,r-(r-l)*.05,y+1.85,y+2.35,.065,0x879998,-1);
    face(batch,e,(l+r)/2-(r-l)*.025,(l+r)/2+(r-l)*.025,y+.15,y+2.45,.075,0x9b9d8c);
    const p=(t,h,v)=>[e.a[0]+(e.b[0]-e.a[0])*t+e.n[0]*v,h,e.a[1]+(e.b[1]-e.a[1])*t+e.n[1]*v];
    batch.quad(p(l,y+2.72,.03),p(r,y+2.72,.03),p(r,y+2.62,d),p(l,y+2.62,d),0x797e6d);
    batch.quad(p(l,y+2.62,d),p(r,y+2.62,d),p(r,y+2.45,d),p(l,y+2.45,d),0x686e60);
    const t=l,w=.16/e.len;
    batch.quad(p(t,columnBase,d-.15),p(t+w,columnBase,d-.15),p(t+w,y+2.62,d-.15),p(t,y+2.62,d-.15),0xb0a48c);
    batch.quad(p(t+w,columnBase,d-.15),p(t+w,columnBase,d),p(t+w,y+2.62,d),p(t+w,y+2.62,d-.15),0x948a76);
    batch.quad(p(t,columnBase,d),p(t+w,columnBase,d),p(t+w,y+2.62,d),p(t,y+2.62,d),0xa89d86);
  }
}
function addShelter(list,e,depth,top){
  const f=list&&shelterLib.arcadeFootprint?.(e.a,e.b,e.n,depth,top);
  if(f)list.push(f);
}
const AVENUE_ARCADES=['480956924','480956923','574093148','480956922'];
// shelters: optional array; covered 騎樓 footprints (world metres) are pushed for the rain to skip.
export function buildDetailedBuildings(T,ground,items,index,shelters){
  const base=new Batch(T),detail=new Batch(T);
  for(const b of items){
    const d=describeBuilding(b,index),edges=buildingEdges(b.p);
    const bottom=Math.min(b.b,...b.p.map(p=>ground(...p)))-.3;
    const floor=Math.max(b.b,...b.p.map(p=>ground(...p)));
    const top=floor+(d.style?.h??b.h);
    const walls=wallTop(d.style,top,(top-floor)/d.levels);
    // AIT has its own exterior skin in E6. The base volume remains here.
    const ait=b.id==='building:504920548'||b.osm_id==='504920548';
    // The two mapped pavilions retain their distinct hipped roofs.
    if(['495675423','495675424'].includes(b.osm_id)){
      const c=center(b.p),v=b.p.map(p=>pt(p,19.73));
      for(let i=0;i<v.length;i++){
        const j=(i+1)%v.length;
        base.quad(pt(b.p[i],16.73),pt(b.p[j],16.73),v[j],v[i],0x966743);
        base.tri(v[i],v[j],pt(c,21.85),0x405969);
      }
      continue;
    }
    const storey0=(top-floor)/d.levels;
    for(const e of edges){
      if(d.arcade&&dist(e.a,d.arcade.a)<.01&&dist(e.b,d.arcade.b)<.01&&!reservedFrontage(e,index)){
        face(base,e,0,1,floor+storey0,top,0,d.tint);
        arcadeShell(base,{...e,depth:d.arcade.depth},bottom,floor+storey0,d.tint,ground);
        arcadeDetail(detail,{...e,depth:d.arcade.depth},ground,floor+storey0,d.seed,d.tint,d.trim);
        e.arcade=true;
        addShelter(shelters,e,d.arcade.depth,floor+storey0);
      }else face(base,e,0,1,bottom,walls,0,d.tint);
    }
    // The opposite avenue arcades (neighbour_facades) are 2.25 m deep under a roof about 3.2 m up.
    if(shelters&&d.style&&AVENUE_ARCADES.includes(String(b.osm_id??b.id).replace(/^building:/,''))){
      for(const e of edges)if(e.len>=6&&e.n[1]<-.95&&Math.min(e.a[1],e.b[1])<60)
        addShelter(shelters,e,2.25,floor+3.2);
    }
    // The flat cap remains beneath the pitched detail and supplies the distant LOD.
    if(walls===top)roofCap(T,base,b.p,top,d.roof);
    if(d.pitched)pitchedCap(detail,b.p,top,d.roof);
    if(ait)continue;
    const storey=(top-floor)/d.levels;
    for(const [ei,e] of edges.entries()){
      if(e.len<1.5||panelWall(d.style,e))continue;
      const count=Math.max(1,Math.floor(e.len/d.windowStep));
      const margin=Math.min(.18,.36/e.len),step=(1-2*margin)/count;
      // On a slope the level datum is the uphill entrance. Continue the
      // window rhythm only where a full lower bay clears the local ground.
      const lower=e.len>12?Math.min(4,Math.floor((floor-bottom)/storey)):0;
      for(let f=-lower;f<d.levels&&floor+(f+.8)*storey<=walls;f++){
        // E6 owns the street-level arcade on these mapped frontages.
        if(f===0&&(e.arcade||reservedFrontage(e,index)))continue;
        const y=floor+f*storey;
        if(f>0)edgeStrip(detail,e,y-.13,y+.04,.14,d.trim);
        if(f===0&&d.shop&&dist(e.a,d.shop.a)<.01&&dist(e.b,d.shop.b)<.01){
          shopfront(detail,d.shop,ground,floor+storey-.08,d.seed);continue;
        }
        for(let i=0;i<count;i++){
          const l=margin+(i+.16)*step,r=margin+(i+.84)*step;
          if(f<0){
            const grade=t=>ground(e.a[0]+(e.b[0]-e.a[0])*t,e.a[1]+(e.b[1]-e.a[1])*t);
            if(y+storey*.17<Math.max(grade(l),grade(r)))continue;
          }
          const low=y+storey*.28,high=y+storey*.78;
          face(detail,e,l-.04*step,r+.04*step,low-.07,high+.07,.035,d.trim);
          face(detail,e,l,r,low,high,.055,(i+f+(d.seed%3))%3===0?0x819493:0x647e83,paneKey(d.seed,ei,f,i));
          face(detail,e,(l+r)/2-.018*step,(l+r)/2+.018*step,low,high,.065,0xb0aea0);
          // Grilles are more common on the lower floors; AC units hang under some windows.
          if(f>=0&&(f<d.levels-1||d.levels<=2)){
            if(hash01(d.seed,ei,f,i+101)<d.grilleShare*(f<4?1.25:.8))grille(detail,e,l,r,low,high,d.grille);
            else if(hash01(d.seed,ei,f,i+203)<d.acShare&&e.len*(r-l)>1)acUnit(detail,e,(l+r)/2,low-.62);
          }
        }
      }
      if(!d.pitched&&(!d.style||d.style.style==='pinkMosaic'||d.style.style==='louvred'))parapet(detail,e,top,d.tint);
    }
    if(d.style){
      const c=d.p,dx=HOME_CENTER[0]-c[0],dz=HOME_CENTER[1]-c[1],l=Math.hypot(dx,dz)||1;
      drawStyle(T,base,detail,b,edges,d.style,{floor,top,storey,levels:d.levels,seed:d.seed,ground,toward:[dx/l,dz/l]});
      continue;
    }
    let tankAt=null;
    if(d.shed){
      const longest=edges.reduce((m,e)=>e.len>m.len?e:m,edges[0]);
      const spot=rooftopShed(base,b,longest,top,d.p,d.shed,(d.seed>>>21)%2?0xd6d3ca:d.tint);
      if(spot)tankAt=spot;
    }
    if(tankAt)tank(detail,[tankAt[0],tankAt[1]],tankAt[2]);
    else if(!d.pitched&&Math.abs(area(b.p))>45&&inside(d.p,b.p)&&d.seed%3!==0&&
      b.p.every((a,i)=>project(d.p,a,b.p[(i+1)%b.p.length]).d>1.1))
      tank(detail,d.p,top);
  }
  return [base.finish(),detail.finish(true)].filter(Boolean);
}
