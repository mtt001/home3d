import test from 'node:test';
import assert from 'node:assert/strict';
import {createJourney} from './journey.js';
import {shoeSurface,landingFootY,createHeadingSmoother} from './journey_stairs.js';
import {createStairSteps} from './journey_stair_steps.js';
const skip=!process.env.HOME3D_THREE_MODULE&&'needs HOME3D_THREE_MODULE';

const surface=(x,z,y)=>shoeSurface(x,z,y)??landingFootY(x,z,y);
const make=()=>createJourney({access:'stairs',route:{p:[[0,0],[1,1],[0,0]],total:10},toScene:(x,y,z)=>[x*100,y*100,z*100],ground:()=>0});

test('the house floor at both ends carries a footfall',()=>{
  for(const seg of make().segments.filter(s=>s.type==='stairs')){
    const {holds}=createStairSteps(seg.points,seg.lengths,surface);
    assert.ok(Math.abs(holds[0].h-seg.points[0][1])<1.5,`starts at ${holds[0].h}`);
    assert.ok(Math.abs(holds.at(-1).h-seg.points.at(-1)[1])<1.5,`ends at ${holds.at(-1).h}`);
  }
});

// Across both ends of each flight segment, as the player drives him.
test('walking on to and off the building stairs nothing jumps and the left shoe stays on the left',{skip},async()=>{
  const {load}=await import('../../tools/motion_fixture.mjs');
  const {THREE,avatar,bone}=await load();
  const at=n=>bone(n).getWorldPosition(new THREE.Vector3()),DT=1/60,SIDE=1.5,bad=[];
  for(const mode of ['down','up','reversed'])for(const speed of [1,5]){
    const journey=make(),stairs=journey.segments.filter(s=>s.type==='stairs')[mode==='up'?1:0],end=stairs.start+stairs.duration;
    const way=createStairSteps(stairs.points,stairs.lengths,surface);
    // Reversed: 回家 pressed two seconds before the foot of the flight, then back past its top.
    const windows=mode==='reversed'?[[end-2,end-5],[stairs.start+SIDE,stairs.start-SIDE]]:[[stairs.start-SIDE,stairs.start+SIDE],[end-SIDE,end+SIDE]];
    for(const [from,to] of windows){
      const dir=Math.sign(to-from),warm=from-dir*2*speed;
      avatar.hide();journey.reset();
      if(mode==='reversed'){journey.play();journey.seek(end-2);journey.returnHome();}
      const turn=createHeadingSmoother({rate:14});   // as the player turns him: no faster than 5 rad/s
      let target=0,prev=null,wrong=0,frames=0,foot=0,hip=0;
      for(let t=mode==='reversed'&&from===end-2?from:warm;(to-t)*dir>0;t+=dir*DT*speed){
        journey.seek(t);
        const s=journey.sample(),[x,y,z]=s.position;
        if(Math.hypot(s.direction[0],s.direction[2])>.2)target=Math.atan2(s.direction[0],-s.direction[2]);
        const yaw=turn.step(target,DT*speed,false,14,5);
        const stairAt=s.type==='stairs'?Object.assign(()=>null,{y,solve:true,most:0,feet:way.sample(s.pathT*stairs.length)}):null;
        avatar.update({x,z,yaw,walking:s.moving,walkDistance:s.walkDistance,playback:speed,visible:true,dt:DT,stairAt});
        avatar.root.position.y=y;avatar.root.updateMatrixWorld(true);
        const L=at('footl'),R=at('footr'),H=at('hips');
        // (Before the climb he turns a sharp corner in the lobby: that is the walk's own turn, not the change of segment.)
        const corner=mode==='up'&&stairs.start-t>.35&&stairs.start-t<1.25;
        if(prev&&(t-from)*dir>=0&&!corner){
          foot=Math.max(foot,L.distanceTo(prev.L),R.distanceTo(prev.R));hip=Math.max(hip,Math.abs(H.y-prev.H.y));
          const left=at('upperlegl').sub(at('upperlegr')).setY(0).normalize();
          frames++;if(L.clone().sub(R).dot(left)<-4)wrong++;   // crossed to be seen, not merely in line
        }
        prev={L,R,H};
      }
      const name=`${mode} ${speed}x ${from<stairs.start+stairs.duration/2?'start':'end'} of the segment`;
      console.log(name,'foot',foot.toFixed(1),'hips',hip.toFixed(1),'wrong side',wrong,'of',frames);
      // 4.1: an ordinary step of the lobby walk, well after the hand-over, lifts the hips 4.0 cm.
      if(speed===1&&(foot>12||hip>4.1))bad.push(`${name}: foot ${foot.toFixed(1)} hips ${hip.toFixed(1)} cm in a frame`);
      if(wrong>frames*.1)bad.push(`${name}: the left shoe is on the right in ${wrong} of ${frames} frames`);
    }
  }
  assert.deepEqual(bad,[]);
});
