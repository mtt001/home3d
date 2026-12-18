// Facades of the neighbours seen from the 4F living-room window (owner photos, 2026-12-17).
// World metres, X east, Z south. Footprints stay OSM; only the skin, height and roof follow the
// photos (推估: heights and bay sizes are read off the photos, not surveyed). Never any text or
// building names. Every style draws into the shared vertex-coloured batches of buildings_detail.js,
// so a styled building costs no extra draw call or material.

// 金湖路326巷 / 358巷 streetscape (2026-12-18, written fact list from the owner; 推估 for heights, bay sizes
// and which OSM footprint takes which type -- the footprints, positions and ids are OSM). Applied by id
// so the table stays declarative; every style draws into the shared batches (no new draw call).
const tileBlock=(levels,tint,band)=>Object.freeze({style:'tileBlock',levels,h:levels*3.1,tint,band,trim:0xcdbfae,
  grille:0x3e3a37,grilleShare:.55,acShare:.6});
const modernStone=(levels)=>Object.freeze({style:'modernStone',levels,h:levels*3.1,tint:0x8e9190,trim:0xb4b6b1,
  grille:0x3a3d3b,grilleShare:0,acShare:.05});
const villa=(levels,tint)=>Object.freeze({style:'villa',levels,h:levels*3.05,tint,trim:0xf1ece0,
  grille:0x2e2f2f,grilleShare:.1,acShare:.05});
export const LANE_STYLES=Object.freeze({
  // 326巷 left side going uphill (west): 12-14 storey pink-brown / beige small-tile blocks.
  '970983775':tileBlock(13,0xcfb39a,0xa8776a),
  '970983776':tileBlock(12,0xd6c3a8,0xb08072),
  '970983777':tileBlock(12,0xc9a999,0x9d6f63),
  '829966484':tileBlock(12,0xd3bba1,0xa8776a),
  '580186314':tileBlock(12,0xcdb49f,0xb08072),
  // 326巷 right side: modern grey stone residence, 7 storeys, deep slabs, slat screens, garage door.
  '829966479':modernStone(7),
  '829966478':modernStone(7),
  '829966477':modernStone(6),
  '829966476':modernStone(6),
  // Near the 金湖路 end: 4-5 storey European villas, red tile roofs, arches, bottle balustrades.
  '829966480':villa(5,0xe3d4b8),
  '829966481':villa(4,0xe9e0ca),
  '829966482':villa(5,0xdccbae),
  '829966483':villa(4,0xe6d9bd)
});

// Style table: OSM id -> facade style and its colours. `h` overrides the mapped height (OSM gives 9 m).
export const FACADE_STYLES=Object.freeze({
  // E18. OSM outlines; assignments, heights and bay counts are estimates.
  '480956922':Object.freeze({style:'stone',h:9,levels:3,tint:0xc2b9aa,trim:0xe4dcd0,grille:0x414848,grilleShare:.25,acShare:.3}),
  '480956924':Object.freeze({style:'louvred',h:32,levels:10,tint:0x999998,trim:0xd4d2cc,grille:0x424946,grilleShare:0,acShare:.09}),
  '480956923':Object.freeze({style:'brickBands',h:22,levels:7,tint:0xa95742,trim:0xead8be,grille:0x454849,grilleShare:.2,acShare:.35}),
  '574093148':Object.freeze({style:'brickBands',h:19,levels:6,tint:0xa15944,trim:0xe1c8ae,grille:0x414544,grilleShare:.21,acShare:.35}),
  // East, across the garden wall: pink mosaic tower with large recessed panels and glass blocks.
  '480862189':Object.freeze({style:'pinkMosaic',h:23,levels:7,tint:0xd8b2b6,trim:0xe8cfd1,grille:0xd8d8d0,grilleShare:.45,acShare:.45}),
  // Behind it to the east: pink tile block under a dark slate mansard.
  '480862190':Object.freeze({style:'mansard',h:20,levels:6,tint:0xc9a2a8,trim:0xd9c3c3,grille:0x4a4f4c,grilleShare:.3,acShare:.4}),
  // West, across the gate lane: tall grey granite tower (Street View 20-23: grey stone panels, dark vertical bands).
  '730667933':Object.freeze({style:'mansard',h:31,levels:10,tint:0x8d8b87,trim:0xbdbbb5,grille:0x45464a,grilleShare:.35,acShare:.5}),
  // North, across the cross street: grey modern block with vertical louvres and a square roof frame.
  '970983779':Object.freeze({style:'louvred',h:28,levels:9,tint:0x9da2a3,trim:0xc9cbc7,grille:0x3a3d3b,grilleShare:0,acShare:.08}),
  // North-north-west: red brick with cream floor bands.
  '970983778':Object.freeze({style:'brickBands',h:21,levels:7,tint:0x9c4c38,trim:0xe3d8c0,grille:0x4a4f4c,grilleShare:.15,acShare:.25,piers:true}),
  ...LANE_STYLES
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
    tint:0xa4503a,trim:0xe8dec8,lattice:true,piers:true,levels:10,grille:0x4a4f4c,grilleShare:.2,acShare:.25}),
  // North-west, across the cross street: red-brick block with recessed balconies and cream floor bands.
  Object.freeze({id:'infill:nw-brick-block',garage:true,anchor:'970983779',style:'brickBands',
    p:Object.freeze([[-15,-45],[-1.5,-45],[-1.5,-31.5],[-15,-31.5]]),h:24,b:20.2,
    tint:0x9e4b36,trim:0xd9cdb6,piers:true,levels:8,grille:0x4a4f4c,grilleShare:.25,acShare:.3})
]);

export const STYLE_PALETTE=Object.freeze({
  panelShade:0xc69ba3,panelLip:0xf0dadc,glassBlock:0xdfe6e4,glassBlockJoint:0xa9b4b3,awning:0x2f6b55,
  slate:0x474c4e,slateRidge:0x2f3334,dormer:0xd8cfc6,
  fin:0x5f5a55,frame:0xdedfdb,stone:0xb7ae9c,stoneDark:0x8c8576,arch:0x3b3835,hedge:0x2f5a34,
  slab:0xa7a9a5,slat:0x4c4f4e,roller:0x6b6e6c,balust:0xe8e4d8,ironDark:0x2a2b2b,villaGlass:0x5d7f72,
  brickPier:0x7c3a2b,brickFrame:0x2f2a28,balconyGlass:0x48585e,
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
  const id=String(b.osm_id??b.id).replace(/^building:/,'');
  for(const e of edges){
    if(e.len<6)continue;
    const avenue=['480956924','480956923','574093148','480956922'].includes(id);
    if(avenue&&e.n[1]<-.95&&Math.min(e.a[1],e.b[1])<60)
      oppositeFace(detail,e,'arcade',floor,storey,levels,ground);
    if(id==='730667933'&&(e.n[0]>.95||e.n[1]>.95))
      oppositeFace(detail,e,'stone',floor,storey,levels,ground);
    if(id==='infill:west'&&e.n[0]>.95)
      oppositeFace(detail,e,'gate',floor,storey,levels,ground);
    if(s.garage&&e.n[1]>.95)
      oppositeFace(detail,e,'garage',floor,storey,levels,ground);
  }
  for(const e of edges)if(id!=='730667933'&&!(id==='infill:west'&&e.n[0]>.95)&&!s.garage&&FRONT[s.style]&&e.len>4&&!panelWall(s,e)&&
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
  }else if(s.style==='tileBlock'||s.style==='modernStone'||s.style==='villa'){
    laneStyle(T,base,detail,b,edges,s,{floor,top,storey,levels,seed,ground});
  }
  if(s.piers)for(const e of edges){
    if(e.len<4)continue;
    const n=Math.max(2,Math.round(e.len/3.4));
    for(let i=0;i<=n;i++){
      const t=i/n,w=Math.min(.22,.5/e.len),l=Math.min(1-w,Math.max(0,t-w/2));
      rect(detail,e,l,l+w,floor+storey*.9,top,.13,C.brickPier);
    }
    for(let f=1;f<levels;f++)rect(detail,e,0,1,floor+f*storey+storey*.18,floor+f*storey+storey*.3,.12,C.brickFrame);
  }
}

// --- 326巷 / 358巷 styles (2026-12-18) ---
// 326巷, 金湖路 centre lines (world.json roads, metres): the front of a block is its long edge turned to
// the nearest of them.
const LANE_ROADS=[
  [[-231.7,-32.9],[-217.1,-31.6],[-104.3,-19.7],[-87.1,-18.9],[-38.4,-27.5],[-10.5,-27.1],[84.8,-25.7]],
  [[-127.9,27],[-116.8,28.6],[-105.8,29.4],[-97,30],[-17.7,32.3],[-4.1,32.7],[96.6,35.1]]
];
function nearestOnRoads(x,z){
  let best=null;
  for(const line of LANE_ROADS)for(let i=1;i<line.length;i++){
    const [ax,az]=line[i-1],[bx,bz]=line[i],dx=bx-ax,dz=bz-az,l2=dx*dx+dz*dz||1;
    const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/l2)),px=ax+dx*t,pz=az+dz*t,d=Math.hypot(px-x,pz-z);
    if(!best||d<best.d)best={d,x:px,z:pz};
  }
  return best;
}
export function frontEdge(edges){
  let best=null,bs=-1e9;
  for(const e of edges){
    if(e.len<4)continue;
    const mx=(e.a[0]+e.b[0])/2,mz=(e.a[1]+e.b[1])/2,r=nearestOnRoads(mx,mz),l=r.d||1;
    const facing=((r.x-mx)*e.n[0]+(r.z-mz)*e.n[1])/l,score=facing*10+e.len*.15;
    if(facing>.2&&score>bs){bs=score;best=e;}
  }
  return best;
}
// Half disc / arch head over a bay: width l..r, springing at y, radius half the width.
function archHead(batch,e,l,r,y,v,col,segs=6){
  const m=(l+r)/2,hw=(r-l)/2,rad=hw*e.len;
  const pt=a=>at(e,m-Math.cos(a)*hw,y+Math.sin(a)*rad,v);
  const c=at(e,m,y,v);
  for(let k=0;k<segs;k++)batch.tri(c,pt(Math.PI*k/segs),pt(Math.PI*(k+1)/segs),col);
}
function boxFront(batch,e,l,r,y,Y,v,col,dark){
  rect(batch,e,l,r,y,Y,v,col);
  for(const t of [l,r])batch.quad(at(e,t,y,0),at(e,t,y,v),at(e,t,Y,v),at(e,t,Y,0),dark??col);
  batch.quad(at(e,l,Y,0),at(e,r,Y,0),at(e,r,Y,v),at(e,l,Y,v),col);
}
function laneStyle(T,base,detail,b,edges,s,{floor,top,storey,levels,seed,ground}){
  const C=STYLE_PALETTE,front=frontEdge(edges);
  const gy=(e,t)=>{const [x,,z]=at(e,t,0,.4);return Math.min(floor,ground?.(x,z)??floor)-.15;};
  if(s.style==='tileBlock'){
    // Pink-brown spandrel tile bands on every face, balconies + grilles on the front.
    for(const e of edges){
      if(e.len<1.5)continue;
      for(let f=1;f<levels;f++)rect(detail,e,0,1,floor+f*storey+.02,floor+f*storey+storey*.27,.04,s.band);
    }
    if(!front)return;
    const n=Math.max(2,Math.round(front.len/3.4));
    for(let i=0;i<n;i++){
      const l=(i+.14)/n,r=(i+.86)/n;
      for(let f=2;f<levels;f++)if((i+f)%4===0){
        const y=floor+f*storey;
        boxFront(detail,front,l,r,y+.02,y+.14,.8,0xc9c0b2,0x9c948a);
        rect(detail,front,l,r,y+.14,y+1.05,.8,0x4a4644);
        rect(detail,front,(l+r)/2-.01/front.len,(l+r)/2+.01/front.len,y+.14,y+1.05,.81,0x2a2827);
      }
    }
    // Ground floor: stone arcade with round arches, hedges in front, a semicircular stone step.
    const g=gy(front,.5),H=floor+storey*.92,bays=Math.max(2,Math.round(front.len/3.6));
    for(let i=0;i<bays;i++){
      const l=(i+.12)/bays,r=(i+.88)/bays,pw=.45/front.len,springs=floor+storey*.52;
      rect(detail,front,i/bays,i/bays+pw,g,H,.12,C.stone);
      rect(detail,front,l+pw,r-pw*.2,g,springs,.1,C.arch);
      archHead(detail,front,l+pw,r-pw*.2,springs,.1,C.arch);
      rect(detail,front,i/bays,(i+1)/bays,H,H+.28,.14,C.stoneDark);
      if(i!==Math.floor(bays/2))boxFront(detail,front,l,r,g,g+.7,1.3,C.hedge,0x264a2b);
    }
    const m=Math.floor(bays/2)+.5,ms=m/bays,rad=1.4;
    if(b.osm_id==='829966484'){
      // The old ground skirt (g) is buried for terrain clearance. Lay
      // the fan steps on the approach grade instead, including risers.
      const [x,,z]=at(front,ms,0,2.2),base=ground?.(x,z)??floor;
      for(let step=0;step<2;step++){
        const y=base+.14*(step+1),radius=rad-.31*step;
        const fan=a=>at(front,ms+Math.cos(a)*radius/front.len,y,.9+Math.sin(a)*radius);
        const c=at(front,ms,y,.9);
        for(let k=0;k<14;k++){
          const a=fan(Math.PI*k/14),d=fan(Math.PI*(k+1)/14);
          detail.tri(c,a,d,C.stone);
          const bottom=y-(step ? .14 : .42);
          detail.quad(a,d,[d[0],bottom,d[2]],[a[0],bottom,a[2]],C.stoneDark);
        }
      }
      boxFront(detail,front,ms-1.09/front.len,ms+1.09/front.len,base-.2,base+.28,.9,C.stone,C.stoneDark);
      return;
    }
    const c=at(front,ms,g+.05,.9);
    for(let k=0;k<8;k++){
      const a0=Math.PI*k/8,a1=Math.PI*(k+1)/8;
      const q=a=>[c[0]+front.n[0]*Math.sin(a)*rad+(front.b[0]-front.a[0])/front.len*Math.cos(a)*rad,g+.05,
        c[2]+front.n[1]*Math.sin(a)*rad+(front.b[1]-front.a[1])/front.len*Math.cos(a)*rad];
      detail.tri(c,q(a0),q(a1),C.stone);
    }
  }else if(s.style==='modernStone'){
    for(const e of edges){
      if(e.len<1.5||e!==front)continue;
      // Deep horizontal slabs at every floor.
      for(let f=1;f<=levels;f++){
        const y=floor+f*storey;
        boxFront(detail,e,0,1,y-.34,y,.85,C.slab,0x8b8d89);
      }
      // Vertical slat screens over two bays.
      for(const [l0,l1] of [[.08,.34],[.62,.9]]){
        const k=Math.max(3,Math.round((l1-l0)*e.len/.36));
        for(let i=0;i<=k;i++){
          const t=l0+(l1-l0)*i/k,w=.07/e.len;
          rect(detail,e,t,t+w,floor+storey*1.05,top-.4,.62,C.slat);
        }
      }
      // Garage roller door at street level.
      const l=.38,r=.38+Math.min(.34,4.2/e.len),g=gy(e,.5);
      rect(detail,e,l-.02,r+.02,g,g+2.75,.08,0x55585a);
      rect(detail,e,l,r,g,g+2.65,.1,C.roller);
      for(let k=1;k<9;k++)rect(detail,e,l,r,g+k*.29,g+k*.29+.035,.11,0x4b4e4d);
      // Low stone balustrade wall with bottle balusters.
      const bw=.8,n=Math.max(6,Math.round(e.len/.8));
      rect(detail,e,0,1,g,g+.28,.95,C.stone);
      rect(detail,e,0,1,g+.28+bw,g+.28+bw+.1,.95,C.stone);
      for(let i=0;i<n;i++){
        const t=(i+.5)/n,w1=.11/e.len,w2=.045/e.len;
        rect(detail,e,t-w1,t+w1,g+.28,g+.28+bw*.35,.95,0xd8d2c4);
        rect(detail,e,t-w2,t+w2,g+.28+bw*.35,g+.28+bw,.95,0xd8d2c4);
      }
    }
  }else{
    // Villa: red tile hip roof, arched green glass windows, white bottle balconies, stone gate posts.
    const c=b.p.reduce(([a,z],[u,v])=>[a+u/b.p.length,z+v/b.p.length],[0,0]),ridge=top+Math.max(2.4,storey*1.1);
    const inner=insetPolygon(b.p,Math.min(2.4,Math.sqrt(Math.abs(b.p.reduce((q,a,i)=>{const d=b.p[(i+1)%b.p.length];return q+a[0]*d[1]-d[0]*a[1];},0))/2)*.45));
    const n=b.p.length;
    for(let i=0;i<n;i++){
      const a=b.p[i],d=b.p[(i+1)%n],ia=inner[i],id=inner[(i+1)%n];
      detail.quad([a[0],top,a[1]],[d[0],top,d[1]],[id[0],ridge,id[1]],[ia[0],ridge,ia[1]],C.tileRoof);
    }
    const contour=inner.map(([x,z])=>new T.Vector2(x,z));
    for(const [i,j,k] of T.ShapeUtils.triangulateShape(contour,[]))
      detail.tri([inner[i][0],ridge,inner[i][1]],[inner[j][0],ridge,inner[j][1]],[inner[k][0],ridge,inner[k][1]],0x8d3b27);
    for(const e of edges){
      if(e.len<3)continue;
      const bays=Math.max(1,Math.round(e.len/3.2));
      for(let i=0;i<bays;i++){
        const l=(i+.32)/bays,r=(i+.68)/bays;
        for(let f=1;f<levels;f++){
          const y=floor+f*storey+.35,Y=y+storey*.4;
          rect(detail,e,l,r,y,Y,.07,C.villaGlass);
          archHead(detail,e,l,r,Y,.07,C.villaGlass,5);
          rect(detail,e,l,l+.06/e.len,y,Y,.075,C.balust);rect(detail,e,r-.06/e.len,r,y,Y,.075,C.balust);
          if(e===front&&f>=2&&(i+f)%2===0){
            boxFront(detail,e,l-.04,r+.04,y-.35,y-.2,.75,C.balust,0xcfc9ba);
            const k=Math.max(4,Math.round((r-l)*e.len/.32));
            for(let q=0;q<=k;q++){
              const t=l-.04+(r-l+.08)*q/k,w=.045/e.len;
              rect(detail,e,t-w,t+w,y-.2,y+.45,.75,C.balust);
            }
            rect(detail,e,l-.04,r+.04,y+.45,y+.53,.75,C.balust);
          }
        }
      }
    }
    if(front){
      const g=gy(front,.5);
      for(const t of [.02,.98-.5/front.len])boxFront(detail,front,t,t+.5/front.len,g,g+1.9,.75,C.stone,C.stoneDark);
      const k=Math.max(6,Math.round(front.len*.8));
      for(let q=0;q<=k;q++){
        const t=.06+.88*q/k;rect(detail,front,t,t+.025/front.len,g,g+1.2,.75,C.ironDark);
      }
      rect(detail,front,.06,.94,g+1.2,g+1.26,.75,C.ironDark);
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

// Eye-level opposite frontages. OSM outlines, estimated finishes and spacing.
// Keep all returns, glazing and pavement in the existing detail buffer.
function oppositeFace(batch,e,kind,floor,dy,levels,ground){
  const stone=kind==='stone',gate=kind==='gate',garage=kind==='garage';
  const n=Math.max(2,Math.round(e.len/(garage?4.5:3.65)));
  const face=(...args)=>rect(batch,e,...args);
  const grade=(t,d)=>{
    const [x,,z]=at(e,t,0,d);
    return ground?.(x,z)??floor;
  };
  function reveal(a,b,y,Y,d,c,side=0x555455){
    face(a,b,y,Y,d,c);
    for(const t of [a,b])batch.quad(at(e,t,y,0),at(e,t,Y,0),at(e,t,Y,d),at(e,t,y,d),side);
    for(const h of [y,Y])batch.quad(at(e,a,h,0),at(e,b,h,0),at(e,b,h,d),at(e,a,h,d),side);
  }
  const dark=0x34363a,trim=garage?0xe3dfd4:0xaba7a1;
  const depth=stone?1.05:gate?1.18:garage?1.35:2.25;
  const apron=stone?1.95:gate?3.36:garage?1.52:3.5;
  // The generic sill cages and AC housings project up to 48 cm.
  const glass=.52;
  const roof=Math.min(floor+dy-.21,grade(.5,1)+3.44);
  for(let i=0;i<n;i++){
    const a=i/n,b=(i+1)/n,m=(a+b)/2,lo=Math.min(grade(a,0),grade(b,0))-.18;
    const left=a+.12/e.len,right=b-.12/e.len;
    const entrance=garage&&i===Math.floor(n/2);
    // A jointed, terrain-following apron, clipped to the property side of the kerb.
    for(let k=0;k<4;k++){
      const l=a+k/(4*n),r=l+1/(4*n);
      const pt=(t,d)=>at(e,t,grade(t,d)+.137,d);
      for(let j=0;j<3;j++){
        const d=apron*j/3,D=apron*(j+1)/3;
        batch.quad(pt(l,d),pt(r,d),pt(r,D),pt(l,D),(k+j)%2?0xaaa59b:0xb5b0a7);
      }
    }
    reveal(a,b,lo,roof,glass,entrance?0x222429:i%2?0x425459:0x58696c);
    const up=floor+dy;
    if(up>roof){
      reveal(a,b,roof,up,.59,stone?0x989591:trim);
      for(let y=roof+.44;y<up-.05;y+=.48)face(a,b,y,y+.027,.61,0x716c66);
      if(up-roof>1.2){
        face(left,right,roof+.32,up-.29,.62,0x414951);
        for(let k=1;k<6;k++){
          const t=left+(right-left)*k/6;
          face(t,t+.06/e.len,roof+.32,up-.29,.645,0x969596);
        }
      }
    }
    const pier=garage ? .39 : stone ? .55 : .24;
    reveal(a,a+pier/e.len,lo,roof,depth,trim);
    face(a,a+pier/e.len,lo,lo+.64,depth+.012,0x64605c);
    if(entrance){
      for(let j=0;j<29;j++){
        const t=left+(right-left)*j/29;
        face(t,t+.062/e.len,lo,roof-.2,glass+.04,j%2?0x48494c:dark);
      }
      face(left,right,roof-.27,roof-.1,glass+.06,0x767878);
    }else if(kind!=='arcade'&&!stone){
      for(const t of [m,(left+m)/2,(right+m)/2])
        face(t,t+.056/e.len,lo,roof,glass+.025,0x22272b);
      face(left,right,roof-1.05,roof-.985,glass+.035,0x888680);
      face(left,right,lo,lo+.58,glass+.04,dark);
    }
    reveal(a,b,roof-.19,roof,depth+.06,garage?trim:dark);
    if(stone||gate){
      for(let j=0;j<4;j++)face(a,a+pier/e.len,lo+.85+j*.56,lo+.876+j*.56,depth+.01,0x6f6c68);
      if(i%2===0)reveal(left,right,roof-.67,roof-.62,.79,0x83827d);
    }
    if(kind==='arcade'||stone){
      // Shallow display interior. Negative keys share the night clock with
      // the fascias. Keep the entrance clear and model reflections as strips.
      const w=1/e.len,pane=stone ? .94 : 1.38,base=lo+.33;
      const L=a+(pier+.03)*w,R=b-.04*w;
      const top=roof-.28,front=pane-.13;
      const deck=(l,r,h,d,D,c,k)=>batch.quad(at(e,l,h,d),at(e,r,h,d),at(e,r,h,D),at(e,l,h,D),c,k);
      face(L,R,base,top,.54,i%2?0x927a64:0x918d7d,-.51);
      // Rear door and pendant, set behind the street-facing metal frame.
      const end=R-.12*w;
      face(end-.7*w,end,base,base+1.93,.58,0x584d43,-.13);
      face(end-.63*w,end-.07*w,base+.83,base+1.79,.61,0x708388,-.24);
      face(end-.48*w,end-.46*w,top-.4,top,.82,0x433934);
      face(end-.67*w,end-.27*w,top-.46,top-.37,.84,0xffdfa1,-1.45);
      deck(L,R,base,.53,pane,0xb9afa0,-.18);
      deck(L,R,top,.53,pane,0xe6d9ba,-.44);
      const shelf=L+(R-L)*.53;
      for(let j=0;j<3;j++){
        const h=base+.83+j*.43;
        face(L,shelf,h,h+.07,.72,0x554137);
        deck(L,shelf,h+.07,.55,.72,0x9f7957,-.19);
        for(let k=0;k<5;k++){
          const x=L+(shelf-L)*(k+.06)/5;
          face(x,x+(shelf-L)*.16,h+.07,h+.24+(k+j)%3*.05,.68,
            [0xb85643,0x66817c,0xf0d299,0xb58149][(i+j+k)%4],-.31);
        }
      }
      face(L,shelf,base,base+.79,front,0x94674b,-.24);
      face(L,shelf,base+.79,base+.86,front+.03,0xe2c393,-.45);
      deck(L,shelf,base+.86,.55,front+.03,0xd5c4af,-.3);
      face(L+.11*w,shelf-.14*w,top-.34,top-.25,.77,0xffedbb,-1.25);
      for(const t of [L,shelf,R-.05*w]){
        batch.quad(at(e,t,base,.54),at(e,t,base,pane),at(e,t,top,pane),at(e,t,top,.54),0x5d5750);
        face(t,t+.05*w,base,top,pane,0x363e40);
      }
      face(L,R,base,base+.12,pane,0x44484a);
      face(L,R,top-.44,top-.38,pane,0x545c5b);
      face(shelf+.08*w,shelf+.115*w,base+.84,base+1.22,pane+.02,0xc3bdae);
      bar(batch,e,R-.45*w,base+1.4,R-.17*w,base+1.73,pane,.032,0xb5c7cb);
      face(L,R,top-.43,top-.395,pane+.015,0xb2bcb7);
      if(kind==='arcade'){
        // Retain unconfirmed panels. Use contrasting bands on retail bays.
        const color=[0x396069,0xdfd7c6,0x935541,0x4d6169][i%4];
        reveal(left,right,roof-.7,roof-.21,depth+.11,color);
        face(left,right,roof-.7,roof-.21,depth+.125,color,-.44);
        face(left,right,roof-.7,roof-.65,depth+.14,0xcdc5b9,-.45);
        if(i%4===0){
          face(left,m,roof-.65,roof-.55,depth+.14,0xe58c42,-.55);
          face(m,right,roof-.65,roof-.55,depth+.14,0x77ac98,-.55);
        }
      }
    }
    for(let f=1;f<(stone||gate?levels-2:Math.min(levels,5));f++){
      const y=floor+f*dy;
      if(stone||gate){
        const d=stone ? .61 : .56;
        reveal(a,b,y,y+.31,d,0x797877);
        reveal(a,a+.29/e.len,y+.31,y+dy,d+.06,dark);
        face(left,right,y+.41,y+dy-.17,.50,0x414b50);
        for(let k=1;k<4;k++){
          const t=left+(right-left)*k/4;
          face(t,t+.055/e.len,y+.4,y+dy-.17,.53,0xb4b5b1);
        }
        reveal(left+.055,right,y+.31,y+(stone?1.08:.87),d,stone?0xa6a19d:0x918982);
        if(stone){
          // Full-height stone returns alternate with recessed balcony openings.
          reveal(a,a+.17/e.len,y,y+dy,.91,0x565659);
          reveal(a+.17/e.len,a+.42/e.len,y,y+dy,.83,0xbbb7b4);
          if(i%2===0){
            reveal(left+.055,right,y+dy-.47,y+dy,d,0x918f8e);
            reveal(m,right,y+.36,y+dy-.31,d+.1,0xaaa4a1);
            for(let j=1;j<=3;j++)face(m,right,y+.36+.61*j,y+.38+.61*j,d+.116,0x88837e);
          }
        }
      }else{
        const d=garage ? .88 : .59;
        reveal(left,right,y+.04,y+.2,d,trim);
        for(let j=0;j<=10;j++){
          const t=left+(right-left)*j/10;
          bar(batch,e,t,y+.2,t,y+1.1,d,.036,garage?dark:0x6d6a66);
        }
        for(const h of [.27,1.06])face(left,right,y+h,y+h+.057,d+.01,garage?dark:trim);
      }
      if(!garage&&!stone&&(f+i)%3===0){
        const end=right-.04,start=end-.76/e.len,d=.91;
        reveal(start,end,y+1.11,y+1.69,d,0xdbd7cc);
        for(let j=0;j<5;j++)face(start+.03/e.len,end-.03/e.len,y+1.18+j*.09,y+1.22+j*.09,d+.015,0x757a79);
      }
    }
  }
}
