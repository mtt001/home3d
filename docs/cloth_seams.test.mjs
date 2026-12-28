import test from 'node:test';
import assert from 'node:assert/strict';
import {sheet} from './life_chores_rig.js';

test('each garment panel has closed seams before it wraps around the arm',()=>{
  const out={position:[],index:[],color:[]};
  sheet(out,8,6,(u,v,p)=>{p[0]=u*20;p[1]=-v*40;p[2]=Math.sin(u*5);p[3]=.5;},false,1);
  const edges=new Map();
  for(let i=0;i<out.index.length;i+=3)for(let j=0;j<3;j++){
    const a=out.index[i+j],b=out.index[i+(j+1)%3],key=[Math.min(a,b),Math.max(a,b)].join(',');
    edges.set(key,(edges.get(key)||0)+1);
  }
  assert.ok([...edges.values()].every(n=>n===2),'every edge joins two faces');
});
