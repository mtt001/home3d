// Gait quality: footfall order, planted paws, the airborne moment of a gallop, and frame-rate independence.
import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';

const modulePath=process.env.HOME3D_THREE_MODULE;
const skip=!modulePath&&'Set HOME3D_THREE_MODULE to a Three.js module path';
const NAMES=['front-near','front-far','rear-near','rear-far'];

async function drive(id,{speed=75,state='walk',fps=30,seconds=6,turn=0}={}){
  const T=await import(pathToFileURL(modulePath).href);
  const {makeDogRig}=await import('./dog_rig.js');
  const {root,update}=makeDogRig(T,{id});
  const hips=NAMES.map(n=>root.getObjectByName(n+'-hip')),frames=[],dt=1/fps;
  let x=0,z=0,heading=0,phase=0;
  for(let i=1;i<=seconds*fps;i++){
    heading+=turn*dt;x+=Math.cos(heading)*speed*dt;z+=Math.sin(heading)*speed*dt;phase+=speed*dt*2*Math.PI/35;
    update(dt,{state,speed,x,y:z,heading,phase});
    root.updateMatrixWorld(true);
    if(i*dt<2)continue;
    frames.push({contacts:[...root.userData.pawContacts],hips:hips.map(h=>h.rotation.z),
      pads:hips.map((h,k)=>new T.Vector3(24*(k<2?.045:-.023),-42*.401,0).applyMatrix4(h.matrixWorld))});
  }
  return {root,frames};
}

test('a planted paw stays on its spot in walk, trot and a curve',{skip},async()=>{
  for(const id of ['狗-1','狗-2'])for(const o of [{speed:35},{speed:75},{speed:45,turn:2}]){
    const {frames}=await drive(id,o);
    let held=0;
    for(let k=0;k<4;k++){
      let from=null;
      for(const f of frames){
        if(!f.contacts[k]){from=null;continue;}
        from??=f.pads[k];held++;
        assert.ok(Math.hypot(f.pads[k].x-from.x,f.pads[k].z-from.z)<1,`${id} ${NAMES[k]} ${JSON.stringify(o)} slid`);
      }
    }
    assert.ok(held>frames.length,`${id}: paws are on the ground for a good part of the stride`);
  }
});

test('a walk keeps three paws down most of the time, a trot moves diagonal pairs',{skip},async()=>{
  const share=f=>f.reduce((n,x)=>n+x.contacts.filter(Boolean).length,0)/f.length;
  const walk=(await drive('狗-1',{speed:35})).frames,trot=(await drive('狗-1',{speed:75})).frames;
  assert.ok(share(walk)>2.2&&share(walk)>share(trot)+.3,`walk ${share(walk)} trot ${share(trot)}`);
  // front-near with rear-far, front-far with rear-near
  const same=(a,b)=>trot.filter(f=>f.contacts[a]===f.contacts[b]).length/trot.length;
  assert.ok(same(0,3)>.75&&same(1,2)>.75&&same(0,1)<.35,`${same(0,3)} ${same(1,2)} ${same(0,1)}`);
});

test('a flat-out chase has a moment with no paw on the ground',{skip},async()=>{
  const {root,frames}=await drive('狗-2',{speed:160,state:'chase'});
  assert.equal(root.userData.gait,'gallop');
  assert.ok(frames.some(f=>!f.contacts.some(Boolean)));
});

test('turning on the spot steps the paws round',{skip},async()=>{
  const {frames}=await drive('狗-1',{speed:0,state:'stand',turn:3,seconds:3.5});
  for(let k=0;k<4;k++){
    const lift=frames.map(f=>f.pads[k].y);
    assert.ok(Math.max(...lift)-Math.min(...lift)>1.5,`${NAMES[k]} never lifts`);
  }
});

test('the gait looks the same at 30 and 60 frames a second',{skip},async()=>{
  for(const speed of [35,75]){
    const a=(await drive('狗-1',{speed,fps:30})).frames,b=(await drive('狗-1',{speed,fps:60})).frames;
    for(let i=0;i<a.length;i++){
      const other=b[2*i];if(!other)break;
      for(let k=0;k<4;k++)assert.ok(Math.abs(a[i].hips[k]-other.hips[k])<.09,`speed ${speed} frame ${i} ${NAMES[k]}: ${a[i].hips[k]} vs ${other.hips[k]}`);
    }
  }
});
