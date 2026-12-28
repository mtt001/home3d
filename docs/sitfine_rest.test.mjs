import test from 'node:test';
import assert from 'node:assert/strict';
import {seatedRest} from './life_seated.js';

test('watching and listening begin with symmetric thighs and settle into distinct rests',()=>{
  const out=[[0,0,0],[0,0,0]];
  seatedRest(0,out);
  assert.equal(out[0][0],-out[1][0]);
  assert.deepEqual(out[0].slice(1),out[1].slice(1));
  const poses=[0,1,2,3].map(choice=>seatedRest(8,[[0,0,0],[0,0,0]],choice));
  assert.equal(new Set(poses.map(p=>JSON.stringify(p))).size,4);
  let last=seatedRest(0,out).map(p=>p.slice());
  for(let t=1/60;t<80;t+=1/60){
    seatedRest(t,out,2);
    for(let i=0;i<2;i++)assert.ok(Math.hypot(...out[i].map((x,j)=>x-last[i][j]))<.5);
    last=out.map(p=>p.slice());
  }
});
