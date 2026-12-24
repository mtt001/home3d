import test from 'node:test';
import assert from 'node:assert/strict';
import {stepThenThrow} from './fetch_step.js';

function world(open){
  let owner={x:900,y:560,yaw:0},route=null,halted=0;
  const fpv={active:true,get playOwner(){return {...owner};},get walkPath(){return route;},
    walkOwner(p){route=[p];return ()=>{route=null;halted++;};}};
  const task={state:'running',said:[],progress(s){this.said.push(s);},fail(s){this.state='failed';this.said.push(s);},stop(){this.state='cancelled';}};
  return {fpv,task,brain:{playPoint:p=>p},canFetch:(b,p)=>open(p),get halted(){return halted;},
    arrive(){owner={...owner,...route[0]};route=null;}};
}
const later=()=>new Promise(r=>setTimeout(r,450));

test('open floor: he throws from where he is',()=>{
  const w=world(()=>true);
  assert.equal(stepThenThrow({...w,then:()=>assert.fail()}),false);
});

test('tight corner: he steps to the nearest open spot, then throws once',async()=>{
  const w=world(p=>p.x<=830);let thrown=0;
  assert.equal(stepThenThrow({brain:w.brain,fpv:w.fpv,canFetch:w.canFetch,task:w.task,then:()=>thrown++}),true);
  const goal=w.fpv.walkPath[0];
  assert.ok(goal.x<=830&&Math.hypot(goal.x-900,goal.y-560)<=100,JSON.stringify(goal));
  await later();assert.equal(thrown,0,'not before he is there');
  w.arrive();await later();await later();
  assert.equal(thrown,1);
});

test('stopped on the way: he stops walking and nothing is thrown',async()=>{
  const w=world(p=>p.x<=830);let thrown=0;
  stepThenThrow({brain:w.brain,fpv:w.fpv,canFetch:w.canFetch,task:w.task,then:()=>thrown++});
  w.task.stop();await later();
  assert.deepEqual([w.halted,thrown,w.task.state],[1,0,'cancelled']);
});
