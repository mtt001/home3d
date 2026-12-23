import test from 'node:test';
import assert from 'node:assert/strict';
import {bodyFloor,surface} from './walk_surface.js';
import {landmarksLayer} from './layers/landmarks.js';

test('a 27 cm riser is a short slope for the body, not one jump',()=>{
  const height=x=>x<0?0:27,spread={value:0};
  let last=bodyFloor(height,-60,0,1,0),most=0;
  for(let x=-55.5;x<=60;x+=4.5){          // one frame of walking
    const y=bodyFloor(height,x,0,1,0,36,spread);
    most=Math.max(most,Math.abs(y-last));last=y;
  }
  assert.ok(most<=4.5,'largest step '+most);
  assert.equal(bodyFloor(height,-200,0,1,0,36,spread),0);
  assert.equal(spread.value,0);
});

const file=process.env.HOME3D_THREE_MODULE;
test('the drawn trail treads leave no joint in the walk floor',{skip:!file&&'needs Three'},async()=>{
  const THREE=await import(file),context={THREE,ground:x=>x*.2,sceneUnitsPerMeter:100};
  const trail={kind:'trail',p:[2,0],a:[0,0],b:[4,0],left:[[0,-1],[4,-1]],right:[[0,1],[4,1]]};
  landmarksLayer({data:{}}).build(context,{features:[trail],bounds:[0,-1,4,1]});
  for(let x=.05;x<3.95;x+=.01)assert.ok(surface(context,x,0,x*.2)>x*.2+.05,'fell through at '+x.toFixed(2));
});
