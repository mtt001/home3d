import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {petShot} from './dog_play.js';
import {createPetClip} from './camera_occlusion.js';
import {wallFraction} from './fpv_orbit.js';
import {petHeadroom} from './camera_glide.js';

// Every petting place on a grid over the plan, dog on eight sides: the first shot shows his standing head and hers.
test('the petting shot keeps both heads in the picture',()=>{
  const M=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const walls=[...M.walls,...M.openings.filter(o=>['window','pier','tvwall'].includes(o.type))];
  const clip=createPetClip((p,x,z)=>wallFraction(walls,p,x,z)),half=Math.tan(73*Math.PI/360);
  const ndc=({eye:e,aim:a},x,y,z)=>{
    const fx=a.x-e.x,fz=a.z-e.z,flat=Math.hypot(fx,fz),pitch=Math.atan2(a.y-e.y,flat),ahead=((x-e.x)*fx+(z-e.z)*fz)/flat;
    return Math.tan(Math.atan2(y-e.y,ahead)-pitch)/half;
  };
  let n=0,tops=0,lost=0,before=0;
  for(let x=520;x<=1000;x+=40)for(let z=160;z<=460;z+=40)for(let k=0;k<8;k++){
    const owner={x,y:z},c=Math.cos(k*Math.PI/4),s=Math.sin(k*Math.PI/4),dog={x:x+60*c,y:z+60*s};
    const raw=petShot(owner,dog,clip);if(!raw)continue;
    n++;if(ndc(raw,x+10*c,174,z+10*s)>.86)before++;
    const shot=petHeadroom(raw,owner,dog);
    if(ndc(shot,x+10*c,174,z+10*s)>.86)tops++;
    if(ndc(shot,dog.x,35,dog.y)<-.71)lost++;
  }
  assert.ok(n>100,'places '+n);
  assert.ok(before>n/2,'the raw shot cuts his head off in '+before+' of '+n);
  assert.ok(tops<=n*.02,'his head is cut off in '+tops+' of '+n);
  assert.ok(lost<=n*.02,'her head is lost in '+lost+' of '+n);
});
