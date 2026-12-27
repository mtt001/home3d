import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createExercise, DIMS, FITNESS, makePose, movePose, standPose } from './avatar_exercise.js';
import { steerManual } from './fpv_route.js';
import { load } from '../tools/motion_fixture.mjs';

const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);

function exerciseAt(id, at, dt = 1/60, frame = () => {}) {
  const ex = createExercise({routine: FITNESS, coached: true});
  ex.start();
  if (id === 'hinge') assert.ok(ex.goTo('stretch-set'));
  if (id === 'jog') assert.ok(ex.goTo('jog-set'));
  else assert.ok(ex.goTo(id));
  for (let i = 0; i < 15/dt; i++) {
    const s = ex.update(dt);
    frame(s);
    if (s.move === id && !s.preparing && s.seconds + 1e-6 >= at) return ex;
  }
  assert.fail('never reached '+id);
}

test('a forward command cannot carry planted shoes out of an exercise, even without a stance change', () => {
  for (const [id, at] of [['hinge', 4], ['rest', 4], ['rest', .61], ['squat', 1],
    ['jog', 2.2], ['pushup', .5], ['plank', 1.5], ['jacks', .25]]) {
    const ex = exerciseAt(id, at);
    assert.ok(ex.coach('pause'));
    ex.stop();
    assert.ok(ex.rising, id);
    let last = Infinity, frames = 0;
    while (ex.running && ++frames < 240) {
      assert.ok(ex.rising, id+' unlocked before standing');
      const s = ex.update(1/60, true);
      if (s.active) {
        assert.ok(s.exitRemaining > 0 && s.exitRemaining < last);
        last = s.exitRemaining;
      }
    }
    assert.ok(frames > 4 && frames < 240, id);
    assert.ok(!ex.rising && !ex.running);
    assert.equal(ex.state.exitRemaining, null);
    assert.deepEqual(ex.state.pose, standPose());
    ex.start();
    assert.equal(ex.update(1/60).exitRemaining, null);
  }
});

test('interrupting either half of a jumping jack preserves its time of flight', () => {
  for (const t of [.16, .25, .32, .67, .81]) {
    const dt = 1/120, ex = exerciseAt('jacks', t, dt), phase = ex.state.seconds % 1;
    assert.ok(ex.state.pose.hop > 0);
    ex.stop();
    const jump = FITNESS.find(m => m.id === 'jacks');
    const land = phase < .5 ? .5 : 1;
    for (let i = 1; phase + i*dt < land - 1e-7; i++) {
      const actual = ex.update(dt, true).pose;
      const expected = movePose(makePose(), jump, phase+i*dt);
      assert.ok(Math.abs(actual.hop - expected.hop) < .0001);
      assert.ok(Math.abs(actual.pu - expected.pu) < .0001);
      assert.ok(Math.abs(actual.hands[0].u - expected.hands[0].u) < .0001);
    }
  }
});

test('recovery stretch raises and lowers the hands around the shoulders, including interrupted arcs', () => {
  const rest = FITNESS.find(m => m.id === 'rest');
  function check(p) {
    p.hands.forEach((h,i) => {
      const reach = Math.hypot(h.s - (i ? -1 : 1)*DIMS.shoulderS,
        h.f - p.pf - DIMS.torso*Math.sin(p.trunk), h.u - p.pu - DIMS.torso*Math.cos(p.trunk));
      assert.ok(reach > 50 && reach <= DIMS.arm, 'shoulder to palm '+reach);
    });
  }
  for (let i=0; i<=rest.seconds*120; i++) check(movePose(makePose(),rest,i/120));
  for (const t of [.65, 1.2, 4.2, 7.3]) {
    const ex = exerciseAt('rest', t);
    ex.stop();
    for (let i=0; ex.running && i<120; i++) check(ex.update(1/60,true).pose);
    assert.ok(!ex.running);
  }
});

test('the dressed avatar keeps the supporting foot grounded on the first stride out of a workout', {skip}, async () => {
  const {avatar, feet, THREE} = await load();
  const nav = {move:(p,x,y)=>({x:p.x+x,y:p.y+y})};
  for (const [id, at, hz] of [['hinge',4,30], ['rest',4,60], ['jog',2.2,120], ['squat',1,60]]) {
    const dt = 1/hz, yaw = .84;
    let point = {x:225,y:338}, vx=0, vy=0, length=0, time=0;
    avatar.hide();
    function draw(state, d=0) {
      time+=dt;
      avatar.update({x:point.x,z:point.y,yaw,walking:d>.001,walkDistance:length,
        dt,time,visible:true,exercise:state?.active ? state : null});
      avatar.root.updateMatrixWorld(true);
      return feet.map(f=>f.getWorldPosition(new THREE.Vector3()));
    }
    for(let i=0;i<30;i++) draw();
    const ex=exerciseAt(id, at, dt, draw);
    ex.stop();
    let anchor, lifted=0;
    for(let i=0; i<2*hz && length<9; i++){
      const rising=ex.rising;
      if (!rising) {
        const v = steerManual(nav,point,{x:Math.sin(yaw),y:-Math.cos(yaw),driveX:vx,driveY:vy,facing:yaw,dt});
        vx=v.x; vy=v.y;
      }
      const d = 150*dt*Math.hypot(vx,vy);
      length+=d;
      point=nav.move(point,vx*150*dt,vy*150*dt);
      const s=ex.update(dt,rising), pair=draw(s,d);
      if (s.active) assert.equal(length,0);
      else if(!anchor) anchor=pair[0];
      else {
        assert.ok(pair[0].distanceTo(anchor)<.5, id+' moved stance foot '+pair[0].distanceTo(anchor));
        // Walking aligns the drawn outsole 0.4 cm below the nominal ankle.
        assert.ok(Math.abs(pair[0].y-(DIMS.ankle-.4))<.25);
        lifted=Math.max(lifted,pair[1].y-(DIMS.ankle-.4));
      }
    }
    assert.ok(length>=9 && lifted>1.3,`${id} travelled ${length.toFixed(2)} cm, lifted ${lifted.toFixed(2)} cm`);
  }
});

test('stopping in place after walking to the training spot does not snap back to old footprints', {skip}, async () => {
  const {avatar, feet, THREE} = await load();
  const dt = 1/60;
  let x=0, z=0, yaw=0, walkDistance=0, time=0;
  avatar.hide();
  function draw(state,walking=false) {
    time+=dt;
    avatar.update({x,z,yaw,walking,walkDistance,dt,time,visible:true,exercise:state?.active ? state : null});
    avatar.root.updateMatrixWorld(true);
  }
  for (let i=0;i<44;i++) {
    if(i>=29) yaw+=.05;
    x+=2.5*Math.sin(yaw); z-=2.5*Math.cos(yaw);
    walkDistance+=2.5;
    draw(null,true);
  }
  const ex=exerciseAt('rest',3,dt,draw);
  const settled=feet.map(foot=>foot.getWorldPosition(new THREE.Vector3()));
  ex.stop();
  const p = new THREE.Vector3();
  for(let i=0; i<80; i++) {
    draw(ex.update(dt));
    feet.forEach((foot,j)=>{
      const step=foot.getWorldPosition(p).distanceTo(settled[j]);
      assert.ok(step<.25,'resting shoe moved '+step+' cm at '+i);
    });
  }
});
