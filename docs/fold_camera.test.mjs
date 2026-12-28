import test from 'node:test';
import assert from 'node:assert/strict';
import {createPartitions} from './camera_occlusion.js';
import {createOperator,mealShot} from './life_camera.js';

const walls={wallHeight:250,walls:[{x0:-500,y0:-70,x1:500,y1:-70,t:12,h:250}],openings:[]};
const between=createPartitions(walls);
const eye={x:0,y:160,z:-70},aim={x:0,y:110,z:0};
const frame={dt:1/60,x:0,z:0,head:172,yaw:0,walking:false,key:'takein:3',
  eye,aim,tan:.74,aspect:1.33,compose:()=>({eye,aim})};

test('a lens inside a partition is detected even when no centreline is crossed',()=>{
  assert.equal(between.contains(0,160,-70),true);
  assert.equal(between.contains(0,260,-70),false);
  assert.equal(between.contains(0,160,-50),false);
  const shifted=createPartitions(walls,100,200);
  assert.equal(shifted.contains(-100,160,-270),true);
});

test('a fixed shot inside the wall is replaced by a clear view of the worker',()=>{
  const op=createOperator({boxes:()=>[],between});
  for(let i=0;i<180;i++)op.tick({...frame,fresh:i===0,fixed:{eye,aim}});
  const e=op.shot.eye;
  assert.equal(between.contains(e.x,e.y,e.z),false,'lens outside wall');
  assert.equal(between(e.x,e.y,e.z,0,0),0,'clear of partition');
});

test('the meal shot includes the standing owner and both bowls',()=>{
  const {eye,aim}=mealShot({end:{x:0,y:0},yaw:0});
  const sub=(a,b)=>[a.x-b.x,a.y-b.y,a.z-b.z];
  const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
  const unit=a=>{const n=Math.hypot(...a);return a.map(x=>x/n);};
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const forward=unit(sub(aim,eye)),right=unit(cross(forward,[0,1,0])),up=cross(right,forward);
  for(const point of [{x:0,y:172,z:0},{x:0,y:112,z:0},{x:-14,y:27,z:-30},{x:14,y:27,z:-30}]){
    const d=sub(point,eye),depth=dot(d,forward);
    assert.ok(depth>0&&Math.abs(dot(d,up)/depth)<.74&&Math.abs(dot(d,right)/depth)<.74,
      'outside the frame '+JSON.stringify(point));
  }
});
