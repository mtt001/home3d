import test from 'node:test';
import assert from 'node:assert/strict';
import {createJourney} from './journey.js';

test('the walker handles his cap and pack before leaving and after returning', {skip:!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE)},async t=>{
  const j=createJourney({route:{p:[[0,0],[1,0]],total:1},toScene:(x,y,z)=>[x,y,z],ground:()=>0,leave:{brief:false}});
  const names=['packOn','capOn','capOff','packOff'];
  const acts=names.map(n=>j.segments.find(s=>s.act===n));
  assert.ok(acts.every(Boolean),'all four dressing acts must be present');
  const {createJourneyGear,gearState}=await import('./journey_gear.js');
  const {load}=await import('../../tools/motion_fixture.mjs');
  const {avatar,bone,THREE:T}=await load(),party=new T.Group(),gear=createJourneyGear({T,party,avatar,cx:0,cy:0});
  const P=n=>bone(n).getWorldPosition(new T.Vector3());
  let yaw=0,max=0,held=0,worst="";
  for(const act of acts){
    for(let f=-25;f<=Math.ceil(act.duration*60);f++){
      const time=act.start+Math.max(0,f)/60,s=j.seek(time),[x,,z]=s.position;
      const face=j.segments[s.segment].face??[888,578],goal=Math.atan2(face[0]-x,-(face[1]-z));
      if(f===-25)yaw=goal;
      yaw+=Math.atan2(Math.sin(goal-yaw),Math.cos(goal-yaw))*.2;
      const play=gear.pose(j.segments,s,{x,z,yaw});
      avatar.setGear(gearState(j.segments,s));
      avatar.update({x,z,yaw,visible:true,dt:1/60,play});
      avatar.root.updateMatrixWorld(true);gear.render(j.segments,s,{x,z,yaw});
      if(f<0||s.segment!==j.segments.indexOf(act)||s.t<.32||s.t>.68)continue;
      const r=play?.reaches[0];assert.ok(r&&r.weight>.99);
      const palm=bone('palmr'),off=palm.localToWorld(new T.Vector3(0,.36,-.03)).distanceTo(r.target);
      if(off>max){max=off;worst=act.act+" "+s.t.toFixed(2);}held++;
      const mesh=party.getObjectByName('held-'+(act.act.startsWith('pack')?'pack':'cap'));
      assert.ok(mesh?.visible,'the moving object is visible');
      mesh.geometry.computeBoundingBox();
      const size=mesh.geometry.boundingBox.getSize(new T.Vector3());
      const grip=act.act.startsWith('pack')?new T.Vector3(0,size.y*.42,0):new T.Vector3(0,0,-size.z*.32);
      mesh.updateMatrixWorld(true);
      assert.ok(mesh.localToWorld(grip).distanceTo(r.target)<3,'hand target follows the drawn grip');
    }
  }
  t.diagnostic(`hand to gear target max ${max.toFixed(2)} cm at ${worst} over ${held} frames`);
  assert.ok(held>80);assert.ok(max<5,'hand stays within the pack handle while moving it');
  assert.equal(gearState(j.segments,j.seek(0)).cap,false);
  assert.equal(gearState(j.segments,j.seek(acts[1].start+acts[1].duration)).cap,true);
  assert.equal(gearState(j.segments,j.seek(acts[3].start+acts[3].duration)).pack,false);
});
