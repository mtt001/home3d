import test from 'node:test';
import assert from 'node:assert/strict';
import {createFamilyView,CANDIDATES,HOLD} from './camera_family.js';
import * as life from './life_camera.js';

// Him at the origin facing +z; the follow camera behind him; one dog beside him.
const scene=(dogs=[{x:80,y:36,z:40}])=>({head:{x:0,y:160,z:0},fx:0,fz:1,dogs,tan:.74,aspect:1.33,
  lens:{x:0,y:195,z:-300},lensAim:{x:0,y:90,z:0},base:{x:0,y:195,z:-300},baseAim:{x:0,y:90,z:0}});
const open=()=>createFamilyView({clear:()=>1,inside:()=>true,boxes:()=>[]});
const run=(view,now,seconds,opts={allowed:true,moving:false})=>{
  let cuts=0;
  for(let i=0;i<seconds*60;i++){view.tick(1/60,now,opts);cuts+=view.cut;}
  return cuts;
};

test('left alone behind him, the lens takes a front view that holds his face and the dog',()=>{
  const view=open(), now=scene();
  run(view,now,1);
  assert.equal(view.on,false,'not while he has only just stopped');
  const cuts=run(view,now,5);
  assert.ok(view.on);
  assert.ok(view.shot.eye.z>0,'in front of him');
  assert.equal(cuts,1,'a swing that large is one cut');
});

test('walking hands the camera back at once, and a held view waits before the next',()=>{
  const view=open(), now=scene();
  run(view,now,5);
  view.tick(1/60,now,{allowed:true,moving:true});
  assert.equal(view.on,false);
  run(view,now,HOLD/2);
  assert.equal(view.on,false,'no second change so soon');
  run(view,now,HOLD);
  assert.ok(view.on);
});

test('a view that will do is kept, and no two changes come within the hold',()=>{
  const view=open(), now=scene(), changes=[];
  let last='';
  for(let i=0;i<60*60;i++){
    // A dog that keeps running from one side of him to the other.
    now.dogs[0].x=Math.sin(i/90)*260;now.dogs[0].z=Math.cos(i/130)*260;
    view.tick(1/60,now,{allowed:true,moving:false});
    const at=view.on?Math.round(Math.atan2(view.shot.eye.x-view.shot.aim.x,view.shot.eye.z-view.shot.aim.z)*4):'follow';
    const jumped=last!==''&&(at==='follow')!==(last==='follow');
    if(jumped||view.cut)changes.push(i/60);
    last=at;
  }
  for(let i=1;i<changes.length;i++)assert.ok(changes[i]-changes[i-1]>=HOLD-.02,changes.join());
});

test('a wall in front of him keeps the lens on his side of it',()=>{
  const wall=60;   // z = 60, he faces it
  const view=createFamilyView({clear:(x,z,dx,dz)=>dz>0&&z+dz>wall?(wall-z)/dz:1,inside:(x,z)=>z<wall,boxes:()=>[]});
  const now=scene();
  run(view,now,6);
  if(view.on)assert.ok(view.shot.eye.z<wall);
});

test('the viewer takes it from where the lens is, and nothing changes while they hold it',()=>{
  const view=open(), now=scene();
  run(view,now,5);
  view.keep({x:1,y:150,z:200},{x:2,y:90,z:3});
  run(view,now,HOLD*2,{allowed:true,moving:false,held:true});
  assert.deepEqual([view.shot.eye,view.shot.aim],[{x:1,y:150,z:200},{x:2,y:90,z:3}]);
});

test('one candidate a frame',()=>{
  let boxesRead=0, inside=0;
  const view=createFamilyView({clear:()=>1,inside:()=>{inside++;return true;},boxes:()=>{boxesRead++;return [];}});
  const now=scene();
  run(view,now,3);
  const before=inside;
  view.tick(1/60,now,{allowed:true,moving:false});
  assert.ok(inside-before<=2);
  assert.ok(CANDIDATES<=120);
});

test('a dog behind his torso prompts a side view even if the furniture is clear',()=>{
  const view=createFamilyView({clear:()=>1,inside:()=>true,boxes:()=>[],ownerBlocks:life.ownerBlocks}),now=scene([{x:0,y:36,z:-65}]);
  now.base={x:0,y:150,z:240};now.baseAim={x:0,y:90,z:-20};
  now.lens=now.base;now.lensAim=now.baseAim;
  run(view,now,15);
  assert.ok(view.on&&Math.abs(view.shot.eye.x)>30,'look past his side');
});

test('a distant same-bearing set-up is one cut',()=>{
  const view=open(),now=scene();
  now.base={x:0,y:195,z:600};now.baseAim={x:0,y:90,z:0};
  now.lens=now.base;now.lensAim=now.baseAim;
  let cuts=0;
  for(let i=0;i<900;i++){view.tick(1/60,now,{allowed:true,moving:false});cuts+=view.cut;}
  assert.ok(view.on);
  assert.equal(cuts,1);
});
