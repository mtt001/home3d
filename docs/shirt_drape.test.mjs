import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {drape,drapePoint} from './shirt_drape.js';

test('upper cloth is flattened with a sloping shoulder',()=>{
  const q=drapePoint(.48,.65,.4);
  assert.ok(q[1]<.65 && q[2]<.4);
  assert.deepEqual(drapePoint(0,-.6,.4),[0,-.6,.4]);
});

test('sleeve narrowing preserves bare forearm and skin weights',
  {skip:!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE)},async()=>{
  const T=await import(pathToFileURL(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE).href);
  const p=[],n=[],w=[];
  for(let r=0;r<32;r++)for(let j=0;j<18;j++){
    const a=2*Math.PI*j/18;
    p.push(.55+.14*Math.cos(a),.7-r*.035,.14*Math.sin(a));
    n.push(Math.cos(a),0,Math.sin(a));w.push(1,0,0,0);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('normal',new T.Float32BufferAttribute(n,3));
  g.setAttribute('skinWeight',new T.Float32BufferAttribute(w,4));
  const before=g.attributes.position.array.slice();
  drape(T,g,[{name:'outfit-continuous-sleeve-l',vertexStart:0,vertexCount:32*18}]);
  assert.deepEqual(g.attributes.position.array.slice(20*18*3),before.slice(20*18*3));
  assert.deepEqual(g.attributes.skinWeight.array,new Float32Array(w));
  assert.notEqual(g.attributes.position.getX(8*18),before[8*18*3]);
  assert.ok([...g.attributes.normal.array].every(Number.isFinite));
});
