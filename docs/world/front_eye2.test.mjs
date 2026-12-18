import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {frontEye,EYE} from './layers/street_front_eye.js';
import {flattenDeckNormals} from './layers/roads.js';
const T=process.env.HOME3D_THREE_MODULE?await import(pathToFileURL(process.env.HOME3D_THREE_MODULE).href):null;
const t3=(name,fn)=>test(name,{skip:!T&&'Set HOME3D_THREE_MODULE to a Three.js module path'},fn);

const transform={gradeCm:-1065,altitude:100,worldToPlan:(x,z)=>[(x+4.56)*100,(z-25)*100+1850],planToWorld:(x,z)=>[x/100-4.56,(z-1850)/100+25]};
const ground=()=>100;

test('358巷 entrance: two tiled steps, a dark door in a stone frame and a hood, all on the lane side',()=>{
  const L=EYE.lane,kit=frontEye({ground,transform});
  const near=kit.items.filter(i=>i.c[0]>L.wallX-125&&i.c[0]<L.wallX+1&&i.c[2]>L.z0-20&&i.c[2]<L.z1+20);
  assert.ok(near.length>=18,'entrance parts '+near.length);
  const g=transform.gradeCm;
  const tops=near.map(i=>i.c[1]+i.s[1]/2-g);
  assert.ok(tops.some(h=>Math.abs(h-L.riser)<.6),'lower tread');
  assert.ok(tops.some(h=>Math.abs(h-L.landing)<.6),'landing');
  assert.ok(Math.max(...tops)>L.landing+L.door,'hood above the door');
  for(const i of near)assert.ok(i.c[0]+i.s[0]/2<=L.wallX+.01,'nothing inside the wall face');
  const lamp=near.filter(i=>i.lampHeight);
  assert.equal(lamp.length,1);assert.ok(lamp[0].lampHeight>0);
});

t3('the closed east bay is a real roller shutter: slats, bottom rail, guide channels, grime',()=>import('../storefronts.js').then(({buildStorefronts})=>{
  const had='document' in globalThis,prev=globalThis.document;
  globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>new Proxy({},{get:()=>()=>{},set:()=>true})})};
  try{
    const root=buildStorefronts(T,new T.Group(),0,0),found=[];
    root.traverse(o=>{if(!o.isInstancedMesh)return;const m=new T.Matrix4(),p=new T.Vector3(),q=new T.Quaternion(),s=new T.Vector3();
      for(let i=0;i<o.count;i++){o.getMatrixAt(i,m);m.decompose(p,q,s);if(Math.abs(p.x+0-(2122))<140&&p.z>1755&&p.z<1775&&s.x>=1)found.push({c:o.material.color.getHexString(),s:s.clone(),p:p.clone()});}});
    const slats=found.filter(f=>f.s.x===260&&f.s.y<4);
    assert.ok(slats.length>=45,'slat lines '+slats.length);
    assert.ok(new Set(slats.map(f=>f.c)).size>=3,'slat tones vary (face, highlight, shadow line)');
    assert.ok(found.some(f=>f.s.x>=262&&f.s.y>=6&&f.s.y<=8),'bottom rail');
    assert.equal(found.filter(f=>f.s.y>=230&&f.s.x<=10).length,4,'guide channels both sides');
    assert.ok(found.filter(f=>f.c==='55585a'&&f.s.z<1).length>=8,'grime streaks');
  }finally{if(had)globalThis.document=prev;else delete globalThis.document;}
}));

t3('road deck normals are flattened towards up while kerb faces keep theirs',()=>{
  const g=new T.BufferGeometry();
  g.setAttribute('normal',new T.Float32BufferAttribute([.3,.954,0, 0,-1,0, 1,0,0],3));
  flattenDeckNormals(g);
  const n=g.getAttribute('normal');
  assert.ok(n.getY(0)>.995,'deck nearly level');
  assert.equal(n.getY(1),-1);assert.equal(n.getX(2),1);
});
