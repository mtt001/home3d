import test from 'node:test';
import assert from 'node:assert/strict';
import {createSubjectKeeper,CANDIDATES} from './camera_subjects.js';

const open={clear:()=>1,inside:()=>true,boxes:()=>[]};
const view=()=>({eye:{x:0,y:160,z:200},aim:{x:0,y:100,z:0}});
const scene=dogs=>({head:{x:0,y:155,z:0},hands:[{x:-20,y:90,z:0},{x:20,y:90,z:0}],dogs,tan:.74,aspect:1.33});
function run(keeper,now,seconds,options,step){
  let v=view(),last=null;
  for(let i=0;i<seconds*30;i++){v=view();keeper.tick(1/30,v.eye,v.aim,now,options);if(last)step?.(v,last);last=v;}
  return v;
}
function seen(v,p,tan=.74,aspect=1.33){
  let fx=v.aim.x-v.eye.x,fy=v.aim.y-v.eye.y,fz=v.aim.z-v.eye.z;const l=Math.hypot(fx,fy,fz);fx/=l;fy/=l;fz/=l;
  const r=Math.hypot(fx,fz),rx=-fz/r,rz=fx/r,ux=-rz*fy,uy=rz*fx-rx*fz,uz=rx*fy;
  const x=p.x-v.eye.x,y=p.y-v.eye.y,z=p.z-v.eye.z,a=x*fx+y*fy+z*fz;
  return a>0&&Math.abs(x*rx+z*rz)<=a*tan*aspect&&Math.abs(x*ux+y*uy+z*uz)<=a*tan;
}

test('a view that already holds everyone is left exactly as it was',()=>{
  const keeper=createSubjectKeeper(open),v=run(keeper,scene([{x:60,y:36,z:60}]),6);
  assert.deepEqual(v,view());
});
test('a dog out of the picture is brought in, without a jump',()=>{
  const keeper=createSubjectKeeper(open),dog={x:250,y:36,z:40};
  assert.ok(!seen(view(),dog));
  let far=0;
  const v=run(keeper,scene([dog]),10,undefined,(a,b)=>{far=Math.max(far,Math.hypot(a.eye.x-b.eye.x,a.eye.y-b.eye.y,a.eye.z-b.eye.z));});
  assert.ok(seen(v,dog),JSON.stringify(keeper.cur));
  assert.ok(seen(v,{x:0,y:155,z:0}),'him too');
  assert.ok(far<=8,'a step of '+far.toFixed(1)+' cm in one frame');
});
test('a dog too far off to read brings the lens nearer',()=>{
  const keeper=createSubjectKeeper(open),dog={x:30,y:36,z:-40};
  const v=run(keeper,scene([dog]),10);
  assert.ok(Math.hypot(v.eye.x-dog.x,v.eye.y-dog.y,v.eye.z-dog.z)<235,JSON.stringify(keeper.cur));
});
test('a view the viewer has taken is left as it stands, until it is given back',()=>{
  const keeper=createSubjectKeeper(open),dog={x:250,y:36,z:40};
  run(keeper,scene([dog]),10);const had={...keeper.cur};
  assert.ok(had.mix||had.yaw||had.scale!==1);
  run(keeper,scene([{x:-250,y:36,z:40}]),10,{held:true});
  assert.deepEqual({yaw:keeper.cur.yaw,scale:keeper.cur.scale,mix:keeper.cur.mix},{yaw:had.yaw,scale:had.scale,mix:had.mix});
  const v=run(keeper,scene([dog]),10,{allowed:false});
  assert.deepEqual(v,view(),'given up, it eases back to the plain view');
});
test('never out through a wall',()=>{
  const keeper=createSubjectKeeper({...open,clear:(x,z,dx,dz)=>Math.hypot(dx,dz)>205?.5:1});
  run(keeper,scene([{x:250,y:36,z:40}]),10);
  assert.equal(keeper.cur.scale<=1,true);
  assert.equal(keeper.goal.scale<=1,true);
  assert.ok(CANDIDATES>100);
});
