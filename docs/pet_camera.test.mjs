import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createPetClip} from './camera_occlusion.js';
import {wallFraction,orbitShot} from './fpv_orbit.js';
import {petShot} from './dog_play.js';

const model=JSON.parse(readFileSync(new URL('model.json',import.meta.url)));
const walls=[...model.walls,...model.openings.filter(o=>['window','pier','tvwall'].includes(o.type))];
const clip=createPetClip((p,x,z)=>wallFraction(walls,p,x,z));

test('automatic pet camera and subsequent orbit stay inside the 4C walls',()=>{
  for(const [x,y,u,v] of [[840,340,860,280],[680,340,640,340],[750,340,680,360],[820,295,760,260]]){
    const shot=petShot({x,y},{x:u,y:v},clip);
    assert.ok(shot);
    for(const yaw of [0,-1,1]){
      const {aim,eye}=orbitShot(shot,{yaw},clip);
      const free=wallFraction(walls,{x:aim.x,y:aim.z},eye.x-aim.x,eye.z-aim.z);
      assert.ok(free>.999999,'wall crossing at '+[x,y,yaw]);
      if(!yaw)assert.ok(Math.hypot(eye.x-aim.x,eye.z-aim.z)>90);
    }
  }
});
