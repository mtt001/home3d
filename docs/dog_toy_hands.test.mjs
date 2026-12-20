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
