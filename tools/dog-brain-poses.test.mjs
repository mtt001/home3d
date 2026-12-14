import assert from 'node:assert/strict';
import { makeDogBrain } from '../docs/dog_brain.js';

const model={rooms:[{name:'庭園',points:[[0,0],[1000,0],[1000,1000],[0,1000]]}],walls:[],openings:[]};
const items=[
  {id:'maggie',name:'瑪吉',category:'dog',x:250,y:300,w:50,d:90,h:30,angle:0},
  {id:'sara',name:'莎拉',category:'dog',x:750,y:700,w:48,d:84,h:28,angle:0},
  {id:'bed',category:'petbed',x:500,y:500,w:100,d:130,angle:0},
];
const brain=makeDogBrain(model,items);
const seen=brain.poses.map(()=>new Set());
const restSequence=brain.poses.map(()=>[]);
let sawGuideWalk=false;
for(let i=0;i<4200;i++){
  const poses=brain.update(.1);
  poses.forEach((pose,index)=>{
    seen[index].add(pose.state);
    if(['sit','down'].includes(pose.state)&&restSequence[index].at(-1)!==pose.state)restSequence[index].push(pose.state);
  });
  assert.ok(!(poses[0].state==='sit'&&poses[1].state==='sit'), 'the dogs should not sit at the same time');
  assert.ok(!(poses[0].state==='down'&&poses[1].state==='down'), 'the dogs should not lie down at the same time');
  if(poses.some(p=>p.state==='walk'&&p.speed>0))sawGuideWalk=true;
}
for(let i=0;i<2;i++){
  assert.ok(seen[i].has('sit'),`${items[i].name} should receive the real brain sit pose`);
  assert.ok(seen[i].has('down'),`${items[i].name} should receive the real brain down pose`);
  assert.ok(seen[i].has('stretch'),`${items[i].name} should occasionally receive the stretch pose`);
  assert.ok(restSequence[i].length>=2&&restSequence[i].slice(1).every((state,index)=>state!==restSequence[i][index]),`${items[i].name} should alternate sitting and lying between rests`);
}
assert.ok(sawGuideWalk,'real dog brain should continue to emit moving walk poses');
const live=brain.poses[0];
assert.equal(brain.setGuideRoute('maggie',[{x:live.x,y:live.y},{x:live.x+100,y:live.y}],0),true);
brain.setGuideProgress('maggie',80);
assert.equal(brain.update(.2)[0].state,'walk','guided movement uses the same walking animation state');
assert.equal(brain.pauseDog('maggie'),true);
const waitingPose=brain.update(.1)[0];
assert.equal(waitingPose.state,'stand','waiting during guidance returns the dog to standing');
assert.equal(waitingPose.standImmediate,true,'guided waiting requests an immediate stand reset');
console.log('dog brain poses: alternating sit/down, occasional stretch, guided walk and standing wait PASS');
