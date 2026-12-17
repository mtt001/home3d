import {CORE} from '../../building_core.js';
import {duskEmissive,registerLamps,planLamp} from './dusk.js';

// Plan centimetres. Finishes, fittings and dimensions absent from the plan
// are estimates (推估). P1-30 p10 supplies the 4F plan reference.
// Stone surround of the 1F lift doors (HOME3D-LOBBY-1F). The opening is
// z 302..382 x 1157, 210 high (shaft moved +45 cm to the drawing position); jambs stay clear of the call bezel (z>=390) and
// the landing indicator above the door (x 1151..1155, y 213..235, z 326..358).
export const LIFT_FRAME = Object.freeze({x0: 1148, x1: 1157, jamb: 7, head: [210, 222], band: [236, 246],
  indicator: [326, 358], sill: 1.5, doorZ: [302, 382]});
export function landingLayout(core, units) {
  const boxes=[], entrances=[];
  const box=(finish,x0,x1,y0,y1,z0,z1,estimated=true,mode='all')=>{
    if(x1<=x0||y1<=y0||z1<=z0)throw Error('Invalid landing box');
    boxes.push({finish,lo:[x0,y0,z0],hi:[x1,y1,z1],estimated,mode});
  };
  const tileArea=(x0,x1,z0,z1,y)=>{
    box('grout',x0,x1,y+.02,y+.25,z0,z1);
    for(let x=x0,i=0;x<x1;x+=50,i++)for(let z=z0,j=0;z<z1;z+=50,j++){
      const r=Math.min(x+50,x1),s=Math.min(z+50,z1);
      if(r-x>1&&s-z>1)box((i+j)%4===0?'tileLight':'tile',
        x+.35,r-.35,y+.25,y+.65,z+.35,s-.35);
    }
  };
  const glyphs={
    '1':[1,2],'2':[0,1,6,4,3],'3':[0,1,6,2,3],'4':[5,6,1,2],F:[0,5,6,4]
  };
  // Seven-segment characters on the south face of a shaft wall plate.
  const segments=[[2,20,12,2],[14,10,2,10],[14,0,2,10],[2,-2,12,2],
    [0,0,2,10],[0,10,2,10],[2,9,12,2]];
  function label(f,y){
    box('metal',1175,1215,y+145,y+181,382,385);
    for(const [ch,x] of [[String(f+1),1180],['F',1198]]){
      for(const n of glyphs[ch]){
        const [a,b,w,h]=segments[n];
        box('ink',x+a,x+a+w,y+154+b,y+154+b+h,385,385.5);
      }
    }
  }
  // Each face uses screen-right coordinates. From the north, screen-right
  // points west, so the glyphs must be laid out in decreasing plan X.
  function faceBox(finish,u0,u1,y0,y1,z0,z1,rightward,origin){
    const a=origin+rightward*u0,b=origin+rightward*u1;
    box(finish,Math.min(a,b),Math.max(a,b),y0,y1,z0,z1);
  }
  function arrow(y,z0,z1,rightward,origin){
    const b=(u0,u1,h0,h1)=>faceBox('ink',u0,u1,y+h0,y+h1,z0,z1,rightward,origin);
    b(0,18,7,11);
    // Stepped arrowhead points right on the sign face.
    for(let i=0;i<4;i++)b(18+i*3,21+i*3,1+i*2,17-i*2);
  }
  function stairPlaque(f,y){
    box('metal',1208,1274,y+100,y+146,209,212);
    for(const [ch,u] of [[String(f+1),7],['F',33]]){
      for(const n of glyphs[ch]){
        const [a,b,w,h]=segments[n],scale=1.25;
        faceBox('ink',u+a*scale,u+(a+w)*scale,y+111+b*scale,
          y+111+(b+h)*scale,208.5,209,-1,1274);
      }
    }
    box('metal',1278,1326,y+155,y+181,209,212);
    box('green',1280,1324,y+157,y+179,208,209);
    arrow(y+158,207.5,208,-1,1320);
  }
  for(let f=0;f<4;f++){
    const y=CORE.floorHeights[f];
    // 1F lobby tiles already belong to lobby.js.
    tileArea(945,1157,212,f===0?390:739,y);
    if(f){tileArea(1157,1339,CORE.lift.z1+8,739,y);tileArea(1157,1339,212,CORE.lift.z0,y);}
    if(f===3){
      // Short 4F approach from the core slab to the A/B entrance walls.
      box('base',945,1339,y-14,y,739,820);
      // Narrow ceiling supports carry the flush fittings without closing
      // the overview of the fourth floor.
      for(const [x0,x1,z] of [[945,1157,235],[945,1157,470],
        [945,1157,655],[1157,1339,545]])
        box('base',x0,x1,y+280,y+294,z,z+22);
      tileArea(945,1339,739,820,y);
    }
    // Flush fittings meet the underside of the next core slab.
    const ceiling= f<3 ? CORE.floorHeights[f+1]-14 : y+280;
    for(const [x,z] of [[1005,235],[1040,470],[1040,655],[1235,545]]){
      // Lobby fittings are already supplied by lobby.js.
      if(f===0&&(x<1157&&z>=390||x>=1157&&z>=CORE.lift.z1))continue;
      box('metal',x,x+42,ceiling-2,ceiling,z,z+22);
      box('lamp',x+2,x+40,ceiling-2.6,ceiling-2,z+2,z+20);
    }
    // The core already has an operative call button. Add only its bezel.
    box('metal',1155,1157,y+99,y+131,390,408);
    // Stair wall sconces face the stair landing, clear of the flights.
    box('metal',1174,1204,y+140,y+166,209,212);
    box('lamp',1177,1201,y+144,y+162,208,209);
    label(f,y);
    if(f===0){
      const F=LIFT_FRAME,[z0,z1]=F.doorZ,[h0,h1]=F.head;
      box('stone',F.x0,F.x1,y,y+F.band[1],z0-F.jamb,z0);
      box('stone',F.x0,F.x1,y,y+F.band[1],z1,z1+F.jamb);
      box('stone',F.x0,F.x1,y+h0,y+h1,z0,F.indicator[0]);
      box('stone',F.x0,F.x1,y+h0,y+h1,F.indicator[1],z1);
      box('stone',F.x0,F.x1,y+F.band[0],y+F.band[1],z0,z1);
      box('stone',F.x0,F.x1,y,y+F.sill,z0,z1);
    }
    // Green exit luminaire on the south shaft wall.
    box('metal',1240,1296,y+183,y+207,427,430);
    box('green',1242,1294,y+185,y+205,430,431);
    arrow(y+186,431,431.5,-1,1290);
    stairPlaque(f,y);
  }
  const unitDoor=(id,unit,index,axis,side)=>{
    const o=unit?.openings.find(v=>v.wall===index&&v.type==='door');
    const w=unit?.walls[index];
    if(!o||!w)throw Error('Missing '+id+' entrance');
    const dx=w.b[0]-w.a[0],dz=w.b[1]-w.a[1],len=Math.hypot(dx,dz);
    const a=[w.a[0]+dx*o.offset/len,w.a[1]+dz*o.offset/len];
    const b=[w.a[0]+dx*(o.offset+o.width)/len,w.a[1]+dz*(o.offset+o.width)/len];
    addDoor(id,a,b,axis,side,w.t/2,o.top);
  };
  // Local u runs along the opening, v points out toward the common landing.
  function addDoor(id,a,b,axis,side,half,height){
    entrances.push({id,a,b,estimated:id!=='4C'});
    const y=CORE.floorHeights[3],u0=axis==='x'?a[1]:a[0],u1=axis==='x'?b[1]:b[0];
    const low=Math.min(u0,u1),high=Math.max(u0,u1),plane=axis==='x'?a[0]:a[1];
    const part=(finish,l,r,bottom,top,v0,v1)=>{
      const p=plane+side*v0,q=plane+side*v1;
      if(axis==='x')box(finish,Math.min(p,q),Math.max(p,q),y+bottom,y+top,l,r);
      else box(finish,l,r,y+bottom,y+top,Math.min(p,q),Math.max(p,q));
    };
    const mode=id==='4C'?'tower':'all';
    // C's exterior shell reaches x=960.2. Mount its leaf on that face.
    const face=half+.05;
    const emit=(finish,l,r,bottom,top,v0,v1)=>{
      part(finish,l,r,bottom,top,v0,v1);
      boxes[boxes.length-1].mode=mode;
      boxes[boxes.length-1].entryTrim=finish!=='mat';
    };
    emit('door',low+1,high-1,.8,height-1,face,face+3);
    emit('metal',low-3,low+2,0,height+4,face+3,face+6);
    emit('metal',high-2,high+3,0,height+4,face+3,face+6);
    emit('metal',low+2,high-2,height,height+4,face+3,face+6);
    // Raised wood panels leave a clear stile for the handle.
    for(const [bottom,top] of [[18,89],[125,height-15]])
      emit('wood',low+8,high-22,bottom,top,face+3,face+4);
    emit('metal',high-12,high-7,93,119,face+3,face+5);
    emit('handle',high-20,high-7,103,106,face+5,face+9);
    emit('mat',low-2,high+2,.7,1.3,face+8,face+48);
  }
  // Estimated 4F perimeter infill for the tower view. The leaves sit on
  // the landing face of these walls. Trim corners to avoid coincident faces.
  box('wall',937.5,952.5,0,280,700,812.5,true,'tower');
  box('wall',937.5,1346.5,0,280,812.5,827.5,true,'tower');
  box('wall',1331.5,1346.5,0,280,520,812.5,true,'tower');
  const a=units.units4.find(u=>u.id==='4A'),b=units.units4.find(u=>u.id==='4B');
  unitDoor('4A',a,1,'z',-1);
  unitDoor('4B',b,0,'x',1);
  const c=core.entry4C;
  addDoor('4C',[c.x,c.z0],[c.x,c.z1],'x',1,7.5,205);
  return {boxes,entrances};
}

// Keep door leaves, jambs and handles together, without fading lights or the lift panel.
export const DOOR_GLASS_OPACITY=.25;
const glassState=new WeakMap();
export function applyDoorGlass(material,on){
  const wanted=!!on;
  if((glassState.get(material)??false)===wanted&&glassState.has(material))return;
  glassState.set(material,wanted);
  material.transparent=wanted;material.opacity=wanted?DOOR_GLASS_OPACITY:1;
  material.depthWrite=!wanted;material.needsUpdate=true;
}
export function landingLayer({model,isTowerMode=()=>false,isDoorGlass=()=>false}){
  let units=null,loading=false,current=null;
  return {
    id:'home-landings',minDist:0,maxDist:35,
    region:({transform:t})=>{
      current?.userData.setTowerMode(isTowerMode());
      if(current)for(const m of current.userData.doorMaterials)applyDoorGlass(m,isDoorGlass());
      const a=t.planToWorld(940,-50),b=t.planToWorld(1340,825);
      return [{key:'landings',bounds:[a[0],a[1],b[0],b[1]]}];
    },
    build(context){
      const {THREE:T,transform:t}=context;
      if(!units){
        if(!loading){
          loading=true;
          fetch(new URL('../../floor4_units.json',import.meta.url))
            .then(r=>{if(!r.ok)throw Error('4F units unavailable');return r.json();})
            .then(data=>{units=data;})
            .catch(error=>{console.error('Landing data unavailable',error);loading=false;});
        }
        return null;
      }
      const {boxes}=landingLayout(model.buildingCore,units);
      const group=new T.Group(),[x,z]=t.planToWorld(0,0);
      group.position.set(x,t.altitude-t.gradeCm/100,z);group.scale.setScalar(.01);
      const colors={grout:0x897c6d,tile:0xc5b49b,tileLight:0xd2c2aa,base:0xb5a694,
        metal:0x60574b,lamp:0xffd39a,ink:0xffffff,green:0x197548,
        door:0x493128,wood:0x78513a,handle:0xc0a879,mat:0x62574a,wall:0xcdbba5,stone:0xe0cba7};
      const cube=new T.BoxGeometry(1,1,1),dummy=new T.Object3D();
      const tower=new T.Group();group.add(tower);
      const doorMaterials=group.userData.doorMaterials=[];
      group.userData.setTowerMode=on=>{tower.visible=!!on;};
      group.userData.setTowerMode(isTowerMode());
      for(const mode of ['all','tower'])for(const entryTrim of [false,true])for(const [finish,color] of Object.entries(colors)){
        const parts=boxes.filter(b=>b.finish===finish&&b.mode===mode&&!!b.entryTrim===entryTrim);
        if(!parts.length)continue;
        const mat=new T.MeshLambertMaterial({color,
          ...(finish==='lamp'?{emissive:0xffad59,emissiveIntensity:1.2}:{}),
          ...(finish==='green'?{emissive:0x12532c,emissiveIntensity:.7}:{})});
        const mesh=new T.InstancedMesh(cube,mat,parts.length);
        parts.forEach(({lo,hi},i)=>{
          dummy.position.set(...lo.map((v,k)=>(v+hi[k])/2));
          dummy.scale.set(...lo.map((v,k)=>hi[k]-v));dummy.updateMatrix();
          mesh.setMatrixAt(i,dummy.matrix);
        });
        mesh.instanceMatrix.needsUpdate=true;(mode==='tower'?tower:group).add(mesh);
        if(finish==='lamp')duskEmissive(mesh,mat,1.2,3.4);
        if(finish==='green')duskEmissive(mesh,mat,.7,1.3);
        if(entryTrim){
          if(mesh.userData)mesh.userData.unitDoor=true;
          doorMaterials.push(mat);
          mesh.onBeforeRender=()=>applyDoorGlass(mat,isDoorGlass());
        }
      }
      // Floor pools under the ceiling fittings of each landing (shared sky draws).
      const lamps=boxes.filter(b=>b.finish==='lamp'&&b.hi[2]-b.lo[2]>10&&b.hi[0]-b.lo[0]>20)
        .map(b=>{const y=[...CORE.floorHeights].reverse().find(f=>f<=b.lo[1]);
          return planLamp(t,(b.lo[0]+b.hi[0])/2,b.lo[1],(b.lo[2]+b.hi[2])/2,(y??0)+1,2.2);});
      group.userData.lamps=lamps;
      group.userData.unregisterLamps=registerLamps(context,lamps);
      current=group;
      return group;
    },
    dispose(group){
      if(current===group)current=null;
      group.userData.unregisterLamps?.();
      const geometries=new Set(),materials=new Set();
      group.traverse(o=>{if(o.isMesh){geometries.add(o.geometry);materials.add(o.material);}});
      geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());
    }
  };
}
