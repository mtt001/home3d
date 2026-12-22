import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeDogBrain} from './dog_brain.js';

// Body line 19 cm each way from the centre, along the heading.
function gap(p,q){
  let best=Infinity;
  for(let u=-19;u<=19;u+=1)for(let v=-19;v<=19;v+=1)best=Math.min(best,
    Math.hypot(p.x+u*Math.cos(p.heading)-q.x-v*Math.cos(q.heading),p.y+u*Math.sin(p.heading)-q.y-v*Math.sin(q.heading)));
  return best;
}
function dogs(a,b){
  const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const [one,two]=m.furniture.filter(f=>f.category==='dog');
  Object.assign(one,a);Object.assign(two,b);
  return makeDogBrain(m,m.furniture);
}
// Both follow a spot; returns the closest the bodies came and whether they got there.
function cross(brain,targets,seconds=30){
  let min=Infinity;
  for(let i=0;i<seconds*10;i++){
    for(const [n,t] of targets.entries())if(t)brain.setChaseTarget(brain.poses[n].id,t);
    const [p,q]=brain.update(.1);
    min=Math.min(min,gap(p,q));
    if(targets.every((t,n)=>!t||Math.hypot(brain.poses[n].x-t.x,brain.poses[n].y-t.y)<45))return {min,arrived:true};
  }
  return {min,arrived:false};
}
test('a dog walks round a standing dog instead of through it',()=>{
  const b=dogs({x:680,y:320,angle:0},{x:780,y:320,angle:Math.PI/2});
  b.pauseDog(b.poses[1].id);
  const {min,arrived}=cross(b,[{x:880,y:320},null]);
  assert.ok(arrived,'reaches the other side');
  assert.ok(min>=18,'bodies stay apart, closest '+min.toFixed(1));
});
test('two dogs meeting head-on give way and both arrive',()=>{
  const b=dogs({x:680,y:320,angle:0},{x:880,y:320,angle:Math.PI});
  const {min,arrived}=cross(b,[{x:880,y:320},{x:680,y:320}]);
  assert.ok(arrived,'no deadlock');
  assert.ok(min>=15,'bodies stay apart, closest '+min.toFixed(1));
});
