import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load} from '../tools/motion_fixture.mjs';
import {station,fadeOut} from './owner_life.js';
import {createNav} from './fpv_nav.js';
import {applyKitchenPhoto} from './kitchen_photo.js';
import {BREW_STOW as STOW} from './life_brew_schedule.js';

test('the arm follows the returning lid continuously after stopping with the jar raised', {
 skip: !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE)
}, async t => {
 const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
 applyKitchenPhoto(model.furniture);
 const nav=createNav(model,()=>model.furniture),spot=station('brew',model.furniture,nav,nav.spawn());
 const {avatar,bone,THREE:T}=await load(), life={...spot,id:'brew',choreography:true};
 let last,peak=0,at=0;
 const step=()=>{
  avatar.update({x:spot.end.x,z:spot.end.y,yaw:spot.yaw,visible:true,dt:1/30,life});
  const pts=['palmr','lowerarmr'].map(n=>bone(n).getWorldPosition(new T.Vector3()));
  if(last)for(let j=0;j<2;j++){const d=pts[j].distanceTo(last[j]);if(d>peak){peak=d;at=life.stow??0;}}
  last=pts;
 };
 for(let i=0;i<=219;i++){life.t=i/30;life.weight=1;step();}
 for(let s=0;s<STOW;){life.stow=s=Math.min(STOW,s+1/30);step();}
 const rate=fadeOut({id:'brew',t:7.3});
 for(let i=1;i<=Math.ceil(30/rate);i++){life.weight=Math.max(0,1-rate*i/30);step();}
 t.diagnostic('largest arm step cm '+peak.toFixed(2)+' at stow '+at.toFixed(2));
 assert.ok(peak<6,'arm jumped while putting the lid back');
});
