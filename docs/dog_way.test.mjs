import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeDogBrain} from './dog_brain.js';
import {game} from './dog_toys.js';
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

// Seconds of overlap when both dogs are sent to the same room, over several
// starting situations. One leads and the other follows.
function trips(seeds){
  let overlapping=0,arrived=0;
  for(const k of seeds){
    const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
    const b=makeDogBrain(m,m.furniture);
    b.setLivingRoom({hour:14,life:true,dogLife:true,dogPair:true});
    for(let i=0;i<(20+k*17)*10;i++)b.update(.1);
    const room=m.rooms[[0,2,3,4,5,7][k%6]];
    const plan=b.tripPlan(['狗-1','狗-2'],room.points);
    if(!plan){continue;}
    for(const {id,goal,behind} of plan)assert.ok(b.playMove(id,goal,95,{trip:true,behind}));
    let bad=false,i=0;
    for(;i<600;i++){
      const [p,q]=b.update(.1);
      if([p,q].every(o=>!o.sofa)&&gap(p,q)<20)bad=true;
      if(plan.every(j=>{const o=b.poses.find(o=>o.id===j.id);return o.playArrived&&Math.hypot(o.x-j.goal.x,o.y-j.goal.y)<15;}))break;
    }
    assert.ok(i<600,`trip ${k} never finished`);
    arrived++;overlapping+=bad?1:0;
  }
  return {overlapping,arrived};
}
test('both dogs sent to a room arrive without passing through each other',()=>{
  const r=trips([...Array(18).keys()]);
  assert.ok(r.arrived>=12,`only ${r.arrived} trips`);
  assert.ok(r.overlapping===0,`${r.overlapping} of ${r.arrived} trips overlapped`);
});

// Share of a toy game, over several serves, in which the bodies are together.
function toyOverlap(kind){
  let samples=0,over=0,got=0;
  for(let k=0;k<16;k++){
    const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
    const b=makeDogBrain(m,m.furniture);
    b.setLivingRoom({hour:14,life:true,dogLife:true,dogPair:true});
    for(let i=0;i<(20+k*17)*10;i++)b.update(.1);
    let n=0;const g=game(b,()=>(n=(n*9301+49297+k*31)%233280)/233280);
    const owner={x:780,y:330,yaw:-Math.PI/2+(k%5-2)*.4},hand={x:780,y:330,h:90};
    if(!g.start(kind,owner,0,.3+(k%6)/10))continue;
    const mouth=id=>{const p=b.poses.find(p=>p.id===id);return {x:p.x+24*Math.cos(p.heading),y:p.y+24*Math.sin(p.heading),h:30};};
    let caught=false;
    for(let t=0;t<340&&g.phase;t++){
      g.tick(.1,owner,hand,mouth);
      const [p,q]=b.update(.1);caught||=!!g.carrier;
      if([p,q].every(o=>!o.sofa)){samples++;if(gap(p,q)<20)over++;}
    }
    got+=caught?1:0;
  }
  return {share:over/samples,got};
}
test('the toy race does not run one dog through the other',()=>{
  const r=toyOverlap('ball');
  assert.equal(r.got,16);
  assert.ok(r.share<.15,`ball overlap ${r.share.toFixed(3)}`);
});
test('tug dogs do not end up inside each other',()=>{
  const r=toyOverlap('rope');
  assert.equal(r.got,16);
  assert.ok(r.share<.03,`rope overlap ${r.share.toFixed(3)}`);
});

// Left to themselves all morning, the two do not settle on top of each other
// (a shared window seat or bowl side, a groom with one head inside the other).
test('dogs left to themselves do not rest inside one another',()=>{
  let stacked=0,samples=0;
  for(let k=0;k<6;k++){
    const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
    const b=makeDogBrain(m,m.furniture);
    b.setLivingRoom({hour:[8,10,14,16,19,20][k],tv:k%3===0,dogLife:true,life:true,dogPair:true,
      owner:{x:[560,450,500,800,300,700][k],y:[540,540,450,500,600,200][k]},needs:{}});
    for(let i=0;i<k*137;i++)b.update(.1);
    for(let t=0;t<6000;t++){
      const [p,q]=b.update(.1);
      if([p,q].every(o=>!o.sofa)){samples++;if(gap(p,q)<15)stacked++;}
    }
  }
  assert.ok(stacked/samples<.03,`stacked ${(stacked/samples).toFixed(3)}`);
});

// A dog that sets off, stops and sets off again within 0.3 s looks nervous.
// Count those over six fixed half-hours of the dogs' own day (2 x 6 x 6000 ticks).
test('dogs left to themselves do not keep starting and stopping',()=>{
  let jitters=0;
  for(let k=0;k<12;k++){
    const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
    const b=makeDogBrain(m,m.furniture);
    b.setLivingRoom({hour:[8,10,14,16,19,20][k%6],tv:k%3===0,dogLife:true,life:true,dogPair:true,
      owner:{x:[560,450,500,800,300,700][k%6],y:[540,540,450,500,600,200][k%6]},needs:{}});
    for(let i=0;i<k*137;i++)b.update(.1);
    const was=[];
    for(let t=0;t<6000;t++){
      const ps=b.update(.1);
      if(!ps.every(p=>!p.sofa||p.sofa==='crouch'))continue;
      ps.forEach((p,i)=>{
        const w=was[i]??={x:p.x,y:p.y,go:false,n:0,last:-99},go=Math.hypot(p.x-w.x,p.y-w.y)>.5;
        w.n++;
        if(go!==w.go){if(w.n-w.last<=3)jitters++;w.last=w.n;}
        w.go=go;w.x=p.x;w.y=p.y;
      });
    }
  }
  // 183 before the fix. One run in this home: 90 on average, 102 (56 to 147) since the bin stands in the kitchen.
  assert.ok(jitters<=125,`${jitters} quick stop-go changes`);
});

test('a dog sent to the sofa walks round the other one and still gets there',()=>{
  let overlapping=0,runs=0;
  // Before the fix these starts had 14 s of walking through each other.
  for(let k=90;k<130;k++){
    const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
    const b=makeDogBrain(m,m.furniture);
    b.setLivingRoom({hour:14,life:true,dogLife:true,dogPair:true});
    for(let i=0;i<(20+k*7)*10;i++)b.update(.1);
    const who=k%2;
    if(b.poses[who].sofa)continue;
    const job=b.requestSofa(b.poses[who].id);
    if(!job)continue;
    runs++;
    for(let i=0;i<600&&job.state==='running';i++){
      const [p,q]=b.update(.1);
      if(!p.sofa&&!q.sofa&&(who?q:p).speed>1&&gap(p,q)<12)overlapping+=.1;
    }
    assert.equal(job.state,'done','start '+k+' reaches the sofa');
  }
  assert.ok(runs>15,'enough starts tried: '+runs);
  // Per start: more starts are accepted now than the 27 the limit of 5 s was set on.
  assert.ok(overlapping<runs*5/27,'seconds inside each other: '+overlapping.toFixed(1)+' over '+runs);
});

test('with him watching TV on the daybed both dogs can be sent up beside him, also one on its way down',()=>{
  const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const b=makeDogBrain(m,m.furniture);
  b.setLivingRoom({hour:14,needs:true,seatItemId:'客廳-2',ownerActivity:{id:'tv',x:847,y:176,yaw:0},owner:{x:784,y:176},tv:true});
  const settle=job=>{let s;for(let i=0;i<400&&(s=job.state)==='running';i++)b.update(.1);return s;};
  const first=b.requestSofa('狗-1');assert.equal(settle(first),'done');
  const second=b.requestSofa('狗-2');assert.ok(second);assert.equal(settle(second),'done','the second place is beside him');
  first.cancel();assert.equal(first.state,'done','a settled dog stays up');
});
