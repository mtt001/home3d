import test from 'node:test';
import assert from 'node:assert/strict';
import {createFamilyView} from './camera_family.js';
import {boxEntry} from './fpv_workout_view.js';

// He sits at the origin facing +z with a folding chair just before his shins. The view picked while
// he walks up to the seat must already see his knees and feet, so that nothing has to change after.
const chair={min:{x:-25,y:0,z:45},max:{x:25,y:89,z:70}};
const sees=(eye,x,y,z)=>{
  const dx=x-eye.x,dy=y-eye.y,dz=z-eye.z,far=Math.hypot(dx,dy,dz);
  return !(boxEntry(chair,eye,dx/far,dy/far,dz/far)<far-6);
};
for(const fps of [30,60])test(`the view for a seated man clears his knees and feet at ${fps} fps`,()=>{
  const view=createFamilyView({clear:()=>1,inside:()=>true,boxes:()=>[chair]});
  const seat={x:0,z:0,fx:0,fz:1};
  const now={head:{x:0,y:118,z:200},fx:0,fz:1,dogs:[{x:60,y:29,z:30}],tan:.74,aspect:4/3,
    base:{x:0,y:150,z:-200},baseAim:{x:0,y:100,z:0},seat,lap:seat,urgent:true,settled:true,hold:7};
  for(let i=0;i<3*fps&&!view.on;i++){now.urgent=true;view.tick(1/fps,now,{allowed:true,moving:false});}
  assert.ok(view.on);
  const eye=view.shot.eye;
  assert.ok(sees(eye,0,50,25)&&sees(eye,0,10,32),JSON.stringify(eye));
  assert.ok(Math.hypot(eye.x,eye.y-118,eye.z+8)>=250,'room for the dogs: '+JSON.stringify(eye));
});
for(const fps of [30,60])test(`no cut to the seat while he walks by under the new lens at ${fps} fps`,()=>{
  const view=createFamilyView({clear:()=>1,inside:()=>true,boxes:()=>[chair]});
  const seat={x:0,z:0,fx:0,fz:1};
  // Behind the seat, out of any picture taken from before it.
  const now={head:{x:0,y:150,z:600},fx:0,fz:-1,dogs:[{x:60,y:29,z:30}],tan:.74,aspect:4/3,
    base:{x:0,y:150,z:-200},baseAim:{x:0,y:100,z:0},seat,lap:seat,urgent:true,settled:true,hold:7};
  for(let i=0;i<3*fps;i++){now.urgent=true;view.tick(1/fps,now,{allowed:true,moving:false});}
  assert.ok(!view.on,JSON.stringify(view.shot));
});
for(const fps of [30,60])test(`a dog that leaves the seated picture is sought after 3 s at ${fps} fps`,()=>{
  const view=createFamilyView({clear:()=>1,inside:()=>true,boxes:()=>[chair]});
  const lap={x:0,z:0,fx:0,fz:1}, dog={x:60,y:29,z:30};
  const now={head:{x:0,y:118,z:-8},fx:0,fz:1,dogs:[dog],tan:.74,aspect:4/3,
    base:{x:0,y:150,z:-200},baseAim:{x:0,y:100,z:0},seat:null,lap,urgent:true,settled:true,hold:7};
  const run=seconds=>{for(let i=0;i<seconds*fps;i++){now.urgent=true;view.tick(1/fps,now,{allowed:true,moving:false});}};
  run(4);assert.ok(view.on);
  const before={...view.shot.eye};
  // Off to one side, out of this picture.
  dog.x=-330;dog.z=150;
  run(2.5);
  assert.deepEqual({...view.shot.eye},before,'not at once: it may only be passing');
  run(8);
  assert.ok(Math.hypot(view.shot.eye.x-before.x,view.shot.eye.y-before.y,view.shot.eye.z-before.z)>30,JSON.stringify([before,view.shot.eye]));
});

for(const fps of [30,60])test(`the settled seated man is shown near and from before, then wide again, at ${fps} fps`,async()=>{
  const view=createFamilyView({clear:()=>1,inside:()=>true,boxes:()=>[chair]});
  await view.ready;
  const lap={x:0,z:0,fx:0,fz:1}, dogs=[{x:200,y:29,z:-60},{x:-200,y:29,z:-60}];
  const now={head:{x:0,y:118,z:-8},fx:0,fz:1,dogs,tan:.74,aspect:4/3,
    base:{x:0,y:150,z:-200},baseAim:{x:0,y:100,z:0},seat:null,lap,urgent:true,settled:true,hold:7};
  const cuts=[];
  for(let i=0;i<32*fps;i++){
    now.urgent=true;view.tick(1/fps,now,{allowed:true,moving:false});
    const e=view.shot.eye, flat=Math.hypot(e.x,e.z+8);
    if(view.cut)cuts.push({at:i/fps,far:flat,front:(e.z+8)/flat});
  }
  const close=cuts.findIndex(c=>c.far<=300&&c.front>=.55);
  assert.ok(close>0&&cuts[close+1],JSON.stringify(cuts));
  assert.equal(cuts[close+1].front,cuts[close-1].front,'back to the wide view it came from: '+JSON.stringify(cuts));
  for(let n=1;n<cuts.length;n++)assert.ok(cuts[n].at-cuts[n-1].at>=7.9,JSON.stringify(cuts));
});
