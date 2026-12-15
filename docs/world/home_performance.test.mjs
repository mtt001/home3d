import test from 'node:test';
import assert from 'node:assert/strict';
import {createHomePerformance} from './home_performance.js';

const T=process.env.HOME3D_THREE_MODULE?await import(process.env.HOME3D_THREE_MODULE):null;
const skip=!T&&'needs HOME3D_THREE_MODULE';
const colors=['#aa3322','#22aa33','#2233aa','#999999','#e0c080'];

function box(x,y,z,color,parent){
  const m=new T.Mesh(new T.BoxGeometry(10,10,10),new T.MeshLambertMaterial({color}));
  m.position.set(x,y,z);m.updateMatrix();parent.add(m);return m;
}
function setup(){
  const scene=new T.Scene();
  const furniture=new T.Group(),open=new T.Group(),lower=new T.Group(),shell=new T.Group();
  scene.add(furniture,open,lower,shell);
  for(let i=0;i<40;i++)box(i*3,0,0,colors[i%5],furniture);       // 40 furniture pieces, 5 colours
  for(let i=0;i<30;i++)box(i*3,0,50,colors[i%5],shell);          // fixed shell pieces
  const site=new T.Group();site.name='Site · shared plan coordinates';open.add(site);
  for(let i=0;i<60;i++)box(i*3,0,100,colors[i%5],site);           // yard pieces
  const gate=new T.Group();gate.userData.setGateOpen=()=>{};site.add(gate);
  for(let i=0;i<10;i++)box(i,0,150,colors[i%5],gate);             // fixed frame
  const pivot=new T.Group(),leaf=new T.Group();pivot.add(leaf);gate.add(pivot);
  for(let i=0;i<6;i++)box(i,0,160,colors[i%5],leaf);              // swinging leaf
  const glass=new T.Mesh(new T.BoxGeometry(5,5,5),new T.MeshLambertMaterial({color:'#88ccff',transparent:true,opacity:.3}));
  open.add(glass);
  const perf=createHomePerformance({THREE:T,scene,homeObjects:[furniture,shell],openRoot:open,lowerFloors:lower,furnitureRoot:furniture});
  const drawn=()=>{let n=0;scene.traverse(o=>{if(!o.isMesh)return;for(let p=o;p;p=p.parent)if(!p.visible)return;n++;});return n;};
  return {scene,perf,drawn,furniture,site,leaf};
}

test('colours merge: 140 opaque pieces draw in a handful of calls',{skip},()=>{
  const {perf,drawn}=setup();
  const before=drawn();
  perf.setWorld(true);
  assert.equal(before,40+30+60+10+6+1);
  assert.ok(drawn()<=14,'budget: <=14 draws, got '+drawn());   // 3 batches + 6 leaf + glass + slack
});

test('vertex colours keep every piece colour',{skip},()=>{
  const {scene,perf}=setup();perf.setWorld(true);
  const seen=new Set();
  scene.traverse(o=>{
    if(!o.isMesh||!o.visible||!o.material.vertexColors)return;
    const c=o.geometry.attributes.color.array;
    for(let i=0;i<c.length;i+=3)seen.add([c[i],c[i+1],c[i+2]].map(v=>v.toFixed(3)).join());
  });
  assert.equal(seen.size,colors.length);
});

test('orbit keeps batches, a furniture hit restores furniture only, keyboard restores all',{skip},()=>{
  const {perf,drawn}=setup();perf.setWorld(true);
  const batched=drawn();
  perf.beginEdit({type:'pointerdown',target:{tagName:'CANVAS'}});
  assert.equal(drawn(),batched,'orbiting the canvas keeps everything batched');
  perf.beginEdit({type:'furniture'});
  assert.ok(drawn()>=batched+39&&drawn()<=batched+45,'furniture pieces back, shell still batched: '+drawn());
  perf.beginEdit({type:'furniture'});
  const furnitureBack=drawn();
  assert.equal(drawn(),furnitureBack);
  perf.beginEdit({type:'keydown',target:{tagName:'BODY'}});
  assert.equal(drawn(),40+30+60+10+6+1);
});

test('outdoor journey batches the yard but keeps the gate leaf apart',{skip},()=>{
  const {perf,drawn,leaf}=setup();perf.setWorld(true);perf.setJourney('outdoor');
  assert.ok(drawn()<=12,'budget: <=12 draws outdoors, got '+drawn());
  let leafDrawn=0;leaf.traverse(o=>{if(o.isMesh&&o.visible)leafDrawn++;});
  assert.equal(leafDrawn,6);
  perf.setJourney(null);
});
