import * as shelterLib from '../shelter.js';
import {CORE} from '../../building_core.js';
import {FINISH} from '../../building_core_finish.js';
import {labelTexture} from './detail_kit.js';
import {duskEmissive,registerLamps,planLamp} from './dusk.js';

// Plan centimetres. Fittings absent from the plan sheets are estimates (推估).
// Detail dimensions for the 1F lobby plug-in are collected here.
export const LOBBY = Object.freeze({
  border: {w: 14, y0: .8, y1: 1.2, ring: {x: 1000, z: 420, half: 40, w: 5}},
  ceiling: {above: 406, xs: [1000,1075], zs: [260,340,440], size: [50,30], thick: 2},
  mailbox: {canopy: [948,967,200,204,392,485], slot: .5},
  notice: {x: 1146, z0: 435, z1: 498, y0: 120, y1: 205, frame: 3, cork: [125,200]},
  labels: Object.freeze({notice: '公佈欄'})
});

// Plan centimetres, shared with the building core. Boxes are instanced by finish.
export function lobbyLayout(){
  const floor=CORE.floorHeights[0],grade=CORE.entrance.grade,ZEND=CORE.plan1F.lobbyZ1;
  const boxes=[],pots=[];
  const box=(finish,x0,x1,y0,y1,z0,z1)=>boxes.push({finish,lo:[x0,y0,z0],hi:[x1,y1,z1]});
  function seat(x,z,y,axis=false){
    const b=(f,a,c,h,k,d,e)=>axis?box(f,x+48-e,x+48-d,y+h,y+k,z+a,z+c):box(f,x+a,x+c,y+h,y+k,z+d,z+e);
    b('wood',0,150,12,28,0,48);
    for(const a of [4,138])for(const d of [4,38])b('metal',a,a+7,0,14,d,d+7);
    b('fabric',4,146,28,43,2,45);b('fabric',4,146,40,75,0,9);
    for(const a of [0,141])b('fabric',a,a+9,28,56,0,48);
    for(const a of [50,98])b('seam',a,a+1,43,44,10,43);
  }
  function plant(x,y,z){pots.push([x,y,z]);}
  // The diagonal terrazzo floor of the 1F lobby is drawn by the core finish layer (building_core_finish.js).
  // Timber feature wall and a compact concierge counter on the east side.
  // Timber wall starts south of the lift call button (shaft moved +45 cm, so z 435 instead of 390).
  box('wood',1152,1156,floor+8,floor+245,435,ZEND);
  for(let z=438;z<ZEND;z+=9)box('slat',1149,1152,floor+12,floor+240,z,z+2);
  box('wood',1105,1147,floor+1,floor+96,396,480);
  box('stone',1099,1149,floor+96,floor+101,392,484);
  box('metal',1103,1148,floor+2,floor+9,398,478);
  box('metal',1124,1138,floor+101,floor+104,410,433);
  box('screen',1133,1137,floor+104,floor+126,407,435);
  seat(1100,494,floor+1,true);
  plant(1124,floor+1,470);
  plant(970,floor+1,405);
  // Wall-mounted mailbox bank above the planter line.
  // (west wall of the 梯廳, south of the 管理室 counter window; mirrored about the lobby centre, x'=2097-x)
  for(let z=392;z<ZEND-8;z+=78){
    box('metal',1120,1146,floor+251,floor+255,z,z+28);
    box('lamp',1122,1144,floor+249,floor+251,z+2,z+26);
  }
  // North guardhouse, looking south. Furniture positions estimated (推估).
  plant(263,grade+12,-1510);
  box('wood',44,184,grade+95,grade+99,-1410,-1378);
  for(const x of [48,176])box('metal',x,x+4,grade+12,grade+95,-1410,-1378);
  box('screen',46,66,grade+99,grade+125,-1390,-1385);
  box('fabric',112,156,grade+52,grade+60,-1484,-1440);
  box('fabric',112,156,grade+60,grade+102,-1488,-1482);
  box('metal',129,139,grade+12,grade+52,-1468,-1458);
  // --- Detail plug-in (HOME3D-LOBBY-1F) ---
  const L=LOBBY,b=L.border,r=b.ring;
  // Inlaid border along the west, south and east edges, plus a square medallion.
  box('border',945,945+b.w,floor+b.y0,floor+b.y1,212,ZEND);
  box('border',945+b.w,1152,floor+b.y0,floor+b.y1,ZEND-b.w,ZEND);
  box('border',1152-b.w,1152,floor+b.y0,floor+b.y1,435,ZEND-b.w);
  for(const [x0,x1,z0,z1] of [[r.x-r.half,r.x+r.half,r.z-r.half,r.z-r.half+r.w],[r.x-r.half,r.x+r.half,r.z+r.half-r.w,r.z+r.half],
    [r.x-r.half,r.x-r.half+r.w,r.z-r.half+r.w,r.z+r.half-r.w],[r.x+r.half-r.w,r.x+r.half,r.z-r.half+r.w,r.z+r.half-r.w]])
    box('border',x0,x1,floor+b.y0,floor+b.y1,z0,z1);
  box('border',r.x-12,r.x+12,floor+b.y0,floor+b.y1,r.z-12,r.z+12);
  box('tileLight',r.x-7,r.x+7,floor+b.y1,floor+b.y1+.2,r.z-7,r.z+7);
  // Flush ceiling panels under the next floor's slab.
  const c=L.ceiling,ceil=floor+c.above;
  for(const x of c.xs)for(const z of c.zs){
    box('metal',x,x+c.size[0],ceil-c.thick,ceil,z,z+c.size[1]);
    box('lamp',x+3,x+c.size[0]-3,ceil-c.thick-.6,ceil-c.thick,z+3,z+c.size[1]-3);
  }
  // P1-30 p.7. Keep the original door opening and stair axis. Trim sizes 推估.
  // The canopy must remain visible when the exterior shell is culled.
  const {doorX0:left,doorX1:right,north}=CORE.entrance;
  const trim=(key,x0,x1,h0,h1,z0,z1)=>box(key,x0,x1,floor+h0,floor+h1,z0,z1);
  // Close the exposed gap above and beside the leaf. Nothing crosses the swing.
  const west=CORE.west, ceiling=CORE.plan1F.ceilingH;
  // The stone facing stands just proud of the lower-floor wall behind it (face at north+8): in the same plane the two
  // fought for depth and showed blocky patches inside the lobby.
  const facing=north+8.2;
  trim('stone',west,left-13,0,254,north,facing);
  trim('stone',west,right,270,ceiling,north,facing);
  trim('stone',west,left-20,254,270,north,facing);
  for(const h of [9,96])trim('metal',west,left-13,h,h+6,north+8,north+9);
  for(let h=270;h<ceiling;h+=46)
    trim('border',west,right,h,h+.65,north+8,north+8.4);
  for(const x of [west+56,left,right-44])
    trim('border',x,x+.6,270,ceiling,north+8,north+8.3);
  trim('stone',left-20,right+20,254,266,north-110,facing);
  trim('metal',left-24,right+24,266,270,north-114,north+8);
  boxes.at(-1).entryRoof=true;
  trim('slat',left-21,right+21,257,260,north-111,north-110);
  trim('metal',left-20,right+20,250,254,north-110,north-105);
  for(const x of [left+24,right-24]){
    trim('metal',x-9,x+9,252,254,north-72,north-54);
    trim('lamp',x-7,x+7,251,252,north-70,north-56);
  }
  for(const x of [left-13,right]){
    trim('stone',x,x+13,0,254,north-5,facing);
    trim('metal',x,x+13,0,14,north-6,north+9);
    trim('metal',x+3,x+10,230,254,north-95,north-5);
    for(const h of [65,130,195])trim('border',x,x+13,h,h+.8,north-5.5,north-5);
  }
  trim('metal',left,right,230.1,254,north-4,north+6);
  for(const h of [64,129,194])trim('border',west,left-13,h,h+.6,north-.4,north);
  for(let h=270;h<ceiling;h+=46)trim('border',west,right,h,h+.6,north-.4,north);
  trim('slat',left,right,235,237,north-5,north-4);
  // Continue the dark terrazzo inlay along the entrance hall.
  trim('metal',951,956,.65,.85,north+1,211);
  trim('metal',959,960,.65,.85,north+1,211);
  // Stone return under the first flight.
  const stair=CORE.stair1F;
  for(let i=0;i<9;i++){
    const z=north+i*48;
    for(let x=stair.x0;x<stair.x1;x+=46)
      trim((i+x)%3?'tileLight':'stone',x+.3,Math.min(x+45.7,stair.x1),0,.6,z+.3,Math.min(z+47.7,stair.landingZ1));
  }
  trim('metal',stair.x0-3,stair.x0,0,.75,north+1,stair.landingZ1);
  const face=ZEND-CORE.plan1F.wall;
  // Warm stone courses and recessed panel trim at the far end of the hall.
  for(let k=0;k<4;k++){
    const a=945+k*52;
    trim('stone',a,a+51.5,215,ceiling,face-.8,face);
  }
  for(let h=245;h<ceiling;h+=48)trim('border',945,1152,h,h+.6,face-1,face-.8);
  const [p0,p1]=CORE.plan1F.pantry.door;
  for(const [a,b] of [[945,p0],[p1,1152]]){
    for(const [h,k] of [[0,10],[95,100]])trim('metal',a,b,h,k,face-1,face);
  }
  for(const x of [p0-5,p1])trim('metal',x,x+5,0,214,face-3,face);
  trim('metal',p0,p1,210,214,face-3,face);
  // Five columns and five rows inset within the original 87 x 93 cm case.
  const m=LOBBY.mailbox.canopy;
  box('metal',m[0],m[1],floor+m[2],floor+m[3],m[4],m[5]);
  trim('metal',945,959,107,200,395,482);
  trim('lamp',962,965,199,200,398,479);
  for(let i=0;i<5;i++)for(let j=0;j<5;j++){
    const z=396.5+i*17,h=108.5+j*18;
    trim((i+j)%2?'mail2':'mail',959,962,h,h+17,z,z+16);
    trim('screen',962,962.4,h+12,h+13.5,z+2,z+14);
    trim('metal',962,963,h+13.5,h+14,z+1.6,z+14.4);
    trim('paper',962,962.3,h+5,h+8,z+2,z+9);
    trim('metal',962,962.7,h+5,h+7,z+12,z+14);
  }
  const n=L.notice,nz=(n.z0+n.z1)/2,nk=(n.z1-n.z0)/108;
  box('wood',n.x,n.x+n.frame,floor+n.y0,floor+n.y1,n.z0,n.z1);
  box('cork',n.x-1.5,n.x,floor+n.cork[0],floor+n.cork[1],n.z0+5,n.z1-5);
  for(const [dz,w,y,h] of [[-42,26,170,22],[-8,22,150,28],[22,30,172,20],[44,20,140,25],[-30,22,136,24],[10,26,125+2,18]])
    box('paper',n.x-2.2,n.x-1.5,floor+y,floor+y+h,nz+dz*nk-w*nk/2,nz+dz*nk+w*nk/2);
  for(const [dz,y] of [[-42,190],[-8,176],[22,189],[44,163],[-30,158],[10,142]])
    box('metal',n.x-2.7,n.x-2.2,floor+y,floor+y+2,nz+dz*nk-1,nz+dz*nk+1);
  // 管理室 counter window onto the 梯廳 (CORE.plan1F.office.window): shelf and mullion on the lobby side.
  const ow=CORE.plan1F.office,wz=ow.window;
  box('stone',945,963,floor+ow.sill,floor+ow.sill+4,wz[0],wz[1]);
  box('metal',945,947,floor+ow.sill+4,floor+ow.head,(wz[0]+wz[1])/2-2,(wz[0]+wz[1])/2+2);
  return {boxes,pots};
}

export function lobbyLayer(){
  return {
    id:'home-lobby',minDist:0,maxDist:35,
    region:({transform:t})=>{
      const a=t.planToWorld(-10,-1610),b=t.planToWorld(1160,740);
      return [{key:'lobby',bounds:[a[0],a[1],b[0],b[1]]}];
    },
    build(context){
      const {THREE:T,transform:t}=context;
      const group=new T.Group(),[x,z]=t.planToWorld(0,0);
      group.position.set(x,t.altitude-t.gradeCm/100,z);group.scale.setScalar(.01);
      const finishes={...FINISH.palette.lobby}; // shared finishes module (building_core_finish.js)
      const materials={};
      for(const [key,color] of Object.entries(finishes))
        materials[key]=new T.MeshLambertMaterial({color,...(key==='lamp'?{emissive:0xffad59,emissiveIntensity:1.2}:{}),
          ...(['tile','tileLight','wood','stone','fabric'].includes(key)?{emissive:0x402611,emissiveIntensity:.15}:{})});
      const {boxes,pots}=lobbyLayout(),cube=new T.BoxGeometry(1,1,1),dummy=new T.Object3D();
      for(const key of Object.keys(finishes)){
        const parts=boxes.filter(b=>b.finish===key);
        if(!parts.length)continue;
        const mesh=new T.InstancedMesh(cube,materials[key],parts.length);
        parts.forEach(({lo,hi},i)=>{
          dummy.position.set(...lo.map((v,k)=>(v+hi[k])/2));
          dummy.scale.set(...lo.map((v,k)=>hi[k]-v));dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);
        });
        mesh.name='lobby '+key;
        group.add(mesh);
        // Evening: ceiling panels glow at dusk.
        if(key==='lamp')duskEmissive(mesh,materials.lamp,1.2,3.4);
      }
      // Soft warm floor pools (shared sky draws; no extra draw calls).
      const c0=LOBBY.ceiling,fl=CORE.floorHeights[0],ceilY=fl+c0.above-c0.thick;
      const lamps=[];
      for(const x of c0.xs)for(const z of c0.zs)lamps.push(planLamp(t,x+c0.size[0]/2,ceilY-1,z+c0.size[1]/2,fl+1,2.4));
      for(let z=392;z<CORE.plan1F.lobbyZ1-8;z+=78)lamps.push(planLamp(t,1133,fl+249,z+15,fl+1,1.6));
      group.userData.unregisterLamps=registerLamps(context,lamps);
      group.userData.lamps=lamps;
      const plantGeos=[new T.CylinderGeometry(17,12,30,10),new T.CylinderGeometry(2,3,50,6),new T.IcosahedronGeometry(1,1)];
      const plantMats=[new T.MeshLambertMaterial({color:0x987553}),new T.MeshLambertMaterial({color:0x776448}),new T.MeshLambertMaterial({color:0x527a50})];
      const plantParts=plantGeos.map((g,i)=>new T.InstancedMesh(g,plantMats[i],pots.length*(i===2?5:1)));
      let leaf=0;
      pots.forEach(([x,y,z],i)=>{
        for(let k=0;k<2;k++){
          dummy.position.set(x,y+(k?50:15),z);dummy.scale.set(1,1,1);dummy.rotation.set(0,0,0);
          dummy.updateMatrix();plantParts[k].setMatrixAt(i,dummy.matrix);
        }
        for(let j=0;j<5;j++){
          const a=j*Math.PI*2/5;
          dummy.position.set(x+12*Math.cos(a),y+69+(j%2)*10,z+12*Math.sin(a));
          dummy.scale.set(10,22,10);dummy.rotation.set(.3*Math.sin(a),0,.3*Math.cos(a));
          dummy.updateMatrix();plantParts[2].setMatrixAt(leaf++,dummy.matrix);
        }
      });
      plantParts.forEach(m=>group.add(m));
      const plates=[];
      for(const [text,x,y,z,w,h,ry] of [
        [LOBBY.labels.notice,LOBBY.notice.x-.6,fl+LOBBY.notice.y1+9,(LOBBY.notice.z0+LOBBY.notice.z1)/2,56,14,-Math.PI/2]]){
        const map=labelTexture(T,text);
        if(!map)continue;
        const plate=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map}));
        plate.position.set(x,y,z);plate.rotation.y=ry;plate.name='plate '+text;group.add(plate);plates.push(plate);
      }
      const {lo,hi}=boxes.find(b=>b.entryRoof);
      group.userData.unregisterShelter=shelterLib.registerPlanRoof?.(context,{
        c:lo.map((v,i)=>(v+hi[i])/2),s:lo.map((v,i)=>hi[i]-v)
      });
      group.userData.plates=plates;
      return group;
    },
    dispose(group){
      group.userData.unregisterShelter?.(); group.userData.unregisterLamps?.();

      const gs=new Set(),ms=new Set();
      group.traverse(o=>{if(o.isMesh){gs.add(o.geometry);ms.add(o.material);o.material.map?.dispose?.();}});
      gs.forEach(g=>g.dispose());ms.forEach(m=>m.dispose());
    }
  };
}
