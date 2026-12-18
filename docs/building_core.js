import {buildCoreDetail,createDetailMaterials} from './building_core_detail.js';
import {buildStairwell} from './building_core_stairwell.js';
// Architectural coordinates in plan centimetres. X east, Z south, Y up.
export const CORE = Object.freeze({
  centerX:1142, width:394, west:945, east:1339, north:-50,
  floorHeights:Object.freeze([-1020,-600,-300,0]),
  // 1F stair (P1-30 p07): a 182 cm N-S strip east of the 門廳/梯廳; flight A runs south, a 120 cm half landing
  // ends at z=85, clear of the 2F flight that starts at z=90, flight B turns west and meets the unchanged 2F west landing at x=1031.
  // Riser/tread split and landing depth are estimates (推估); the 16+8 riser count keeps 24 risers / 420 cm.
  stair1F:Object.freeze({x0:1157,x1:1339,zStart:-305,landingZ0:-35,landingZ1:85,counts:[16,8],tread:18,westEnd:1031}),
  stair:Object.freeze({x0:960, turnX:1219, x1:1324, z0:-35, divider0:80, divider1:90, z1:197, endZ:212, tread:24, landing:120, counts:[24,16,16], firstTread:18}),
  // Lift shaft moved +45 cm south (was z 212..382): the 1F/4F drawings put it ~57 / ~31 cm further south, see 技術文件 (推估 centre z 342).
  lift:Object.freeze({x0:1157,x1:1337,z0:257,z1:427,doorZ0:302,doorZ1:382,doorX:1157,doorHeight:210,pit:180,car:[140,108,220]}),
  lobby:Object.freeze({x0:945,x1:1157,clear:200,z0:212,z1:739,depthParts:[205,32,290]}),
  // 1F plan (P1-30 p07): the 門廳/梯廳 is 212 wide and runs 840 from the north door (z=-340) to z=500. Rooms around it:
  // 管理室 619.5 x 451 west of it, 茶水間 (depth 168.5) and the 154-wide toilet south of the lift, a 48 pier, and a second
  // toilet east of the pier. Positions marked 推估 in the technical document are estimates.
  plan1F:Object.freeze({
    lobbyZ1:500, wall:15, ceilingH:406, lintel:210,
    westWall:Object.freeze({x0:930,x1:945,z0:-340}),
    office:Object.freeze({x0:649,x1:930,z0:70,z1:689.5,door:[670,760],window:[150,330],sill:100,head:220}),
    pantry:Object.freeze({x0:945,x1:1145,z0:500,z1:668.5,door:[975,1055],inner:[585,665]}),
    toilet:Object.freeze({x0:1160,x1:1314,z0:500,z1:676,pier:1362}),
    toiletE:Object.freeze({x0:1362,x1:1516,z0:370,z1:595,door:[1400,1480]}),
    block:Object.freeze({x0:1157,x1:1339,z0:427,z1:500})
  }),
  entrance:Object.freeze({west:820,north:-340,doorX0:1030,doorX1:1170,grade:-1065,streetZ:-1115})
});
export const CORE_WAYPOINTS=Object.freeze({
  lift4F:[1080,0,342],stair4F:[1000,0,212],
  lift1F:[1080,-1020,342],stair1F:[1248,-1020,-305],
  courtyard:[450,-1065,-850],guardroom:[235,-1065,-1140],frontGate:[-94,-1065,-1115]
});
// Solid pieces of the 1F rooms as {x0,x1,z0,z1,h0,h1,kind} (heights relative to the 1F floor). Doors are gaps with a lintel above.
export function plan1FSolids(){
  const P=CORE.plan1F,T=P.wall,H=P.ceilingH,L=P.lintel,o=P.office,q=P.pantry,t=P.toilet,e=P.toiletE,w=P.westWall,out=[];
  const add=(x0,x1,z0,z1,h0=0,h1=H,kind='wall')=>out.push({x0,x1,z0,z1,h0,h1,kind});
  // West wall of the 門廳/梯廳 with the 管理室 counter window.
  add(w.x0,w.x1,w.z0,o.window[0]);add(w.x0,w.x1,o.window[1],P.lobbyZ1);
  add(w.x0,w.x1,o.window[0],o.window[1],0,o.sill,'counter');add(w.x0,w.x1,o.window[0],o.window[1],o.head,H);
  add(w.x0,w.x1,P.lobbyZ1,o.z1+T);
  // 管理室
  add(o.x0-T,w.x1,o.z0-T,o.z0);add(o.x0-T,o.x0,o.z0-T,o.z1+T);
  add(o.x0-T,o.door[0],o.z1,o.z1+T);add(o.door[1],w.x1,o.z1,o.z1+T);add(o.door[0],o.door[1],o.z1,o.z1+T,L,H);
  // South end of the 梯廳 (z=500) with the 茶水間 door, and the solid strip under the lift.
  add(945,q.door[0],P.lobbyZ1-T,P.lobbyZ1);add(q.door[1],1157,P.lobbyZ1-T,P.lobbyZ1);
  add(q.door[0],q.door[1],P.lobbyZ1-T,P.lobbyZ1,L,H);
  add(P.block.x0,P.block.x1,P.block.z0,P.block.z1);
  // 茶水間 and the toilet south of the lift (door between them).
  add(w.x1,q.x1+T,q.z1,q.z1+T);add(q.x1,t.x0,P.lobbyZ1,q.inner[0]);add(q.x1,t.x0,q.inner[1],q.z1+T);
  add(q.x1,t.x0,q.inner[0],q.inner[1],L,H);
  add(q.x1,t.pier,t.z1,t.z1+T);add(t.x1,t.pier,P.lobbyZ1,t.z1+T);
  // Toilet east of the pier.
  add(e.x0,e.x1+T,e.z0-T,e.z0);add(e.x1,e.x1+T,e.z0-T,e.z1+T);
  add(e.x0,e.door[0],e.z1,e.z1+T);add(e.door[1],e.x1+T,e.z1,e.z1+T);add(e.door[0],e.door[1],e.z1,e.z1+T,L,H);
  return out;
}
export function resolveCore(config){
  return {...config,floorHeights:CORE.floorHeights,lift:{...CORE.lift,speed:config.lift.speed},stairs:CORE.stair};
}
// Every flight carries its axis: s0 = first nosing along the run, dir = +/-1, c0..c1 = width across the run.
export function coreFlights(floor){
  const y=CORE.floorHeights[floor],top=CORE.floorHeights[floor+1];
  if(top===undefined)return [];
  if(floor===0){
    const t=CORE.stair1F,rise=(top-y)/24,[na,nb]=t.counts;
    return [
      {axis:'z',s0:t.zStart,dir:1,c0:t.x0,c1:t.x1,risers:na,rise,tread:t.tread,y,
        xStart:t.x0,xEnd:t.x1,z0:t.zStart,z1:t.landingZ0},
      {axis:'x',s0:t.x0,dir:-1,c0:t.landingZ0,c1:t.landingZ1,risers:nb,rise,tread:t.tread,y:y+na*rise,
        xStart:t.x0,xEnd:t.westEnd,z0:t.landingZ0,z1:t.landingZ1}];
  }
  const s=CORE.stair, count=s.counts[floor], n=count/2, rise=(top-y)/count;
  const tread=s.tread;
  const start=s.turnX-(n-1)*tread;
  return [0,1].map(i=>({axis:'x',risers:n,rise,tread,y:y+i*n*rise,
    xStart:i?s.turnX:start,xEnd:i?start:s.turnX,
    z0:i?s.z0:s.divider1,z1:i?s.divider0:s.z1,
    s0:i?s.turnX:start,dir:i?-1:1,c0:i?s.z0:s.divider1,c1:i?s.divider0:s.z1}));
}
// Half landing between the two flights, with the sides that need a guard rail.
export function coreLanding(floor){
  const flights=coreFlights(floor);if(!flights.length)return null;
  const y=flights[1].y;
  if(floor===0){
    const t=CORE.stair1F;
    return {x0:t.x0,x1:t.x1,z0:t.landingZ0,z1:t.landingZ1,y,sides:[
      {run:'x',at:t.landingZ1-3,from:t.x0,to:t.x1-3},{run:'z',at:t.x1-3,from:t.landingZ0,to:t.landingZ1-3}]};
  }
  const s=CORE.stair;
  return {x0:s.turnX,x1:s.x1,z0:s.z0,z1:s.z1,y,sides:[
    {run:'x',at:s.z0+3,from:s.turnX,to:s.x1-3},{run:'x',at:s.z1-3,from:s.turnX,to:s.x1-3},
    {run:'z',at:s.x1-3,from:s.z0+3,to:s.z1-3}]};
}
// Walking route up one flight pair, bottom -> top, as [x,y,z]. Reverse it to go down.
// Floors 2F-4F start and end at the stair door (1000,*,212); 1F starts at the foot of the east-strip stair.
// Each flight is a ramp through the tread CENTRES at tread-top height, so at every tread centre y equals the
// tread top exactly (flightTreadTop checks it). The ramp spans the treads only (first nosing .. landing edge, the
// plan path is unchanged); it starts rise/2 above the floor and ends rise/2 below the landing, and a half-rise
// step (vertical, no horizontal length) joins it to the floor / landing level on each side.
const ramp=(a,P)=>{
  const s0=a.s0,s1=a.s0+a.dir*(a.risers-1)*a.tread,c=(a.c0+a.c1)/2,top=a.y+a.risers*a.rise,h=a.rise/2;
  return [P(...flightPoint(a,s0,c,a.y)),P(...flightPoint(a,s0,c,a.y+h)),
    P(...flightPoint(a,s1,c,top-h)),P(...flightPoint(a,s1,c,top))];
};
export function stairRoute(floor){
  const [a,b]=coreFlights(floor),top=CORE.floorHeights[floor+1],P=(x,y,z)=>[x,y,z];
  if(floor===0){
    const t=CORE.stair1F,zm=(t.landingZ0+t.landingZ1)/2,land=coreLanding(0).y,A=ramp(a,P),B=ramp(b,P);
    return [CORE_WAYPOINTS.stair1F,...A,P(A[3][0],land,zm),...B,P(1000,top,B[3][2]),P(1000,top,212)];
  }
  const za=(a.z0+a.z1)/2,zb=(b.z0+b.z1)/2,A=ramp(a,P),B=ramp(b,P);
  return [P(1000,a.y,212),...A,P(1270,b.y,za),P(1270,b.y,zb),...B,P(990,top,zb),P(990,top,143.5),P(1000,top,212)];
}
// Walker foot height on one flight at run position s (the tread top under the foot; floor/landing outside the treads).
export function flightTreadTop(a,s){
  const k=Math.floor((a.dir*(s-a.s0))/a.tread);
  return a.y+Math.max(0,Math.min(a.risers,k+1))*a.rise;
}
// Point on a flight: s along the run, c across it.
export const flightPoint=(a,s,c,y)=>a.axis==='z'?[c,y,s]:[s,y,c];

// Each component owns its geometry and can be replaced independently.
// 1F entry leaf. Estimated brushed bronze frame and opal panels (推估).
// Draw directly on the original leaf so both faces follow its hinge and camera fade.
function entranceFinish(T,base){
  if(typeof document==='undefined'||!T.CanvasTexture)return base;
  const canvas=document.createElement('canvas');
  canvas.width=420;canvas.height=690;
  const ctx=canvas.getContext?.('2d');
  if(!ctx)return base;
  const rect=(x,y,w,h,color)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h);};
  const sheen=ctx.createLinearGradient?.(0,0,420,100);
  if(!sheen?.addColorStop)return base;
  for(const [offset,color] of [[0,'#413632'],[.32,'#978776'],[.7,'#584941'],[1,'#352c28']])
    sheen.addColorStop(offset,color);
  rect(0,0,420,690,sheen);
  const glass=ctx.createLinearGradient(0,0,200,650);
  glass.addColorStop(0,'#b3c8c6');glass.addColorStop(.55,'#869c9c');glass.addColorStop(1,'#536461');
  for(const x of [25,218])for(const [y,h] of [[26,324],[390,236]]){
    rect(x-4,y-4,185,h+8,'#302d2b');rect(x,y,177,h,glass);
    rect(x+2,y+2,3,h-4,'#dee5dd');
  }
  rect(0,636,420,3,'#c6b59b');
  for(const y of [272,416])rect(378,y,29,18,'#2d2622');
  rect(387,262,13,183,'#c1a274');rect(387,262,4,183,'#fff1c8');
  const material=base.clone();
  material.color.set(0xffffff);
  material.map=new T.CanvasTexture(canvas);
  material.map.colorSpace=T.SRGBColorSpace;
  return material;
}

export function buildBuildingCore(T,parent,cx=0,cz=0,{shaft=true,doors=true,car=true,entrance=true,transparentShaft=true,detail=true,stairwell=transparentShaft}={}){
  const root=new T.Group();root.name='Building core';parent.add(root);
  const colors={tread:0xd3d1cb,nosing:0xa8a39a,slab:0xc9c8c3,rail:0x52656b,door:0x88999d,car:0xd9c4b2,wall:0xa6b8bd,room:0xcfc3ae};
  const materials=Object.fromEntries(Object.entries(colors).map(([k,color])=>[k,new T.MeshLambertMaterial(
    k==='wall'&&transparentShaft?{color,transparent:true,opacity:.23,depthWrite:false,side:T.DoubleSide}:{color})]));
  materials.car.emissive.setHex(0x4a4036); // the lit car interior
  const detailMaterials=detail?createDetailMaterials(T):null;
  if(detail){materials.lobbyDoor=materials.door;materials.door=detailMaterials.stainless;}
  const dummy=new T.Object3D(),doorGroups=[],shaftGroups=[];
  let carGroup=null;
  function component(name,fn){
    const group=new T.Group();group.name=name;root.add(group);
    const parts=new Map();
    function save(key){const a=parts.get(key)||[];a.push(dummy.matrix.clone());parts.set(key,a);}
    function box(key,x0,x1,y0,y1,z0,z1){
      if(x1<=x0||y1<=y0||z1<=z0)return;
      dummy.position.set((x0+x1)/2-cx,(y0+y1)/2,(z0+z1)/2-cz);
      dummy.rotation.set(0,0,0);dummy.scale.set(x1-x0,y1-y0,z1-z0);dummy.updateMatrix();save(key);
    }
    function rail(a,b,thick=4){
      const p=new T.Vector3(a[0]-cx,a[1],a[2]-cz),q=new T.Vector3(b[0]-cx,b[1],b[2]-cz),v=q.clone().sub(p);
      dummy.position.copy(p).addScaledVector(v,.5);
      dummy.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.clone().normalize());
      dummy.scale.set(thick,v.length(),thick);dummy.updateMatrix();save('rail');
    }
    fn(box,rail);
    for(const [key,matrices] of parts){
      const mesh=new T.InstancedMesh(new T.BoxGeometry(1,1,1),materials[key],matrices.length);
      matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));mesh.instanceMatrix.needsUpdate=true;
      mesh.name=name+' '+key;group.add(mesh);
    }
    return group;
  }
  const s=CORE.stair,l=CORE.lift;
  for(let f=0;f<4;f++){
    const y=CORE.floorHeights[f],top=CORE.floorHeights[f+1]??300;
    component((f+1)+'F 樓梯',(box,rail)=>{
      // West landing links both flights to the lobby.
      const start=f<3?coreFlights(f)[0].xStart:1051;
      box('slab',s.x0,start,y-14,y,s.divider1,s.endZ);
      const incoming=f>0?coreFlights(f-1)[1]:null;
      box('slab',s.x0,incoming?incoming.xEnd+incoming.tread:start+18,y-14,y,s.z0,s.divider0);
      box('slab',s.x0,start,y-14,y,s.divider0,s.divider1);
      if(f===3)return;
      const flights=coreFlights(f),land=coreLanding(f),mid=land.y;
      if(f===0)box('slab',CORE.stair1F.x0,CORE.stair1F.x1,y-14,y,-50,s.endZ);
      box('slab',land.x0,land.x1,mid-16,mid,land.z0,land.z1);
      for(const a of flights){
        const span=(s0,s1,y0,y1,c0,c1)=>{
          const lo=Math.min(s0,s1),hi=Math.max(s0,s1);
          if(a.axis==='z')box('tread',c0,c1,y0,y1,lo,hi);else box('tread',lo,hi,y0,y1,c0,c1);
        };
        for(let k=0;k<a.risers-1;k++){
          const x=a.s0+a.dir*k*a.tread,x2=x+a.dir*a.tread,yy=a.y+(k+1)*a.rise;
          span(x,x2,yy-18,yy,a.c0,a.c1);
          const edge=a.dir>0?x:x-2,n0=a.c0+2,n1=a.c1-2;
          if(a.axis==='z')box('nosing',n0,n1,yy,yy+0.4,edge,edge+2);else box('nosing',edge,edge+2,yy,yy+0.4,n0,n1);
        }
        const end=a.s0+a.dir*(a.risers-1)*a.tread;
        if(!detail)for(const c of [a.c0+3,a.c1-3]){
          rail(flightPoint(a,a.s0,c,a.y+95),flightPoint(a,end,c,a.y+a.risers*a.rise+95));
          for(let k=0;k<=3;k++){
            const t=k/3,xx=a.s0+(end-a.s0)*t,yy=a.y+a.risers*a.rise*t;
            rail(flightPoint(a,xx,c,yy),flightPoint(a,xx,c,yy+95),3);
          }
        }
      }
      if(detail)return;
      for(const sd of land.sides){
        const p=(v)=>sd.run==='x'?[v,mid+95,sd.at]:[sd.at,mid+95,v];
        rail(p(sd.from),p(sd.to));
      }
    });
    component((f+1)+'F 梯廳',box=>{
      box('slab',945,1157,y-14,y,212,f===0?CORE.plan1F.lobbyZ1:739);
      if(f)box('slab',1157,1339,y-14,y,l.z1+8,739);
      box('slab',1157,1339,y-14,y,212,l.z0);
    });
    shaftGroups.push(component((f+1)+'F 電梯',box=>{
      if(shaft){
        box('wall',1329,1337,y,top,l.z0,l.z1);
        box('wall',1157,1337,y,top,l.z0,l.z0+8);
        box('wall',1157,1337,y,top,l.z1-8,l.z1);
        box('wall',1157,1167,y,top,l.z0+8,l.doorZ0);
        box('wall',1157,1167,y,top,l.doorZ1,l.z1-8);
        box('wall',1157,1167,y+210,top,l.doorZ0,l.doorZ1);
      }
    }));
    if(doors){
      const left=component((f+1)+'F 電梯門左',box=>box('door',1155,1160,y,y+210,l.doorZ0,l.doorZ0+39));
      const right=component((f+1)+'F 電梯門右',box=>box('door',1155,1160,y,y+210,l.doorZ0+41,l.doorZ1));
      doorGroups.push([left,right]);
    }
  }
  component('1F 房間',(box)=>{
    const y=CORE.floorHeights[0],P=CORE.plan1F,o=P.office;
    box('slab',945,1157,y-14,y,-50,212);
    box('slab',o.x0-P.wall,945,y-14,y,o.z0-P.wall,o.z1+P.wall);
    box('slab',930,1160,y-14,y,P.lobbyZ1,P.pantry.z1+P.wall);
    box('slab',1145,P.toilet.pier,y-14,y,P.lobbyZ1,P.toilet.z1+P.wall);
    box('slab',P.toiletE.x0,P.toiletE.x1+P.wall,y-14,y,P.toiletE.z0-P.wall,P.toiletE.z1+P.wall);
    for(const r of plan1FSolids())box('room',r.x0,r.x1,y+r.h0,y+r.h1,r.z0,r.z1);
  });
  const callLamps=[],landingDigits=[];
  if(doors)for(let f=0;f<4;f++){
    const y=CORE.floorHeights[f],panel=new T.Group();root.add(panel);
    // Hall call strip (plate and display window come from the detail layer): two small arrow buttons, the lower one lights while called.
    const btnMat=new T.MeshPhongMaterial({color:0xcfd3d4,specular:0x9aa3a6,shininess:60});
    const up=new T.Mesh(new T.BoxGeometry(.8,3.4,3.4),btnMat);up.position.set(1154.2-cx,y+111,408-cz);panel.add(up);
    const lampMat=new T.MeshLambertMaterial({color:0xe5be6a,emissive:0x241700});
    const lamp=new T.Mesh(new T.BoxGeometry(.8,3.4,3.4),lampMat);
    lamp.position.set(1154.2-cx,y+104,408-cz);panel.add(lamp);callLamps.push(lampMat);
    // Landing indicator above each door, visible while waiting outside.
    const indicator=new T.Mesh(new T.BoxGeometry(4,22,32),new T.MeshLambertMaterial({color:0x202326}));
    indicator.position.set(1153-cx,y+244,342-cz);panel.add(indicator);
    const digitMat=new T.MeshLambertMaterial({color:0xffd36b,emissive:0xffa72b});
    const bars=[[0,15,13,3],[8,8,3,13],[8,-8,3,13],[0,-15,13,3],
      [-8,-8,3,13],[-8,8,3,13],[0,0,13,3]];
    const segments=bars.map(([z,h,w,ht])=>{
      const bar=new T.Mesh(new T.BoxGeometry(1,ht*.55,w*.55),digitMat);
      bar.position.set(1150-cx,y+244+h*.55,342+z*.55-cz);panel.add(bar);return bar;
    });
    landingDigits.push(segments);
    // Red LED floor display on the hall call panel: the same digit as the landing indicator and the car display.
    const ledMat=new T.MeshBasicMaterial({color:0xff2a1f});
    landingDigits.push(bars.map(([z,h,w,ht])=>{
      const bar=new T.Mesh(new T.BoxGeometry(.5,ht*.17,w*.17),ledMat);
      bar.position.set(1154.1-cx,y+125.5+h*.17,408+z*.17-cz);panel.add(bar);return bar;
    }));

  }
  if(car)carGroup=component('4F 車廂',box=>{
    box('car',1177,1317,-12,0,288,396);
    box('car',1310,1317,0,240,288,396);
    for(const z of [288,390])box('car',1177,1310,0,240,z,z+6);
    box('car',1177,1317,240,246,288,396);
    box('car',1177,1182,210,240,288,396);
    box('car',1177,1182,0,210,288,302);
    box('car',1177,1182,0,210,382,396);
  });
  const carDoors=[],digits=[];
  if(carGroup){
    for(const [z,sign] of [[288,-1],[342,1]]){
      const leaf=new T.Mesh(new T.BoxGeometry(3,210,54),materials.door);
      leaf.position.set(1177-cx,105,z+27-cz);carGroup.add(leaf);carDoors.push([leaf,z+27-cz,sign]);
      const seam=new T.Mesh(new T.BoxGeometry(1,198,1.5),materials.rail);
      seam.position.set(2,0,sign<0?26:-26);leaf.add(seam);
    }
    const plate=new T.Mesh(new T.BoxGeometry(2,26,34),materials.door);
    plate.position.set(1183-cx,225,342-cz);carGroup.add(plate);
    const lit=new T.MeshLambertMaterial({color:0xffd36b,emissive:0xffa72b});
    const bars=[[0,15,13,3],[8,8,3,13],[8,-8,3,13],[0,-15,13,3],
      [-8,-8,3,13],[-8,8,3,13],[0,0,13,3]];
    for(const [x,y,w,h] of bars){
      const bar=new T.Mesh(new T.BoxGeometry(1,h*.6,w*.6),lit);
      bar.position.set(1185-cx,225+y*.6,342-x*.6-cz);carGroup.add(bar);digits.push(bar);
    }
  }
  // 梯間 enclosure (main world only: world_core.html already draws these walls from the nav plan).
  // Dusk (0..1): the corridor and stair fixtures warm up and the unlit/emissive finishes dim with the evening sky.
  // Day (0) is exactly the original look. Called by the journey player each frame; no draw calls, no lights added.
  const duskBase=detail?{glow:detailMaterials.glow.color.clone(),ceil:detailMaterials.ceilingTile.color.clone(),
    emis:['wallTerrazzo','darkTerrazzo','floorTile'].map(k=>[detailMaterials[k],detailMaterials[k].emissive.clone()])}:null;
  const warm=new T.Color(0xffd9a0),dim=new T.Color(0x9a8f84);
  let duskNow=0;
  root.userData.setDusk=v=>{
    v=Math.max(0,Math.min(1,+v||0));if(!duskBase||Math.abs(v-duskNow)<.004)return;duskNow=v;
    detailMaterials.glow.color.copy(duskBase.glow).lerp(warm,v);
    detailMaterials.ceilingTile.color.copy(duskBase.ceil).lerp(dim,v);
    for(const [m,e] of duskBase.emis)m.emissive.copy(e).multiplyScalar(1-.55*v);
  };
  const stairEnclosure=stairwell?buildStairwell(T,root,CORE,coreFlights,cx,cz,{transparent:transparentShaft}):null;
  const coreDetail=detail?buildCoreDetail(T,root,cx,cz,{carGroup,materials:detailMaterials}):null;
  const digitSegments=[[],[1,2],[0,1,6,4,3],[0,1,6,2,3],[5,6,1,2]];
  function showFloor(floor){
    digits.forEach((bar,i)=>{bar.visible=digitSegments[floor+1]?.includes(i)??false;});
    landingDigits.forEach(bars=>bars.forEach((bar,i)=>{bar.visible=digitSegments[floor+1]?.includes(i)??false;}));
  }
  showFloor(3);

  if(entrance)component('1F 走道',box=>{
    const y=CORE.floorHeights[0];
    box('slab',820,930,y-15,y,-340,CORE.plan1F.office.z0-CORE.plan1F.wall);
    box('slab',945,CORE.stair1F.x1,y-15,y,-340,-50);
    for(let k=0;k<3;k++)box('tread',1030,1170,-1065+k*15,-1050+k*15,-490+k*50,-440+k*50);
    box('slab',1000,1200,-1080,-1065,-1115,-490);
    box('slab',-94,1100,-1080,-1065,-1210,-1020);
    box('slab',235,450,-1080,-1065,-950,-760);
  });
  const lobbyPivot=new T.Group();lobbyPivot.position.set(1030-cx,-1020,-340-cz);root.add(lobbyPivot);
  const lobbyLeaf=new T.Mesh(new T.BoxGeometry(140,230,4),entranceFinish(T,materials.lobbyDoor||materials.door));
  // Mirror the back UV so the pull remains on the latch side.
  const uv=lobbyLeaf.geometry.attributes.uv;
  for(let i=20;i<24;i++)uv.setX(i,1-uv.getX(i));
  lobbyLeaf.position.set(70,115,0);lobbyPivot.add(lobbyLeaf);
  root.userData.setLobbyOpen=amount=>{lobbyPivot.rotation.y=Math.PI/2*amount;};
  root.userData.setLobbyOpen(1);
  root.userData.setPlanView=on=>{
    const walk=root.children.find(o=>o.name==='1F 走道');
    if(walk)walk.visible=!on;
  };
  root.userData.car=carGroup;
  root.userData.detail=coreDetail;
  root.userData.stairEnclosure=stairEnclosure;
  // 外牆透明 / 核心筒 views make the enclosure translucent; the journey calls setStairFade(camera,targets) each frame.
  root.userData.setStairTransparent=on=>stairEnclosure?.setTransparent(on);
  root.userData.setStairFade=(camera,targets,now)=>stairEnclosure?.update(camera,targets,now);
  root.userData.setShaftVisible=visible=>shaftGroups.forEach(group=>{group.visible=visible;});
  root.userData.setLiftState=state=>{
    if(carGroup)carGroup.position.y=state.height-CORE.floorHeights[3];
    for(const [leaf,z,sign] of carDoors)leaf.position.z=z+sign*54*(state.moving?0:state.open);
    showFloor(state.floor);
    callLamps.forEach((mat,i)=>{const on=i===state.callFloor;
      mat.emissive.setHex(on?0xffb52b:0x241700);});
    doorGroups.forEach(([left,right],i)=>{
      const open=state.floor===i&&!state.moving?state.open:0;
      left.position.z=-40*open;right.position.z=40*open;
    });
  };
  return root;
}
