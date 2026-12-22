import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeDogBrain} from './dog_brain.js';
import {createDogPlay} from './dog_play.js';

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

// Games and commands: the dogs roam for a while, then the owner calls.
function called(seconds){
  const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const brain=makeDogBrain(m,m.furniture),game=createDogPlay();
  brain.setLivingRoom({hour:9,tv:false,dogLife:true,life:true,dogPair:true});
  for(let i=0;i<seconds*10;i++)brain.update(.1);
  // Play one command until its `until` phase; returns the closest the bodies came.
  return (owner,action,until,who)=>{
    assert.ok(game.start(brain,owner,action,undefined,who),'the command starts');
    let min=Infinity;
    for(let i=0;i<150;i++){
      const [p,q]=brain.update(.1);game.tick(.1,brain,owner,true);
      min=Math.min(min,gap(p,q));
      if(game.phase===until)return {min,end:gap(p,q),phase:game.phase};
    }
    return {min,end:gap(...brain.poses),phase:game.phase};
  };
}
test('both called over: they do not walk through each other',()=>{
  const run=called(5+8*7),{min,phase}=run({x:870,y:200,yaw:Math.PI},'call','call');
  assert.equal(phase,'call','both arrive');
  assert.ok(min>=15,'bodies stay apart, closest '+min.toFixed(1));
});
test('both sent to their bowls: they do not walk through each other',()=>{
  const run=called(5+8*7),{min,phase}=run({x:870,y:200,yaw:Math.PI},'meal','meal');
  assert.equal(phase,'meal','both arrive');
  assert.ok(min>=15,'bodies stay apart, closest '+min.toFixed(1));
});
test('calling 莎拉 after 瑪吉 does not seat her on top of 瑪吉',()=>{
  const run=called(5+7*7),owner={x:720,y:320,yaw:Math.PI/2};
  assert.equal(run(owner,'call','call','狗-1').phase,'call');
  const {end,phase}=run(owner,'call','call','狗-2');
  assert.equal(phase,'call','莎拉 arrives');
  assert.ok(end>=20,'莎拉 sits clear of 瑪吉, gap '+end.toFixed(1));
});
