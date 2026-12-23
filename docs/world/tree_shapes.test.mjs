import test from 'node:test';
import assert from 'node:assert/strict';
import {treeGeometry,treeDimensions} from './layers/trees.js';
test('all five branching habits keep measured heights and the near triangle budget',{skip:!process.env.HOME3D_THREE_MODULE},async()=>{
  const T=await import(process.env.HOME3D_THREE_MODULE);
  const previous=[300,300,370,300,240];
  for(const [i,limit] of previous.entries()){
    const g=treeGeometry(T,i);
    g.computeBoundingBox();
    assert.ok(Math.abs(g.boundingBox.max.y-treeDimensions[i].height)<1e-5);
    assert.ok(g.attributes.position.count/3<=limit*1.10);
    assert.ok(g.attributes.normal.array.every(Number.isFinite));
    g.dispose();
  }
});
