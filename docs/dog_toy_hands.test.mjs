import test from 'node:test';
import assert from 'node:assert/strict';
import * as Toys from './dog_toys.js';
import {makeDogBrain} from './dog_brain.js';

const ring=[[0,0],[600,0],[600,600],[0,600]];
const walls=ring.map(([x0,y0],i)=>({x0,y0,x1:ring[(i+1)%4][0],y1:ring[(i+1)%4][1],t:4}));
const owner={x:300,y:460,yaw:0};
const start={x:323,y:465,h:81};
const space=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.h-b.h);
function scene(roll=.8){
  const pets=[{id:'狗-1',category:'dog',x:210,y:270},{id:'狗-2',category:'dog',x:480,y:390}];
  const brain=makeDogBrain({walls,rooms:[{name:'客廳',points:ring}]},pets);
  const mouth=id=>{
    const p=brain.poses.find(d=>d.id===id);
    return {x:p.x+27*Math.cos(p.heading),y:p.y+27*Math.sin(p.heading),h:28};
  };
  return {brain,mouth,game:Toys.game?.(brain,()=>roll)};
}
test('an underarm serve leaves the solved palm once, at every supported cadence',()=>{
  for(const hz of [20,30,60,120])for(const aim of [-.47,0,.47]){
    const {game,brain,mouth}=scene();
    const hand={...start};
    assert.ok(game.start('ball',owner,aim,.45,hand));
    assert.equal(game.visibility,0);
    let n=0,peak=0,last=0;
    for(;game.phase==='windup'&&n<hz;n++){
      const pose=Toys.gesture?.(game.motion,owner,game.toy);
      assert.equal(pose.phase,'ready');
      assert.ok(pose.swing>=last&&pose.swing<=1);
      last=pose.swing;peak=Math.max(peak,pose.weight);
      Object.assign(hand,{x:322+17*pose.aim*pose.swing,y:owner.y+19-74*pose.swing,h:85+27*pose.swing});
      brain.update(1/hz);game.tick(1/hz,owner,hand,mouth);
      assert.equal(space(hand,game.toy),0);
    }
    assert.ok(n/hz>=.58&&n/hz<.58+1/hz);
    assert.equal(game.phase,'race');assert.equal(peak,1);
    assert.ok(Math.abs(Math.atan2(game.toy.vx,-game.toy.vy)-aim)<1e-6);
    assert.ok(Toys.gesture?.(game.motion,owner,game.toy).weight>.99);
    game.tick(1/hz,owner,hand,mouth);
    assert.ok(space(game.toy,hand)>0);
    game.stop();
    assert.equal(game.motion,null);assert.equal(game.toy,null);
  }
});

test('never release through a narrow wall, elevated cabinet, or missing hand',()=>{
  const candidate={x:300,y:392,h:107};
  const wall={x0:262,x1:340,y0:419,y1:427,t:1.5};
  const boxes=Toys.obstacles?.({walls:[wall]});
  assert.equal(Toys.clearServe?.(boxes,owner,candidate),false);
  const table={x:298,y:431,w:38,d:23,h:75,angle:.4};
  assert.ok(Toys.clearServe?.(Toys.obstacles?.({active:[table]}),owner,candidate));
  const overhead={...table,elev:109,h:40};
  assert.equal(Toys.clearServe?.(Toys.obstacles?.({active:[overhead]}),owner,candidate),false);
  for(const p of [null,{...candidate,x:NaN},{...candidate,h:7},{...candidate,x:532}]){
    assert.equal(Toys.clearServe?.([],owner,p),false);
  }
  const {game,mouth}=scene();
  assert.ok(game.start('ball',owner,0,.5,start));
  game.tick(.03,owner,null,mouth);
  assert.equal(game.phase,'');
  const edge={...owner,y:30};
  game.start('ball',edge,0,.5,{...edge,h:77});
  for(let k=0;k<40;k++)game.tick(1/60,edge,{x:300,y:-3,h:116},mouth);
  assert.ok(game.missed);assert.equal(game.toy,null);
  assert.ok(game.start('ball',owner));
  assert.equal(game.missed,false);assert.equal(game.phase,'race');
  assert.equal(game.motion,null);
});

test('a return waits for real palm contact, then follows the lifting hand',()=>{
  for(const hz of [30,60,120]){
    const {game,brain,mouth}=scene();
    const hand={x:321,y:416,h:105};
    assert.ok(game.start('ball',owner,0,.48,hand));
    let holding=0,handed=0,paused=0;
    for(let i=0;game.phase&&i<hz*18;i++){
      brain.update(1/hz);
      const m=game.motion;
      if(m?.phase==='receive'){
        const p=Toys.gesture?.(m,owner,game.toy);
        assert.equal(p.phase,'give');
        assert.ok(p.bend>=0&&p.bend<=1);
        if(m.age>=.37){
          const target=mouth(game.carrier);
          const h=target.h+Math.min(56,Math.max(0,(m.age-.73)*124));
          Object.assign(hand,target,{h});
        }
        if(!m.reach.taken)paused++;
      }
      game.tick(1/hz,owner,hand,mouth);
      if(game.phase==='receive'){
        handed++;
        const {age,reach}=game.motion;
        if(reach.taken&&age>=reach.taken+.12){
          assert.ok(space(hand,game.toy)<1e-5);holding++;
        }
      }
    }
    assert.ok(game.fetched&&handed>=hz*1.3&&holding>=hz*.6);
    assert.ok(paused>=hz*.42&&paused<=hz*.55);
    assert.equal(game.phase,'');
  }
});

test('a hand out of reach lets the ball fall at the dog instead of magnetising it to the owner',()=>{
  const {game,brain,mouth}=scene();
  game.start('ball',owner,0,.48,start);
  let floor=false;
  for(let i=0;game.phase&&i<60*18;i++){
    const m=game.motion;brain.update(1/60);
    game.tick(1/60,owner,start,mouth);
    if(m?.phase==='receive'&&game.phase==='drop'){
      floor=true;assert.ok(game.toy.h<40&&space(start,game.toy)>40);
    }
  }
  assert.ok(floor);
});

test('rope pull has a bounded shoulder target, no arm after release',()=>{
  const {brain,game,mouth}=scene();
  game.start('rope',owner,0,1,start);
  let tugs=0;
  for(let j=0;game.phase&&j<60*18;j++){
    brain.update(1/60);
    game.tick(1/60,owner,start,mouth,.8);
    const p=Toys.gesture?.(game.motion,owner,game.toy);
    if(game.phase==='tug'){
      tugs++;
      assert.ok(Number.isFinite(p.reach.h)&&p.reach.h>=65&&p.reach.h<=87);
      assert.ok(Math.hypot(p.reach.x-owner.x,p.reach.y-owner.y)<54);
      assert.ok(game.force>=0&&game.force<=26);
    }
  }
  assert.ok(tugs>150);
  assert.equal(Toys.gesture?.(game.motion,owner,game.toy),null);
});

test('changing carrier and opening the hand keep the toy and the wrist continuous',()=>{
  for(const [kind,roll] of [['rope',.8],['ball',0]]){
    const {brain,game,mouth}=scene(roll);
    let relax=0,previous=null,lastPhase='',last=null,stolen=0,lastId='';
    game.start(kind,owner,0,.52,start);
    for(let j=0;game.phase&&j<60*28;j++){
      brain.update(1/60);
      game.tick(1/60,owner,start,mouth,j%90<42?1:0);
      const {phase,carrier}=game,p=Toys.gesture?.(game.motion,owner,game.toy);
      if(carrier&&lastId&&carrier!==lastId)stolen++;
      if(carrier)lastId=carrier;
      if(game.toy&&last&&['tug','return','keep','receive'].includes(phase)){
        assert.ok(space(last,game.toy)<5.68,phase);
      }
      if(phase==='drop'&&p){
        relax++;
        if(previous){
          assert.ok(p.weight<=previous.weight+1e-6);
          assert.ok(Math.abs(p.weight-previous.weight)<.1);
          assert.ok(Math.abs(p.bend-previous.bend)<.1);
        }
      }
      previous=p;lastPhase=phase;last=game.toy&&{...game.toy};
    }
    assert.ok(!lastPhase&&relax>=20);
    if(kind==='ball')assert.ok(stolen);
  }
});

const three=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
test('actual owner rig reaches a terrier muzzle, rises without a wrist jump, and returns to neutral',{skip:!three},async()=>{
  const {load}=await import('../tools/motion_fixture.mjs');
  const {THREE,avatar,bone}=await load();
  const target=new THREE.Vector3(),head=bone('head');
  const dt=1/60;
  for(const [x,y,h] of [[5,-28,28],[-6,-36,27],[12,-30,33]]){
    let last,reach=Infinity,headLow=Infinity,high=0,peak=0;
    const mouth={x,y,h};
    for(let i=-36;i<140;i++){
      const age=i*dt;
      const motion=age<0||age>2.16?null:{phase:'receive',age,reach:mouth};
      const play=Toys.gesture?.(motion,{x:0,y:0,yaw:0},{});
      if(play)play.target=target.set(x,h,y);
      avatar.update({visible:true,x:0,z:0,yaw:0,walking:false,dt,play,walkDistance:0});
      avatar.root.updateMatrixWorld(true);
      const hand=avatar.playHand.localToWorld(new THREE.Vector3(0,.24,0));
      hand.y+=5.5;
      const top=head.getWorldPosition(new THREE.Vector3()).y;
      if(age>=0){
        peak=Math.max(peak,hand.distanceTo(last));
        if(age>=.45&&age<=.94)reach=Math.min(reach,hand.distanceTo(target));
        headLow=Math.min(top,headLow);
        if(age>=1.76)high=Math.max(top,high);
      }
      last=hand;
    }
    assert.ok(reach<12,'must actually reach the muzzle: '+reach);
    assert.ok(headLow<100&&high>140);
    assert.ok(peak<4.8,'wrist jump: '+peak);
  }
});

test('rig watches the low ball in plan space rather than a closer bystander',{skip:!three},async()=>{
  const {load}=await import('../tools/motion_fixture.mjs');
  const {THREE,avatar,bone}=await load(),head=bone('head');
  const forward=new THREE.Vector3(),q=new THREE.Quaternion();
  for(const h of [160,35,200,35]){
    for(let i=0;i<90;i++){
      avatar.update({x:80,z:-47,cx:625,cy:224,yaw:0,visible:true,dt:1/60,walking:false,
        dogs:[{x:598,y:180}],lookAt:{x:705,y:h,z:65,playing:true}});
    }
    forward.set(0,0,1).applyQuaternion(head.getWorldQuaternion(q));
    assert.ok(Math.abs(forward.x)<.18,'must face the ball');
    if(h===35)assert.ok(forward.y<-.17,'low target should lower the chin');
    if(h===200)assert.ok(forward.y>.12,'high target should lift the chin');
  }
});

test('rope invitation, alternating pulls and release stay continuous on the actual rig',{skip:!three},async()=>{
  const {load}=await import('../tools/motion_fixture.mjs');
  const {THREE,avatar}=await load(),p=new THREE.Vector3();
  const {brain,game,mouth}=scene();
  const dt=1/60;
  let held=0,letGo=0,peak=0,last;
  for(let i=-45;i<1200;i++){
    if(i===0)game.start('rope',owner,0,.5,{...owner,h:80});
    const play=Toys.gesture?.(game.motion,owner,game.toy);
    if(play){
      const {x,y,h}=play.reach;
      play.reaches=[{side:'R',target:p.set(x,h,y),style:'grip',weight:play.weight}];
    }
    avatar.update({x:owner.x,z:owner.y,yaw:0,visible:true,dt,walking:false,play});
    avatar.root.updateMatrixWorld(true);
    const g=avatar.playHand.localToWorld(new THREE.Vector3(0,.24,0));
    if(i>=0){
      peak=Math.max(peak,g.distanceTo(last));
      brain.update(dt);
      game.tick(dt,owner,{x:g.x,y:g.z,h:g.y},mouth,i%60<30?1:0);
      if(game.phase==='tug')held++;
      if(game.phase==='drop')letGo++;
      if(!game.phase)break;
    }
    last=g;
  }
  assert.ok(held>480&&letGo>80);
  assert.ok(peak<6,'tug hand jump: '+peak);
});
