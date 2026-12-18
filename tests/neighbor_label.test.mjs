import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

import * as LabelOutdoor from '../docs/label_outdoor.js';
const html=await readFile(new URL('../docs/index.html',import.meta.url),'utf8');
const block=html.slice(html.indexOf('  if(labels.length){'),html.indexOf('  // Scope the cut'));
const render=new Function('camera','cx','cy','labels','THREE','LabelOutdoor',block);
function opacity(x,y,z,neighborLabel,visible=true){
  const label={visible,userData:{neighborLabel,overviewOpacity:.6},material:{opacity:1}};
  render({position:{x:x-435,y,z:z-308,distanceTo:()=>800}},435,308,[label],
    {MathUtils:{clamp:(n,l,h)=>Math.min(h,Math.max(l,n))}},LabelOutdoor);
  assert.equal(label.visible,visible);
  return label.material.opacity;
}
test('4B sprite behind desk disappears at dining camera, without hiding 4C',()=>{
  assert.equal(opacity(638,232,316,true),0);
  assert.equal(opacity(638,232,316,false),1);
});
test('near neighbour views, overview opacity and manual toggle are preserved',()=>{
  assert.equal(opacity(1300,232,600,true),.6);
  assert.equal(opacity(638,390,316,true),.3);
  assert.equal(opacity(638,700,316,true,false),.6);
});
