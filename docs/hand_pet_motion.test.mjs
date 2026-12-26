import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
import {inspect} from './hand_contact_geometry.mjs';

test('moving pet support clears and follows the thigh', {skip:!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE)},async()=>{
  const {load}=process.env.HOME3D_REPO
    ?await import(pathToFileURL(join(process.env.HOME3D_REPO,'tools/motion_fixture.mjs')))
    :await import('../tools/motion_fixture.mjs');
  const {avatar,THREE:T}=await load();
  const frames=JSON.parse(readFileSync(new URL('./hand_pet_motion.json',import.meta.url)));
  avatar.hide();
  for(const [i,input] of frames.entries()){
    const play=input.play&&{...input.play};
    for(const key of ['target','normal'])if(play?.[key]) {
      const p=play[key];play[key]=new T.Vector3(p.x,p.y,p.z);
    }
    avatar.update({...input,play});
    if(i<99||(i-99)%4!==0)continue;
    const {hands}=inspect(T,avatar.root,['l']);
    console.log(i,play.age,hands.l);
    assert.equal(hands.l.crossings,0,'left hand crosses cloth at '+i);
    assert.ok(hands.l.min<3,'left support gap at '+i+': '+hands.l.min);
  }
});
