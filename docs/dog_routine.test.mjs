import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {dailyPeriod,makeDogBrain} from './dog_brain.js';
const clock=h=>new Date('2026-12-17T'+String(h).padStart(2,'0')+':15:00+08:00');
test('Taipei midnight, meal slots and daytime nap',()=>{
 assert.deepEqual([0,5,6,7,13,15,18,20,21,22].map(h=>dailyPeriod(clock(h)).phase),['sleep','sleep','active','meal','nap','active','meal','active','sleep','sleep']);
 assert.notEqual(dailyPeriod(clock(7)).slot,dailyPeriod(clock(18)).slot);
});
test('one autonomous meal per dog per slot and quiet night with manual override',()=>{
 const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
 const b=makeDogBrain(m,m.furniture);
 b.setRoutine(clock(7));
 const counts=[0,0],prev=[];
 for(let i=0;i<1600;i++)b.update(.1).forEach((d,j)=>{
   if(d.state==='eat'&&prev[j]!=='eat')counts[j]++;
   prev[j]=d.state;
 });
 assert.deepEqual(counts,[1,1]);
 b.setRoutine(clock(23));
 for(let i=0;i<500;i++)b.update(.1);
 assert.ok(b.poses.every(d=>d.state==='down'));
 b.playHold('狗-2',0,'sit');b.update(.2);
 assert.equal(b.poses[1].state,'sit');
 b.setRoutine(null);b.playEnd();
});
