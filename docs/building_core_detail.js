// Detail layer for the building core (stairs, lift, lobby). Plan centimetres,
// X east, Z south, Y up. Every dimension lives in DETAIL; every part has its own
// generator in DETAIL_GENERATORS so it can be swapped independently. All static
// geometry is merged per material (a handful of draw calls for 4 floors).
// Fittings that the drawings do not show (nosing, lamps, signs, rail posts,
// button panels, car fittings) are estimates (推估).
import {CORE,coreFlights,coreLanding,flightPoint} from './building_core.js';
import {FINISH,FINISH_GENERATORS,createFinishMaterials,decalRect} from './building_core_finish.js';

export const DETAIL=Object.freeze({
  colors:Object.freeze({nosing:0xb5afa4,skirt:0xe8e3da,post:0x4a1f14,rail:0x5a2417,mid:0x5f6f74,
    frame:0x2f3236,lampBody:0xf4f1ea,lampGlow:0xffe3ad,white:0xfff6df,exit:0x1fb25a,
    mirror:0x9fb4ba,panel:0x2b3235,button:0xf0c35a,bezel:0xc9cfd1}),
  stair:Object.freeze({
    nosing:{depth:4,h:.6,lift:.4,inset:2},
    skirt:{height:12,thick:1.6},
    rail:{height:95,thick:5,post:3.2,postEvery:1,midHeight:48,midThick:2.5,landingPost:14},
    plate:{x:1040,w:44,h:22,y:150,wallZ:-50},
    lamp:{x:1000,y:215,w:22,h:10,depth:6,wallZ:-50,midX:1324,midZ:70},
    door:{x0:960,x1:1100,z:212,jamb:8,head:11,height:205,depth:10,exit:{w:40,h:14,y:215}}
  }),
  lift:Object.freeze({
    frame:{jamb:5,head:6,proud:3,sill:2},
    call:{x:1157,z0:403,z1:413,y0:98,y1:134,up:111,down:104,button:3.4,bezel:2.4},
    sign:{x:1156,z:273,w:22,h:22,y:150},
    car:{
      wallBack:1310,wallSideNear:294,wallSideFar:390,floorY:0,ceilY:240,
      mirror:{z0:301,z1:379,y0:85,y1:205,thick:1.2,frame:2},
      rail:{x:1305,y:90,z0:303,z1:377,side0:1225,side1:1300,thick:3.6,stand:4},
      panel:{x0:1192,x1:1218,y0:85,y1:165,thick:1.5,screenY:150,screenH:10,buttons:4,buttonSize:5},
      light:{x0:1228,x1:1292,z0:317,z1:367,thick:.8,bezel:2.5}
    }
  }),
  lobby:Object.freeze({light:{x:1051,zs:[342,480],size:60,thick:1,bezel:3,ceilingOffset:14,topCeiling:300}}),
  atlas:Object.freeze({cols:4,rows:4,cellW:256,cellH:128})
});

// ---------------------------------------------------------------- merging
class Merge{
  constructor(T,cx,cz){
    this.T=T;this.cx=cx;this.cz=cz;this.pos=[];this.nor=[];this.col=[];this.uv=[];this.idx=[];
    this.box=new T.BoxGeometry(1,1,1);this.plane=new T.PlaneGeometry(1,1);
    this.m=new T.Matrix4();this.q=new T.Quaternion();this.v=new T.Vector3();this.s=new T.Vector3();
    this.xa=new T.Vector3(1,0,0);this.v2=new T.Vector3();this.n3=new T.Matrix3();this.c=new T.Color();this.y=new T.Vector3(0,1,0);
  }
  push(geo,color,rect){
    const {T}=this,base=this.pos.length/3,p=geo.attributes.position,n=geo.attributes.normal,u=geo.attributes.uv;
    if(color===undefined||color===null)throw new Error('Merge.push: undefined colour');
    this.n3.getNormalMatrix(this.m);this.c.set(color);
    for(let i=0;i<p.count;i++){
      this.v2.fromBufferAttribute(p,i).applyMatrix4(this.m);this.pos.push(this.v2.x,this.v2.y,this.v2.z);
      this.v2.fromBufferAttribute(n,i).applyMatrix3(this.n3).normalize();this.nor.push(this.v2.x,this.v2.y,this.v2.z);
      this.col.push(this.c.r,this.c.g,this.c.b);
      const x=u.getX(i),y=u.getY(i);
      this.uv.push(rect?rect[0]+x*(rect[2]-rect[0]):x,rect?rect[1]+y*(rect[3]-rect[1]):y);
    }
    for(const k of geo.index.array)this.idx.push(base+k);
  }
  // Axis-aligned box in plan coordinates.
  boxAt(x0,x1,y0,y1,z0,z1,color){
    if(x1<=x0||y1<=y0||z1<=z0)return;
    this.m.compose(this.v.set((x0+x1)/2-this.cx,(y0+y1)/2,(z0+z1)/2-this.cz),this.q.identity(),this.s.set(x1-x0,y1-y0,z1-z0));
    this.push(this.box,color);
  }
  // Sloped bar between two plan points; w is size across X/Y, d across Z (after rotation about Z).
  bar(a,b,w,d,color){
    const {T}=this,dir=new T.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]),len=dir.length();
    if(len<1e-6)return;
    this.q.setFromUnitVectors(this.y,dir.normalize());
    this.m.compose(this.v.set((a[0]+b[0])/2-this.cx,(a[1]+b[1])/2,(a[2]+b[2])/2-this.cz),this.q,this.s.set(w,len,d));
    this.push(this.box,color);
  }
  // Textured quad centred at (x,y,z) facing '+x' '-x' '+z' '-z'.
  quad(rect,x,y,z,w,h,facing,color=0xffffff){
    const ang={'+z':0,'-z':Math.PI,'+x':Math.PI/2,'-x':-Math.PI/2}[facing];
    this.q.setFromAxisAngle(this.y,ang);
    this.m.compose(this.v.set(x-this.cx,y,z-this.cz),this.q,this.s.set(w,h,1));
    this.push(this.plane,color,rect);
  }
  // Horizontal textured quad (floor / ceiling) between plan x0..x1, z0..z1 at height y; up = normal +y.
  flat(rect,x0,x1,z0,z1,y,up=true,color=0xffffff){
    this.q.setFromAxisAngle(this.xa,up?-Math.PI/2:Math.PI/2);
    this.m.compose(this.v.set((x0+x1)/2-this.cx,y,(z0+z1)/2-this.cz),this.q,this.s.set(x1-x0,z1-z0,1));
    this.push(this.plane,color,rect);
  }
  disc(x,y,z,r,up,color){
    this.circle=this.circle||new this.T.CircleGeometry(1,14);
    this.q.setFromAxisAngle(this.xa,up?-Math.PI/2:Math.PI/2);
    this.m.compose(this.v.set(x-this.cx,y,z-this.cz),this.q,this.s.set(r,r,1));
    this.push(this.circle,color);
  }
  dome(x,y,z,sx,sy,sz,color){
    this.sphere=this.sphere||new this.T.SphereGeometry(1,10,6);
    this.m.compose(this.v.set(x-this.cx,y,z-this.cz),this.q.identity(),this.s.set(sx,sy,sz));
    this.push(this.sphere,color);
  }
  build(material,name){
    if(!this.idx.length)return null;
    const g=new this.T.BufferGeometry();
    g.setAttribute('position',new this.T.Float32BufferAttribute(this.pos,3));
    g.setAttribute('normal',new this.T.Float32BufferAttribute(this.nor,3));
    g.setAttribute('color',new this.T.Float32BufferAttribute(this.col,3));
    g.setAttribute('uv',new this.T.Float32BufferAttribute(this.uv,2));
    g.setIndex(this.idx);
    const mesh=new this.T.Mesh(g,material);mesh.name=name;return mesh;
  }
}

// ---------------------------------------------------------------- textures
function canvasTexture(T,w,h,paint){
  if(typeof document==='undefined')return null;
  const el=document.createElement('canvas');el.width=w;el.height=h;
  const ctx=el.getContext('2d');if(!ctx)return null;
  paint(ctx,w,h);
  const tex=new T.CanvasTexture(el);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;return tex;
}
export function brushedSteelTexture(T){
  return canvasTexture(T,128,128,(ctx,w,h)=>{
    ctx.fillStyle='#c4cacc';ctx.fillRect(0,0,w,h);
    for(let i=0;i<h;i++){ // deterministic horizontal brushing
      const v=((i*7919)%23)/23,a=.05+.1*v;
      ctx.fillStyle=(i%3?`rgba(255,255,255,${a})`:`rgba(70,80,84,${a})`);ctx.fillRect(0,i,w,1);
    }
  });
}
// Atlas rows: 0 stair floor plates, 1 lobby signs, 2 exit sign (col 0).
export function signAtlasTexture(T){
  const A=DETAIL.atlas;
  return canvasTexture(T,A.cols*A.cellW,A.rows*A.cellH,(ctx)=>{
    const cell=(c,r,bg,fg,text,size)=>{
      const x=c*A.cellW,y=r*A.cellH;
      ctx.fillStyle=bg;ctx.fillRect(x,y,A.cellW,A.cellH);
      ctx.strokeStyle=fg;ctx.lineWidth=5;ctx.strokeRect(x+6,y+6,A.cellW-12,A.cellH-12);
      ctx.fillStyle=fg;ctx.font=`bold ${size}px sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillText(text,x+A.cellW/2,y+A.cellH/2+4);
    };
    for(let f=0;f<4;f++){
      cell(f,0,'#26343a','#f4f1e6',`${f+1}F`,78);
      cell(f,1,'#1c3b55','#f4f1e6',`${f+1}F`,78);
    }
    cell(0,2,'#12803f','#ffffff','EXIT 出口',44);
  });
}
export function atlasRect(col,row){
  const A=DETAIL.atlas;
  return [col/A.cols,1-(row+1)/A.rows,(col+1)/A.cols,1-row/A.rows];
}

// ------------------------------------------------------------- generators
const C=DETAIL.colors;
export const DETAIL_GENERATORS=Object.freeze({
  // 4 cm light anti-slip strip on every tread edge.
  stairNosing(ctx,flights){
    const d=DETAIL.stair.nosing;
    for(const a of flights){
      for(let k=0;k<a.risers-1;k++){
        const x=a.s0+a.dir*k*a.tread,yy=a.y+(k+1)*a.rise;
        const lo=a.dir>0?x:x-d.depth,hi=a.dir>0?x+d.depth:x,y0=yy+d.lift,y1=y0+d.h,c0=a.c0+d.inset,c1=a.c1-d.inset;
        if(a.axis==='z')ctx.solid.boxAt(c0,c1,y0,y1,lo,hi,C.nosing);else ctx.solid.boxAt(lo,hi,y0,y1,c0,c1,C.nosing);
        for(const g of [.9,2,3.1]){ // grooved anti-slip lines
          const gl=a.dir>0?x+g:x-g-.6,gh=gl+.6;
          if(a.axis==='z')ctx.solid.boxAt(c0,c1,y1,y1+.4,gl,gh,0x4f4b46);else ctx.solid.boxAt(gl,gh,y1,y1+.4,c0,c1,0x4f4b46);
        }
      }
    }
  },
  // Skirting band following each flight and the half landing.
  stairSkirting(ctx,flights,land){
    const k=DETAIL.stair.skirt;
    for(const a of flights){
      const end=a.s0+a.dir*(a.risers-1)*a.tread;
      for(const c of [a.c0+k.thick/2,a.c1-k.thick/2])
        ctx.solid.bar(flightPoint(a,a.s0,c,a.y+a.rise+k.height/2),flightPoint(a,end,c,a.y+a.risers*a.rise+k.height/2),
          k.height,k.thick,C.skirt);
    }
    const m=land.y,h=k.thick/2;
    for(const sd of land.sides){
      if(sd.run==='x')ctx.solid.boxAt(sd.from,sd.to,m,m+k.height,sd.at-h,sd.at+h,C.skirt);
      else ctx.solid.boxAt(sd.at-h,sd.at+h,m,m+k.height,sd.from,sd.to,C.skirt);
    }
  },
  // Dark mahogany handrail on turned balusters with square newel posts, continuous around the half landing.
  stairRailing(ctx,flights,land){
    const r=DETAIL.stair.rail,H=r.height,mid=land.y;
    const line=(a,x)=>{const t=(x-a.s0)/((a.risers-1)*a.tread*a.dir);return a.y+a.rise+(a.risers-1)*a.rise*t;};
    const spindle=(px,yy,top,pz)=>{ // square foot, slim turned shaft with a swelling
      ctx.solid.boxAt(px-1.9,px+1.9,yy,yy+7,pz-1.9,pz+1.9,C.post);
      ctx.solid.boxAt(px-1.2,px+1.2,yy+7,top,pz-1.2,pz+1.2,C.post);
      const m=(yy+7+top)/2;ctx.solid.boxAt(px-2.2,px+2.2,m-5,m+5,pz-2.2,pz+2.2,C.post);
    };
    const newel=(px,yy,top,pz)=>ctx.solid.boxAt(px-3.3,px+3.3,yy,top+3,pz-3.3,pz+3.3,C.post);
    for(const a of flights){
      const end=a.s0+a.dir*(a.risers-1)*a.tread;
      for(const c of [a.c0+3,a.c1-3]){
        ctx.steel.bar(flightPoint(a,a.s0,c,a.y+a.rise+H),flightPoint(a,end,c,a.y+a.risers*a.rise+H),r.thick,r.thick,C.rail);
        for(let k=0;k<a.risers-1;k++){
          const x=a.s0+a.dir*(k+.5)*a.tread,yy=a.y+(k+1)*a.rise,top=line(a,x)+H;
          const [px,,pz]=flightPoint(a,x,c,0);
          if(k%r.postEvery===0)spindle(px,yy,top,pz);
        }
        for(const x of [a.s0,end]){const [px,,pz]=flightPoint(a,x,c,0),yy=line(a,x)-a.rise*.5;newel(px,yy,line(a,x)+H,pz);}
      }
    }
    const h=mid+H;
    for(const sd of land.sides){
      const p=v=>sd.run==='x'?[v,h,sd.at]:[sd.at,h,v];
      ctx.steel.bar(p(sd.from),p(sd.to),r.thick,r.thick,C.rail);
      for(let v=sd.from;v<=sd.to;v+=r.landingPost){
        const [px,,pz]=p(v);spindle(px,mid,h,pz);
      }
      for(const v of [sd.from,sd.to]){const [px,,pz]=p(v);newel(px,mid,h,pz);}
    }
  },
  // Floor number plate on the stair-landing wall.
  stairPlate(ctx,f,y,at){
    const p=DETAIL.stair.plate;
    if(at)ctx.signs.quad(atlasRect(f,0),at.x,y+p.y+p.h/2,at.z,p.w,p.h,at.facing);
    else ctx.signs.quad(atlasRect(f,0),p.x,y+p.y+p.h/2,p.wallZ+.4,p.w,p.h,'+z');
  },
  // White dome wall lamp.
  stairLamp(ctx,x,y,z,face){
    const l=DETAIL.stair.lamp,yc=y+l.h/2,R=8;
    if(face==='-x')ctx.glow.dome(x,yc,z,6,R,R,FINISH.colors.domeLamp);
    else ctx.glow.dome(x,yc,z,R,R,6,FINISH.colors.domeLamp);
  },
  // Fire door frame at the stair door plus a green exit sign on both faces.
  stairDoor(ctx,y){
    // 140 cm open doorway with a charcoal steel frame, 3 cm proud of the lobby face; no sign.
    const d=DETAIL.stair.door,z0=d.z-d.depth/2,z1=d.z+d.depth/2+3;
    ctx.solid.boxAt(d.x0,d.x0+d.jamb,y,y+d.height,z0,z1,C.frame);
    ctx.solid.boxAt(d.x1-d.jamb,d.x1,y,y+d.height,z0,z1,C.frame);
    ctx.solid.boxAt(d.x0,d.x1,y+d.height,y+d.height+d.head,z0,z1,C.frame);
  },
  // Stainless frame around each lift landing door.
  liftFrame(ctx,y){
    const l=CORE.lift,f=DETAIL.lift.frame,x0=l.doorX-f.proud-1,x1=l.doorX+f.proud+2;
    ctx.steel.boxAt(x0,x1,y,y+l.doorHeight+f.head,l.doorZ0-f.jamb,l.doorZ0,C.bezel);
    ctx.steel.boxAt(x0,x1,y,y+l.doorHeight+f.head,l.doorZ1,l.doorZ1+f.jamb,C.bezel);
    ctx.steel.boxAt(x0,x1,y+l.doorHeight,y+l.doorHeight+f.head,l.doorZ0,l.doorZ1,C.bezel);
    ctx.steel.boxAt(x0,x1,y,y+f.sill,l.doorZ0,l.doorZ1,C.bezel);
  },
  // Call-button bezel with up/down buttons (the existing lamp sits between them).
  callPanel(ctx,y){
    // Slim brushed-steel strip on the wall face: dark display window (digits and buttons are added by building_core).
    const c=DETAIL.lift.call;
    ctx.steel.boxAt(c.x-c.bezel,c.x,y+c.y0,y+c.y1,c.z0,c.z1,C.bezel);
    ctx.solid.boxAt(c.x-c.bezel-.4,c.x-c.bezel,y+121,y+130,c.z0+1.2,c.z1-1.2,0x14181a);
  },
  // Floor number sign beside the lift door.
  lobbySign(ctx,f,y){
    if(f===3)return; // 4F blue rectangle beside the lift is absent; keep the wall numeral.
    const s=DETAIL.lift.sign;
    ctx.signs.quad(atlasRect(f,1),s.x-.4,y+s.y+s.h/2,s.z,s.w,s.h,'-x');
  },
  // Recessed ceiling light panels in the lift lobby.
  lobbyLight(ctx,y,top,f=0){
    if(f>0)return; // 2F-4F: round downlights come with the finish layer
    const L=DETAIL.lobby.light,ceil=top===undefined||top>=L.topCeiling?L.topCeiling:top-L.ceilingOffset,h=L.size/2;
    for(const z of L.zs){
      ctx.steel.boxAt(L.x-h-L.bezel,L.x+h+L.bezel,ceil-L.thick-.5,ceil,z-h-L.bezel,z+h+L.bezel,C.bezel);
      ctx.glow.boxAt(L.x-h,L.x+h,ceil-L.thick-.9,ceil-L.thick-.5,z-h,z+h,C.white);
    }
  },
  // ---- car interior (coordinates relative to the 4F floor, moves with the car)
  carHandrail(ctx){
    const c=DETAIL.lift.car,r=c.rail,h=r.thick/2;
    ctx.carSteel.bar([r.x,r.y,r.z0],[r.x,r.y,r.z1],r.thick,r.thick,C.bezel);
    for(const z of [r.z0,r.z1])ctx.carSteel.boxAt(r.x,c.wallBack,r.y-h,r.y+h,z-1,z+1,C.bezel);
    for(const [z,w] of [[c.wallSideNear+r.stand/2+.5,1],[c.wallSideFar-r.stand/2-.5,-1]]){
      ctx.carSteel.bar([r.side0,r.y,z],[r.side1,r.y,z],r.thick,r.thick,C.bezel);
      for(const x of [r.side0,r.side1])
        ctx.carSteel.boxAt(x-1,x+1,r.y-h,r.y+h,w>0?c.wallSideNear:z,w>0?z:c.wallSideFar,C.bezel);
    }
  },
  carMirror(ctx){
    const c=DETAIL.lift.car,m=c.mirror,x=c.wallBack;
    ctx.carSteel.boxAt(x-m.thick-.3,x,m.y0-m.frame,m.y1+m.frame,m.z0-m.frame,m.z1+m.frame,C.bezel);
    ctx.carMirror.boxAt(x-m.thick-.6,x-.3,m.y0,m.y1,m.z0,m.z1,C.mirror);
  },
  // Operating panel on the near side wall: dark display + floor buttons.
  carIndicator(ctx){
    const c=DETAIL.lift.car,p=c.panel,z=c.wallSideNear;
    ctx.carSteel.boxAt(p.x0,p.x1,p.y0,p.y1,z,z+p.thick,C.bezel);
    ctx.carGlow.boxAt(p.x0+3,p.x1-3,p.screenY,p.screenY+p.screenH,z+p.thick,z+p.thick+.4,C.panel);
    ctx.carGlow.boxAt(p.x0+6,p.x1-6,p.screenY+3,p.screenY+p.screenH-3,z+p.thick+.4,z+p.thick+.8,0xffa72b);
    const b=p.buttonSize/2,xc=(p.x0+p.x1)/2;
    for(let i=0;i<p.buttons;i++){
      const col=i%2,row=Math.floor(i/2),bx=xc+(col?5:-5),by=p.screenY-12-row*10;
      ctx.carGlow.boxAt(bx-b,bx+b,by-b,by+b,z+p.thick,z+p.thick+.8,C.button);
      // lit floor numeral on the button: top row 4 3, bottom row 2 1
      ctx.carDecal.quad(decalRect('button',3-i),bx,by,z+p.thick+.85,p.buttonSize,p.buttonSize,'+z');
    }
  },
  // Brushed-steel wainscot on the three car walls (champagne above), matching the lobby lift door finish.
  carWainscot(ctx){
    const c=DETAIL.lift.car,col=FINISH.car.wainscot;
    ctx.carSteel.boxAt(c.wallBack-1,c.wallBack,6,80,c.wallSideNear+.4,c.wallSideFar-.4,col);
    ctx.carSteel.boxAt(1182,c.wallBack-1,6,80,c.wallSideNear,c.wallSideNear+1,col);
    ctx.carSteel.boxAt(1182,c.wallBack-1,6,80,c.wallSideFar-1,c.wallSideFar,col);
  },
  carCeilingLight(ctx){
    const c=DETAIL.lift.car,l=c.light,y=c.ceilY;
    ctx.carSteel.boxAt(l.x0-l.bezel,l.x1+l.bezel,y-l.thick-.4,y,l.z0-l.bezel,l.z1+l.bezel,C.bezel);
    ctx.carGlow.boxAt(l.x0,l.x1,y-l.thick-.8,y-l.thick-.4,l.z0,l.z1,C.white);
  }
});

// ----------------------------------------------------------------- builder
export function createDetailMaterials(T){
  const brushed=brushedSteelTexture(T),atlas=signAtlasTexture(T);
  const steel=new T.MeshPhongMaterial({color:0xffffff,specular:0x9aa3a6,shininess:70,vertexColors:true});
  if(brushed)steel.map=brushed;
  const stainless=new T.MeshPhongMaterial({color:FINISH.colors.champagne,specular:0xb8aaa0,shininess:60}); // lift doors: champagne satin metal
    return {
    steel,stainless,
    solid:new T.MeshLambertMaterial({color:0xffffff,vertexColors:true}),
    glow:new T.MeshBasicMaterial({color:0xffffff,vertexColors:true}),
    mirror:new T.MeshPhongMaterial({color:0xffffff,vertexColors:true,specular:0xffffff,shininess:140}),
    signs:new T.MeshBasicMaterial(atlas?{map:atlas}:{color:0x335566}),
    ...createFinishMaterials(T,brushed)
  };
}

export function buildCoreDetail(T,root,cx,cz,{carGroup=null,materials=createDetailMaterials(T)}={}){
  const group=new T.Group();group.name='Core detail';root.add(group);
  const stat={solid:new Merge(T,cx,cz),steel:new Merge(T,cx,cz),glow:new Merge(T,cx,cz),signs:new Merge(T,cx,cz),
    wall:new Merge(T,cx,cz),dark:new Merge(T,cx,cz),ceil:new Merge(T,cx,cz),floor:new Merge(T,cx,cz),decal:new Merge(T,cx,cz)};
  // Keep only the fourth-floor apartment-facing finish in separate material batches.
  const entry={solid:new Merge(T,cx,cz),wall:new Merge(T,cx,cz),dark:new Merge(T,cx,cz)};
  const matKey={wall:'wallTerrazzo',dark:'darkTerrazzo',ceil:'ceilingTile',floor:'floorTile',decal:'decals'};
  const FG=FINISH_GENERATORS;
  const G=DETAIL_GENERATORS,s=DETAIL.stair,heights=CORE.floorHeights;
  for(let f=0;f<4;f++){
    const y=heights[f],top=heights[f+1]??300;
    if(f<3){
      const flights=coreFlights(f),land=coreLanding(f);
      G.stairNosing(stat,flights);G.stairSkirting(stat,flights,land);G.stairRailing(stat,flights,land);
      G.stairLamp(stat,land.x1,land.y+s.lamp.y,(land.z0+land.z1)/2,'-x');
    }
    if(f===0){ // open stair beside the 門廳: plate and lamp on the east wall, no stair door (P1-30 p07)
      const e=CORE.stair1F;
      G.stairPlate(stat,f,y,{x:e.x1-15.4,z:e.zStart+60,facing:'-x'}); // inner face of the 15 cm east wall (x 1324)
      G.stairLamp(stat,e.x1-15,y+s.lamp.y,e.zStart+60+50,'-x');
    }else{
      G.stairPlate(stat,f,y);
      G.stairLamp(stat,s.lamp.x,y+s.lamp.y,s.lamp.wallZ,'+z');
      G.stairDoor(stat,y);
    }
    G.liftFrame(stat,y);G.callPanel(stat,y);G.lobbySign(stat,f,y);
    if(f<3)FG.landingWindows(stat,f,y);
    if(f===0){FG.lobbyShell1F(stat,y);FG.liftSurround(stat,y);}
    if(f>0){ // 2F-4F lobby finishes (terrazzo, doors, hydrant, stairwell tiles' fittings); the 1F lobby keeps its own layer
      const ceil=f===3?FINISH.lobby.ceilTop:FINISH.lobby.ceil;
      const west=f===3?entry:stat;
      FG.corridorWalls(stat,f,y,ceil,west);FG.lobbyFloor(stat,y);FG.lobbyCeiling(stat,y,ceil);FG.unitDoors(west,f,y);
      FG.floorNumeral(stat,f,y);FG.liftSurround(stat,y);FG.hydrant(stat,y,ceil);FG.stairScreen(stat,y);FG.stairwellFittings(stat,y);
    }
  }
  const meshes=[];
  for(const [key,batch] of Object.entries(entry)){
    const mesh=batch.build(materials[matKey[key]||key],'Core entry '+key);
    mesh.userData.entryFacade=true;
    mesh.position.x=.6;   // cm into the corridor: the home's own wall ends on this same plane and flickered through
    group.add(mesh);meshes.push(mesh);
  }
  for(const key of ['solid','steel','glow','signs','wall','dark','ceil','floor','decal']){
    const mesh=stat[key].build(materials[matKey[key]||key],'Core detail '+key);
    if(mesh){group.add(mesh);meshes.push(mesh);}
  }
  if(carGroup){
    const car={carSteel:new Merge(T,cx,cz),carMirror:new Merge(T,cx,cz),carGlow:new Merge(T,cx,cz),carDecal:new Merge(T,cx,cz)};
    G.carHandrail(car);G.carMirror(car);G.carIndicator(car);G.carWainscot(car);G.carCeilingLight(car);
    for(const [k,mat] of [['carSteel',materials.steel],['carMirror',materials.mirror],['carGlow',materials.glow],['carDecal',materials.decals]]){
      const mesh=car[k].build(mat,'Core detail '+k);
      if(mesh){carGroup.add(mesh);meshes.push(mesh);}
    }
  }
  return {group,materials,meshes,drawCalls:meshes.length};
}
