import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createBath,plan,quietHour,QUIET,TUB,SPOT,WATCH,DOOR} from './dog_bath.js';
import {makeDogBrain} from './dog_brain.js';
import {createNav} from './fpv_nav.js';
import {findMapPath} from './fpv_map_path.js';

const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
const ID=['狗-1','狗-2'];
// The real dog brain walks her; he arrives at once. Props only record what is showing.
function world({hour=10,was=null}={}){
  const brain=makeDogBrain(model,model.furniture.map(f=>({...f})));brain.setLivingRoom({hour:10});
  const owner={x:600,y:500,yaw:0};let goal=null,gesture=null,settling=null;
  const fpv={get playOwner(){return {...owner};},get walkPath(){return goal?[goal]:null;},ownerActivity:was&&{id:was},
    walkOwner(p){goal=p;return ()=>{goal=null;};},releaseOwner(){this.ownerActivity=null;},setPlayActor(a){gesture=a?.gesture??null;},
    get ownerSettling(){return settling;}};
  const resumed=[],shown={tool:'',towel:false,foam:false,on:false};
  const props={top:(r,x,o)=>o.set(),side:(r,x,a,b,c,o,n)=>{o.set();n.set();},towel(on){shown.towel=on;},quiet(){shown.on=false;},
    frame(r,id){shown.on=true;shown.tool=id==='wet'||id==='rinse'?'shower':id==='blow'||id==='fluff'?'dryer':'';shown.towel=id==='towel';shown.foam=id==='lather'||id==='rinse';},
    reset(){Object.assign(shown,{tool:'',towel:false,foam:false,on:false});}};
  const rigs=new Map(ID.map(id=>[id,{userData:{}}]));
  const bath=createBath({fpv,brain:()=>brain,groups:rigs,hour:()=>hour,resume:w=>resumed.push(w)},props);
  const tick=(dt=.1)=>{gesture=null;brain.update(dt);if(goal){Object.assign(owner,goal);goal=null;}bath.tick(dt);};
  const dog=id=>brain.poses.find(p=>p.id===id);
  tick();
  return {clock(h){hour=h;},bath,brain,owner,tick,dog,rigs,shown,resumed,fpv,get gesture(){return gesture;}};
}
function play(w,each,limit=1500){
  const seen=[];
  for(let i=0;i<limit&&w.bath.active;i++){
    if(seen.at(-1)!==w.bath.stepId)seen.push(w.bath.stepId);
    each?.(w.bath.stepId);w.tick();
  }
  return seen;
}
const until=(w,id)=>{for(let i=0;i<900&&w.bath.stepId!==id;i++)w.tick();assert.equal(w.bath.stepId,id);};
// Out of the bathroom, free, and on floor the brain can walk.
function assertOut(w){
  for(let i=0;i<300&&w.bath.leaving;i++)w.tick();
  assert.equal(w.bath.leaving,0);
  for(const id of ID){
    assert.ok(!w.brain.isPlaying(id),id+' still held');
    const d=w.dog(id),p=w.brain.playPoint(d);
    assert.ok(Math.hypot(d.x-p.x,d.y-p.y)<30,id+' left off the floor at '+Math.round(d.x)+','+Math.round(d.y));
  }
}

test('the spots are inside the bathroom and he can walk there',()=>{
  for(const p of [TUB,SPOT,WATCH])assert.ok(p.x>67&&p.x<221&&p.y>295&&p.y<513);
  const nav=createNav(model,()=>model.furniture);
  assert.ok(findMapPath(nav,{x:700,y:500},SPOT,model).length);
  assert.ok(findMapPath(nav,SPOT,DOOR,model).length);
});

test('bath and drying: every step in order, then both dogs out and life resumed',()=>{
  for(const [kind,middle] of [['bath',['wet','lather','rinse','towel']],['dry',['blow','shake','fluff']]])for(const id of ID){
    assert.deepEqual(plan(kind).map(s=>s.id),['ready','lead',...middle,'rise','leave']);
    const w=world({was:'tv'});
    assert.equal(w.bath.start(kind,{dog:id}),'');
    const other=ID.find(i=>i!==id);let waited=false,shook=false,wettest=0;
    const seen=play(w,step=>{
      const d=w.dog(id),o=w.dog(other);
      wettest=Math.max(wettest,w.bath.wet);
      if(middle.includes(step)){
        assert.ok(Math.hypot(d.x-TUB.x,d.y-TUB.y)<8,step+': she left the tray');
        if(Math.hypot(o.x-WATCH.x,o.y-WATCH.y)<10)waited=true;
        if(d.activity==='shake')shook=true;
      }
    });
    assert.deepEqual(seen.filter(s=>s!=='leave'),['ready','lead',...middle,'rise']);
    assert.ok(waited,'the other one never waited by');
    assert.equal(shook,kind==='dry');
    assert.ok(kind==='bath'?wettest>.99&&w.bath.wet<.6&&w.bath.wet>.4:w.bath.wet<.05,kind+' wet '+w.bath.wet);
    assert.deepEqual(w.resumed,['tv']);
    assert.deepEqual(w.shown,{tool:'',towel:false,foam:false,on:false});
    assertOut(w);
  }
});

test('cancel at each step: props put away, dogs walk out, nothing resumed',()=>{
  for(const kind of ['bath','dry'])for(const {id} of plan(kind).slice(0,-1)){
    const w=world();w.bath.start(kind,{dog:ID[0]});
    if(id!=='ready')until(w,id);
    for(let i=0;i<15&&w.bath.stepId===id;i++)w.tick();
    w.bath.cancel();
    assert.ok(!w.bath.active,id);
    assert.deepEqual(w.shown,{tool:'',towel:false,foam:false,on:false},id);
    assert.equal(w.rigs.get(ID[0]).userData.bath.wind,0);
    assert.equal(w.resumed.length,0);
    for(let i=0;i<20;i++)w.tick();
    assert.ok(!w.gesture,id+': his hands stayed up');
    assertOut(w);
  }
});

test('walking him away breaks it off',()=>{
  const w=world();w.bath.start('bath',{dog:ID[0]});until(w,'lather');
  w.owner.x+=60;w.tick();
  assert.ok(!w.bath.active);assertOut(w);
});

test('quiet hours 21:00-06:00: no bath, no dryer, and it says why',()=>{
  for(let h=0;h<24;h++)assert.equal(quietHour(h),h>=21||h<6,'hour '+h);
  for(const kind of ['bath','dry']){
    const w=world({hour:22});
    assert.equal(w.bath.start(kind,{dog:ID[0]}),QUIET);
    assert.ok(!w.bath.active&&!w.brain.isPlaying(ID[0]));
  }
});

test('21:00 passing in the middle of a bath stops it: the water and the dryer are put away',()=>{
  for(const [kind,step] of [['bath','lather'],['dry','blow'],['bath','lead']]){
    const w=world({hour:20,was:'read'});
    assert.equal(w.bath.start(kind,{dog:ID[0]}),'');
    until(w,step);w.clock(21);w.tick();
    assert.ok(!w.bath.active,kind+' still running at 21:00 in '+step);
    assert.equal(w.shown.on,false);assert.deepEqual(w.resumed,[]);
    assertOut(w);
  }
});

test('skipping a bath puts the things away, frees her and goes back to what he did',()=>{
  const w=world({was:'read'});
  w.bath.start('bath',{dog:ID[0]});until(w,'lather');
  w.bath.skip();
  assert.ok(!w.bath.active);assert.equal(w.shown.on,false);assert.deepEqual(w.resumed,['read']);
  assertOut(w);
});
