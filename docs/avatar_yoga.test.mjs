import test from 'node:test';
import assert from 'node:assert/strict';
import * as exercise from './avatar_exercise.js';
import {load} from '../tools/motion_fixture.mjs';
import {TAICHI,BADUANJIN,moveLength,YOGA,FITNESS,DIMS,createExercise,makePose,movePose,copyPose,footU} from './avatar_exercise.js';
import {yogaExit} from './avatar_flow.js';
import {intent} from './voice_intent.js';

const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
const floor=YOGA.at(-1);
const toeAt=f=>f.f+19*Math.cos(f.toe)-6.3*Math.sin(f.toe);

test('瑜伽 is six poses, started by voice',()=>{
  assert.deepEqual(YOGA.map(m=>m.name),['山式','站姿前彎','半前彎','戰士一（高弓步）','樹式','貓牛與嬰兒式']);
  for(const said of ['瑜伽','做瑜伽','做瑜珈'])assert.equal(intent(said).say,'瑜伽',said);
});

test('every pose starts and ends standing, and nothing jumps',()=>{
  const stand=movePose(makePose(),FITNESS[0],0);
  for(const m of YOGA){
    let last=null;
    for(let t=0;t<=m.seconds;t+=1/30){
      const p=movePose(makePose(),m,t);
      assert.ok(Math.abs(p.spineBend)<=.9,m.id);
      for(let i=0;i<2;i++){
        const h=p.hands[i],f=p.feet[i];
        assert.ok(Number.isFinite(h.u+h.f+h.s+f.u+f.f+p.pu+p.pf),m.id+' '+t);
        assert.ok(f.u>=footU(f.toe)-.6,`sole through the floor ${m.id} ${t} ${f.u} ${f.toe}`);
        if(last){
          const g=last.hands[i],e=last.feet[i];
          assert.ok(Math.hypot(h.s-g.s,h.f-g.f,h.u-g.u)<5,`hand jump ${m.id} ${t}`);
          // A shoe on the floor does not slide.
          const down=v=>v.u<=footU(v.toe)+.05;
          if(down(e)&&down(f))assert.ok(Math.hypot(toeAt(f)-toeAt(e),f.s-e.s)<.5,`slide ${m.id} ${t}`);
        }
      }
      last=p;
    }
    for(const t of [0,m.seconds]){
      const p=movePose(makePose(),m,t);
      assert.ok(Math.abs(p.pu-DIMS.hipU)<1&&Math.abs(p.trunk)<.01&&p.spineBend===0,m.id+' '+t);
    }
    assert.ok(stand);
  }
});

test('floor work keeps both shoes where they are, palms flat, the back arching and rounding',()=>{
  const at=t=>movePose(makePose(),floor,t);
  for(let t=0;t<=floor.seconds;t+=.25)for(const [i,f] of at(t).feet.entries())
    assert.ok(Math.abs(toeAt(f)-toeAt(at(0).feet[i]))<.5,'toe '+t);
  assert.ok(at(10.6).spineBend<-.35&&at(13.4).spineBend>.7,'cow then cat');
  assert.ok(at(36).pu<24&&at(36).hands.every(h=>h.floor===1&&h.u<4),'child');
});

test('stopping on the floor, he comes up the way he went down, then the set ends standing',()=>{
  assert.equal(yogaExit(floor,.5),null);
  assert.equal(yogaExit(floor,floor.seconds),null);
  const e=createExercise({routine:FITNESS,coached:true});e.start();assert.ok(e.goTo('yoga-set'));
  let s,n=0;
  while((s=e.update(1/30)).move!=='yoFloor'&&n++<9000)if(s.move&&n%30===0)e.coach('skip');
  assert.equal(s.move,'yoFloor');
  while(e.update(1/30).seconds<30&&n++<12000);
  e.stop();
  let last=copyPose(makePose(),e.state.pose);
  while(e.running&&n++<15000){
    e.update(1/30);
    const p=copyPose(makePose(),e.state.pose);
    assert.ok(Math.abs(p.pu-last.pu)<6,'pelvis jump '+p.pu+' '+last.pu);
    last=p;
  }
  assert.ok(!e.running&&Math.abs(last.pu-DIMS.hipU)<1);
});

test('on the rig the knees come to the floor, not through it, and the hands reach it',{skip},async()=>{
  const {load}=await import('../tools/motion_fixture.mjs');
  const {avatar,bone,THREE}=await load();
  const at=n=>bone(n).getWorldPosition(new THREE.Vector3());
  for(const t of [10.6,13.4,36]){
    const pose=movePose(makePose(),floor,t);
    for(let n=0;n<8;n++)avatar.update({x:0,z:0,yaw:0,visible:true,dt:.4,exercise:{pose}});
    avatar.root.updateMatrixWorld(true);
    for(const s of ['l','r']){
      assert.ok(at('lowerleg'+s).y>3&&at('lowerleg'+s).y<16,`knee ${t} ${at('lowerleg'+s).y}`);
      assert.ok(at('palm'+s).y<8,`palm ${t} ${at('palm'+s).y}`);
    }
  }
});

test('warrior: a long stance, the rear heel up on the ball of the foot, standing still while he holds it',()=>{
  const move=YOGA.find(m=>m.id==='yoWarrior');
  for(const [i,t] of [[0,7],[1,21]]){
    const p=movePose(makePose(),move,t),front=p.feet[i],back=p.feet[1-i];
    assert.ok(front.f-back.f>45&&front.toe<.01,'stance '+(front.f-back.f));
    assert.ok(back.toe>.4&&Math.abs(back.u-footU(back.toe))<.1,'rear ball on the floor');
  }
});

test('a turned hand turns the forearm a third at a time, not all at the wrist',{skip},async()=>{
  const {load}=await import('../tools/motion_fixture.mjs');
  const {avatar,bone,THREE}=await load();
  const pose=movePose(makePose(),YOGA[0],8);
  for(let n=0;n<8;n++)avatar.update({x:0,z:0,yaw:0,visible:true,dt:.4,exercise:{pose}});
  avatar.root.updateMatrixWorld(true);
  for(const s of ['l','r']){
    const turns=[1,2,3].map(n=>2*Math.acos(Math.min(1,Math.abs(bone(`forearm-twist-${s}-${n}`).quaternion.w))));
    assert.ok(turns[2]>2,'the hand is turned right over with arms up '+turns[2]);
    assert.ok(turns[0]<turns[1]&&turns[0]<1.3,'shared along the forearm '+turns);
  }
});

// Run one move of a slow set to `at` seconds into it.
function running(set,move,at){
  const e=createExercise({routine:FITNESS,coached:true});e.start();assert.ok(e.goTo(set.id));
  if(move!==set.list[0])assert.ok(e.goTo(move.id));
  for(let n=0;n<4000;n++){const s=e.update(1/30);if(s.move===move.id&&!s.preparing&&s.seconds>=at)break;}
  return e;
}
const SLOW=[{id:'yoga-set',list:YOGA},{id:'taichi-set',list:TAICHI},{id:'baduanjin-set',list:BADUANJIN}];
// Seconds taken to stand, the pelvis's fastest step and how often the back changes its mind.
function wayOut(e){
  let last=copyPose(makePose(),e.state.pose),seconds=0,step=0,turns=0,way=0;
  while(e.running&&seconds<9){
    e.update(1/30);seconds+=1/30;
    const p=copyPose(makePose(),e.state.pose),d=p.spineBend-last.spineBend;
    step=Math.max(step,Math.abs(p.pu-last.pu));
    if(Math.abs(d)>.004){if(way&&Math.sign(d)!==way)turns++;way=Math.sign(d);}
    last=p;
  }
  return {seconds,step,turns,last};
}

test('stopping any pose of 瑜伽, 太極 or 八段錦 he stands within 1.5 to 2.5 seconds, the short way',()=>{
  for(const set of SLOW)for(const move of set.list){
    const length=moveLength(move),gap=move.id==='yoFloor'?.5:length/8;
    for(let at=.5;at<length;at+=gap){
      const e=running(set,move,at);e.stop();
      const w=wayOut(e),name=move.id+' '+at.toFixed(1);
      assert.ok(w.seconds>1.45&&w.seconds<(move.id==='yoFloor'?3.32:2.55),name+' took '+w.seconds);
      assert.ok(w.step<3,name+' pelvis '+w.step);
      // Forward to all fours, round into the crouch, upright: he does not replay the cats and cows.
      assert.ok(w.turns<=2,name+' back '+w.turns);
      assert.ok(Math.abs(w.last.pu-DIMS.hipU)<1&&Math.abs(w.last.spineBend)<.01,name);
    }
  }
});

test('starting again while he is getting up carries on from where he is',()=>{
  const set=SLOW[0],move=YOGA.at(-1);
  for(const at of [6,14,36]){
    const e=running(set,move,at);e.stop();
    for(let n=0;n<24;n++)e.update(1/30);
    let last=copyPose(makePose(),e.state.pose);e.start();
    for(let n=0;n<120;n++){e.update(1/30);const p=copyPose(makePose(),e.state.pose);
      assert.ok(Math.abs(p.pu-last.pu)<3,'jump '+at+' '+last.pu+' '+p.pu);last=p;}
  }
});

test('no leg or hand rolls over in one frame on the way down, up or overhead', { skip }, async t => {
  const { avatar, THREE, bone } = await load();
  avatar.hide(); t.after(() => avatar.hide());
  const bones = ['upperlegl', 'upperlegr', 'lowerlegl', 'lowerlegr', 'palml', 'palmr'].map(bone);
  const jumps = [];
  let time = 0;
  for (const move of exercise.YOGA) {
    const pose = exercise.makePose();
    avatar.hide();
    let before;
    for (let f = 0; f <= 30 * move.seconds; f++) {
      exercise.movePose(pose, move, f / 30);
      avatar.update({ x: 0, z: 0, yaw: 0, dt: 1 / 30, time: time += 1 / 30, visible: true, exercise: { pose } });
      avatar.root.updateMatrixWorld(true);
      const now = bones.map(b => b.quaternion.clone());
      // Real movement stays under 60 degrees a frame here; the rolls were 120 to 180.
      if (before) bones.forEach((b, i) => { const turned = now[i].angleTo(before[i]) * 180 / Math.PI;
        if (turned > 60) jumps.push(`${move.id} ${b.name} ${turned.toFixed(0)} at ${(f / 30).toFixed(2)} s`); });
      before = now;
    }
  }
  assert.deepEqual(jumps, []);
});
