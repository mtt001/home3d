// Routes 2 and 3 and the stairs option: the two outdoor camera flaws found there (route 1 shares both).
import test from 'node:test';
import assert from 'node:assert/strict';
import {journeyCamera,createCrossingBlend} from './journey_view.js';
import {createOutdoorCameraGuard,SIGHT_MIN_SHRINK} from './journey_outdoor_camera.js';

const turn=(a,b)=>{const d=v=>{const x=v.target.map((c,i)=>c-v.camera[i]),n=Math.hypot(...x);return x.map(c=>c/n);};
  const p=d(a),q=d(b);return Math.acos(Math.min(1,p[0]*q[0]+p[1]*q[1]+p[2]*q[2]))*180/Math.PI;};

test('waiting at a signal eases to the signal view and back, never a one-frame swing',()=>{
  const owner=[0,0,0],walk=()=>journeyCamera(owner,0,'follow','outdoor-route',null,null);
  const signal=journeyCamera(owner,0,'follow','outdoor-route',null,[300,431,2000]);
  assert.ok(turn(walk(),signal)>15,'the two views really differ');
  const blend=createCrossingBlend();let last=walk(),worst=0;
  const run=(sig,frames)=>{for(let i=0;i<frames;i++){const v=blend.step(walk(),sig,owner,{dt:1/30});worst=Math.max(worst,turn(last,v)*30);last=v;}};
  run(signal,90);assert.deepEqual(last.camera.map(Math.round),signal.camera.map(Math.round));
  run(null,90);assert.deepEqual(last,walk());
  assert.ok(worst<90,'camera turned '+Math.round(worst)+' deg/s');
  // A seek shows the finished view at once.
  assert.deepEqual(blend.step(walk(),signal,owner,{snap:true}).camera.map(Math.round),signal.camera.map(Math.round));
});

test('a building on the sight line never pulls the lens onto his back',()=>{
  // Everything further than 1.2 m behind the owner is hidden by a wall (a corner he has just walked past).
  const guard=createOutdoorCameraGuard({groundY:()=>0,blocked:(head,cam)=>cam[0]<-120});
  const {camera}=guard.apply({camera:[-400,220,0],target:[0,75,0]},{snap:true});
  assert.ok(-camera[0]>=400*SIGHT_MIN_SHRINK-.01,'lens '+Math.round(-camera[0])+' cm behind him');
});
