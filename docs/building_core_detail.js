// Detail layer for the building core (stairs, lift, lobby). Plan centimetres,
// X east, Z south, Y up. Every dimension lives in DETAIL; every part has its own
// generator in DETAIL_GENERATORS so it can be swapped independently. All static
// geometry is merged per material (a handful of draw calls for 4 floors).
// Fittings that the drawings do not show (nosing, lamps, signs, rail posts,
// button panels, car fittings) are estimates (推估).
import {CORE,coreFlights,coreLanding,flightPoint} from './building_core.js';

export const DETAIL=Object.freeze({
  colors:Object.freeze({nosing:0xe2d6a8,skirt:0x7d705f,post:0x4d5c61,rail:0x3f4d52,mid:0x5f6f74,
    frame:0x6f7d78,lampBody:0xa8b0b2,lampGlow:0xffe3ad,white:0xfff6df,exit:0x1fb25a,
    mirror:0x9fb4ba,panel:0x2b3235,button:0xf0c35a,bezel:0xc9cfd1}),
  stair:Object.freeze({
    nosing:{depth:4,h:.6,lift:.4,inset:2},
    skirt:{height:12,thick:1.6},
    rail:{height:95,thick:5,post:3.2,postEvery:2,midHeight:48,midThick:2.5,landingPost:36},
    plate:{x:1040,w:44,h:22,y:150,wallZ:-50},
    lamp:{x:1000,y:215,w:22,h:10,depth:6,wallZ:-50,midX:1324,midZ:70},
    door:{x0:960,x1:1040,z:212,jamb:6,head:7,height:205,depth:10,exit:{w:40,h:14,y:215}}
  }),
  lift:Object.freeze({
    frame:{jamb:5,head:6,proud:3,sill:2},
    call:{x:1151,z0:391,z1:407,y0:95,y1:140,up:128,down:103,button:6,bezel:1.5},
    sign:{x:1157,z:283,w:26,h:26,y:150},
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
    this.v2=new T.Vector3();this.n3=new T.Matrix3();this.c=new T.Color();this.y=new T.Vector3(0,1,0);
  }
  push(geo,color,rect){
    const {T}=this,base=this.pos.length/3,p=geo.attributes.position,n=geo.attributes.normal,u=geo.attributes.uv;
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
  // Handrail + posts + mid rail, continuous around the half landing.
  stairRailing(ctx,flights,land){
    const r=DETAIL.stair.rail,H=r.height,mid=land.y;
    const line=(a,x)=>{const t=(x-a.s0)/((a.risers-1)*a.tread*a.dir);return a.y+a.rise+(a.risers-1)*a.rise*t;};
    for(const a of flights){
      const end=a.s0+a.dir*(a.risers-1)*a.tread;
      for(const c of [a.c0+3,a.c1-3]){
        ctx.steel.bar(flightPoint(a,a.s0,c,a.y+a.rise+H),flightPoint(a,end,c,a.y+a.risers*a.rise+H),r.thick,r.thick,C.rail);
        ctx.solid.bar(flightPoint(a,a.s0,c,a.y+a.rise+r.midHeight),flightPoint(a,end,c,a.y+a.risers*a.rise+r.midHeight),
          r.midThick,r.midThick,C.mid);
        for(let k=0;k<a.risers-1;k+=r.postEvery){
          const x=a.s0+a.dir*(k+.5)*a.tread,yy=a.y+(k+1)*a.rise,top=line(a,x)+H;
          const [px,,pz]=flightPoint(a,x,c,0),h=r.post/2;
          ctx.solid.boxAt(px-h,px+h,yy,top,pz-h,pz+h,C.post);
        }
      }
    }
    const h=mid+H;
    for(const sd of land.sides){
      const p=v=>sd.run==='x'?[v,h,sd.at]:[sd.at,h,v];
      ctx.steel.bar(p(sd.from),p(sd.to),r.thick,r.thick,C.rail);
      for(let v=sd.from;v<=sd.to;v+=r.landingPost){
        const [px,,pz]=p(v),hh=r.post/2;
        ctx.solid.boxAt(px-hh,px+hh,mid,h,pz-hh,pz+hh,C.post);
      }
    }
  },
  // Floor number plate on the stair-landing wall.
  stairPlate(ctx,f,y,at){
    const p=DETAIL.stair.plate;
    if(at)ctx.signs.quad(atlasRect(f,0),at.x,y+p.y+p.h/2,at.z,p.w,p.h,at.facing);
    else ctx.signs.quad(atlasRect(f,0),p.x,y+p.y+p.h/2,p.wallZ+.4,p.w,p.h,'+z');
  },
  // Wall lamp: steel body with a warm diffuser.
  stairLamp(ctx,x,y,z,face){
    const l=DETAIL.stair.lamp,n=face==='+z'?1:face==='-x'?-1:1;
    if(face==='-x'){
      ctx.steel.boxAt(x-l.depth,x,y,y+l.h,z-l.w/2,z+l.w/2,C.lampBody);
      ctx.glow.boxAt(x-l.depth-1.2,x-l.depth,y+1,y+l.h-1,z-l.w/2+1.5,z+l.w/2-1.5,C.lampGlow);
      return;
    }
    ctx.steel.boxAt(x-l.w/2,x+l.w/2,y,y+l.h,z,z+l.depth*n,C.lampBody);
    ctx.glow.boxAt(x-l.w/2+1.5,x+l.w/2-1.5,y+1,y+l.h-1,z+l.depth*n,z+(l.depth+1.2)*n,C.lampGlow);
  },
  // Fire door frame at the stair door plus a green exit sign on both faces.
  stairDoor(ctx,y){
    const d=DETAIL.stair.door,z0=d.z-d.depth/2,z1=d.z+d.depth/2;
    ctx.solid.boxAt(d.x0,d.x0+d.jamb,y,y+d.height,z0,z1,C.frame);
    ctx.solid.boxAt(d.x1-d.jamb,d.x1,y,y+d.height,z0,z1,C.frame);
    ctx.solid.boxAt(d.x0,d.x1,y+d.height,y+d.height+d.head,z0,z1,C.frame);
    const cxm=(d.x0+d.x1)/2,e=d.exit,rect=atlasRect(0,2);
    ctx.signs.quad(rect,cxm,y+e.y,z1+.3,e.w,e.h,'+z');
    ctx.signs.quad(rect,cxm,y+e.y,z0-.3,e.w,e.h,'-z');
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
    const c=DETAIL.lift.call,zc=(c.z0+c.z1)/2,b=c.button/2;
    ctx.steel.boxAt(c.x-c.bezel,c.x,y+c.y0,y+c.y1,c.z0,c.z1,C.bezel);
    for(const by of [c.up,c.down])
      ctx.glow.boxAt(c.x-c.bezel-1,c.x-c.bezel,y+by-b,y+by+b,zc-b,zc+b,C.button);
  },
  // Floor number sign beside the lift door.
  lobbySign(ctx,f,y){
    const s=DETAIL.lift.sign;
    ctx.signs.quad(atlasRect(f,1),s.x-.4,y+s.y+s.h/2,s.z,s.w,s.h,'-x');
  },
  // Recessed ceiling light panels in the lift lobby.
  lobbyLight(ctx,y,top){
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
    }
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
  const stainless=new T.MeshPhongMaterial({color:0xc4cacc,specular:0x9aa3a6,shininess:70});
  if(brushed)stainless.map=brushed;
  return {
    steel,stainless,
    solid:new T.MeshLambertMaterial({color:0xffffff,vertexColors:true}),
    glow:new T.MeshBasicMaterial({color:0xffffff,vertexColors:true}),
    mirror:new T.MeshPhongMaterial({color:0xffffff,vertexColors:true,specular:0xffffff,shininess:140}),
    signs:new T.MeshBasicMaterial(atlas?{map:atlas}:{color:0x335566})
  };
}

export function buildCoreDetail(T,root,cx,cz,{carGroup=null,materials=createDetailMaterials(T)}={}){
  const group=new T.Group();group.name='Core detail';root.add(group);
  const stat={solid:new Merge(T,cx,cz),steel:new Merge(T,cx,cz),glow:new Merge(T,cx,cz),signs:new Merge(T,cx,cz)};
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
      G.stairPlate(stat,f,y,{x:e.x1-.4,z:e.zStart+60,facing:'-x'});
      G.stairLamp(stat,e.x1,y+s.lamp.y,e.zStart+60+50,'-x');
    }else{
      G.stairPlate(stat,f,y);
      G.stairLamp(stat,s.lamp.x,y+s.lamp.y,s.lamp.wallZ,'+z');
      G.stairDoor(stat,y);
    }
    G.liftFrame(stat,y);G.callPanel(stat,y);G.lobbySign(stat,f,y);
    G.lobbyLight(stat,y,f<3?top:undefined);
  }
  const meshes=[];
  for(const key of ['solid','steel','glow','signs']){
    const mesh=stat[key].build(materials[key],'Core detail '+key);
    if(mesh){group.add(mesh);meshes.push(mesh);}
  }
  if(carGroup){
    const car={carSteel:new Merge(T,cx,cz),carMirror:new Merge(T,cx,cz),carGlow:new Merge(T,cx,cz)};
    G.carHandrail(car);G.carMirror(car);G.carIndicator(car);G.carCeilingLight(car);
    for(const [k,mat] of [['carSteel',materials.steel],['carMirror',materials.mirror],['carGlow',materials.glow]]){
      const mesh=car[k].build(mat,'Core detail '+k);
      if(mesh){carGroup.add(mesh);meshes.push(mesh);}
    }
  }
  return {group,materials,meshes,drawCalls:meshes.length};
}
