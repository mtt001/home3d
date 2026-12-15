import {CORE} from '../../building_core.js';

// Plan centimetres. Finishes, fittings and dimensions absent from the plan
// are estimates (推估). P1-30 p10 supplies the 4F plan reference.
export function landingLayout(core, units) {
  const boxes=[], entrances=[];
  const box=(finish,x0,x1,y0,y1,z0,z1,estimated=true)=>{
    if(x1<=x0||y1<=y0||z1<=z0)throw Error('Invalid landing box');
    boxes.push({finish,lo:[x0,y0,z0],hi:[x1,y1,z1],estimated});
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
  for(let f=0;f<4;f++){
    const y=CORE.floorHeights[f];
    // 1F lobby tiles already belong to lobby.js.
    tileArea(945,1157,212,f===0?390:739,y);
    tileArea(1157,1339,390,739,y);
    if(f===3){
      // Short 4F approach from the core slab to the A/B entrance walls.
      box('base',945,1339,y-14,y,739,820);
      // Estimated ceiling slab above the 4F common landing.
      box('base',945,1157,y+280,y+294,212,390);
      box('base',945,1339,y+280,y+294,390,820);
      tileArea(945,1339,739,820,y);
    }
    // Flush fittings meet the underside of the next core slab.
    const ceiling= f<3 ? CORE.floorHeights[f+1]-14 : y+280;
    for(const [x,z] of [[1005,235],[1040,470],[1040,655],[1235,545]]){
      // Lobby fittings are already supplied by lobby.js.
      if(f===0&&x<1157&&z>=390)continue;
      box('metal',x,x+42,ceiling-2,ceiling,z,z+22);
      box('lamp',x+2,x+40,ceiling-2.6,ceiling-2,z+2,z+20);
    }
    // The core already has an operative call button. Add only its bezel.
    box('metal',1155,1157,y+99,y+131,345,363);
    // Stair wall sconces face the stair landing, clear of the flights.
    box('metal',1174,1204,y+140,y+166,209,212);
    box('lamp',1177,1201,y+144,y+162,208,209);
    label(f,y);
    // Green exit luminaire on the south shaft wall.
    box('metal',1240,1296,y+183,y+207,382,385);
    box('green',1242,1294,y+185,y+205,385,386);
    box('ink',1250,1266,y+189,y+201,386,386.5);
    box('ink',1271,1285,y+193,y+197,386,386.5);
    box('ink',1281,1285,y+189,y+201,386,386.5);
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
    // Leaf stays within the opening; casing sits on the landing face.
    part('door',low+1,high-1,.8,height-1,-2,2);
    part('metal',low-3,low+2,0,height+4,half,half+3);
    part('metal',high-2,high+3,0,height+4,half,half+3);
    part('metal',low+2,high-2,height,height+4,half,half+3);
    part('metal',high-12,high-7,93,119,2,4);
    part('handle',high-20,high-7,103,106,4,8);
    part('mat',low-2,high+2,.7,1.3,half+5,half+48);
  }
  const a=units.units4.find(u=>u.id==='4A'),b=units.units4.find(u=>u.id==='4B');
  unitDoor('4A',a,1,'z',-1);
  unitDoor('4B',b,0,'x',1);
  const c=core.entry4C;
  addDoor('4C',[c.x,c.z0],[c.x,c.z1],'x',1,7.5,205);
  return {boxes,entrances};
}

export function landingLayer({model}){
  let units=null,loading=false;
  return {
    id:'home-landings',minDist:0,maxDist:35,
    region:({transform:t})=>{
      const a=t.planToWorld(940,-50),b=t.planToWorld(1340,825);
      return [{key:'landings',bounds:[a[0],a[1],b[0],b[1]]}];
    },
    build({THREE:T,transform:t}){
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
        metal:0x60574b,lamp:0xffd39a,ink:0xfff4d5,green:0x197548,
        door:0x493128,handle:0xc0a879,mat:0x62574a};
      const cube=new T.BoxGeometry(1,1,1),dummy=new T.Object3D();
      for(const [finish,color] of Object.entries(colors)){
        const parts=boxes.filter(b=>b.finish===finish);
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
        mesh.instanceMatrix.needsUpdate=true;group.add(mesh);
      }
      return group;
    },
    dispose(group){
      const geometries=new Set(),materials=new Set();
      group.traverse(o=>{if(o.isMesh){geometries.add(o.geometry);materials.add(o.material);}});
      geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());
    }
  };
}
