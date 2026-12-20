import test from 'node:test';
import assert from 'node:assert/strict';
import {createExercise, FITNESS, STRETCH, moveLength, makePose, movePose, footU} from './avatar_exercise.js';

test('switch from an active squat to stretching and back without a pose jump',()=>{
  const ex=createExercise({routine:FITNESS});
  ex.start();
  for(let i=0;i<120;i++)ex.update(1/60);
  const before=ex.snapshot();
  assert.ok(ex.goTo('stretch-set'));
  const first=ex.update(1/60);
  assert.ok(Math.abs(first.pose.pu-before.pu)<.1);
  assert.equal(first.move,'reach');
  const order=[];
  for(let i=0;i<126*60;i++){
    const s=ex.update(1/60);
    if(order.at(-1)!==s.move)order.push(s.move);
    assert.equal(s.program,'stretch');
    assert.ok(s.count>0 && s.count<=s.total);
  }
  assert.deepEqual(order,[...STRETCH.map(m=>m.id),'reach']);
  assert.ok(ex.goTo('fitness-set'));
  assert.equal(ex.update(.01).move,'squat');
  assert.ok(ex.goTo('march'));assert.ok(ex.goTo('heelRaise'));
  assert.ok(ex.goTo('stretch-set'));ex.update(.01);ex.stop();
  for(let i=0;i<50;i++)ex.update(1/60);
  assert.ok(!ex.running);
  ex.start();assert.equal(ex.update(.01).program,'fitness');
});

test('paired stretches change side at neutral, cue both sides and mirror limbs',()=>{
  const ex=createExercise({routine:FITNESS});ex.start();ex.goTo('stretch-set');
  for(const m of STRETCH.filter(m=>m.paired)){
    assert.ok(ex.goTo(m.id));
    const phases=new Set();
    for(let i=0;i<m.seconds*60;i++)phases.add(ex.update(1/60).direction);
    assert.deepEqual([...phases],['左側','右側']);
    const [left,right]=[.25,.75].map(k=>movePose(makePose(),m,k*m.seconds));
    for(const parts of ['hands','feet'])for(let i=0;i<2;i++){
      const a=left[parts][i],b=right[parts][1-i];
      assert.ok(Math.abs(a.s+b.s)<.01&&Math.abs(a.u-b.u)<.01&&Math.abs(a.f-b.f)<.01);
    }
    assert.equal(movePose(makePose(),m,m.seconds/2).lean,0);
  }
});

test('conditioning and stretch targets preserve foot contact, leg reach and smooth movement',()=>{
  for(const m of [...FITNESS.slice(-3,-1),...STRETCH]){
    let prev=makePose(),pose=makePose();
    for(let frame=0;frame<moveLength(m)*60;frame++){
      movePose(pose,m,frame/60);
      assert.ok(pose.feet.some(f=>Math.abs(f.u-footU(f.toe))<.05));
      for(let i=0;i<2;i++){
        const f=pose.feet[i];
        assert.ok(Math.hypot(f.s-(i?-8.4:8.4),f.f-pose.pf,f.u-pose.pu)<75.15,m.id);
        for(const part of ['hands','feet']){
          const a=pose[part][i],b=prev[part][i];
          if(frame)assert.ok(Math.hypot(a.s-b.s,a.f-b.f,a.u-b.u)<3,m.id);
        }
      }
      [pose,prev]=[prev,pose];
    }
  }
});

const three=process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE;
test('real rig keeps wrists outside head and soles near floor in every new move',{skip:!three},async()=>{
  const {load}=await import('../tools/motion_fixture.mjs');
  const {THREE,avatar,bone,feet}=await load();
  const pos=b=>b.getWorldPosition(new THREE.Vector3());
  for(let i=0;i<60;i++)avatar.update({x:0,z:0,yaw:0,visible:true,dt:1/60,exercise:{pose:movePose(makePose(),FITNESS[5],0)}});
  for(const move of [...FITNESS.slice(-3,-1),...STRETCH]){
    const pose=makePose();
    let lowest=Infinity,highest=-Infinity,nearest=Infinity;
    for(let i=0;i<=(move.seconds??move.repTime*2)*15;i++){
      movePose(pose,move,i/15);
      avatar.update({x:0,z:0,yaw:0,visible:true,dt:1/15,exercise:{pose}});
      avatar.root.updateMatrixWorld(true);
      const head=bone('head');
      const center=pos(head).addScaledVector(new THREE.Vector3(0,1,0).transformDirection(head.matrixWorld),9);
      for(const s of ['l','r'])nearest=Math.min(nearest,pos(bone('palm'+s)).distanceTo(center));
      const support=Math.min(...feet.map(f=>pos(f).y));
      lowest=Math.min(lowest,support);
      highest=Math.max(highest,support);
    }
    assert.ok(nearest>14,move.id+' wrist clearance '+nearest);
    assert.ok(lowest>2 && highest<(move.id==='heelRaise'?14:8),move.id+' support '+lowest+'..'+highest);
  }
});
