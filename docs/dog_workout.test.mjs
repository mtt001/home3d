import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeDogBrain} from './dog_brain.js';
import {SPACE,ROUTINE} from './avatar_exercise.js';

function simulate(spot,open=false){
  const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  if(open){
    model.rooms=[{name:'客廳',points:[[0,0],[900,0],[900,900],[0,900]]}];
    model.walls=[];model.openings=[];
    model.furniture=model.furniture.filter(p=>p.category==='dog');
    model.furniture.forEach((p,i)=>Object.assign(p,{x:i?600:300,y:380}));
  }
  const brain=makeDogBrain(model,model.furniture);
  let cue={...spot,space:SPACE,active:true};
  brain.setLivingRoom({life:true,hour:14,workout:()=>cue});
  const traces=[[],[]],kinds=[new Set(),new Set()];
  let same=0;
  for(let tick=0;tick<1200;tick++){
    cue.move=ROUTINE[Math.floor(tick/200)].id;
    const dogs=brain.update(.05);
    if(dogs[0].activity===dogs[1].activity)same++;
    dogs.forEach((p,i)=>{
      const row=traces[i],last=row.at(-1);
      const dx=p.x-spot.x,dy=p.y-spot.y;
      const f=dx*Math.sin(spot.yaw)-dy*Math.cos(spot.yaw);
      const r=dx*Math.cos(spot.yaw)+dy*Math.sin(spot.yaw);
      const a=Math.max(f-SPACE.ahead,-SPACE.behind-f),b=Math.abs(r)-SPACE.half;
      const edge=Math.hypot(Math.max(0,a),Math.max(0,b));
      const gap=Math.hypot(Math.max(0,a-15),Math.max(0,b-15));
      if(last)assert.ok(Math.hypot(p.x-last.x,p.y-last.y)<=7.91,'no warping');
      if(open||tick>=50||last?.safe)assert.ok(gap>=36-1e-6,'body clears the padded footprint');
      row.push({...p,edge,safe:gap>=36,move:cue.move});
      if(!['exit','approach'].includes(p.activity))kinds[i].add(p.activity);
    });
  }
  for(const [i,row] of traces.entries()){
    assert.ok(row.filter(p=>p.edge>=60-1e-6&&p.edge<=180).length>=840,'70% around owner');
    assert.ok(kinds[i].size>=3);
    assert.ok(['sit','down'].includes(row.at(-1).state));
  }
  assert.ok(same<=240);
  cue=null;
  for(let i=0;i<60;i++)brain.update(.05);
  for(const p of brain.poses)assert.ok(!p.workout&&!p.airborne&&!p.elevation);
  return traces.flat();
}

test('60 seconds, six moves, independent games and return to ordinary life',()=>{
  const rows=simulate({x:450,y:500,yaw:0},true);
  for(const move of ['pushup','plank'])assert.ok(rows.some(p=>p.move===move&&p.activity==='sniff'&&p.state==='down'&&p.edge<90));
  assert.ok(rows.some(p=>p.move==='jacks'&&p.activity==='bark-hop'&&p.elevation>14));
  for(const kind of ['bow','watch','zoom','bounce'])assert.ok(rows.some(p=>p.activity===kind));
});
test('diagonal footprint keeps the same body clearance',()=>simulate({x:450,y:500,yaw:.31},true));
test('real 4C furniture, smooth escape from the starting patch and no re-entry',()=>{
  for(const [x,y,yaw] of [[800,350,-Math.PI/2],[720,380,Math.PI/2],[840,310,Math.PI]]){
    const rows=simulate({x,y,yaw});
    assert.ok(rows.some(p=>!p.safe));
  }
});

test('stopping mid-hop keeps the descent and releases both dogs',()=>{
  const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const brain=makeDogBrain(m,m.furniture);
  let cue={active:true,move:'jacks',x:800,y:350,yaw:-Math.PI/2,space:SPACE};
  const barks=[];
  brain.setLivingRoom({workout:()=>cue,onWorkoutBark:id=>barks.push(id)});
  let dog;
  for(let i=0;i<300&&!dog;i++)dog=brain.update(.05).find(p=>p.elevation>=14);
  assert.ok(dog);
  assert.deepEqual(barks,[dog.id]);
  cue=null;
  brain.update(.05);
  assert.ok(dog.elevation>5);
  brain.update(.5);
  assert.ok(!dog.workout&&!dog.elevation&&!dog.airborne);
});
