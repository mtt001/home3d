import test from 'node:test';
import assert from 'node:assert/strict';
import {createJourney} from './journey.js';
import {shoeSurface,landingFootY} from './journey_stairs.js';
import {createStairSteps} from './journey_stair_steps.js';
const skip=!process.env.HOME3D_THREE_MODULE&&'needs HOME3D_THREE_MODULE';

const surface=(x,z,y)=>shoeSurface(x,z,y)??landingFootY(x,z,y);
const stairs=()=>createJourney({access:'stairs',route:{p:[[0,0],[1,1],[0,0]],total:10},toScene:(x,y,z)=>[x*100,y*100,z*100],ground:()=>0})
  .segments.filter(s=>s.type==='stairs');

test('every footfall on the building flights is on the floor under it, one tread at a time',()=>{
  const segments=stairs();
  assert.equal(segments.length,2);
  for(const seg of segments){
    const way=createStairSteps(seg.points,seg.lengths,surface);
    way.holds.forEach((s,i)=>{
      // Off the flights and landings (the house floors at both ends) the floor is the path itself.
      const top=surface(s.x,s.z,s.h)??way.at(s.d)[1];
      assert.ok(Math.abs(top-s.h)<1.5,`footfall ${i} is ${top} against ${s.h}`);
      if(i)assert.ok(Math.abs(s.h-way.holds[i-1].h)<=20,`footfall ${i} skips a tread`);
    });
  }
});

test('a planted shoe stays put and the moving one only goes on',()=>{
  for(const seg of stairs()){
    const way=createStairSteps(seg.points,seg.lengths,surface);
    let prev=way.sample(0),jump=0;
    for(let d=1;d<=seg.length;d++){
      const now=way.sample(d);
      now.feet.forEach((f,i)=>{const p=prev.feet[i];jump=Math.max(jump,Math.hypot(f.x-p.x,f.y-p.y,f.z-p.z));});
      prev=now;
    }
    assert.ok(jump<6,`a shoe jumped ${jump.toFixed(1)} cm in 1 cm of walking`);
  }
});

test('on the flights the knees stay easy and each shoe comes down on its tread',{skip},async()=>{
  const {load}=await import('../../tools/motion_fixture.mjs');
  const {THREE,avatar,bone}=await load();
  const at=n=>bone(n).getWorldPosition(new THREE.Vector3());
  for(const [n,seg] of stairs().entries()){
    const way=createStairSteps(seg.points,seg.lengths,surface),journey=createJourney({access:'stairs',route:{p:[[0,0],[1,1],[0,0]],total:10},toScene:(x,y,z)=>[x*100,y*100,z*100],ground:()=>0});
    let yaw=0,most=0,count=0;
    avatar.hide();
    for(let t=seg.start;t<seg.start+seg.duration-1;t+=1/60){
      journey.seek(t);
      const s=journey.sample(),[x,y,z]=s.position;
      if(Math.hypot(s.direction[0],s.direction[2])>.2)yaw=Math.atan2(s.direction[0],-s.direction[2]);
      const stairAt=Object.assign(()=>null,{y,solve:true,most:0,feet:way.sample(s.pathT*seg.length)});
      avatar.update({x,z,yaw,walking:true,walkDistance:s.walkDistance,visible:true,dt:1/60,stairAt});
      avatar.root.position.y=y;avatar.root.updateMatrixWorld(true);
      if(++count<90)continue;
      for(const q of ['l','r']){
        const hip=at('upperleg'+q),knee=at('lowerleg'+q),foot=at('foot'+q);
        most=Math.max(most,180-hip.sub(knee).angleTo(foot.sub(knee))*180/Math.PI);
      }
    }
    assert.ok(most<110,`${n?'up':'down'}: a knee bends ${most.toFixed(0)} degrees`);
  }
});

test('two halts a step apart are walked between, not waited out',async()=>{
  const {createPace}=await import('./journey_pace.js');
  const pace=createPace(1000,d=>[d,0,0],[400,430]);
  const gap=pace.timeAt(430)-pace.timeAt(400);
  assert.ok(gap>.4&&gap<2,`30 cm between two halts took ${gap.toFixed(1)} s`);
});
