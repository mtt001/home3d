import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {captureFurniture,audit} from './furniture_audit.mjs';
import {foldingChair} from '../docs/folding_chair.js';
import {makeDogRig} from '../docs/dog_rig.js';
import {sofaSeats} from '../docs/dog_sofa.js';
const path=process.env.HOME3D_THREE_MODULE;
const T=path&&await import(pathToFileURL(path));
const items=JSON.parse(readFileSync(new URL('../docs/model.json',import.meta.url))).furniture;
test('audit checks strict 1 cm in all axes and reports unsupported heights',()=>{
  const row=(id,x,y)=>{const b=[x,y,0,x+4,y+6,4];return {id,b,parts:[b]};};
  const {pairs,raised}=audit([row('a',0,0),row('b',3,1),row('c',5,2)]);
  assert.deepEqual(pairs,[['b','c',2]]);
  assert.deepEqual(raised,[['c',2]]);
});
test('foldchair feet reach floor and rotated chair clears daybed',{skip:!T},()=>{
  const f=items.find(i=>i.category==='foldchair'),bed=items.find(i=>i.category==='daybed');
  const box=(w,h,d,c,x,y,z)=>{
    const mesh=new T.Mesh(new T.BoxGeometry(w,h,d));
    mesh.position.set(x,y,z);return mesh;
  };
  const chair=new T.Group();
  foldingChair(T,chair,box,f.w,f.d,f.h);
  chair.rotation.y=-f.angle;chair.position.set(f.x,0,f.y);
  const mattress=box(bed.w,bed.h,bed.d,null,bed.x,bed.h/2,bed.y);
  const data=captureFurniture(T,[f,bed],new Map([[f.id,chair],[bed.id,mattress]]));
  assert.equal(data[0].parts.filter(p=>Math.abs(p[1])<.01).length,4);
  assert.ok(data[0].b[3]<data[1].b[0]);
  assert.deepEqual(audit(data).raised,[]);
});
test('both dogs rest on the bedding while breathing: four paws sitting, the lower pair asleep on their side',{skip:!T},()=>{
  const seats=sofaSeats(items.find(i=>i.category==='daybed'));
  for(const [i,dog] of items.filter(i=>i.category==='dog').entries()){
    const {root,update}=makeDogRig(T,dog);
    root.position.y=seats[i].height;
    for(const [sofa,state] of [['sleep','down'],['watch','sit']]){
      for(let n=0;n<90;n++){
        update(.06,{sofa,state,speed:0});
        if(n<30||n%5)continue;
        root.updateMatrixWorld(true);
        // Sitting keeps all four paws on the cushion. Asleep on her side (owner 12/21) the legs
        // lie sideways above it and the flank rests on it; no leg may sink below it.
        let touching=0;
        for(const name of ['front-near','front-far','rear-near','rear-far']){
          const min=new T.Box3().setFromObject(root.getObjectByName(name+'-hip'),true).min.y;
          assert.ok(min-root.position.y>-.15,name+' sinks '+min);
          if(Math.abs(min-root.position.y)<.15)touching++;
          else assert.equal(sofa,'sleep',name+' '+min);
        }
        if(sofa==='sleep'){
          // Lying on her side the flank carries her: the dog's lowest point sits on the cushion.
          const low=new T.Box3().setFromObject(root,true).min.y-root.position.y;
          assert.ok(Math.abs(low)<1,'asleep body rests on the cushion '+low);
        }else assert.equal(touching,4,sofa+' contacts '+touching);
      }
    }
  }
});

import * as dining from '../docs/dining_placement.js';
import * as roomsPhoto from '../docs/rooms_photo.js';
test('rendered dining furniture clears all four former contacts including stroller grip',{skip:!T},()=>{
  const html=readFileSync(new URL('../docs/index.html',import.meta.url),'utf8');
  const body=html.slice(html.indexOf('function makeFurniture(f)'),html.indexOf('const furnRoot ='));
  // Exercise the actual chair, cabinet, desk, wall art and stroller builders.
  const box=(w,h,d,color,x,y,z)=>{
    const mesh=new T.Mesh(new T.BoxGeometry(w,h,d));
    mesh.position.set(x,y,z);return mesh;
  };
  const build=new Function('THREE','M','FCOL','box','makeR1Shelf','makeWindowFurniture','roomsPhoto',
    body+';return makeFurniture;')(T,{}, {},box,()=>null,()=>false,{...roomsPhoto,refineRoomItem:(three,g,f)=>roomsPhoto.refineRoomItem(three,g,f,{merge:false})});
  const room=items.filter(f=>f.id.startsWith('餐廳-')||['書桌-1','客廳掃描-9'].includes(f.id)).map(f=>({...f}));
  const measure=()=>{
    const groups=new Map(room.map(f=>{
      const g=build(f);
      g.position.set(f.x,f.elev||0,f.y);g.rotation.y=-f.angle;
      return [f.id,g];
    }));
    return captureFurniture(T,room,groups);
  };
  assert.equal(audit(measure()).pairs.length,4);
  dining.placeDining?.(room);
  const placed=measure();
  assert.deepEqual(audit(placed).pairs,[]);
  const cart=placed.find(f=>f.id==='餐廳-5').b;
  assert.ok(Math.abs(cart[1])<.01 && cart[5]<683 && cart[2]>560 && cart[3]<640);
});

// The two chairs are drawn by rooms_photo in place of the page's block chairs: measure what is drawn.
test('the drawn desk chair and folding chair clear the desk, the washer, the walls and their neighbours',{skip:!T},()=>{
  const model=JSON.parse(readFileSync(new URL('../docs/model.json',import.meta.url)));
  const plain=color=>new T.MeshLambertMaterial({color});
  const drawn=id=>{
    const f=items.find(i=>i.id===id),g=new T.Group();
    g.add(new T.Mesh(new T.BoxGeometry(f.w,6,f.d),plain('#884422')));
    assert.ok(roomsPhoto.refineRoomItem(T,g,f,{merge:false}));
    assert.ok(g.children.length>8,id+': the new shape, piece by piece');
    g.position.set(f.x,f.elev||0,f.y);g.rotation.y=-f.angle;
    return [f,g];
  };
  const block=(id,x,y,w,d,h,angle=0,elev=0)=>{
    const g=new T.Group(),m=new T.Mesh(new T.BoxGeometry(w,h,d),plain('#888888'));
    m.position.y=h/2;g.add(m);g.position.set(x,elev,y);g.rotation.y=-angle;
    return [{id,elev},g];
  };
  const solids=['書桌-1','陽台-5','玄關-4','玄關-2','餐廳-4','客廳-4'].map(id=>{
    const f=items.find(i=>i.id===id);return block(id,f.x,f.y,f.w,f.d,f.h,f.angle||0,f.elev||0);
  });
  model.walls.forEach((w,i)=>solids.push(block('wall'+i,(w.x0+w.x1)/2,(w.y0+w.y1)/2,Math.hypot(w.x1-w.x0,w.y1-w.y0),w.t,w.h,
    Math.atan2(w.y1-w.y0,w.x1-w.x0))));
  const chairs=['客廳掃描-5','客廳掃描-9'].map(drawn);
  for(const chair of chairs){
    const all=[chair,...solids,...chairs.filter(c=>c!==chair)];
    const data=captureFurniture(T,all.map(a=>a[0]),new Map(all.map(([f,g])=>[f.id,g])));
    const hits=audit(data).pairs.filter(p=>p[0]===chair[0].id||p[1]===chair[0].id);
    assert.deepEqual(hits,[],chair[0].id);
  }
});
