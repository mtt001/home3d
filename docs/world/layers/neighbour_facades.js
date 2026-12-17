// Facades of the neighbours seen from the 4F living-room window (owner photos, 2026-12-17).
// World metres, X east, Z south. Footprints stay OSM; only the skin, height and roof follow the
// photos (推估: heights and bay sizes are read off the photos, not surveyed). Never any text or
// building names. Every style draws into the shared vertex-coloured batches of buildings_detail.js,
// so a styled building costs no extra draw call or material.

// Style table: OSM id -> facade style and its colours. `h` overrides the mapped height (OSM gives 9 m).
export const FACADE_STYLES=Object.freeze({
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
  // North-east, across the cross street: tall red-brick tower with cream bands and white diamond lattice.
  Object.freeze({id:'infill:ne-brick-tower',anchor:'970983779',style:'brickBands',
    p:Object.freeze([[26,-46],[37,-46],[37,-33.5],[26,-33.5]]),h:30,b:20.4,
    tint:0xa4503a,trim:0xe8dec8,lattice:true,levels:10,grille:0x4a4f4c,grilleShare:.2,acShare:.25}),
  // North-west, across the cross street: red-brick block with recessed balconies and cream floor bands.
  Object.freeze({id:'infill:nw-brick-block',anchor:'970983779',style:'brickBands',
    p:Object.freeze([[-15,-45],[-1.5,-45],[-1.5,-31.5],[-15,-31.5]]),h:21,b:20.2,
    tint:0x9e4b36,trim:0xd9cdb6,levels:7,grille:0x4a4f4c,grilleShare:.25,acShare:.3})
]);

export const STYLE_PALETTE=Object.freeze({
  panelShade:0xc69ba3,panelLip:0xf0dadc,glassBlock:0xdfe6e4,glassBlockJoint:0xa9b4b3,awning:0x2f6b55,
  slate:0x474c4e,slateRidge:0x2f3334,dormer:0xd8cfc6,
  fin:0x5f5a55,frame:0xdedfdb,balconyGlass:0x48585e,
  latticeBack:0x5a4c47,lattice:0xf2efe6,tileRoof:0xa4482f
});

export function facadeStyle(b){
  const id=String(b?.osm_id??'')||String(b?.id??'').replace(/^building:/,'');
  return FACADE_STYLES[id]??(b?.style?b:null);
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
export function drawStyle(T,base,detail,b,edges,s,{floor,top,storey,levels,seed,toward}){
  const C=STYLE_PALETTE;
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
        // Green canvas awnings over some lower windows.
        for(let f=0;f<Math.min(levels-1,4);f++)if(hashOf(seed,ei+7,i,f)<.3){
          const m=(l+r)/2,w=.85/e.len,y=floor+f*storey+storey*.84;
          detail.quad(at(e,m-w,y,.05),at(e,m+w,y,.05),at(e,m+w,y-.32,.62),at(e,m-w,y-.32,.62),C.awning);
        }
      }
    }
  }else if(s.style==='brickBands'){
    const longest=edges.reduce((m,e)=>e.len>m.len?e:m,edges[0]);
    for(const e of edges){
      if(e.len<1.5)continue;
      for(let f=1;f<levels;f++){const y=floor+f*storey;rect(detail,e,0,1,y-.2,y+.2,.09,s.trim);}
      const w=Math.min(.3,.55/e.len);
      rect(detail,e,0,w,floor,top,.07,s.trim);rect(detail,e,1-w,1,floor,top,.07,s.trim);
      // Red tile eave around the roof edge.
      detail.quad(at(e,0,top+.05,.55),at(e,1,top+.05,.55),at(e,1,top+.95,-.7),at(e,0,top+.95,-.7),C.tileRoof);
      if(s.lattice&&e===longest){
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
