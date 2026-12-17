import test from 'node:test';
import assert from 'node:assert/strict';
import {createJourneyTransition} from './journey_transition.js';
// Well above every registered solid (the 4C walls start at the plan origin).
const view=x=>({camera:[x,5000,0],target:[x,5001,0]});
test('camera eases across segments in real time; a region change eases in full view (no curtain flash)',()=>{
 const c=createJourneyTransition();
 assert.deepEqual(c.update(view(0),{segment:0,region:'indoor',dt:.1}).camera,[0,5000,0]);
 let s=c.update(view(100),{segment:1,region:'outdoor',dt:.1});
 assert.ok(s.camera[0]>0&&s.camera[0]<100);assert.equal(s.opacity,0);
 for(let i=0;i<6;i++)s=c.update(view(100),{segment:1,region:'outdoor',dt:.1});
 assert.deepEqual(s.camera,[100,5000,0]);assert.equal(s.opacity,0);
 s=c.update(view(200),{segment:1,region:'outdoor',dt:.1,seek:true});
 assert.ok(s.camera[0]>100&&s.camera[0]<200);
});
test('a seek across the indoor/outdoor seam is still covered by the curtain',()=>{
 const c=createJourneyTransition();
 c.update(view(0),{segment:0,region:'indoor',dt:.1});
 const s=c.update(view(100),{segment:5,region:'outdoor',dt:.1,seek:true});
 assert.ok(s.opacity>0);
});
test('a restage inside one segment eases instead of cutting',()=>{
 const c=createJourneyTransition();
 c.update(view(0),{segment:0,region:'indoor',dt:1/60,restage:true});
 const jump={camera:[800,5000,0],target:[0,5001,0]};
 let s=c.update(jump,{segment:0,region:'indoor',dt:1/60,restage:true});
 assert.ok(s.camera[0]<60,'first frame stays near the old spot: '+s.camera[0]);
 for(let i=0;i<60;i++)s=c.update(jump,{segment:0,region:'indoor',dt:1/60,restage:true});
 assert.deepEqual(s.camera,[800,5000,0]);
 // Without restage the same jump is a cut (unchanged behaviour elsewhere).
 const d=createJourneyTransition();d.update(view(0),{segment:0,region:'indoor',dt:1/60});
 assert.deepEqual(d.update(jump,{segment:0,region:'indoor',dt:1/60}).camera,[800,5000,0]);
});
