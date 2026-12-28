import {orbitShot} from './fpv_orbit.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createFetchCamera} from './fetch_camera.js';
import {createOperator} from './life_camera.js';

const p=(x,y,z)=>({x,y,z});
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const owner={x:0,z:0,yaw:0,cx:0,cy:0};
const dogs=[{x:15,y:-80,heading:0}];
const dt=1/60,tan=Math.tan(73*Math.PI/360);
test('a lens in his collar cuts to the composed take on entry',()=>{
  const cam=createFetchCamera(),view={eye:p(0,170,0),aim:p(0,150,-1)};
  const setup={eye:p(180,180,180),aim:p(0,95,-25)};
  cam.tick(dt,view,setup,owner,dogs,tan,4/3,{fetchClear:()=>true});
  assert.ok(cam.cut&&!cam.cut,'one cut, told once');
  assert.ok(view.eye.x>60&&view.eye.z>60&&Math.hypot(view.eye.x,view.eye.z)>150,'on the composed side, clear of him '+JSON.stringify(view.eye));
});
test('the take opens with a dolly through open air and with one cut otherwise',()=>{
  const setup={eye:p(0,150,-260),aim:p(0,90,-40)};
  for(const [name,from,space,cuts] of [
    ['open and short',p(150,150,-180),{fetchClear:()=>true},0],
    ['behind him',p(0,170,250),{fetchClear:()=>true},1],
    ['a wall between',p(150,150,-180),{fetchClear:x=>x<60||x>100},1]]){
    const cam=createFetchCamera(),view={eye:{...from},aim:p(0,95,0)};let last={...from},jumps=0;
    for(let i=0;i<240;i++){
      cam.tick(dt,view,setup,owner,dogs,tan,4/3,space);
      if(dist(view.eye,last)>2.00001)jumps++;
      if(cam.cut)assert.equal(i,0,name+': only on entry');
      last={...view.eye};
    }
    assert.equal(jumps,cuts,name);
    assert.ok(view.eye.z<-150&&Math.abs(view.eye.x)<40,name+': ends in front of him '+JSON.stringify(view.eye));
  }
});
test('after release the field of view returns at twelve degrees per second',()=>{
  const cam=createFetchCamera(),lens={fov:73,updateProjectionMatrix(){}};
  const view={eye:p(100,180,100),aim:p(0,95,0)};
  // A blocked dolly widens the lens while the subject moves away.
  const setup={eye:p(300,180,300),aim:p(0,95,0)};
  const space={fetchClear:(x,y,z)=>x<100.001};
  for(let i=0;i<120;i++)cam.tick(dt,view,setup,owner,[{x:900,y:-800}],tan,4/3,space);
  cam.film(0,{dogs:[]},null,owner,0,0,0,lens,view.aim,view.eye,view.aim);
  lens.fov=73+cam.extraFov;
  assert.ok(lens.fov>73,'fixture widens');
  const before=lens.fov;
  cam.release(lens,dt);
  assert.ok(before-lens.fov<=12*dt+1e-6&&lens.fov<before);
  for(let i=0;i<100;i++)cam.release(lens,dt);
  assert.equal(lens.fov,73);
});
test('after the take the lens glides home only through open air clear of him',()=>{
  const cam=createFetchCamera(),him=p(0,0,0),open={fetchSpace(){},fetchClear:()=>true};
  assert.ok(cam.openWay(open,p(200,150,0),p(150,150,150),him),'short and open');
  assert.ok(!cam.openWay(open,p(120,170,0),p(-120,170,10),him),'past his collar');
  assert.ok(!cam.openWay(open,p(200,150,0),p(200,150,400),him),'too far for a glide');
  assert.ok(!cam.openWay({fetchSpace(){},fetchClear:x=>x>180},p(200,150,0),p(150,150,150),him),'a wall on the way');
});
test('the end of the take is reported once and never holds the lens',()=>{
  const cam=createFetchCamera(),lens={fov:73,updateProjectionMatrix(){}},v={eye:p(100,180,100),aim:p(0,95,0)};
  cam.film(0,{dogs:[]},null,owner,0,0,0,lens,v.aim,v.eye,v.aim);
  cam.tick(dt,v,{eye:p(150,180,100),aim:p(0,95,0)},owner,dogs,tan,4/3);
  assert.equal(cam.release(lens,dt),true);
  assert.equal(cam.release(lens,dt),false);
  assert.equal(cam.returnView,undefined);
});
test('the Christmas tree is a solid for the take',()=>{
  const op=createOperator({boxes:()=>[],standing:()=>[{min:p(100,0,100),max:p(160,178,160)}],between:Object.assign(()=>0,{slabs:[]}),inside:()=>true});
  op.fetchSpace();
  assert.ok(!op.fetchClear(130,150,130)&&!op.fetchClear(170,150,130)&&op.fetchClear(190,150,130));
});

test('a hand on the take stays in the room, on his side of a wall and off his collar',async()=>{
  const {orbitShot}=await import('./fpv_orbit.js');
  const cam=createFetchCamera(),shot={eye:p(0,150,-260),aim:p(0,90,-40)};
  const op={fetchClear:(x,y,z)=>x<150&&x>-150&&z<120&&z>-300,fetchVisible:x=>x<120};
  for(let yaw=-3;yaw<=3;yaw+=.1)for(const scale of [.5,1,2]){
    const {eye}=cam.hold(op,shot,{yaw,pitch:0,scale},orbitShot,p(0,0,0));
    assert.ok(op.fetchClear(eye.x,eye.y,eye.z)&&eye.x<120,'yaw '+yaw.toFixed(1)+' '+JSON.stringify(eye));
    assert.ok(Math.hypot(eye.x,eye.z)>=80);
  }
});

test('a slide during the take ends at the wall',()=>{
  const cam=createFetchCamera(),eye=p(0,150,-200),him=p(0,0,0);
  const op={fetchClear:(x,y,z)=>x<150&&x>-150&&z<120&&z>-300,fetchVisible:x=>x<120};
  assert.equal(cam.slide(op,eye,60,0,0,him),1);
  for(const sx of [300,-300]){
    const x=sx*cam.slide(op,eye,sx,0,0,him);
    assert.ok(Math.abs(x)>100&&op.fetchClear(x,150,-200)&&x<120,'stops at '+x);
  }
  assert.ok(150+300*cam.slide(op,eye,0,300,0,him)<=235);
});

test('a held take stays put while the camera underneath goes on, and moves with him',()=>{
  const cam=createFetchCamera(),op={fetchClear:()=>true,fetchVisible:()=>true};
  const same=(shot)=>({aim:shot.aim,eye:{...shot.eye}}),state={yaw:0,pitch:0,scale:1};
  const at=(x,him)=>({...cam.hold(op,{eye:p(x,150,-260),aim:p(x,90,-40)},state,same,him).eye});
  assert.ok(Math.abs(at(0,p(0,0,0)).x-0)<1e-6);assert.ok(Math.abs(at(50,p(0,0,0)).x-0)<1e-6);assert.ok(Math.abs(at(90,p(10,0,0)).x-10)<1e-6);
  cam.resume();assert.ok(Math.abs(at(90,p(10,0,0)).x-90)<1e-6);
});

test('a slow turn past a wall draws the lens in and out without a hop',()=>{
  // A wall at x=150 with a return at z=-120: the way out changes suddenly there.
  const cam=createFetchCamera(),shot={eye:p(0,150,-290),aim:p(0,90,-40)};
  const op={fetchClear:(x,y,z)=>!(x>90&&z>-170)&&x<260&&x>-260&&z<200&&z>-330,fetchVisible:()=>true};
  let last=null,most=0;
  for(let i=0;i<=120;i++){
    const {eye}=cam.hold(op,shot,{yaw:-i*.016,pitch:0,scale:1},orbitShot,p(0,0,0),1/60);
    assert.ok(op.fetchClear(eye.x,eye.y,eye.z),'in the open at '+i);
    if(last)most=Math.max(most,Math.hypot(eye.x-last.x,eye.z-last.z));
    last={...eye};
  }
  assert.ok(most<16,'largest step '+most.toFixed(1)+' cm');
});
