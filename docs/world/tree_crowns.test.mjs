import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {softenCrown} from './layers/trees.js';

const three=process.env.HOME3D_THREE_MODULE;
const load=()=>import(pathToFileURL(three));

test('leaf clumps are ruffled unevenly and lit as one rounded mass',{skip:!three},async()=>{
  const T=await load();
  const g=new T.IcosahedronGeometry(1,0);
  g.setAttribute('color',new T.Float32BufferAttribute(new Array(g.attributes.position.count*3).fill(.5),3));
  const count=g.attributes.position.count,before=g.attributes.position.array.slice();
  softenCrown(g,0,count);
  const p=g.attributes.position,n=g.attributes.normal,seen=new Map();
  assert.equal(p.count,count,'no new triangles');
  let moved=0;
  const top=[0,1,2].map(k=>Math.max(...before.filter((_,i)=>i%3===k)));
  for(let i=0;i<count;i++){
    const key=[0,1,2].map(k=>before[i*3+k].toFixed(4)).join();
    const now=[p.getX(i),p.getY(i),p.getZ(i),n.getX(i),n.getY(i),n.getZ(i)].map(v=>v.toFixed(5)).join();
    if(seen.has(key))assert.equal(now,seen.get(key),'shared corners stay joined and smooth');
    seen.set(key,now);
    for(let k=0;k<3;k++)assert.ok(Math.abs(p.array[i*3+k])<=top[k]+1e-5,'stays inside the measured crown');
    if(Math.hypot(p.getX(i)-before[i*3],p.getY(i)-before[i*3+1],p.getZ(i)-before[i*3+2])>.04)moved++;
  }
  assert.ok(moved>count/2,'outline is uneven');
});

