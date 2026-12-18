import test from 'node:test';
import assert from 'node:assert/strict';
import * as storefronts from '../storefronts.js';


function endpoints([u,v,length,angle]){
  const du=Math.cos(angle)*length/2,dv=Math.sin(angle)*length/2;
  return [[u-du,v-dv],[u+du,v+dv]];
}

function checkBounds(bars,width,height){
  assert.ok(Array.isArray(bars)&&bars.length>0);
  for(const bar of bars){
    assert.equal(bar.length,4);
    assert.ok(bar.every(Number.isFinite));
    for(const [u,v] of endpoints(bar)){
      assert.ok(u>=-width/2-1e-7&&u<=width/2+1e-7,`u=${u}`);
      assert.ok(v>=-height/2-1e-7&&v<=height/2+1e-7,`v=${v}`);
    }
  }
}

test('diamond facade bars clip both diagonal slopes to the requested bounds',()=>{
  assert.equal(typeof storefronts.diamondBars,'function');
  for(const [width,height] of [[310,154],[190,164]]){
    const bars=storefronts.diamondBars?.(width,height);
    checkBounds(bars,width,height);
    assert.ok(bars.some(([, , ,a])=>a>0&&a<Math.PI/2),'positive slope');
    assert.ok(bars.some(([, , ,a])=>a<0&&a>-Math.PI/2),'negative slope');
  }
});

test('diamond bars span both horizontal and vertical edges at each facade size',()=>{
  for(const [width,height] of [[310,154],[190,164]]){
    const bars=storefronts.diamondBars?.(width,height);
    checkBounds(bars,width,height);
    const points=bars.flatMap(endpoints),eps=1e-6;
    for(const edge of [
      p=>Math.abs(p[0]+width/2)<eps,
      p=>Math.abs(p[0]-width/2)<eps,
      p=>Math.abs(p[1]+height/2)<eps,
      p=>Math.abs(p[1]-height/2)<eps,
    ])assert.ok(points.some(edge),'bars reach every facade edge');
  }
});
