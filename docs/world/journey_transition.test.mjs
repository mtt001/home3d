import test from 'node:test';
import assert from 'node:assert/strict';
import {createJourneyTransition} from './journey_transition.js';
// Well above every registered solid (the 4C walls start at the plan origin).
const view=x=>({camera:[x,5000,0],target:[x,5001,0]});
test('camera eases across segments in real time and fades on region changes',()=>{
 const c=createJourneyTransition();
 assert.deepEqual(c.update(view(0),{segment:0,region:'indoor',dt:.1}).camera,[0,5000,0]);
 let s=c.update(view(100),{segment:1,region:'outdoor',dt:.1});
 assert.ok(s.camera[0]>0&&s.camera[0]<100);assert.ok(s.opacity>0);
 for(let i=0;i<6;i++)s=c.update(view(100),{segment:1,region:'outdoor',dt:.1});
 assert.deepEqual(s.camera,[100,5000,0]);assert.equal(s.opacity,0);
 s=c.update(view(200),{segment:1,region:'outdoor',dt:.1,seek:true});
 assert.ok(s.camera[0]>100&&s.camera[0]<200);
});
