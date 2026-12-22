import test from 'node:test';
import assert from 'node:assert/strict';
import * as exercises from './avatar_exercise.js';
import {load} from '../tools/motion_fixture.mjs';

const {FITNESS,WARMUP,DIMS,TRANSITION}=exercises;
const create=()=>exercises.createExercise?.({routine:FITNESS,coached:true});
const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
const dt=1/60;
const get=id=>WARMUP.find(m=>m.id===id);
const pose=(id,t)=>exercises.movePose?.(exercises.makePose?.(),get(id),t);
// Pose targets use the neutral ankle datum. The IK safety envelope
// adds 0.03 cm at zero pitch. Check the actual rendered sole below.
const height=toe=>DIMS.ankle+(exercises.footU?.(toe)-exercises.footU?.(0));
function runTo(e,sec){
  for(let i=0;i<(sec+8)*60;i++){
    const s=e.update(dt);
    if(!s.preparing&&s.seconds+.000001>=sec)return s;
  }
  assert.fail('exercise did not start');
}

test('warm-up is optional and covers six minutes of moving time with no missing side or extra rep',()=>{
  assert.equal(WARMUP.reduce((n,m)=>n+exercises.moveLength?.(m),0),360);
  for(const hz of [30,60,120]){
    const e=create();
    e.start();
    assert.equal(e.update(1/hz).move,'squat');
    assert.ok(e.goTo('warmup-set'));
    const moves=new Map();
    for(let f=0;f<hz*(360+TRANSITION*5+5);f++){
      const s=e.update(1/hz);
      if(s.loops)break;
      assert.equal(s.program,'fitness');
      assert.equal(s.series,'warmup');
      if(s.preparing||!s.count)continue;
      const list=moves.get(s.move)??[];
      if(!moves.has(s.move))moves.set(s.move,list);
      const sig=s.direction+s.count;
      if(list.at(-1)!==sig)list.push(sig);
    }
    assert.equal(e.state.loops,1);
    assert.deepEqual([...moves.keys()],WARMUP.map(m=>m.id));
    assert.deepEqual(moves.get('warmMarch'),Array.from({length:180},(_,n)=>String(180-n)));
    for(const [id,total] of [['heelDig',60],['kneeTouch',30]])
      assert.deepEqual(moves.get(id),Array.from({length:total},(_,n)=>(n%2?'右':'左')+(n+1)));
    assert.deepEqual(moves.get('shoulderRoll'),Array.from({length:20},(_,n)=>(n%10<5?'向前':'向後')+(n%5+1)));
    assert.deepEqual(moves.get('kneeBend'),Array.from({length:10},(_,n)=>String(n+1)));
  }
});

test('an opposite hand follows the lifted leg, and the other shoe bears weight',()=>{
  for(const id of ['warmMarch','heelDig','kneeTouch','shoulderRoll','kneeBend']){
    for(let f=0;f<6*60;f++){
      const p=pose(id,f/60);
      assert.ok(p.feet.some(v=>v.u===DIMS.ankle&&!v.toe&&v.f===DIMS.feetF&&Math.abs(v.s)===DIMS.feetS));
      assert.ok(!p.hop);
      for(const v of p.feet)assert.ok(v.u>=height(v.toe)-.001);
      if(id==='kneeBend')assert.ok(p.pu>DIMS.hipU-DIMS.rise-10);
    }
  }
  for(const i of [0,1]){
    const tap=pose('kneeTouch',i+.5),heel=pose('heelDig',i+.5);
    assert.ok(tap.feet[i].u>30&&tap.kneeTap===(i?-1:1));
    assert.ok(tap.hands[1-i].f>tap.hands[i].f+25);
    assert.ok(heel.feet[i].toe<-.25&&heel.feet[i].f>30);
    assert.ok(heel.hands[1-i].f>heel.hands[i].f+30);
    for(const p of [heel,tap])assert.ok(p.shift*p.feet[i].s<0);
  }
});

test('pause, half speed, replay and switching out of a heel plant keep the workout clock and soles consistent',()=>{
  const e=create();e.start();e.goTo('warmup-set');
  assert.ok(e.goTo('heelDig'));const s=runTo(e,.48);
  const before=structuredClone(s.pose),time=s.seconds;
  assert.ok(e.coach('pause'));
  for(let i=0;i<60;i++)e.update(dt);
  assert.equal(e.state.seconds,time);assert.deepEqual(e.state.pose,before);
  e.coach('rate');e.coach('pause');
  for(let i=0;i<20;i++)e.update(dt);
  assert.ok(Math.abs(e.state.seconds-time-10*dt)<1e-6);
  assert.ok(e.coach('repeat'));assert.ok(e.update(dt).seconds<.1);
  runTo(e,.49);
  assert.ok(e.goTo('jog-set'));
  for(let i=0;i<60;i++){
    const s=e.update(dt);
    assert.equal(s.playback.rate,1);
    for(const f of s.pose.feet)assert.ok(f.u>=height(f.toe)-.001);
  }
  const after=runTo(e,4);
  assert.equal(after.count,12);
  assert.equal(after.program,'jog');assert.equal(after.series,null);
  e.goTo('warmup-set');e.goTo('shoulderRoll');runTo(e,1.7);e.stop();
  for(let i=0;i<300;i++)e.update(dt);
  assert.ok(!e.state.active);
  e.start();const again=runTo(e,.2);
  assert.equal(again.move,'squat');
  assert.equal(again.pose.shrug,0);assert.equal(again.pose.kneeTap,0);
});

async function player(t){
  const {avatar,THREE:T,bone}=await load();
  avatar.hide();t.after(()=>avatar.hide());
  const mesh=avatar.root.getObjectByName('outfit-baked');
  let time=0;
  const tick=p=>{
    avatar.update({visible:true,x:0,z:0,yaw:0,time:time+=dt,dt,exercise:{pose:p}});
    avatar.root.updateMatrixWorld(true);
  };
  const indices=re=>mesh.userData.parts.filter(p=>re.test(p.name)).flatMap(
    p=>Array.from({length:p.vertexCount},(_,i)=>p.vertexStart+i));
  const vertex=(i,v=new T.Vector3())=>mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld);
  const point=id=>bone(id).getWorldPosition(new T.Vector3());
  return {T,bone,mesh,tick,indices,vertex,point};
}

test('rendered soles: contact on every warm-up, heel digs actually lift the toes, no heel drift', {skip},async t=>{
  const {T,tick,indices,vertex}=await player(t),v=new T.Vector3();
  const shoes=['l','r'].map(k=>indices(new RegExp('sneaker-sole-'+k)));
  assert.ok(shoes.every(s=>s.length));
  for(const {id,repTime} of WARMUP){
    for(let f=-30;f<120*repTime;f+=2){
      tick(pose(id,Math.max(f,0)*dt));
      if(f<0)continue;
      const contacts=shoes.map(s=>{
        let y=Infinity,z=Infinity,start=Infinity;
        for(const i of s){
          vertex(i,v);y=Math.min(y,v.y);
          if(v.z<z){z=v.z;start=v.y;}
        }
        assert.ok(y>=-.035,id+' below floor '+y);
        return {y,z,toe:start};
      });
      assert.ok(Math.min(...contacts.map(a=>a.y))<.26,id+' missing ground contact');
      if(id==='heelDig'){
        const planted=contacts[1-Math.floor(f/60)];
        assert.ok(planted.y<.22&&planted.z>-30);
        if(f%60>=24&&f%60<=36){
          const heel=contacts[Math.floor(f/60)];
          assert.ok(heel.y<=.42&&heel.z<-49&&heel.toe>7);
        }
      }
    }
  }
});

test('a knee tap approaches with the opposite fingertips and clears the trouser on the way up and down', {skip},async t=>{
  const {T,point,vertex,tick,indices,mesh}=await player(t);
  const tri=new T.Triangle(),q=new T.Vector3(),index=mesh.geometry.index.array;
  const sides=['l','r'];
  for(let i=0;i<2;i++){
    const ids=indices(new RegExp('(smooth-hand|finger|thumb)-'+sides[1-i]));
    const part=mesh.userData.parts.find(p=>p.name==='outfit-continuous-trouser-'+sides[i]);
    assert.ok(ids.length&&part?.indexCount);
    for(let k=-24;k<=48;k+=2){
      tick(pose('kneeTouch',Math.max(0,i+k*dt)));
      if(k<12)continue;
      const knee=point('lowerleg'+sides[i]);
      const tips=ids.map(id=>vertex(id)).filter(v=>v.distanceToSquared(knee)<20*20);
      const surfaces=tips.map(v=>({v,d:Infinity,side:0}));
      const diff=new T.Vector3(),n=new T.Vector3();
      const trousers=Array.from({length:part.vertexCount},(_,j)=>vertex(part.vertexStart+j));
      const at=j=>trousers[index[j]-part.vertexStart];
      let distance=Infinity;
      for(let j=part.indexStart;j<part.indexStart+part.indexCount;j+=3){
        tri.a=at(j);tri.b=at(j+1);tri.c=at(j+2);
        if(tri.a.distanceToSquared(knee)>28*28)continue;
        tri.getNormal(n);
        for(const sample of surfaces){
          tri.closestPointToPoint(sample.v,q);
          diff.subVectors(sample.v,q);
          const d=diff.length();
          if(d<sample.d){
            sample.d=d;
            sample.side=diff.dot(n);
          }
          distance=Math.min(distance,d);
        }
      }
      for(const sample of surfaces)if(sample.d<2)
        assert.ok(sample.side>=-.02,'finger inside trouser '+sample.side);
      if(k===30)assert.ok(distance<.6,'gap over knee '+distance);
      if(k<=24||k>=36)assert.ok(distance>1,'crossed through cloth before contact');
    }
  }
});

test('shoulder circles reverse after five reps and remain in place with relaxed arms', {skip},async t=>{
  const {tick,point}=await player(t);
  const offsets=[];
  for(let f=-30;f<=1035;f+=3){
    tick(pose('shoulderRoll',Math.max(0,f*dt)));
    if(![45,135,945,1035].includes(f))continue;
    offsets.push(['l','r'].map(s=>{
      const arm=point('upperarm'+s),wrist=point('palm'+s);
      assert.ok(arm.y-wrist.y>48);
      return arm.z-point('shoulder'+s).z;
    }));
  }
  for(const i of [0,1]){
    assert.ok(offsets[0][i]-offsets[1][i]>3.4);
    assert.ok(offsets[3][i]-offsets[2][i]>3.4);
  }
});


test('stopping or changing programmes at peak lift returns the limb gradually', {skip},async t=>{
  const {T,tick,bone}=await player(t);
  const limbs=['lowerarm','palm','shoulder','foot'].flatMap(k=>[bone(k+'l'),bone(k+'r')]);
  const sample=()=>limbs.map(b=>[b.getWorldPosition(new T.Vector3()),b.getWorldQuaternion(new T.Quaternion())]);
  for(const [id,next] of [['kneeTouch','stop'],['kneeTouch','jog-set'],['heelDig','pushup'],
                           ['shoulderRoll','stretch-set'],['kneeBend','fitness-set']]){
    const e=create();e.start();e.goTo('warmup-set');e.goTo(id);
    for(let f=0;f<225;f++){
      const s=e.update(dt);
      tick(s.pose);
      if(!s.preparing&&s.seconds>=get(id).repTime*.49)break;
    }
    let prev=sample();
    if(next==='stop')e.stop();
    else {
      if(next==='pushup')e.goTo('fitness-set');
      assert.ok(e.goTo(next));
    }
    let arrived=false;
    for(let f=0;f<360;f++){
      const s=e.update(dt);
      if(!s.active){arrived=next==='stop';break;}
      tick(s.pose);
      const frame=sample();
      frame.forEach(([p,q],i)=>{
        assert.ok(p.distanceTo(prev[i][0])<6,id+' jumped to '+next);
        assert.ok(q.angleTo(prev[i][1])<.26,id+' snapped to '+next);
      });
      prev=frame;
      if(!s.preparing&&s.seconds>.02){arrived=next!=='stop';break;}
    }
    assert.ok(arrived,id+' failed to settle');
  }
});
