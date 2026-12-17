// Finish layer for the 2F-4F lift lobby (梯廳), lift front and stairwell of the building core, modelled on the
// owner's reference photos of the 4F public space (2026-12-16). Plan centimetres, X east, Z south, Y up.
// Geometry still comes from building_core*.js; this file only adds materials and small fittings on top of it.
// Everything is drawn into the merged meshes of buildCoreDetail (a handful of extra draw calls for 3 floors).
// PRIVACY: no street or door number is ever painted or modelled. The only digits are the floor numeral (1-4).
// All textures are procedural canvases (no photo textures). Fittings the drawings do not show are estimates (推估).
export const FINISH=Object.freeze({
  colors:Object.freeze({
    wall:0xeee4e2,dark:0x3a2d26,crown:0x15171a,ceiling:0xf4f3ef,floorTile:0xe4eaee,
    door:0x5b1f22,pinstripe:0xc9a24a,handle:0xcfd2d3,closer:0x3b3d40,plate:0x2f8f4e,couplet:0xc5271f,
    switchPlate:0xe3d8b4,speaker:0xe8dcab,hydrant:0xb3231c,hydrantLed:0xff3b2e,
    charcoal:0x2f3236,gridBack:0x1f2529,champagne:0xf0dbd0,panelSteel:0xb9bdbf,led:0xff2a1f,
    numeral:0x1f4fb0,stairTile:0xf2efe9,stairGrout:0x8d8a86,stairBand:0x7b5a4b,floorGrey:0xcdccc6,
    mahogany:0x5a2417,mahoganyDark:0x4a1f14,extinguisher:0xc2231c,aluminium:0xc3c8ca,
    domeLamp:0xf8f6f0,panelBox:0x8e9396,downlight:0xfff1d6,detector:0xf6f6f2
  }),
  // Plan geometry the lobby cladding follows (inner faces of the walls built from CORE / the nav plan).
  lobby:Object.freeze({westX:960,eastX:1324,northZ:217,southZ:724,liftX:1157,eastZ0:435,
    shaft:Object.freeze({z0:257,z1:427}),ceil:286,ceilTop:300,
    gap4C:Object.freeze([547.6,656]),           // 4C entrance (model.json entry4C 562.6..641) plus a 15 cm surround
    doors:Object.freeze([[275,365],[405,495]]), // two neighbouring unit doors on the west wall (leaf z0,z1)
    surround:15,numeralZ:580}),
  trim:Object.freeze({dadoY:[98,108],dadoThick:1.2,base:10,baseThick:1.5,crown:8,crownThick:2.5}),
  panel:Object.freeze([60,90]),tileDiag:60,ceilingPanel:Object.freeze([60,120]),
  reveal:Object.freeze({depth:15,jamb:7,head:12,z0:290,z1:394}),
  hydrant:Object.freeze({z0:452,z1:522,y0:30,y1:150,depth:12,x:1157}),
  // Wing wall on the lift wall plane (x 1157) south of the shaft: carries the hydrant to the right of the lift (photo 03).
  wing:Object.freeze({x0:1157,x1:1169,z0:427,z1:535}),
  downlights:Object.freeze([[1000,260],[1100,260],[1000,340],[1100,340],[1000,420],[1100,420],[1000,500],[1100,500],
    [1000,580],[1100,580],[1000,660],[1100,660],[1240,500],[1240,600],[1240,680]]),
  // One-place palettes for the common-area layers (1F lobby, courtyard, gate): edit colours here after a photo update.
  palette:Object.freeze({
    lobby:Object.freeze({grout:0x897c6d,tile:0xc5b49b,tileLight:0xd2c2aa,wood:0x94643e,slat:0xbf8e5c,stone:0xe0cba7,
      metal:0x60574b,fabric:0x668379,seam:0x455e57,mail:0xb9a589,screen:0x344b4b,wall:0xcdbb9d,glass:0x9ab5b0,lamp:0xffd39a,
      border:0x7e6c57,mail2:0xa38f74,cork:0xb98d5b,paper:0xf0ead8}),
    courtyard:Object.freeze({paverA:0xc9bca6,paverB:0xb4a58d,paverC:0xa59886,paverEdge:0x8a7f6c,shrubTall:0x35623a,shrubFlower:0xc96f8a,shrubLow:0x2f5a3a,shrubLight:0x7aa35a,stone:0xcdbfa4,soil:0x4f3d2c,leaf:0x4d7a45,
      wood:0x8c6038,metal:0x4f565a,lamp:0xfff0c8,lampEmissive:0xffc070,roof:0xd6ece6,
      // 4F window photos (2026-12-17): cream mosaic plaza, grey/pink diamond panels, dark pebble edging, black rocks, red cordyline.
      mosaic:0xece3cf,check:0xc4b8b6,panelEdge:0x8b8a90,edging:0x3e3f3d,groundcover:0x4b6f37,stepStone:0xb9b3a6,
      rock:0x333335,wallStone:0x9f998f,wallCap:0xc4beb2,cordyline:0x9b2947}),
    gate:Object.freeze({metal:0x3f464a,post:0x575f62,stone:0xcfc2a8,wall:0xd8cdb4,glass:0x9ab5b0,roof:0x5d6a62,lamp:0xfff0c8,
      lampEmissive:0xffc070,screen:0x1f3b3c,screenEmissive:0x2f6f6f,paint:0xe0b52a})
  }),
  lobby1F:Object.freeze({ceil:406,x0:945,x1:1157,zN:-340,zS:500,window:Object.freeze([150,330]),sill:100,head:220,
    pantryDoor:Object.freeze([975,1055]),lintel:210,numeralZ:-120,downlights:Object.freeze([[1000,-260],[1100,-260],[1000,-120],[1100,-120],[1000,20],[1100,20],[1000,150],[1100,150]])}),
  car:Object.freeze({wall:0xd9c4b2,wainscot:0xc9cfd1}),
  // Every string painted into a finish canvas. Tests assert there is no street or door number in here.
  texts:Object.freeze({numerals:Object.freeze(['1','2','3','4']),hydrant:Object.freeze(['消防栓','HYDRANT','出水口'])}),
  decal:Object.freeze({size:1024,cell:256,hydrant:Object.freeze({x:0,y:330,w:400,h:686}),button:Object.freeze({x:448,y:340,cell:128})})
});

// ---------------------------------------------------------------- textures
function lcg(seed){let s=seed>>>0;return()=>((s=(s*1664525+1013904223)>>>0)/4294967296);}
function paint(T,w,h,fn,repeat=true){
  if(typeof document==='undefined')return null;
  const el=document.createElement('canvas');el.width=w;el.height=h;
  const ctx=el.getContext('2d');if(!ctx)return null;
  fn(ctx,w,h);
  const tex=new T.CanvasTexture(el);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
  if(repeat){tex.wrapS=tex.wrapT=T.RepeatWrapping;}
  return tex;
}
function chips(ctx,w,h,rnd,n,palette,size,alpha){
  for(let i=0;i<n;i++){
    const x=rnd()*w,y=rnd()*h,r=size*(.25+rnd()*.9);
    ctx.fillStyle=palette[Math.floor(rnd()*palette.length)];ctx.globalAlpha=alpha*(.5+rnd()*.5);
    ctx.beginPath();
    const k=5+Math.floor(rnd()*3),a0=rnd()*6.28;
    for(let j=0;j<k;j++){const a=a0+j*6.2832/k,rr=r*(.6+rnd()*.6);ctx.lineTo(x+Math.cos(a)*rr,y+Math.sin(a)*rr*.8);}
    ctx.closePath();ctx.fill();
  }
  ctx.globalAlpha=1;
}
// Light pink-beige terrazzo: neutral near-white base (the material colour carries the tint), pink/grey chips,
// faint joint lines at the panel edge (one canvas = one 60 x 90 cm panel).
export function terrazzoWallTexture(T){
  return paint(T,256,384,(ctx,w,h)=>{
    ctx.fillStyle='#ffffff';ctx.fillRect(0,0,w,h);const r=lcg(11);
    chips(ctx,w,h,r,420,['#d9b9b0','#c4bdb6','#e9d2c0','#b7aaa2'],4.5,.5);
    chips(ctx,w,h,r,12,['#9b8a80','#8d7f78'],7,.5);
    ctx.strokeStyle='rgba(110,92,84,.28)';ctx.lineWidth=2;ctx.strokeRect(1,1,w-2,h-2);
  });
}
export function terrazzoDarkTexture(T){
  return paint(T,256,256,(ctx,w,h)=>{
    ctx.fillStyle='#ffffff';ctx.fillRect(0,0,w,h);const r=lcg(23);
    chips(ctx,w,h,r,420,['#4a3a30','#2a201a','#7d6a5a','#9c8878'],4.5,.75);
  });
}
// Mineral-fibre board: one canvas = one 60 x 120 cm panel with thin joints.
export function ceilingPanelTexture(T){
  return paint(T,128,256,(ctx,w,h)=>{
    ctx.fillStyle='#ffffff';ctx.fillRect(0,0,w,h);const r=lcg(5);
    for(let i=0;i<500;i++){ctx.fillStyle=`rgba(120,115,105,${.04+r()*.07})`;ctx.fillRect(r()*w,r()*h,1+r()*2,1);}
    ctx.strokeStyle='rgba(90,85,78,.38)';ctx.lineWidth=2;ctx.strokeRect(1,1,w-2,h-2);
  });
}
// Light terrazzo tiles laid on the diagonal. One canvas = one 60*sqrt2 cm square holding two diamond tiles;
// small dark square inserts sit on the tile corners (photo 01).
export function floorDiagonalTexture(T){
  return paint(T,512,512,(ctx,w,h)=>{
    ctx.fillStyle='#ffffff';ctx.fillRect(0,0,w,h);const r=lcg(37);
    chips(ctx,w,h,r,420,['#d6bdb4','#c2bcb6','#e7d3c2','#a79e98'],8,.5);
    ctx.strokeStyle='rgba(95,80,72,.55)';ctx.lineWidth=3;ctx.beginPath();
    const P=w;
    for(const k of [-1,0,1,2]){
      ctx.moveTo(0,P/2+k*P);ctx.lineTo(P,P/2+k*P-P); // x+y = P/2 + kP
      ctx.moveTo(0,-P/2+k*P);ctx.lineTo(P,P/2+k*P);   // x-y style diagonal
    }
    ctx.stroke();
    ctx.fillStyle='#3a2c24';
    for(const [x,y] of [[P/2,0],[0,P/2],[P/2,P],[P,P/2]]){
      ctx.save();ctx.translate(x,y);ctx.rotate(Math.PI/4);ctx.fillRect(-7,-7,14,14);ctx.restore();
    }
  });
}
// Decal atlas (transparent): row 0 = blue floor numerals (4 cells), below it the hydrant cabinet face.
export function decalAtlasTexture(T){
  const D=FINISH.decal,C=FINISH.colors,hex=v=>'#'+v.toString(16).padStart(6,'0');
  return paint(T,D.size,D.size,(ctx)=>{
    ctx.clearRect(0,0,D.size,D.size);
    ctx.fillStyle=hex(C.numeral);ctx.font='bold 210px "Helvetica Neue",Arial,sans-serif';
    ctx.textAlign='center';ctx.textBaseline='middle';
    FINISH.texts.numerals.forEach((n,i)=>ctx.fillText(n,i*D.cell+D.cell/2,D.cell/2+8));
    const B=D.button;ctx.fillStyle='#2a1a00';ctx.font='bold 92px "Helvetica Neue",Arial,sans-serif';
    FINISH.texts.numerals.forEach((n,i)=>ctx.fillText(n,B.x+i*B.cell+B.cell/2,B.y+B.cell/2+6)); // lift car button numerals
    const H=D.hydrant;ctx.save();ctx.translate(H.x,H.y);
    ctx.fillStyle=hex(C.hydrant);ctx.fillRect(0,0,H.w,H.h);
    ctx.fillStyle='rgba(0,0,0,.28)';ctx.fillRect(0,H.h*.26,H.w,4);       // top compartment line
    ctx.fillStyle='#d9d9d6';ctx.fillRect(12,18,8,50);ctx.fillRect(12,H.h-120,8,44); // handles
    ctx.fillStyle=hex(C.hydrantLed);ctx.beginPath();ctx.arc(H.w*.34,H.h*.1,24,0,6.2832);ctx.fill();
    ctx.strokeStyle='rgba(0,0,0,.25)';ctx.lineWidth=3;ctx.strokeRect(10,H.h*.26+10,H.w-20,H.h*.74-20);
    ctx.fillStyle='#f1e0c4';ctx.textAlign='center';ctx.textBaseline='middle';
    const [zh,en,out]=FINISH.texts.hydrant;
    ctx.font='bold 62px "PingFang TC","Heiti TC",sans-serif';ctx.fillText(zh,H.w/2,H.h*.50);
    ctx.font='bold 46px "Helvetica Neue",Arial,sans-serif';ctx.fillText(en,H.w/2,H.h*.62);
    ctx.fillRect(H.w*.12,H.h*.665,H.w*.76,3);
    ctx.font='bold 62px "PingFang TC","Heiti TC",sans-serif';ctx.fillText(out,H.w/2,H.h*.74);
    ctx.restore();
  },false);
}
export const decalRect=(kind,floor=0)=>{
  const D=FINISH.decal,n=D.size;
  if(kind==='numeral')return [floor*D.cell/n,1-D.cell/n,(floor+1)*D.cell/n,1];
  if(kind==='button'){const B=D.button;return [(B.x+floor*B.cell)/n,1-(B.y+B.cell)/n,(B.x+(floor+1)*B.cell)/n,1-B.y/n];}
  const H=D.hydrant;return [H.x/n,1-(H.y+H.h)/n,(H.x+H.w)/n,1-H.y/n];
};

export function createFinishMaterials(T,brushed=null){
  const C=FINISH.colors;
  const lam=(color,tex,extra={})=>{const m=new T.MeshLambertMaterial({color,emissive:0x2a2622,...extra});if(tex)m.map=tex;return m;};
  const panelSteel=new T.MeshPhongMaterial({color:C.panelSteel,specular:0x9aa3a6,shininess:70});
  if(brushed)panelSteel.map=brushed;
  const decalMap=decalAtlasTexture(T);
  return {
    wallTerrazzo:lam(C.wall,terrazzoWallTexture(T)),
    darkTerrazzo:lam(C.dark,terrazzoDarkTexture(T),{emissive:0x14100d}),
    ceilingTile:(()=>{const m=new T.MeshBasicMaterial({color:C.ceiling}),t=ceilingPanelTexture(T);if(t)m.map=t;return m;})(), // unlit: neutral white under any scene light (a lit ceiling picks up the cyan ground colour)
    floorTile:lam(C.floorTile,floorDiagonalTexture(T),{emissive:0x1f1f1f}),
    decals:new T.MeshLambertMaterial({color:0xffffff,emissive:0x302c28,transparent:true,alphaTest:.4,...(decalMap?{map:decalMap}:{})}),
    panelSteel
  };
}

// ------------------------------------------------------------- generators
const C=FINISH.colors,L=FINISH.lobby,TR=FINISH.trim;
const spans=(a,b,holes)=>{
  let out=[[a,b]];
  for(const [h0,h1] of holes)out=out.flatMap(([s,e])=>{
    if(h1<=s||h0>=e)return [[s,e]];
    const r=[];if(h0>s)r.push([s,h0]);if(h1<e)r.push([h1,e]);return r;
  });
  return out;
};
// A box hugging a wall: plane 'x' = wall at x=at spanning z a..b, 'z' = wall at z=at spanning x a..b; face = +1/-1 side.
const hug=(m,plane,at,face,a,b,y0,y1,thick,color)=>{
  const lo=Math.min(at,at+face*thick),hi=Math.max(at,at+face*thick);
  if(plane==='x')m.boxAt(lo,hi,y0,y1,a,b,color);else m.boxAt(a,b,y0,y1,lo,hi,color);
};
const quadOn=(m,rect,plane,at,face,a,b,y0,y1)=>{
  const w=b-a,h=y1-y0,yc=(y0+y1)/2,c=(a+b)/2;
  if(plane==='x')m.quad(rect,at,yc,c,w,h,face>0?'+x':'-x');else m.quad(rect,c,yc,at,w,h,face>0?'+z':'-z');
};
function panels(ctx,plane,at,face,a,b,y0,y1){
  if(b<=a||y1<=y0)return;
  const [pw,ph]=FINISH.panel;
  quadOn(ctx.wall,[0,0,(b-a)/pw,(y1-y0)/ph],plane,at+face*.2,face,a,b,y0,y1);
}
// Dado band, baseboard and crown moulding along one wall run.
function trims(ctx,plane,at,face,a,b,y,ceil,holes=[]){
  const T=TR;
  for(const [s,e] of spans(a,b,holes)){
    const dark=(y0,y1,th)=>{
      hug(ctx.solid,plane,at,face,s,e,y+y0,y+y1,th,C.dark);
      quadOn(ctx.dark,[0,0,(e-s)/60,(y1-y0)/60],plane,at+face*(th+.05),face,s,e,y+y0,y+y1);
    };
    dark(T.dadoY[0],T.dadoY[1],T.dadoThick);dark(0,T.base,T.baseThick);
  }
  hug(ctx.solid,plane,at,face,a,b,y+ceil-TR.crown,y+ceil,TR.crownThick,C.crown);
}
export const FINISH_GENERATORS=Object.freeze({
  // Lift front (x=1157): the surround covers z 290..394 up to the lintel. Shared by 1F and 2F-4F.
  liftWall(ctx,y,ceil){
    const r=FINISH.reveal,sh=L.shaft;
    panels(ctx,'x',L.liftX,-1,sh.z0,r.z0,y,y+ceil);panels(ctx,'x',L.liftX,-1,r.z1,sh.z1,y,y+ceil);
    panels(ctx,'x',L.liftX,-1,r.z0,r.z1,y+r.head+216,y+ceil);
    trims(ctx,'x',L.liftX,-1,sh.z0,sh.z1,y,ceil,[[r.z0,r.z1]]);
  },
  // 1F 門廳/梯廳 in the same building standard: terrazzo walls, dark band, crown, diagonal floor, ceiling, downlights, numeral.
  lobbyShell1F(ctx,y){
    const o=FINISH.lobby1F,ceil=o.ceil,[w0,w1]=o.window;
    for(const [a,b,y0,y1] of [[o.zN,w0,0,ceil],[w1,o.zS,0,ceil],[w0,w1,0,o.sill],[w0,w1,o.head,ceil]])panels(ctx,'x',o.x0,1,a,b,y+y0,y+y1);
    trims(ctx,'x',o.x0,1,o.zN,o.zS,y,ceil,[[w0,w1]]);
    const [d0,d1]=o.pantryDoor;
    panels(ctx,'z',o.zS,-1,o.x0,d0,y,y+ceil);panels(ctx,'z',o.zS,-1,d1,o.x1,y,y+ceil);panels(ctx,'z',o.zS,-1,d0,d1,y+o.lintel,y+ceil);
    trims(ctx,'z',o.zS,-1,o.x0,o.x1,y,ceil,[[d0,d1]]);
    FINISH_GENERATORS.liftWall(ctx,y,ceil);
    const rep=FINISH.tileDiag*Math.SQRT2,yy=y+.3;
    ctx.floor.flat([0,0,(o.x1-o.x0)/rep,(o.zS-o.zN)/rep],o.x0,o.x1,o.zN,o.zS,yy,true);
    ctx.solid.boxAt(o.x0,o.x0+12,yy+.05,yy+.5,o.zN,o.zS,C.dark);
    const [pw,pd]=FINISH.ceilingPanel;
    ctx.ceil.flat([0,0,(o.x1-o.x0)/pw,(o.zS-o.zN)/pd],o.x0,o.x1,o.zN,o.zS,y+ceil-.05,false);
    for(const [x,z] of o.downlights){ctx.solid.disc(x,y+ceil-.25,z,9,false,0xd8d6d0);ctx.glow.disc(x,y+ceil-.4,z,6.5,false,C.downlight);}
    ctx.decal.quad(decalRect('numeral',0),o.x0+.6,y+190,o.numeralZ,52,52,'+x'); // 1F floor numeral
  },
  // Terrazzo cladding, dado, baseboard and crown on every lobby wall, wrapping the lift reveal and unit doors.
  corridorWalls(ctx,f,y,ceil,west=ctx){
    const x=L.westX;
    const doors=f===3?[]:L.doors.map(([a,b])=>[a-L.surround,b+L.surround]);
    const holes=[...doors,...(f===3?[L.gap4C]:[])];
    for(const [s,e] of spans(L.northZ,L.southZ,f===3?[[L.gap4C[0]+L.surround,L.gap4C[1]-L.surround]]:[]))panels(west,'x',x,1,s,e,y,y+ceil);
    trims(west,'x',x,1,L.northZ,L.southZ,y,ceil,holes);
    panels(ctx,'z',L.northZ,1,1100,L.liftX,y,y+25);panels(ctx,'z',L.northZ,1,1100,L.liftX,y+205,y+ceil);
    trims(ctx,'z',L.northZ,1,1100,L.liftX,y,ceil,[[1100,L.liftX]]);trims(ctx,'z',L.northZ,1,960,1100,y,ceil,[[960,1100]]);
    panels(ctx,'z',L.southZ,-1,L.westX,L.eastX,y,y+ceil);trims(ctx,'z',L.southZ,-1,L.westX,L.eastX,y,ceil);
    panels(ctx,'x',L.eastX,-1,L.eastZ0,L.southZ,y,y+ceil);trims(ctx,'x',L.eastX,-1,L.eastZ0,L.southZ,y,ceil);
    const sh=L.shaft;
    FINISH_GENERATORS.liftWall(ctx,y,ceil);
    // Lift block faces onto the east alcove (north and south).
    panels(ctx,'z',sh.z1,1,L.liftX,L.eastX,y,y+ceil);trims(ctx,'z',sh.z1,1,L.liftX,L.eastX,y,ceil);
    panels(ctx,'z',sh.z0,-1,L.liftX,L.eastX,y,y+ceil);trims(ctx,'z',sh.z0,-1,L.liftX,L.eastX,y,ceil);
  },
  // Light terrazzo floor on the diagonal, dark border strip along the walls.
  lobbyFloor(ctx,y){
    const rep=FINISH.tileDiag*Math.SQRT2,yy=y+.3;
    for(const [x0,x1,z0,z1] of [[L.westX,L.liftX,L.northZ,L.southZ],[L.liftX,L.eastX,L.eastZ0,L.southZ],[L.liftX,L.eastX,L.northZ,L.shaft.z0]])
      ctx.floor.flat([0,0,(x1-x0)/rep,(z1-z0)/rep],x0,x1,z0,z1,yy,true);
    const b=12,h0=yy+.05,h1=yy+.5;
    ctx.solid.boxAt(L.westX,L.westX+b,h0,h1,L.northZ,L.southZ,C.dark);
    ctx.solid.boxAt(L.westX+b,L.eastX,h0,h1,L.southZ-b,L.southZ,C.dark);
    ctx.solid.boxAt(L.eastX-b,L.eastX,h0,h1,L.eastZ0,L.southZ-b,C.dark);
    ctx.solid.boxAt(L.liftX,L.eastX,h0,h1,L.shaft.z1,L.shaft.z1+b,C.dark);
    ctx.solid.boxAt(L.liftX-FINISH.reveal.depth,L.liftX,h0,h1,FINISH.reveal.z0+FINISH.reveal.jamb,FINISH.reveal.z1-FINISH.reveal.jamb,C.dark); // lift sill
  },
  // Mineral-fibre ceiling, round downlights and a small smoke detector.
  lobbyCeiling(ctx,y,ceil){
    const cy=y+ceil,[pw,pd]=FINISH.ceilingPanel;
    for(const [x0,x1,z0,z1] of [[L.westX,L.liftX,L.northZ,L.southZ],[L.liftX,L.eastX,L.eastZ0,L.southZ],[L.liftX,L.eastX,L.northZ,L.shaft.z0]])
      ctx.ceil.flat([0,0,(x1-x0)/pw,(z1-z0)/pd],x0,x1,z0,z1,cy-.05,false);
    for(const [x,z] of FINISH.downlights){
      ctx.solid.disc(x,cy-.25,z,9,false,0xd8d6d0);
      ctx.glow.disc(x,cy-.4,z,6.5,false,C.downlight);
    }
    ctx.solid.dome(1075,cy-.3,300,5,2.5,5,C.detector);
  },
  // Two neighbouring unit doors (maroon steel, gold pinstripes, lever, closer) and the 4C entrance surround.
  unitDoors(ctx,f,y){
    const x=L.westX,s=L.surround,th=1.8;
    const surround=(z0,z1,h)=>{ // dark terrazzo (textured) jambs and head, 1.8 cm proud
      const piece=(za,zb,y0,y1)=>{
        ctx.solid.boxAt(x,x+th,y0,y1,za,zb,C.dark);
        ctx.dark.quad([0,0,(zb-za)/60,(y1-y0)/60],x+th+.05,(y0+y1)/2,(za+zb)/2,zb-za,y1-y0,'+x');
      };
      piece(z0-s,z0,y,y+h);piece(z1,z1+s,y,y+h);piece(z0-s,z1+s,y+h,y+h+s);
    };
    (f===3?[]:L.doors).forEach(([z0,z1],i)=>{
      surround(z0,z1,205);
      ctx.solid.boxAt(x+.2,x+1.2,y,y+205,z0,z1,C.door);
      for(const zz of [z0+6,z1-7.5])ctx.solid.boxAt(x+1.2,x+1.5,y+4,y+200,zz,zz+1.2,C.pinstripe);
      ctx.steel.boxAt(x+1.2,x+4.4,y+98,y+100.5,z1-17,z1-6,C.handle);           // lever
      ctx.steel.boxAt(x+1.2,x+2.6,y+93,y+105,z1-8,z1-6.5,C.handle);
      ctx.solid.boxAt(x+1.2,x+4,y+196,y+203,z0+30,z0+62,C.closer);              // door closer
      ctx.solid.boxAt(x,x+.8,y+172,y+182,z1+s+3,z1+s+15,C.plate);               // blank green plate (no number)
      ctx.solid.boxAt(x,x+.8,y+104,y+115,z0-s-12,z0-s-5,C.switchPlate);         // light switch
    });
    if(f!==3)ctx.solid.boxAt(x,x+.8,y+70,y+170,L.doors[0][0]-s-22,L.doors[0][0]-s-8,C.couplet); // red spring strip, no text
    if(f===3){ // the 4C entrance stays an open gap: surround only
      const [g0,g1]=[L.gap4C[0]+s,L.gap4C[1]-s];
      surround(g0,g1,210);
    }
    ctx.solid.boxAt(x,x+.8,y+104,y+115,500+s+3,500+s+10,C.switchPlate);
  },
  // Big blue floor numeral (~30 cm) on the long east wall facing the unit doors, centred, 1.9 m up.
  floorNumeral(ctx,f,y){
    ctx.decal.quad(decalRect('numeral',f),L.eastX-.6,y+190,L.numeralZ,52,52,'-x'); // glyph fills ~59% of the cell: 52 cm cell = ~30 cm numeral
  },
  // Terrazzo reveal around the lift door: the doors sit 15 cm behind the wall face.
  liftSurround(ctx,y){
    const r=FINISH.reveal,x0=L.liftX-r.depth,x1=L.liftX,col=C.wall;
    ctx.solid.boxAt(x0,x1,y,y+228,r.z0,r.z0+r.jamb,col);
    ctx.solid.boxAt(x0,x1,y,y+228,r.z1-r.jamb,r.z1,col);
    ctx.solid.boxAt(x0,x0+10,y+210,y+228,r.z0+r.jamb,r.z1-r.jamb,col);
    ctx.solid.boxAt(x0+10,x1,y+216,y+228,r.z0+r.jamb,r.z1-r.jamb,col);
    const [d0,d1]=TR.dadoY;                       // the dark dado wraps the reveal as a flush skin (no projecting blocks)
    // The band wraps each jamb continuously: wall dado -> outer side face -> front face -> inner side face (flush skins, no gaps).
    const th=TR.dadoThick,sk=.3;
    for(const [za,zb,out] of [[r.z0,r.z0+r.jamb,-1],[r.z1-r.jamb,r.z1,1]]){
      const zOut=out<0?za:zb,zIn=out<0?zb:za;
      ctx.solid.boxAt(x0-th,x0,y+d0,y+d1,za-(out<0?sk:0),zb+(out>0?sk:0),C.dark);                 // front face (+ corner)
      ctx.solid.boxAt(x0-th,x1-th,y+d0,y+d1,out<0?zOut-sk:zOut,out<0?zOut:zOut+sk,C.dark);       // outer side face, joins the wall dado
      ctx.solid.boxAt(x0-th,x1,y+d0,y+d1,out<0?zIn:zIn-sk,out<0?zIn+sk:zIn,C.dark);               // inner side face
    }
  },
  // Red hydrant cabinet with canvas text, indicator light, and the beige speaker box above it.
  hydrant(ctx,y,ceil){
    const h=FINISH.hydrant,w=FINISH.wing,zc=(h.z0+h.z1)/2,xf=h.x-h.depth;
    // Wing wall: solid core, terrazzo on its west face and south end, dado/base on the west face.
    ctx.solid.boxAt(w.x0+.3,w.x1-.3,y,y+ceil-.3,w.z0+.3,w.z1-.3,C.wall); // inset: world_core draws the same nav wall as a plain box
    panels(ctx,'x',w.x0,-1,w.z0,w.z1,y,y+ceil);
    panels(ctx,'z',w.z1,1,w.x0,w.x1,y,y+ceil);
    trims(ctx,'x',w.x0,-1,w.z0,w.z1,y,ceil);
    // Cabinet on the wing's west face, facing the lobby (-x).
    ctx.solid.boxAt(xf,h.x,y+h.y0,y+h.y1,h.z0,h.z1,C.hydrant);
    ctx.decal.quad(decalRect('hydrant'),xf-.1,y+(h.y0+h.y1)/2,zc,h.z1-h.z0,h.y1-h.y0,'-x');
    ctx.glow.boxAt(xf-.8,xf-.2,y+h.y1-13,y+h.y1-8,h.z0+22,h.z0+28,C.hydrantLed);
    // Beige speaker box above it.
    ctx.solid.boxAt(h.x-10,h.x,y+ceil-42,y+ceil-22,zc-20,zc+20,C.speaker);
    ctx.solid.boxAt(h.x-10.4,h.x-10,y+ceil-37,y+ceil-27,zc-11,zc+11,0xb8ab7a);
  },
  // Stair entrance: dark fixed grid screen (glazed lattice, 4 x 6 panes) beside the opening, lobby side.
  stairScreen(ctx,y){
    // Glazed lattice (photo 04): 2 columns x 5 rows of clear panes in a charcoal frame, see-through to the stairwell.
    const x0=1100,x1=1154,y0=y+25,y1=y+205,z=L.northZ,cols=2,rows=5,t=2.4;
    for(let i=0;i<=cols;i++){const x=x0+i*(x1-x0)/cols;ctx.solid.boxAt(x-t,x+t,y0-t,y1+t,z,z+3,C.charcoal);}
    for(let j=0;j<=rows;j++){const yy=y0+j*(y1-y0)/rows;ctx.solid.boxAt(x0-t,x1+t,yy-t,yy+t,z,z+3,C.charcoal);}
  },
  // Aluminium sliding-window frames on the stairwell's east wall (1F strip window, 2F/3F half-landing windows).
  landingWindows(ctx,f,y){
    const [z0,z1,sill,head]=f===0?[-250,-130,90,220]:[10,130,160,270],x=1324-2,d=2,b=4,al=C.aluminium;
    const w0=y+sill,w1=y+head,zm=(z0+z1)/2;
    ctx.steel.boxAt(x,x+d,w0,w0+b,z0,z1,al);ctx.steel.boxAt(x,x+d,w1-b,w1,z0,z1,al);
    ctx.steel.boxAt(x,x+d,w0,w1,z0,z0+b,al);ctx.steel.boxAt(x,x+d,w0,w1,z1-b,z1,al);
    ctx.steel.boxAt(x-1.2,x+d,w0,w1,zm-2,zm+2,al);
    ctx.steel.boxAt(x-5,x+d,w0-3,w0,z0-4,z1+4,0xf2efe8);
  },
  // Stairwell fittings on the west wall and the north window frame (floors 2F-4F).
  stairwellFittings(ctx,y){
    const c=C;
    ctx.solid.boxAt(962,975,y+.5,y+38,125,138,c.extinguisher);                       // fire extinguisher on the landing
    ctx.solid.boxAt(965,972,y+38,y+46,128,135,0x2b2b2b);
    ctx.solid.boxAt(960,961,y+130,y+160,122,141,c.couplet);                          // red sign above it
    ctx.solid.boxAt(960,968,y+120,y+150,60,86,c.panelBox);                           // small grey panel box
    ctx.solid.boxAt(968,968.4,y+122,y+148,62,84,0x70757a);
    const x0=1067,x1=1217,w0=y+90,w1=y+220,z=-35,d=2,b=4;                              // aluminium sliding window frame
    ctx.steel.boxAt(x0,x1,w0,w0+b,z,z+d,c.aluminium);ctx.steel.boxAt(x0,x1,w1-b,w1,z,z+d,c.aluminium);
    ctx.steel.boxAt(x0,x0+b,w0,w1,z,z+d,c.aluminium);ctx.steel.boxAt(x1-b,x1,w0,w1,z,z+d,c.aluminium);
    ctx.steel.boxAt((x0+x1)/2-2,(x0+x1)/2+2,w0,w1,z,z+d+1.2,c.aluminium);
    ctx.steel.boxAt(x0-4,x1+4,w0-3,w0,z,z+7,0xf2efe8);                               // sill board
  }
});
