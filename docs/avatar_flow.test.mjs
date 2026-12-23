import test from 'node:test';
import assert from 'node:assert/strict';
import {TAICHI,FITNESS,DIMS,createExercise,makePose,movePose,copyPose,footU} from './avatar_exercise.js';
import {intent} from './voice_intent.js';
import {autoOutfit} from './outfit_choice.js';
import {choices} from './owner_wander.js';
import {load} from '../tools/motion_fixture.mjs';
const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);

const planted=f=>f.u<=footU(f.toe)+.05;
const tip=f=>f.f+19*Math.cos(f.toe)-6.3*Math.sin(f.toe);

test('太極 is six forms in order, and words, clothes and free time know it',()=>{
  assert.deepEqual(TAICHI.map(m=>m.name),['起勢','野馬分鬃','白鶴亮翅','摟膝拗步','雲手','收勢']);
  for(const said of ['太極','打太極拳'])assert.equal(intent(said).say,'太極');
  assert.equal(autoOutfit({scene:'taichi'}),'sport');
  assert.ok(choices(8).some(c=>c.id==='taichi'));
  for(const h of [5,6.5,11,15,21,23])assert.ok(!choices(h).some(c=>c.id==='taichi'),h);
});

test('the set runs once as one movement: no pause between forms, no jumps, soles stay put, legs within reach',()=>{
  const e=createExercise({routine:FITNESS,coached:true});e.start();assert.ok(e.goTo('taichi-set'));
  const seen=[];let last=null,first=null,time=0,still=0,longest=0;
  while(e.running&&time<200){
    const s=e.update(1/60);time+=1/60;if(!s.active||s.ending)break;
    if(seen.at(-1)!==s.move)seen.push(s.move);
    if(seen.length>1)assert.equal(s.preparing,false,'a pause before '+s.move);
    const pose=copyPose(makePose(),s.pose);
    if(last&&!s.preparing){
      let moved=0;
      for(let i=0;i<2;i++){
        const h=pose.hands[i],g=last.hands[i],step=Math.hypot(h.s-g.s,h.f-g.f,h.u-g.u);
        assert.ok(step<1.5,`hand jump ${s.move} ${time}`);moved+=step;
        const a=last.feet[i],b=pose.feet[i];
        if(planted(a)&&planted(b))assert.ok(Math.hypot(b.s-a.s,tip(b)-tip(a))<.05,`slide ${s.move} ${time}`);
        const reach=Math.hypot(b.s-pose.shift-(i?-10.9:10.9),b.f-pose.pf,pose.pu-b.u);
        assert.ok(reach<75,`leg over-reached ${reach} ${s.move} ${time}`);
      }
      // After the first two seconds and before the last two, something is always moving.
      still=moved+Math.abs(pose.shift-last.shift)+Math.abs(pose.pu-last.pu)<.012?still+1:0;
      if(first&&time>first+2&&time<first+68)longest=Math.max(longest,still);
    }
    first??=s.preparing?null:time;
    last=pose;
  }
  assert.deepEqual(seen,TAICHI.map(m=>m.id));
  assert.ok(longest<30,`still for ${longest} frames`);
});

test('jumping to a form from the list steps there and carries on',()=>{
  const e=createExercise({routine:FITNESS,coached:true});e.start();e.goTo('taichi-set');
  const run=seconds=>{let s;for(let i=0;i<seconds*60;i++)s=e.update(1/60);return s;};
  run(3);
  assert.ok(e.goTo('tcCloud'));assert.equal(run(5).move,'tcCloud');
  assert.equal(run(18).move,'tcClose');
  assert.ok(e.coach('pause'));const at=copyPose(makePose(),e.state.pose);run(1);
  assert.deepEqual(copyPose(makePose(),e.state.pose),at);
});

test('on the rig: soles stay on the floor, joints stay human',{skip},async()=>{
  const {avatar,bone,THREE}=await load();
  const at=n=>bone(n).getWorldPosition(new THREE.Vector3());
  const bend=(a,b,c)=>180-at(a).sub(at(b)).angleTo(at(c).sub(at(b)))*180/Math.PI;
  const range={knee:[180,0],elbow:[180,0],wrist:[180,0]},note=(k,v)=>{range[k][0]=Math.min(range[k][0],v);range[k][1]=Math.max(range[k][1],v);};
  let lowest=99,drift=0,speed=0,time=0,worst='';
  let was=null;const held=[null,null];
  for(const m of TAICHI)for(let t=0;t<m.seconds-1e-6;t+=1/15,time+=1/15){
    const pose=movePose(makePose(),m,t);
    for(let n=0;n<(was?1:30);n++)avatar.update({x:0,z:0,yaw:0,visible:true,dt:was?1/15:.05,exercise:{pose}});
    avatar.root.updateMatrixWorld(true);
    const now=['palml','palmr','lowerarml','lowerarmr','lowerlegl','lowerlegr','head'].map(at);
    if(was)now.forEach((p,i)=>{const v=p.distanceTo(was[i])*15;if(v>speed){speed=v;worst=`${m.id} ${t.toFixed(2)} ${i}`;}});
    was=now;
    ['l','r'].forEach((s,i)=>{
      const foot=at('foot'+s);lowest=Math.min(lowest,foot.y-pose.feet[i].u);
      if(planted(pose.feet[i])){held[i]??=foot.clone();drift=Math.max(drift,Math.hypot(foot.x-held[i].x,foot.z-held[i].z));}
      else held[i]=null;
      note('knee',bend('upperleg'+s,'lowerleg'+s,'foot'+s));
      note('elbow',bend('upperarm'+s,'lowerarm'+s,'palm'+s));
      const along=at('palm'+s).sub(at('lowerarm'+s)).normalize();
      note('wrist',along.angleTo(new THREE.Vector3(0,1,0).transformDirection(bone('palm'+s).matrixWorld))*180/Math.PI);
    });
  }
  console.log('taichi rig',JSON.stringify({lowest,drift,speed,worst,range}));
  assert.ok(drift<.5,'planted foot moved '+drift);
  assert.ok(lowest>-.5,'sole sank '+lowest);
  assert.ok(range.knee[1]<110,'knee '+range.knee);
  assert.ok(range.elbow[1]<150,'elbow '+range.elbow);
  assert.ok(range.wrist[1]<80,'wrist '+range.wrist);
  assert.ok(speed<90,'joint speed '+speed+' at '+worst);
});
