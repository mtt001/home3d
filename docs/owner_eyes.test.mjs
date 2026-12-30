import test from 'node:test';
import assert from 'node:assert/strict';
import {createEyes,EYE_SIDE,EYE_DOWN,LID} from './owner_eyes.js';
const run=(eyes,n,...a)=>{let o;for(let i=0;i<n;i++)o=eyes(1/30,...a);return {...o};};
test('a look at a dog beside him moves the iris visibly, never into a side-eye',()=>{
  const a=run(createEyes(),30,.011*.75,.006);
  assert.ok(a.x>.013&&a.x<=EYE_SIDE,'side '+a.x);
  assert.ok(Math.abs(run(createEyes(),30,-.011*.75).x+a.x)<1e-9,'both sides alike');
  assert.ok(run(createEyes(),30,.05).x<=EYE_SIDE);
});
test('small idle movements stay small',()=>assert.ok(run(createEyes(),30,.003).x<=.0031));
test('reading lowers eyes and lids; looking up from the page raises them again',()=>{
  const eyes=createEyes(),life={id:'read',weight:1};
  const a=run(eyes,60,0,0,0,life);
  assert.ok(Math.abs(a.y+EYE_DOWN)<1e-4&&Math.abs(a.lid-LID)<1e-3);
  assert.ok(run(eyes,60,.008,.006,0,life,true).y>-.0095);
  assert.ok(Math.abs(run(eyes,90,0,0,0,{id:'tv',weight:1}).y)<1e-4,'television: straight ahead');
});
test('the lids move without a jump at 10 to 60 frames a second',()=>{
  for(const fps of [10,30,60]){
    const eyes=createEyes();let last=0,peak=0;
    for(let i=0;i<fps*2;i++){const o=eyes(1/fps,0,0,0,{id:'pad',weight:Math.min(1,i/fps/.4)});peak=Math.max(peak,(o.lid-last)*fps);last=o.lid;}
    assert.ok(peak<1.2,fps+' '+peak);
  }
});
test('his eyes follow the lines of a page and leave them for a dog',()=>{
  const eyes=createEyes(),life={id:'read',weight:1};
  const l=run(eyes,30,0,0,0,life,false,1,.008).x,r=run(eyes,30,0,0,0,life,false,1,-.008).x;
  assert.ok(l>.009&&r<-.009&&l<.013);
  assert.ok(run(eyes,30,.008,.006,0,life,true,1,-.008).x>.01);
});
test('a dog lying near does not pull his eyes from the television',()=>{
  const o=run(createEyes(),90,.003,.006,0,{id:'tv',weight:1},false,1,-.008);
  assert.ok(o.x<-.009&&o.y>-1e-4&&o.lid<1e-3);
});
test('on the television his eyes wander a little over the picture',()=>{
  const x=run(createEyes(),30,.003,.006,0,{id:'tv',weight:1}).x;
  assert.ok(x>.006&&x<.009,'x '+x);
});
test('standing beside a dog his lids stay open',()=>{
  const o=run(createEyes(),90,.008,.006,0,null,true);
  assert.equal(o.lid,0);assert.ok(o.y<-.007);
});
test('a camera at his side does not draw his eyes off the television or the desk',()=>{
  for(const id of ['tv','desk'])assert.ok(Math.abs(run(createEyes(),60,.011,0,0,{id,weight:1}).x)<.008,id);
});
test('leaving a page the eyes glide, in tens of milliseconds, not in one frame',()=>{
  const eyes=createEyes(),life={id:'read',weight:1};run(eyes,60,.003,0,0,life,false,1,-.008);
  const a=eyes(1/60,.003,0,0,life,false,1,-.008).x,b=eyes(1/60,.003,0,0,life,true,1,-.008).x;
  assert.ok(Math.abs(b-a)<.006,'step '+Math.abs(b-a));
});
