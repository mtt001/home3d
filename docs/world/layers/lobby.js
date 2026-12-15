import {CORE} from '../../building_core.js';
import {labelTexture} from './detail_kit.js';
import {duskEmissive,registerLamps,planLamp} from './dusk.js';

// Plan centimetres. Fittings absent from the plan sheets are estimates (推估).
// Detail dimensions for the 1F lobby plug-in are collected here.
export const LOBBY = Object.freeze({
  border: {w: 14, y0: .8, y1: 1.2, ring: {x: 1000, z: 420, half: 40, w: 5}},
  ceiling: {above: 406, xs: [1000,1075], zs: [260,340,440], size: [50,30], thick: 2},
  mailbox: {canopy: [948,967,200,204,392,485], slot: .5},
  notice: {x: 1146, z0: 435, z1: 498, y0: 120, y1: 205, frame: 3, cork: [125,200]},
  window: {x: 214, mullions: [-913,-880], y0: 85, y1: 245, shelf: [220,226,88,92,-945,-850]},
  labels: Object.freeze({notice: '公佈欄', office: '管理室'})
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
  // Tile joints expose a continuous darker bed. The path through the centre stays clear.
  box('grout',945,1157,floor+.05,floor+.35,212,ZEND);
  for(let x=945;x<1157;x+=53)for(let z=212;z<ZEND;z+=50)
    box(((Math.round((x-945)/53)+Math.round((z-390)/50))%3===0)?'tileLight':'tile',
      x+.35,Math.min(x+53,1157)-.35,floor+.35,floor+.8,z+.35,Math.min(z+50,ZEND)-.35);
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
  box('metal',948,959,floor+107,floor+200,395,482);
  for(let z=398;z<479;z+=20)for(let h=110;h<196;h+=21){
    box('mail',959,962,floor+h,floor+h+19,z,z+18);
    box('metal',962,963,floor+h+13,floor+h+14,z+3,z+14);
  }
  for(let z=392;z<ZEND-8;z+=78){
    box('metal',1120,1146,floor+251,floor+255,z,z+28);
    box('lamp',1122,1144,floor+249,floor+251,z+2,z+26);
  }
  // The core's solid guardroom block is replaced by a glazed, furnished room.
  box('grout',0,220,grade+.05,grade+.4,-950,-760);
  for(let x=0;x<220;x+=44)for(let z=-950;z< -760;z+=38)
    box('tile',x+.35,x+43.65,grade+.4,grade+.8,z+.35,Math.min(z+38,-760)-.35);
  box('wall',0,10,grade,grade+260,-950,-760);
  box('wall',0,220,grade,grade+90,-950,-942);
  box('glass',10,212,grade+90,grade+245,-950,-946);
  box('wall',0,220,grade,grade+260,-768,-760);
  for(const z of [-950,-846,-800,-766])box('metal',212,220,grade,grade+255,z,z+5);
  box('wall',212,220,grade,grade+85,-945,-847);
  box('glass',214,218,grade+85,grade+245,-945,-847);
  box('glass',214,218,grade+8,grade+235,-841,-768);
  box('metal',212,220,grade+245,grade+260,-950,-760);
  box('metal',211,220,grade+105,grade+110,-811,-805);
  box('wood',160,209,grade+1,grade+94,-932,-852);
  box('stone',155,211,grade+94,grade+99,-935,-850);
  box('screen',176,180,grade+99,grade+125,-872,-852); // monitor off to his side (z -872..-852) so he stays visible from the path
  box('fabric',70,110,grade+40,grade+48,-916,-874);
  box('fabric',66,74,grade+45,grade+81,-916,-874);
  box('metal',84,94,grade+1,grade+40,-901,-889);
  box('lamp',45,125,grade+250,grade+254,-925,-895);
  plant(35,grade+1,-785);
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
  // Mailbox bank: alternating door colours, slots, and a top canopy.
  const m=L.mailbox.canopy;box('metal',m[0],m[1],floor+m[2],floor+m[3],m[4],m[5]);
  for(let z=398,i=0;z<479;z+=20,i++)for(let h=110,j=0;h<196;h+=21,j++){
    if((i+j)%2)box('mail2',962,962.2,floor+h+1,floor+h+18,z+1,z+17);
    box('screen',961.9,962.5,floor+h+14,floor+h+16,z+3,z+15);
  }
  // Notice board with cork, pinned sheets and a name plate.
  const n=L.notice,nz=(n.z0+n.z1)/2,nk=(n.z1-n.z0)/108;
  box('wood',n.x,n.x+n.frame,floor+n.y0,floor+n.y1,n.z0,n.z1);
  box('cork',n.x-1.5,n.x,floor+n.cork[0],floor+n.cork[1],n.z0+5,n.z1-5);
  for(const [dz,w,y,h] of [[-42,26,170,22],[-8,22,150,28],[22,30,172,20],[44,20,140,25],[-30,22,136,24],[10,26,125+2,18]])
    box('paper',n.x-2.2,n.x-1.5,floor+y,floor+y+h,nz+dz*nk-w*nk/2,nz+dz*nk+w*nk/2);
  for(const [dz,y] of [[-42,190],[-8,176],[22,189],[44,163],[-30,158],[10,142]])
    box('metal',n.x-2.7,n.x-2.2,floor+y,floor+y+2,nz+dz*nk-1,nz+dz*nk+1);
  // Service counter shelf and window mullions of the 管理室 (glazing already above).
  const w=L.window,s=w.shelf;
  box('stone',s[0],s[1],grade+s[2],grade+s[3],s[4],s[5]);
  for(const z of w.mullions)box('metal',w.x-1,w.x+5,grade+w.y0,grade+w.y1,z,z+4);
  box('metal',w.x-1,w.x+5,grade+w.y0-3,grade+w.y0,-945,-847);
  // 管理室 counter window onto the 梯廳 (CORE.plan1F.office.window): shelf and mullion on the lobby side.
  const ow=CORE.plan1F.office,wz=ow.window;
  box('stone',945,963,floor+ow.sill,floor+ow.sill+4,wz[0],wz[1]);
  box('metal',945,947,floor+ow.sill+4,floor+ow.head,(wz[0]+wz[1])/2-2,(wz[0]+wz[1])/2+2);
  return {boxes,pots};
}

export function lobbyLayer({scene,cx,cy}={}){
  return {
    id:'home-lobby',minDist:0,maxDist:35,
    region:({transform:t})=>{
      const a=t.planToWorld(-10,-960),b=t.planToWorld(1160,740);
      return [{key:'lobby',bounds:[a[0],a[1],b[0],b[1]]}];
    },
    build(context){
      const {THREE:T,transform:t}=context;
      const group=new T.Group(),[x,z]=t.planToWorld(0,0);
      group.position.set(x,t.altitude-t.gradeCm/100,z);group.scale.setScalar(.01);
      const finishes={grout:0x897c6d,tile:0xc5b49b,tileLight:0xd2c2aa,wood:0x94643e,
        slat:0xbf8e5c,stone:0xe0cba7,metal:0x60574b,fabric:0x668379,seam:0x455e57,
        mail:0xb9a589,screen:0x344b4b,wall:0xcdbb9d,glass:0x9ab5b0,lamp:0xffd39a,
        border:0x7e6c57,mail2:0xa38f74,cork:0xb98d5b,paper:0xf0ead8};
      const materials={};
      for(const [key,color] of Object.entries(finishes))
        materials[key]=new T.MeshLambertMaterial({color,...(key==='lamp'?{emissive:0xffad59,emissiveIntensity:1.2}:{}),
          ...(key==='glass'?{transparent:true,opacity:.22,depthWrite:false}:{}),
          ...(['tile','tileLight','wood','stone','fabric'].includes(key)?{emissive:0x402611,emissiveIntensity:.15}:{})});
      const floor=CORE.floorHeights[0],grade=CORE.entrance.grade;
      const {boxes,pots}=lobbyLayout(),cube=new T.BoxGeometry(1,1,1),dummy=new T.Object3D();
      for(const key of Object.keys(finishes)){
        const parts=boxes.filter(b=>b.finish===key);
        if(!parts.length)continue;
        const mesh=new T.InstancedMesh(cube,materials[key],parts.length);
        parts.forEach(({lo,hi},i)=>{
          dummy.position.set(...lo.map((v,k)=>(v+hi[k])/2));
          dummy.scale.set(...lo.map((v,k)=>hi[k]-v));dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);
        });
        group.add(mesh);
        // Evening: ceiling panels glow and the 管理室 window turns warm.
        if(key==='lamp')duskEmissive(mesh,materials.lamp,1.2,3.4);
        if(key==='glass'){
          const g=materials.glass;g.emissive.setHex(0xffb35c);
          duskEmissive(mesh,g,0,.45,e=>{g.opacity=.22+.08*e;}); // warm tint only: the lit interior (desk lamp, 管理員) must still read
        }
      }
      // Soft warm floor pools (shared sky draws; no extra draw calls).
      const c0=LOBBY.ceiling,fl=CORE.floorHeights[0],ceilY=fl+c0.above-c0.thick;
      const lamps=[];
      for(const x of c0.xs)for(const z of c0.zs)lamps.push(planLamp(t,x+c0.size[0]/2,ceilY-1,z+c0.size[1]/2,fl+1,2.4));
      for(let z=392;z<CORE.plan1F.lobbyZ1-8;z+=78)lamps.push(planLamp(t,1133,fl+249,z+15,fl+1,1.6));
      lamps.push(planLamp(t,85,grade+249,-910,grade+1,2.4));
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
      // The existing core represents the guardroom as one solid instance.
      // Hide only that instance while the furnished room is loaded.
      const restored=[];
      scene?.traverse(o=>{
        if(!o.isInstancedMesh||o.name!=='1F 走道 wall')return;
        const m=new T.Matrix4();
        for(let i=0;i<o.count;i++){
          o.getMatrixAt(i,m);const e=m.elements;
          if(Math.abs(e[12]-(110-cx))>.01||Math.abs(e[13]+935)>.01||Math.abs(e[14]-(-855-cy))>.01)continue;
          restored.push([o,i,m.clone()]);
          o.setMatrixAt(i,m.clone().scale(new T.Vector3(0,0,0)));o.instanceMatrix.needsUpdate=true;
        }
      });
      // Canvas name plates (no photo textures): 公佈欄 over the board, 管理室 under the guardroom roof.
      const plates=[];
      for(const [text,x,y,z,w,h,ry] of [
        [LOBBY.labels.notice,LOBBY.notice.x-.6,floor+LOBBY.notice.y1+9,(LOBBY.notice.z0+LOBBY.notice.z1)/2,56,14,-Math.PI/2],
        [LOBBY.labels.office,228.6,grade+247,-860,86,22,Math.PI/2]]){
        const map=labelTexture(T,text);
        if(!map)continue;
        const plate=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map}));
        plate.position.set(x,y,z);plate.rotation.y=ry;plate.name='plate '+text;group.add(plate);plates.push(plate);
      }
      group.userData.plates=plates;
      group.userData.restore=()=>restored.forEach(([o,i,m])=>{o.setMatrixAt(i,m);o.instanceMatrix.needsUpdate=true;});
      return group;
    },
    dispose(group){
      group.userData.unregisterLamps?.();
      group.userData.restore?.();
      const gs=new Set(),ms=new Set();
      group.traverse(o=>{if(o.isMesh){gs.add(o.geometry);ms.add(o.material);o.material.map?.dispose?.();}});
      gs.forEach(g=>g.dispose());ms.forEach(m=>m.dispose());
    }
  };
}
