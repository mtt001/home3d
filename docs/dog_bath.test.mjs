import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createBath,createBathProps,plan,quietHour,TUB,SPOT,WATCH,DOOR} from './dog_bath.js';
import {setClock} from './jrt_voice.js';
import {makeDogBrain} from './dog_brain.js';
import {createBus} from './command_feedback.js';
import {createDogPlay} from './dog_play.js';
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

test('asked for at night a bath and a blow-dry are done (owner 12/25)',()=>{
  for(let h=0;h<24;h++)assert.equal(quietHour(h),h>=21||h<6,'hour '+h);
  for(const hour of [22,2])for(const kind of ['bath','dry']){
    const w=world({hour});
    assert.equal(w.bath.start(kind,{dog:ID[0]}),'',kind+' at '+hour);
    assert.ok(w.bath.active);
  }
});

test('21:00 passing in the middle of a bath does not stop it',()=>{
  for(const [kind,step] of [['bath','lather'],['dry','blow'],['bath','lead']]){
    const w=world({hour:20,was:'read'});
    assert.equal(w.bath.start(kind,{dog:ID[0]}),'');
    until(w,step);w.clock(21);w.tick();
    assert.ok(w.bath.active,kind+' stopped at 21:00 in '+step);
  }
});

test('skipping a bath puts the things away, frees her and goes back to what he did',()=>{
  const w=world({was:'read'});
  w.bath.start('bath',{dog:ID[0]});until(w,'lather');
  w.bath.skip();
  assert.ok(!w.bath.active);assert.equal(w.shown.on,false);assert.deepEqual(w.resumed,['read']);
  assertOut(w);
});

// Gate findings (12/24): a dog let go inside the bathroom is off the walking grid and stayed for ever.
const inside=d=>d.x>60&&d.x<232&&d.y>290&&d.y<516;
const bothOut=(w,why)=>{for(const id of ID){const d=w.dog(id);assert.ok(!inside(d),why+': '+id+' left in the bathroom at '+Math.round(d.x)+','+Math.round(d.y));}};
const run=(w,seconds,each)=>{for(let i=0;i<seconds*10;i++){w.tick();each?.();}};
const ticket=()=>({state:'running',progress(){},done(){this.state='done';},fail(r){this.state='fail';this.reason=r;},cancel(){this.state='cancel';}});
const bathed=()=>{const w=world(),t=ticket();assert.equal(w.bath.start('bath',{dog:ID[0],ticket:t}),'');play(w);return {w,t};};
const owner={x:720,y:320,yaw:Math.PI/2};

test('a second bath or drying right after, or during, one leaves nobody inside',()=>{
  for(const wait of [0,.5,1,2])for(const kind of ['dry','bath'])for(const id of ID){
    const {w}=bathed();run(w,wait);
    const t=ticket();assert.equal(w.bath.start(kind,{dog:id,ticket:t}),'');play(w);run(w,40);
    assert.equal(t.state,'done',kind+' after '+wait+' s: '+t.reason);bothOut(w,kind+' after '+wait);
  }
  for(const step of ['wet','towel']){
    const w=world(),t=ticket();w.bath.start('bath',{dog:ID[0]});until(w,step);
    assert.equal(w.bath.start('bath',{dog:ID[0],ticket:t}),'');play(w);run(w,40);
    assert.equal(t.state,'done',t.reason);bothOut(w,'bath again at '+step);
  }
});

test('the ticket is done only once both are out of the bathroom',()=>{
  const {w,t}=bathed();assert.equal(t.state,'running');
  for(let i=0;i<300&&t.state==='running';i++)w.tick();
  assert.equal(t.state,'done');bothOut(w,'done');
});

test('坐下 during a bath, then released without a token: she walks out by herself',()=>{
  const w=world();w.bath.start('bath',{dog:ID[0]});until(w,'lather');
  assert.ok(w.brain.playHold(ID[0],0,'sit'));run(w,15);assert.ok(!w.bath.active);
  w.brain.playEnd();run(w,30);bothOut(w,'sit released');
});

test('every command 0, 1, 2 and 4 s after a bath is taken and nobody stays inside',()=>{
  for(const action of ['call','pet','fetch','search','meal','invite','sit'])for(const wait of [0,1,2,4]){
    const {w,t}=bathed();
    for(let i=0;i<300&&t.state==='running';i++)w.tick();
    run(w,wait);
    const game=createDogPlay(),why=action+' after '+wait+' s';
    if(action==='sit')assert.ok(w.brain.playHold(ID[0],0,'sit'),why);
    else assert.ok(game.start(w.brain,owner,action),why+' refused');
    run(w,6,()=>{if(action!=='sit')game.tick(.1,w.brain,owner,true);});
    if(action==='sit')w.brain.playEnd();else game.stop();
    run(w,30);bothOut(w,why);
  }
});

test('丟球 while they are still on their way out, then stopped: nobody stays inside',()=>{
  for(const wait of [0,1,2,4]){
    const {w}=bathed();run(w,wait);
    const game=createDogPlay();game.start(w.brain,owner,'fetch');run(w,6,()=>game.tick(.1,w.brain,owner,true));
    game.stop();w.brain.playEnd();run(w,30);bothOut(w,'fetch at '+wait);
  }
});

test('lathering casts at her mesh a little at a time, then not at all',{skip:!process.env.HOME3D_THREE_MODULE},async()=>{
  const T=await import(process.env.HOME3D_THREE_MODULE),props=createBathProps(T,new T.Scene(),0,0);
  const rig=new T.Group(),body=new T.Mesh(new T.CapsuleGeometry(9,30,8,16).rotateZ(Math.PI/2),new T.MeshBasicMaterial());
  body.position.y=28;body.name='sculpt-body';rig.add(body);
  const real=T.Raycaster.prototype.intersectObjects;let casts=0;
  T.Raycaster.prototype.intersectObjects=function(...a){casts++;return real.apply(this,a);};
  try{
    const left=new T.Vector3(),right=new T.Vector3(),n=new T.Vector3(),frames=[];
    props.step();
    for(let i=0;i<270;i++){
      const t=i/30;casts=0;
      props.top(rig,-4+9*Math.sin(t*3.1),left);
      props.side(rig,3+8*Math.sin(t*4.3),0,120,3*Math.sin(t*7),right,n);
      props.frame(rig,'lather',t/9,1/30);
      frames.push(casts);
      assert.ok(Math.abs(Math.hypot(left.y-28.6,left.z)-9)<1.5,'left hand off her back');
      assert.ok(Math.abs(Math.hypot(right.y-28,right.z)-9)<2,'right hand off her flank');
    }
    assert.ok(Math.max(...frames)<=12,'most in one frame: '+Math.max(...frames));
    assert.equal(frames.slice(90).reduce((a,b)=>a+b,0),0);
  }finally{T.Raycaster.prototype.intersectObjects=real;}
});

test('洗澡 or 吹毛 tapped while the dogs walk out is a new command, not ignored',()=>{
  for(const next of ['dry','bath']){
    const w=world(),send=createBus();
    const tap=(kind,id)=>send('bath',kind,t=>{assert.equal(w.bath.start(kind,{dog:id,ticket:t}),'');},'bath');
    const first=tap('bath',ID[0]);
    assert.equal(tap('bath',ID[0]),first,'tapped twice during the bath: the same one');
    play(w);assert.equal(first.state,'running');assert.ok(w.bath.leaving);
    const second=tap(next,ID[0]);
    assert.notEqual(second,first);assert.ok(w.bath.active,next+' ignored');
    play(w);run(w,40);assert.equal(second.state,'done',second.detail);bothOut(w,next);
  }
});

test('the dryer is silent from 21:00 to 06:00, and heard by day (owner 12/25)',{skip:!process.env.HOME3D_THREE_MODULE},async()=>{
  const T=await import(process.env.HOME3D_THREE_MODULE),real=globalThis.AudioContext;
  let started=0;
  const node=()=>({gain:{},frequency:{},Q:{},connect(n){return n;},start(){started++;},stop(){}});
  globalThis.AudioContext=class{constructor(){this.sampleRate=800;this.destination={};}resume(){}
    createBuffer(c,n){return {getChannelData:()=>new Float32Array(n)};}
    createBufferSource(){return node();}createBiquadFilter(){return node();}createGain(){return node();}};
  try{
    for(const [hour,heard] of [[22.5,0],[2,0],[12,1]]){
      setClock(()=>new Date(Date.UTC(2026,11,25)+(hour-8)*3600000));
      const props=createBathProps(T,new T.Scene(),0,0),rig=new T.Group();
      started=0;props.step();props.frame(rig,'blow',.5,1/30);
      assert.equal(started,heard,'at '+hour);
    }
  }finally{globalThis.AudioContext=real;setClock();}
});
