import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeDogBrain} from './dog_brain.js';

// A dog walks where its body points. On a turn it takes short steps until it faces the way; it does not slide sideways.
const raw=readFileSync(new URL('./model.json',import.meta.url),'utf8'),wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
function run(mode,fps){
  let way=0,side=0,misses=0;
  for(let seed=0;seed<16;seed++){
    const model=JSON.parse(raw),brain=makeDogBrain(model,model.furniture,{seed});
    brain.setLivingRoom({hour:14,life:true,dogLife:true,needs:true,owner:{x:780,y:200+seed*10,yaw:0},ownerActivity:null});
    const id=brain.poses[seed%2].id,goal={x:680+seed%8*25,y:120+seed%11*19};
    if(mode==='chase')brain.setChaseTarget(id,goal);else brain.playMove(id,goal,75);
    let last=brain.poses.map(p=>({...p})),there=false;
    for(let i=0;i<fps*12;i++){
      const poses=brain.update(1/fps);
      poses.forEach((p,k)=>{
        const x=p.x-last[k].x,y=p.y-last[k].y,d=Math.hypot(x,y);
        if(p.id===id&&d>.01&&d<40&&!p.sofa&&p.state!=='jump'){way+=d;side+=d*Math.abs(Math.sin(wrap(Math.atan2(y,x)-p.heading)));}
        if(p.id===id&&p.playArrived)there=true;
      });
      last=poses.map(p=>({...p}));
    }
    if(mode==='walk'&&!there)misses++;
  }
  return {share:side/way,misses};
}
for(const fps of [60,30,10])test('dogs do not slide sideways on a turn at '+fps+' fps',()=>{
  const walk=run('walk',fps),chase=run('chase',fps);
  assert.equal(walk.misses,0);
  assert.ok(walk.share<.075,'walking: '+(100*walk.share).toFixed(1)+' % sideways');
  assert.ok(chase.share<.09,'chasing: '+(100*chase.share).toFixed(1)+' % sideways');
});

// Side by side at the window neither dog had room to turn, and both waited for ever.
test('two dogs sent off from side by side both set out and arrive',()=>{
  const near=[[{x:760,y:160,angle:-2.36},{x:740,y:180,angle:-2.36}],[{x:775,y:185,angle:2.97},{x:760,y:160,angle:.96}],[{x:478,y:488,angle:-.61},{x:489,y:450,angle:.21}]];
  for(const [k,places] of near.entries())for(const r of [0,2,3,5]){
    const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url))),d=m.furniture.filter(f=>f.category==='dog');
    d.forEach((o,i)=>Object.assign(o,places[i]));
    const b=makeDogBrain(m,m.furniture),plan=b.tripPlan(d.map(o=>o.id),m.rooms[r].points);
    if(!plan)continue;
    for(const {id,goal,behind} of plan)assert.ok(b.playMove(id,goal,95,{trip:true,behind}));
    let i=0;for(;i<900&&!b.poses.every(p=>p.playArrived);i++)b.update(1/15);
    assert.ok(i<900,`place ${k}, room ${r}: somebody never arrived`);
  }
});

// A dog pushed back as often as it steps forward shakes on the spot.
test('dogs on their own never shake back and forth',()=>{
  let shaking=0;
  for(const [seed,owner] of [[1,null],[3,{x:780,y:330}],[4,null],[6,{x:500,y:540}],[8,{x:780,y:330}]]){
    const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url))),b=makeDogBrain(m,m.furniture,{seed});
    b.setLivingRoom({life:true,needs:true,dogLife:true,dogPair:true,hour:14,owner});
    let was=b.poses.map(p=>({x:p.x,y:p.y})),way=[[0,0,0],[0,0,0]];
    for(let i=0;i<30*300;i++){
      const ps=b.update(1/30);
      ps.forEach((p,k)=>{
        const dx=p.x-was[k].x,dy=p.y-was[k].y,w=way[k];
        if(Math.hypot(dx,dy)>.05&&!p.sofa){if(dx*w[0]+dy*w[1]<0)w[2]++;w[0]=dx;w[1]=dy;}
        if(i%30===29){if(w[2]>=6)shaking++;w[2]=0;}
        was[k]={x:p.x,y:p.y};
      });
    }
  }
  assert.ok(shaking<2,`${shaking} s of shaking`);
});
