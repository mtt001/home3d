import {DUSK,hash01} from './dusk.js';
// Exterior detail inferred from streamed OSM footprints. 推估 applies to use,
// colours, window spacing and roof equipment where the stream has no tags.
const PALETTE={
  residential:[0xc8bca9,0xb9b9ac,0xc7ad98,0xb3bcb8,0xd0c7b4],
  commercial:[0xb8b5a8,0xaeb8b6,0xc2b3a2,0xb4b3ad],
  school:[0xc8b899,0xc3b6a0,0xb8bba8],
  public:[0xb6b7ac,0xc4bdb0,0xaeb7b8]
};
const ROOFS=[0x777f7b,0x92918a,0x877e70,0x788683];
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
  return {kind,levels,seed,p,shop,pitched,roof,tint:PALETTE[kind][seed%PALETTE[kind].length]};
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
const WARM='vec3(1.0, 0.70, 0.34)';
function patchBuildingMaterial(m,detail){
  // Per-fragment camera distance in metres. Detail fades over 35 m so
  // crossing a stream tile boundary never switches a whole tile's LOD.
  m.onBeforeCompile=shader=>{
    (shader.uniforms??={}).uDusk=DUSK;
    shader.vertexShader='varying float vBuildingDistance;\nvarying float vLit;\nvarying vec3 vWallPos;\nvarying vec3 vWallNormal;\n'+
      (detail?'attribute float aLit;\n':'')+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\n vLit = '+(detail?'aLit':'0.0')+'; vWallPos = position; vWallNormal = normal;')
      .replace('#include <project_vertex>',
        '#include <project_vertex>\n vBuildingDistance = length(mvPosition.xyz) / max(length(modelViewMatrix[0].xyz), 0.0001);');
    const glow=detail?
      'totalEmissiveRadiance += '+WARM+' * vLit * uDusk * 1.6;':
      `float wallness = 1.0 - smoothstep(0.15, 0.4, abs(vWallNormal.y));
      vec2 tang = vec2(-vWallNormal.z, vWallNormal.x);
      float wu = dot(vWallPos.xz, tang) / 2.9, wv = vWallPos.y / 3.1;
      vec2 cell = floor(vec2(wu, wv));
      float plane = floor(dot(vWallPos.xz, vWallNormal.xz) * 0.37);
      float rnd = fract(sin(dot(cell + plane * 7.0, vec2(12.9898, 78.233))) * 43758.5453);
      vec2 ff = fract(vec2(wu, wv));
      float pane = step(0.2, ff.x) * step(ff.x, 0.8) * step(0.3, ff.y) * step(ff.y, 0.78);
      float lit = step(rnd, 0.3 + 0.2 * fract(rnd * 91.7)) * (0.55 + 0.45 * fract(rnd * 37.1));
      float spread = smoothstep(380.0, 560.0, vBuildingDistance);
      float beyond = smoothstep(255.0, 300.0, vBuildingDistance);
      totalEmissiveRadiance += ${WARM} * mix(pane * lit, 0.07, spread) * wallness * beyond * uDusk * 1.5;`;
    shader.fragmentShader='uniform float uDusk;\nvarying float vBuildingDistance;\nvarying float vLit;\nvarying vec3 vWallPos;\nvarying vec3 vWallNormal;\n'+
      shader.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n'+glow)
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
    return mesh;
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
    batch.quad(lo[i],lo[j],hi[j],hi[i],0x929c9a);
    batch.tri(hi[i],hi[j],pt(p,y+1.84),0xaeb5af);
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
    face(batch,e,l,r,y+.15,y+2.45,.055,0x596e70,Math.min(1,windowLit(seed,97,0,bay)*1.4));
    face(batch,e,l+(r-l)*.05,r-(r-l)*.05,y+1.85,y+2.35,.065,0x879998);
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
export function buildDetailedBuildings(T,ground,items,index){
  const base=new Batch(T),detail=new Batch(T);
  for(const b of items){
    const d=describeBuilding(b,index),edges=buildingEdges(b.p);
    const bottom=Math.min(b.b,...b.p.map(p=>ground(...p)))-.3;
    const floor=Math.max(b.b,...b.p.map(p=>ground(...p)));
    const top=floor+b.h;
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
    for(const e of edges)face(base,e,0,1,bottom,top,0,d.tint);
    // The flat cap remains beneath the pitched detail and supplies the distant LOD.
    roofCap(T,base,b.p,top,d.roof);
    if(d.pitched)pitchedCap(detail,b.p,top,d.roof);
    if(ait)continue;
    const storey=(top-floor)/d.levels;
    for(const [ei,e] of edges.entries()){
      if(e.len<1.5)continue;
      const count=Math.max(1,Math.floor(e.len/(d.kind==='commercial'?3:2.8)));
      const margin=Math.min(.18,.36/e.len),step=(1-2*margin)/count;
      for(let f=0;f<d.levels;f++){
        // E6 owns the street-level arcade on these mapped frontages.
        if(f===0&&reservedFrontage(e,index))continue;
        const y=floor+f*storey;
        if(f>0)edgeStrip(detail,e,y-.13,y+.04,.14,0xa59d8f);
        if(f===0&&d.shop&&dist(e.a,d.shop.a)<.01&&dist(e.b,d.shop.b)<.01){
          shopfront(detail,d.shop,ground,floor+storey-.08,d.seed);continue;
        }
        for(let i=0;i<count;i++){
          const l=margin+(i+.16)*step,r=margin+(i+.84)*step;
          const low=y+storey*.28,high=y+storey*.78;
          face(detail,e,l-.04*step,r+.04*step,low-.07,high+.07,.035,0x716f64);
          face(detail,e,l,r,low,high,.055,(i+f+(d.seed%3))%3===0?0x819493:0x647e83,windowLit(d.seed,ei,f,i));
          face(detail,e,(l+r)/2-.018*step,(l+r)/2+.018*step,low,high,.065,0xb0aea0);
        }
      }
      if(!d.pitched)parapet(detail,e,top,d.tint);
    }
    if(!d.pitched&&Math.abs(area(b.p))>45&&inside(d.p,b.p)&&d.seed%3!==0&&
      b.p.every((a,i)=>project(d.p,a,b.p[(i+1)%b.p.length]).d>1.1))
      tank(detail,d.p,top);
  }
  return [base.finish(),detail.finish(true)].filter(Boolean);
}
