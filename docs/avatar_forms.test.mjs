import test from 'node:test';
import assert from 'node:assert/strict';
import {BADUANJIN,DYNAMIC,FITNESS,DIMS,createExercise,makePose,movePose,copyPose,footU} from './avatar_exercise.js';
import {intent} from './voice_intent.js';
import {load} from '../tools/motion_fixture.mjs';
const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);

test('八段錦 has its eight sections in the traditional order; dynamic stretching has seven',()=>{
  assert.deepEqual(BADUANJIN.map(m=>m.name),['兩手托天理三焦','左右開弓似射鵰','調理脾胃須單舉','五勞七傷往後瞧',
    '搖頭擺尾去心火','兩手攀足固腎腰','攢拳怒目增氣力','背後七顛百病消']);
  assert.equal(DYNAMIC.length,7);
});

for(const [set,list] of [['baduanjin-set',BADUANJIN],['dynamic-set',DYNAMIC]]){
  test(set+' runs once, without jumps or sliding soles, then he stands down',()=>{
    const e=createExercise({routine:FITNESS,coached:true});e.start();assert.ok(e.goTo(set));
    const seen=[];let last=null,time=0;
    while(e.running&&time<600){
      const s=e.update(1/60);time+=1/60;if(!s.active)break;
      if(!s.ending&&seen.at(-1)!==s.move)seen.push(s.move);
      const pose=copyPose(makePose(),s.pose);
      if(last)for(let i=0;i<2;i++){
        const h=pose.hands[i],g=last.hands[i];
        assert.ok(Math.hypot(h.s-g.s,h.f-g.f,h.u-g.u)<3,`hand jump ${s.move} ${time}`);
        const a=last.feet[i],b=pose.feet[i],down=f=>f.u<=footU(f.toe)+.05,toe=f=>f.f+19*Math.cos(f.toe)-6.3*Math.sin(f.toe);
        if(down(a)&&down(b))assert.ok(Math.hypot(b.s-a.s,toe(b)-toe(a))<.1,`slide ${s.move} ${time}`);
      }
      last=pose;
    }
    assert.deepEqual(seen,list.map(m=>m.id));
    assert.equal(e.running,false);
  });
}

test('previous and next step through the set, and half speed halves the clock',()=>{
  const e=createExercise({routine:FITNESS,coached:true});e.start();e.goTo('baduanjin-set');
  const run=seconds=>{let s;for(let i=0;i<seconds*60;i++)s=e.update(1/60);return s;};
  run(3);
  assert.ok(e.coach('skip'));assert.equal(run(2).move,'bdjBow');
  assert.ok(e.coach('prev'));assert.equal(run(2).move,'bdjSky');
  assert.ok(e.coach('prev'));assert.equal(run(2).move,'bdjHeels');
  const at=run(3).seconds;e.coach('rate');assert.ok(Math.abs(run(2).seconds-at-1)<.05);
});

test('往後瞧 turns the head each way and 開弓 looks at the far hand',()=>{
  const move=id=>BADUANJIN.find(m=>m.id===id);
  const at=(id,q)=>movePose(makePose(),move(id),q*move(id).repTime);
  assert.ok(at('bdjGaze',.5).headYaw>1&&at('bdjGaze',1.5).headYaw<-1);
  assert.ok(at('bdjBow',.5).headYaw>1&&at('bdjBow',.5).hands[0].s>60);
});

test('words start them',()=>{
  for(const said of ['八段錦','做八段錦'])assert.equal(intent(said).say,'八段錦');
  for(const said of ['伸展','拉筋'])assert.equal(intent(said).say,'伸展');
});

test('on the rig the head turns left for a positive yaw and the sole stays down',{skip},async()=>{
  const {avatar,bone,THREE}=await load();
  const move=BADUANJIN.find(m=>m.id==='bdjGaze');
  const show=pose=>{
    for(let n=0;n<30;n++)avatar.update({x:0,z:0,yaw:0,visible:true,dt:.05,exercise:{pose}});
    avatar.root.updateMatrixWorld(true);
    return new THREE.Vector3(0,0,1).transformDirection(bone('head').matrixWorld);
  };
  const ahead=show(movePose(makePose(),move,0)).x, left=show(movePose(makePose(),move,.5*move.repTime));
  // yaw 0 faces -z, so his left is -x.
  assert.ok(ahead-left.x>.6,`head turned ${left.x}`);
  assert.ok(bone('footl').getWorldPosition(new THREE.Vector3()).y<DIMS.ankle+2);
});

test('on the rig the 八段錦 hands are shaped: palms to the ceiling, hands on the thighs, a straight punch',{skip},async()=>{
  const {avatar,bone,THREE}=await load();
  const move=id=>BADUANJIN.find(m=>m.id===id);
  const show=(id,q)=>{
    const pose=movePose(makePose(),move(id),q*move(id).repTime);
    for(let n=0;n<30;n++)avatar.update({x:0,z:0,yaw:0,visible:true,dt:.05,exercise:{pose}});
    avatar.root.updateMatrixWorld(true);
  };
  const at=n=>bone(n).getWorldPosition(new THREE.Vector3());
  const axis=(n,x,y,z)=>new THREE.Vector3(x,y,z).transformDirection(bone(n).matrixWorld);
  const elbow=s=>180-at('upperarm'+s).sub(at('lowerarm'+s)).angleTo(at('palm'+s).sub(at('lowerarm'+s)))*180/Math.PI;
  show('bdjSky',.5);
  for(const s of ['l','r']){
    assert.ok(axis('palm'+s,0,0,-1).y>.8,'palm '+s+' faces up');
    const tips=axis('palm'+s,0,1,0),inward=at('palm'+(s==='l'?'r':'l')).x-at('palm'+s).x;
    assert.ok(tips.x*Math.sign(inward)>.8,'fingers '+s+' point to the other hand');
    assert.ok(elbow(s)<35,'elbow '+s);
  }
  show('bdjSway',.5);
  for(const s of ['l','r']){
    const a=at('upperleg'+s),d=at('lowerleg'+s).sub(a),p=at('palm'+s);
    const k=Math.max(0,Math.min(1,p.clone().sub(a).dot(d)/d.lengthSq()));
    assert.ok(p.distanceTo(a.addScaledVector(d,k))<10,'hand '+s+' on the thigh');
  }
  show('bdjPunch',.5);
  assert.ok(Math.min(elbow('l'),elbow('r'))<30,'punching arm straight');
});

test('搖頭擺尾 circles with the eyes on the tail, 攀足 passes behind, the heels lift high and come down softly',()=>{
  const at=(id,p)=>{const m=BADUANJIN.find(x=>x.id===id);return movePose(makePose(),m,(1+p)*m.repTime);};
  // Second repetition is the mirrored side, so compare by sign only.
  const a=at('bdjSway',.3),low=at('bdjSway',.52),b=at('bdjSway',.74);
  assert.ok(a.lean*b.lean<0&&Math.abs(a.lean)>.2,'both sides');
  assert.ok(low.trunk>1&&Math.abs(low.lean)<.05,'low through the front');
  assert.ok(a.shift*a.lean<0&&a.headYaw*a.lean<0,'hips and eyes opposite the trunk');
  const back=at('bdjToes',.5);
  assert.ok(back.hands.every(h=>h.f<back.pf-5),'hands behind the body');
  assert.ok(at('bdjToes',.75).hands.every(h=>h.u<25),'then down to the feet');
  const up=at('bdjHeels',.5).feet[0],dropping=at('bdjHeels',.7).feet[0];
  assert.ok(up.u-DIMS.ankle>8,'heels '+up.u);
  assert.ok(dropping.u>DIMS.ankle+1&&dropping.u<up.u-1,'not a snap down');
});
