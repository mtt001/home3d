import test from 'node:test';
import assert from 'node:assert/strict';
import {looksFixture} from './looks_fixture.mjs';
test('standing trouser centers follow the hip–ankle line', {skip:!process.env.THREE_MODULE},async()=>{
 const {T,point,part,joint}=await looksFixture();
 for(const side of ['l','r']){
  const hip=joint('upperleg.'+side),knee=joint('lowerleg.'+side),ankle=joint('foot.'+side);
  const line=y=>hip.x+(ankle.x-hip.x)*(y-hip.y)/(ankle.y-hip.y);
  assert.ok(Math.abs(knee.x-line(knee.y))<.006,'bone alignment');
  const p=part('continuous-trouser-'+side);let max=0;
  for(let r=12;r<=20;r++){
   const c=new T.Vector3();for(let j=0;j<18;j++)c.add(point(p.vertexStart+r*18+j));c.multiplyScalar(1/18);
   max=Math.max(max,Math.abs(c.x-line(c.y)));
  }
  console.log(side,'maximum centerline offset',max.toFixed(4));
  assert.ok(max<.012,'cloth bows away from the bone line');
  const kneeRing=Array.from({length:18},(_,j)=>point(p.vertexStart+15*18+j).x);
  const center=kneeRing.reduce((a,b)=>a+b/18,0);
  const inside=side==='l'?center-Math.min(...kneeRing):Math.max(...kneeRing)-center;
  console.log(side,'inner knee radius',inside.toFixed(4));
  assert.ok(inside>.20,'cloth leaves room on the inner knee');
 }
});
