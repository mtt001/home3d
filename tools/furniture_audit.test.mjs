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
test('both dogs keep four contacts on bedding during breathing',{skip:!T},()=>{
  const seats=sofaSeats(items.find(i=>i.category==='daybed'));
  for(const [i,dog] of items.filter(i=>i.category==='dog').entries()){
    const {root,update}=makeDogRig(T,dog);
    root.position.y=seats[i].height;
    for(const [sofa,state] of [['sleep','down'],['watch','sit']]){
      for(let n=0;n<90;n++){
        update(.06,{sofa,state,speed:0});
        if(n<30||n%5)continue;
        root.updateMatrixWorld(true);
        for(const name of ['front-near','front-far','rear-near','rear-far']){
          const min=new T.Box3().setFromObject(root.getObjectByName(name+'-hip'),true).min.y;
          assert.ok(Math.abs(min-root.position.y)<.15,name+' '+min);
        }
      }
    }
  }
});
