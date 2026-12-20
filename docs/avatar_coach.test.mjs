import test from 'node:test';
import assert from 'node:assert/strict';
import {createExercise,FITNESS,standPose} from './avatar_exercise.js';
const tick=(player,n,hz=60)=>{for(let i=0;i<n;i++)player.update(1/hz);return player.state;};
function start(id,hz=60){
  const player=createExercise({routine:FITNESS,coached:true});
  player.start();if(id!=='squat')assert.ok(player.goTo(id));
  for(let i=0;i<8*hz;i++)if(player.update(1/hz).seconds>0)return player;
  throw Error('no running pose after approach '+id);
}
test('pause holds the same pose and counter, while resume takes the next frame at the old pace',()=>{
  for(const hz of [30,60,120])for(const move of ['squat','pushup','jacks','plank','stretch-set','jog-set']){
    const player=start(move,hz);
    tick(player,Math.round(.71*hz),hz);
    assert.ok(player.coach('pause'));
    const frozen=structuredClone(player.state);
    assert.deepEqual(tick(player,hz*13,hz),frozen);
    assert.equal(player.coach('invalid'),false);
    assert.ok(player.coach('pause'));
    const resumed=player.update(1/hz);
    assert.equal(resumed.playback.paused,false);
    assert.ok(Math.abs(resumed.seconds-frozen.seconds-1/hz)<1e-6);
  }
});
test('half speed follows the original bone targets at half time, even when paused or repeating',()=>{
  for(const id of ['squat','lunge','plank','stretch-set']){
    const a=start(id),b=start(id);
    tick(a,25);tick(b,25);
    assert.ok(b.coach('pause'));assert.ok(b.coach('rate'));
    assert.equal(b.state.playback.rate,.5);tick(b,46);
    assert.equal(b.state.seconds,a.state.seconds);
    b.coach('pause');
    for(let i=0;i<120;i++){
      a.update(1/60);b.update(1/60);b.update(1/60);
      assert.ok(Math.abs(a.state.seconds-b.state.seconds)<1e-5);
      for(const part of ['hands','feet'])for(let j=0;j<2;j++){
        for(const k of ['u','f','s'])assert.ok(Math.abs(a.state.pose[part][j][k]-b.state.pose[part][j][k])<.001);
      }
    }
    b.coach('pause');
    const at=structuredClone(b.state.pose),name=b.state.move;
    assert.ok(b.coach('repeat'));b.update(0);
    assert.equal(b.state.move,name);
    assert.equal(b.state.seconds,0);
    assert.equal(b.state.playback.paused,false);
    assert.equal(b.state.playback.rate,.5);
    assert.ok(Math.abs(at.pu-b.state.pose.pu)<.1,'repeat starts from the held pose');
    assert.ok(b.coach('rate'));assert.equal(b.state.playback.rate,1);
  }
});
test('jog keeps 180 steps per active minute; a new programme, dismissal and reset clear the controls',()=>{
  const ex=start('squat');
  assert.ok(ex.coach('rate'));assert.ok(ex.coach('pause'));
  assert.ok(ex.goTo('jog-set'));tick(ex,120);
  assert.deepEqual(ex.state.playback,{rate:1,paused:false});
  assert.equal(ex.coach('rate'),false);
  const n=ex.state.count;
  tick(ex,1200);ex.coach('pause');tick(ex,400);ex.coach('pause');tick(ex,2400);
  assert.equal(ex.state.count-n,180);
  ex.coach('pause');assert.ok(ex.goTo('fitness-set'));tick(ex,120);
  assert.equal(ex.state.playback.paused,false);
  ex.coach('pause');ex.stop();
  assert.equal(ex.coach('pause'),false);
  assert.equal(tick(ex,600).active,false);
  ex.start();tick(ex,11);ex.coach('rate');ex.coach('pause');ex.reset();
  assert.deepEqual(ex.state.playback,{rate:1,paused:false});
  assert.equal(ex.coach('repeat'),false);
});
test('a paused floor transition can exit through the normal walk-up with no abrupt movement',()=>{
  const ex=start('pushup');tick(ex,55);
  ex.coach('pause');ex.coach('rate');
  ex.stop();
  let max=0;
  for(let f=0;f<600&&ex.running;f++){
    const pu=ex.state.pose.pu;
    max=Math.max(max,Math.abs(ex.update(1/60).pose.pu-pu));
  }
  assert.ok(max<4&&max>0,'controlled lift '+max);
  assert.equal(ex.running,false);
});

test('the long-running jog keeps the counter and the support foot on the very same beat',()=>{
  for(const hz of [30,60,120]){
    const p=createExercise({routine:FITNESS,coached:true});
    p.start();p.goTo('jog-set');
    tick(p,7,10);
    const atRest=standPose().feet[0].u;
    let previous=0;
    for(let n=1;n<=hz*60*20;n++){
      if(n===hz*275){
        p.coach('pause');
        tick(p,hz*2,hz);
        p.coach('pause');
      }
      const s=p.update(1/hz);
      if(n%(hz/3))continue;
      assert.equal(s.count,++previous);
      assert.equal(s.direction,previous%2?'左':'右');
      const planted=s.pose.feet[1-(previous%2)];
      assert.equal(planted.toe,0);
      assert.ok(Math.abs(planted.u-atRest)<1e-6);
      if(n%(hz*60)===0)assert.ok(Math.abs(s.seconds-n/hz)<1e-9);
    }
    assert.equal(previous,3600);
  }
});
