// Facades of the neighbours seen from the 4F living-room window (owner photos, 2026-12-17).
// World metres, X east, Z south. Footprints stay OSM; only the skin, height and roof follow the
// photos (推估: heights and bay sizes are read off the photos, not surveyed). Never any text or
// building names. Every style draws into the shared vertex-coloured batches of buildings_detail.js,
// so a styled building costs no extra draw call or material.

// Style table: OSM id -> facade style and its colours. `h` overrides the mapped height (OSM gives 9 m).
export const FACADE_STYLES=Object.freeze({
  // E18. OSM outlines; assignments, heights and bay counts are estimates.
  '480956924':Object.freeze({style:'louvred',h:32,levels:10,tint:0x999998,trim:0xd4d2cc,grille:0x424946,grilleShare:0,acShare:.09}),
  '480956923':Object.freeze({style:'brickBands',h:22,levels:7,tint:0xa95742,trim:0xead8be,grille:0x454849,grilleShare:.2,acShare:.35}),
  '574093148':Object.freeze({style:'brickBands',h:19,levels:6,tint:0xa15944,trim:0xe1c8ae,grille:0x414544,grilleShare:.21,acShare:.35}),
  // East, across the garden wall: pink mosaic tower with large recessed panels and glass blocks.
  '480862189':Object.freeze({style:'pinkMosaic',h:23,levels:7,tint:0xd8b2b6,trim:0xe8cfd1,grille:0xd8d8d0,grilleShare:.45,acShare:.45}),
  // Behind it to the east: pink tile block under a dark slate mansard.
  '480862190':Object.freeze({style:'mansard',h:20,levels:6,tint:0xc9a2a8,trim:0xd9c3c3,grille:0x4a4f4c,grilleShare:.3,acShare:.4}),
  // West, across the gate lane: tall brown-pink tile tower with a dark mansard top.
  '730667933':Object.freeze({style:'mansard',h:31,levels:10,tint:0xb08884,trim:0xc8b0a6,grille:0x5b4b3d,grilleShare:.35,acShare:.5}),
  // North, across the cross street: grey modern block with vertical louvres and a square roof frame.
  '970983779':Object.freeze({style:'louvred',h:28,levels:9,tint:0x9da2a3,trim:0xc9cbc7,grille:0x3a3d3b,grilleShare:0,acShare:.08}),
  // North-north-west: red brick with cream floor bands.
  '970983778':Object.freeze({style:'brickBands',h:21,levels:7,tint:0x9c4c38,trim:0xe3d8c0,grille:0x4a4f4c,grilleShare:.15,acShare:.25})
});

// Footprints the OSM stream lacks but the window photos show (推估 position and size). Each is
// built with the tile that holds its anchor building, so it is created exactly once.
export const NEIGHBOUR_INFILL=Object.freeze([
  // 推估: missing wings along the bend. Reuse finishes, never duplicate the anchor polygon.
  ...[
    ['west','mansard',-32,-17,-19,-2,9,0x6b6967],
    ['air','rose',-29,-15.6,-44,-32,7,0xc9a29e],
    ['glass','louvred',-1,7.5,-40.6,-32,8,0xe3e1da]
  ].map(([id,style,x,X,z,Z,levels,tint])=>Object.freeze({
    id:'infill:'+id,anchor:'970983779',style,levels,h:levels*3.15,b:20.3,
    p:[[x,z],[X,z],[X,Z],[x,Z]],tint,trim:0xd3c8bf,grille:0x554d48,
    grilleShare:style==='rose'?.55:.12,acShare:style==='louvred'?0:.55
  })),
  // North-east, across the cross street: tall red-brick tower with cream bands and white diamond lattice.
  Object.freeze({id:'infill:ne-brick-tower',anchor:'970983779',style:'brickBands',
    p:Object.freeze([[8,-40],[19,-40],[19,-33],[8,-33]]),h:30,b:20.4,
    tint:0xa4503a,trim:0xe8dec8,lattice:true,levels:10,grille:0x4a4f4c,grilleShare:.2,acShare:.25}),
  // North-west, across the cross street: red-brick block with recessed balconies and cream floor bands.
  Object.freeze({id:'infill:nw-brick-block',garage:true,anchor:'970983779',style:'brickBands',
    p:Object.freeze([[-15,-45],[-1.5,-45],[-1.5,-31.5],[-15,-31.5]]),h:21,b:20.2,
    tint:0x9e4b36,trim:0xd9cdb6,levels:7,grille:0x4a4f4c,grilleShare:.25,acShare:.3})
]);

export const STYLE_PALETTE=Object.freeze({
  panelShade:0xc69ba3,panelLip:0xf0dadc,glassBlock:0xdfe6e4,glassBlockJoint:0xa9b4b3,awning:0x2f6b55,
  slate:0x474c4e,slateRidge:0x2f3334,dormer:0xd8cfc6,
  fin:0x5f5a55,frame:0xdedfdb,balconyGlass:0x48585e,
  latticeBack:0x5a4c47,lattice:0xf2efe6,tileRoof:0xa4482f
});

// Use the shared finish palette without copying near-field ornaments or
// overriding street-level shops on the outer blocks.
const ROOF_ZONES=[
  {match:(x,z)=>x<-82&&z>=-12&&z<=22,roof:0xa35043,palette:'970983778'},
  {match:(x,z,n)=>z>48&&n>=5,roof:0x54555b,palette:'970983779'},
  {match:(x,z)=>x>65&&z<-20,roof:0xaca79b,palette:'480862189'},
  {match:()=>true,roof:0x777778,palette:'480862190'}
];

export function facadeStyle(b){
  const id=String(b?.osm_id??'')||String(b?.id??'').replace(/^building:/,'');
  if(id==='480862188')return null;
  if(FACADE_STYLES[id]||b?.style)return FACADE_STYLES[id]??b;
  if(!id||!b.p?.length||!(b.h>0))return null;
  const [x,z]=b.p.reduce(([a,c],[u,v])=>[a+u/b.p.length,c+v/b.p.length],[0,0]);
  if((x>-5.5&&z>-4.65)||Math.hypot(x+5.5,z+4.65)>150)return null;
  // © OpenStreetMap contributors (ODbL), walk3d/world.json. h includes
  // upstream estimates. Missing storey counts are 推估 at 3.1 m/storey.
  const levels=Number(b.levels)>0?Number(b.levels):Math.max(1,Math.round(b.h/3.1));
  // Roof zones visually checked against 內政部國土測繪中心 PHOTO2 (2024)
  // https://wmts.nlsc.gov.tw/ — colour and extent 推估, no imagery shipped.
  const row=ROOF_ZONES.find(zone=>zone.match(x,z,levels));
  return {...FACADE_STYLES[row.palette],h:b.h,levels,roof:row.roof,frontage:true};
}

// Buildings for one stream tile plus the infill anchored to it.
export function withInfill(buildings){
  const ids=new Set(buildings.map(b=>String(b.osm_id??'')));
  const extra=NEIGHBOUR_INFILL.filter(f=>ids.has(f.anchor)).map(f=>({...f,source:'infill',class:'building'}));
  return extra.length?[...buildings,...extra]:buildings;
}

function at(e,t,h,v){return [e.a[0]+(e.b[0]-e.a[0])*t+e.n[0]*v,h,e.a[1]+(e.b[1]-e.a[1])*t+e.n[1]*v];}
function rect(batch,e,l,r,y,Y,v,col,key=0){batch.quad(at(e,l,y,v),at(e,r,y,v),at(e,r,Y,v),at(e,l,Y,v),col,key);}
// A thin bar between two wall points (t,h) on the wall plane at offset v.
function bar(batch,e,t0,h0,t1,h1,v,w,col){
  const dx=(t1-t0)*e.len,dy=h1-h0,L=Math.hypot(dx,dy)||1,ox=-dy/L*w/2,oy=dx/L*w/2;
  const q=(t,h,sx)=>at(e,t+sx*ox/e.len,h+sx*oy,v);
  batch.quad(q(t0,h0,-1),q(t1,h1,-1),q(t1,h1,1),q(t0,h0,1),col);
}

// Inset of a closed polygon by d (positive = inwards), using the corner bisectors.
export function insetPolygon(p,d){
  const n=p.length,area=p.reduce((s,a,i)=>{const b=p[(i+1)%n];return s+a[0]*b[1]-b[0]*a[1];},0);
  const s=area>=0?1:-1;
  // Outward normal of edge a->b (same convention as buildingEdges).
  const out=(a,b)=>{const l=Math.hypot(b[0]-a[0],b[1]-a[1])||1;return [s*(b[1]-a[1])/l,-s*(b[0]-a[0])/l];};
  return p.map((c,i)=>{
    const n1=out(p[(i+n-1)%n],c),n2=out(c,p[(i+1)%n]);
    const k=Math.max(.3,1+n1[0]*n2[0]+n1[1]*n2[1]);
    return [c[0]-(n1[0]+n2[0])*d/k,c[1]-(n1[1]+n2[1])*d/k];
  });
}

// Where the plain wall stops (the mansard starts above it).
export function wallTop(style,top,storey){return style?.style==='mansard'?top-1.6*storey:top;}

// Decorate one styled building. edges: buildingEdges(b.p) with outward normals.
export function drawStyle(T,base,detail,b,edges,s,{floor,top,storey,levels,seed,toward,ground}){
  const C=STYLE_PALETTE;
  for(const e of edges)if(e.len>4&&!panelWall(s,e)&&
      (e.n[1]>.85||s.style==='mansard'&&e.n[0]>.85))
    streetFront(detail,e,s,floor,storey,levels,ground);
  if(s.style==='pinkMosaic'){
    for(const [ei,e] of edges.entries()){
      if(e.len<3)continue;
      const bays=Math.max(1,Math.round(e.len/4.2));
      for(let i=0;i<bays;i++){
        const l=i/bays+.06/bays,r=(i+1)/bays-.06/bays;
        for(let f=1;f+1<levels;f+=2){
          const y=floor+f*storey+.18,Y=floor+(f+2)*storey-.22;
          rect(detail,e,l,r,y,Y,.018,C.panelShade);
          rect(detail,e,l,r,Y-.1,Y+.04,.08,C.panelLip);
          rect(detail,e,l,l+.12/e.len,y,Y,.06,C.panelLip);
          rect(detail,e,r-.12/e.len,r,y,Y,.06,C.panelLip);
          // Glass-block window in about a third of the panels.
          if(hashOf(seed,ei,i,f)<.36){
            const m=(l+r)/2,w=.6/e.len,yc=(y+Y)/2;
            rect(detail,e,m-w,m+w,yc-.6,yc+.6,.075,C.glassBlock,1+hashOf(seed,ei,f,i));
            for(let k=1;k<4;k++){
              rect(detail,e,m-w+2*w*k/4-.012/e.len,m-w+2*w*k/4+.012/e.len,yc-.6,yc+.6,.08,C.glassBlockJoint);
              rect(detail,e,m-w,m+w,yc-.6+1.2*k/4-.012,yc-.6+1.2*k/4+.012,.08,C.glassBlockJoint);
            }
          }
        }
        if(panelWall(s,e))continue;
        // Green canvas awnings over some lower windows.
        for(let f=0;f<Math.min(levels-1,4);f++)if(hashOf(seed,ei+7,i,f)<.3){
          const m=(l+r)/2,w=.85/e.len,y=floor+f*storey+storey*.84;
          detail.quad(at(e,m-w,y,.05),at(e,m+w,y,.05),at(e,m+w,y-.32,.62),at(e,m-w,y-.32,.62),C.awning);
        }
      }
    }
  }else if(s.style==='brickBands'){
    for(const e of edges){
      if(e.len<1.5)continue;
      for(let f=1;f<levels;f++){const y=floor+f*storey;rect(detail,e,0,1,y-.2,y+.2,.09,s.trim);}
      const w=Math.min(.3,.55/e.len);
      rect(detail,e,0,w,floor,top,.07,s.trim);rect(detail,e,1-w,1,floor,top,.07,s.trim);
      // Red tile eave around the roof edge.
      detail.quad(at(e,0,top+.05,.55),at(e,1,top+.05,.55),at(e,1,top+.95,-.7),at(e,0,top+.95,-.7),C.tileRoof);
      if(s.lattice&&e.n[1]>.85){
        // White diamond lattice column between the window bays.
        for(const c of [.3,.7]){
          const hw=.75/e.len;
          for(let f=1;f<levels;f++){
            const y=floor+f*storey+.3,Y=floor+(f+1)*storey-.3;
            rect(detail,e,c-hw,c+hw,y,Y,.1,C.latticeBack);
            for(let k=-2;k<=2;k++){
              const o=k*.5/e.len;
              bar(detail,e,c-hw+o,y,c+hw+o,Y,.12,.05,C.lattice);
              bar(detail,e,c+hw+o,y,c-hw+o,Y,.12,.05,C.lattice);
            }
          }
        }
      }
    }
  }else if(s.style==='louvred'){
    // Vertical fins over two bays of every long face, a white square frame on the face toward the home.
    for(const e of edges){
      if(e.len<4)continue;
      for(const [l0,l1] of [[.12,.36],[.62,.86]]){
        const n=Math.max(3,Math.round((l1-l0)*e.len/.42));
        for(let k=0;k<=n;k++){
          const t=l0+(l1-l0)*k/n;
          detail.quad(at(e,t,floor+storey*.9,.02),at(e,t,floor+storey*.9,.32),at(e,t,top+.6,.32),at(e,t,top+.6,.02),C.fin);
        }
      }
      for(let f=1;f<levels;f++){const y=floor+f*storey;rect(detail,e,.37,.61,y+.05,y+storey*.42,.07,C.balconyGlass);}
    }
    const face=edges.filter(e=>e.len>=6).reduce((m,e)=>!m||e.n[0]*toward[0]+e.n[1]*toward[1]>m.n[0]*toward[0]+m.n[1]*toward[1]?e:m,null);
    if(face){
      const y0=top-2*storey,y1=top+3.4,v=.45,pw=.7/face.len;
      for(const t of [.02,.98-pw]){
        rect(detail,face,t,t+pw,y0,y1,v,C.frame);
        for(const tt of [t,t+pw])detail.quad(at(face,tt,y0,0),at(face,tt,y0,v),at(face,tt,y1,v),at(face,tt,y1,0),C.frame);
      }
      rect(detail,face,.02,.98,y1-.75,y1,v,C.frame);
      detail.quad(at(face,.02,y1,0),at(face,.98,y1,0),at(face,.98,y1,v),at(face,.02,y1,v),C.frame);
      detail.quad(at(face,.02,y1-.75,v),at(face,.98,y1-.75,v),at(face,.98,y1-.75,-3),at(face,.02,y1-.75,-3),C.frame);
      detail.quad(at(face,.02,y1,v),at(face,.98,y1,v),at(face,.98,y1,-3),at(face,.02,y1,-3),C.frame);
    }
  }else if(s.style==='mansard'){
    // Slate mansard over the top storeys: walls stop at wallTop, the roof slopes in by 1.1 m.
    const y0=wallTop(s,top,storey),inner=insetPolygon(b.p,1.1),n=b.p.length;
    for(let i=0;i<n;i++){
      const a=b.p[i],c=b.p[(i+1)%n],ia=inner[i],ic=inner[(i+1)%n];
      base.quad([a[0],y0,a[1]],[c[0],y0,c[1]],[ic[0],top,ic[1]],[ia[0],top,ia[1]],C.slate);
    }
    const contour=inner.map(([x,z])=>new T.Vector2(x,z));
    for(const [i,j,k] of T.ShapeUtils.triangulateShape(contour,[]))
      base.tri([inner[i][0],top,inner[i][1]],[inner[j][0],top,inner[j][1]],[inner[k][0],top,inner[k][1]],C.slateRidge);
    // Dormers standing on the slope.
    for(const e of edges){
      if(e.len<3)continue;
      const count=Math.max(1,Math.floor(e.len/3.6));
      for(let i=0;i<count;i++){
        const m=(i+.5)/count,w=.55/e.len,h0=y0+.35,h1=top-.25,v=-.45;
        rect(detail,e,m-w,m+w,h0,h1,v,C.dormer);
        rect(detail,e,m-w*.7,m+w*.7,h0+.2,h1-.3,v+.02,0x55676b);
        detail.quad(at(e,m-w*1.15,h1,v+.05),at(e,m+w*1.15,h1,v+.05),at(e,m,h1+.45,v+.05),at(e,m,h1+.45,v+.05),C.slateRidge);
      }
    }
  }
}

function hashOf(a,b,c,d){
  let h=Math.imul(a|0,374761393)^Math.imul(b|0,668265263)^Math.imul(c|0,2246822519)^Math.imul(d|0,3266489917);
  h=Math.imul(h^(h>>>15),2246822519);h=Math.imul(h^(h>>>13),3266489917);h^=h>>>16;
  return (h>>>0)/4294967296;
}

// The garden-facing gable has recessed tile panels instead of continuous windows.
export const panelWall=(s,e)=>s?.style==='pinkMosaic'&&e.len>10&&e.n[0]<-.9;

// 推估: module spacing, balcony projection, parapet colour and entrance finish.
const FRONT={
  mansard:[3.5,.42,0x806965,'bay'],
  rose:[3,.32,0xc7b3a6,'ac'],
  pinkMosaic:[3,.65,0xdacfc0,'bay'],
  brickBands:[4,.78,0xb4674a,'rail'],
  louvred:[4.4,.92,0x46545c,'glass']
};
function streetFront(batch,e,s,floor,dy,levels,ground){
  const [spacing,depth,trim,type]=FRONT[s.style];
  const n=Math.max(2,Math.round(e.len/spacing));
  function project(l,r,y,Y,v,color){
    rect(batch,e,l,r,y,Y,v,color);
    for(const t of [l,r])
      batch.quad(at(e,t,y,0),at(e,t,y,v),at(e,t,Y,v),at(e,t,Y,0),color);
    for(const h of [y,Y])
      batch.quad(at(e,l,h,0),at(e,r,h,0),at(e,r,h,v),at(e,l,h,v),color);
  }
  for(let i=0;i<n;i++){
    const l=(i+.08)/n,r=(i+.92)/n,m=(l+r)/2;
    const entry=i===Math.floor(n/2),green=s.style==='pinkMosaic'||s.style==='mansard';
    const [x,,z]=at(e,m,0,.7);
    const sill=Math.min(floor,ground?.(x,z)??floor)-.22;
    project(l,r,sill,floor+2.5,.22,entry?0x394047:0x857f78);
    if(entry&&s.garage){
      for(let k=0;k<=14;k++){
        const t=l+(r-l)*k/14;
        bar(batch,e,t,floor,t,floor+2.5,.25,.09,0x535658);
      }
    }else if(entry){
      for(const t of [l,m,r])bar(batch,e,t,floor,t,floor+2.5,.24,.09,s.trim);
      project(l,r,floor+2.5,floor+2.72,1.16,green?0x397369:trim);
    }else{
      for(let j=1;j<10;j++)rect(batch,e,l,r,floor+j*.24,floor+j*.24+.035,.24,0xbeb8ac);
      project(l,r,sill,floor+.67,.77,0x847770);
      project(l,r,floor+.67,floor+1,.73,0x476438);
    }
    if(green){
      const y=floor+2.84;
      batch.quad(at(e,l,y,.12),at(e,r,y,.12),at(e,r,y-.46,1.62),at(e,l,y-.46,1.62),0x286658);
      rect(batch,e,l,r,y-.6,y-.46,1.62,0x234f46);
    }
    for(let f=1;f<levels-(s.style==='mansard'?2:0);f++){
      const y=floor+dy*f;
      if(type==='bay'&&((i+f)%3||n===2)){
        project(l,r,y+.43,y+dy*.81,depth,trim);
        rect(batch,e,l+.02,r-.02,y+.87,y+dy*.76,depth+.01,0x435256);
        for(const t of [l+.02,m,r-.02])bar(batch,e,t,y+.87,t,y+dy*.76,depth+.03,.065,0xdad7c9);
      }else if(type==='rail'||type==='glass'){
        project(l,r,y,y+.18,depth,s.trim);
        project(l,r,y+.18,y+.89,depth-.04,trim);
        rect(batch,e,l,r,y+1,y+1.07,depth,s.garage?0xf2efe8:0x423d3b);
        for(let k=0;k<=6;k++){
          const t=l+(r-l)*k/6;
          bar(batch,e,t,y+.8,t,y+1.06,depth,.035,s.garage?0xf2efe8:0x403f40);
        }
      }
      if((type==='ac'||type==='bay')&&(i+f)%2===0){
        const a=l+.8/e.len;
        project(l,a,y+.35,y+.93,depth+.3,0xd6d2c6);
        for(let k=1;k<5;k++)rect(batch,e,l,a,y+.35+.1*k,y+.39+.1*k,depth+.31,0x726f68);
      }
    }
  }
}
