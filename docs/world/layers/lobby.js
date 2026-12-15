import {CORE} from '../../building_core.js';

// Plan centimetres, shared with the building core. Boxes are instanced by finish.
export function lobbyLayout(){
  const floor=CORE.floorHeights[0],grade=CORE.entrance.grade;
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
  box('grout',945,1157,floor+.05,floor+.35,212,739);
  for(let x=945;x<1157;x+=53)for(let z=212;z<739;z+=50)
    box(((Math.round((x-945)/53)+Math.round((z-390)/50))%3===0)?'tileLight':'tile',
      x+.35,Math.min(x+53,1157)-.35,floor+.35,floor+.8,z+.35,Math.min(z+50,739)-.35);
  // Timber feature wall and a compact concierge counter on the east side.
  box('wood',1152,1156,floor+8,floor+245,390,739);
  for(let z=393;z<739;z+=9)box('slat',1149,1152,floor+12,floor+240,z,z+2);
  box('wood',1105,1147,floor+1,floor+96,396,480);
  box('stone',1099,1149,floor+96,floor+101,392,484);
  box('metal',1103,1148,floor+2,floor+9,398,478);
  box('metal',1124,1138,floor+101,floor+104,410,433);
  box('screen',1133,1137,floor+104,floor+126,407,435);
  seat(1100,494,floor+1,true);
  plant(1124,floor+1,688);
  plant(970,floor+1,405);
  // Wall-mounted mailbox bank above the planter line.
  box('metal',1134,1149,floor+107,floor+200,645,732);
  for(let z=648;z<729;z+=20)for(let h=110;h<196;h+=21){
    box('mail',1131,1134,floor+h,floor+h+19,z,z+18);
    box('metal',1130,1131,floor+h+13,floor+h+14,z+3,z+14);
  }
  for(let z=405;z<730;z+=78){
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
  box('screen',180,184,grade+99,grade+125,-920,-893);
  box('fabric',70,110,grade+40,grade+48,-916,-874);
  box('fabric',66,74,grade+45,grade+81,-916,-874);
  box('metal',84,94,grade+1,grade+40,-901,-889);
  box('lamp',45,125,grade+250,grade+254,-925,-895);
  plant(35,grade+1,-785);
  return {boxes,pots};
}

export function lobbyLayer({scene,cx,cy}={}){
  return {
    id:'home-lobby',minDist:0,maxDist:35,
    region:({transform:t})=>{
      const a=t.planToWorld(-10,-960),b=t.planToWorld(1160,740);
      return [{key:'lobby',bounds:[a[0],a[1],b[0],b[1]]}];
    },
    build({THREE:T,transform:t}){
      const group=new T.Group(),[x,z]=t.planToWorld(0,0);
      group.position.set(x,t.altitude-t.gradeCm/100,z);group.scale.setScalar(.01);
      const finishes={grout:0x897c6d,tile:0xc5b49b,tileLight:0xd2c2aa,wood:0x94643e,
        slat:0xbf8e5c,stone:0xe0cba7,metal:0x60574b,fabric:0x668379,seam:0x455e57,
        mail:0xb9a589,screen:0x344b4b,wall:0xcdbb9d,glass:0x9ab5b0,lamp:0xffd39a};
      const materials={};
      for(const [key,color] of Object.entries(finishes))
        materials[key]=new T.MeshLambertMaterial({color,...(key==='lamp'?{emissive:0xffad59,emissiveIntensity:1.2}:{}),
          ...(key==='glass'?{transparent:true,opacity:.22,depthWrite:false}:{}),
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
        group.add(mesh);
      }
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
      group.userData.restore=()=>restored.forEach(([o,i,m])=>{o.setMatrixAt(i,m);o.instanceMatrix.needsUpdate=true;});
      return group;
    },
    dispose(group){
      group.userData.restore?.();
      const gs=new Set(),ms=new Set();
      group.traverse(o=>{if(o.isMesh){gs.add(o.geometry);ms.add(o.material);}});
      gs.forEach(g=>g.dispose());ms.forEach(m=>m.dispose());
    }
  };
}
