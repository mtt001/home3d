import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {station} from './owner_life.js';
import {createNav} from './fpv_nav.js';
import {load} from '../tools/motion_fixture.mjs';

const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
// Hash the actual local joint transforms from the pre-seatstep rig. Keeping
// every component (cloth bones of the shirt hem, sleeve ends and apron aside) catches changes even when a contact remains within tolerance.
test('unrelated actions retain the original joint transforms', {skip}, async t=>{
  // His face is sleepier at night (face_context.js), which turns the head a little: always the same hour here.
  t.mock.method(Date.prototype,'getHours',()=>3);
  const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const nav=createNav(model,()=>model.furniture);
  const {avatar}=await load();
  const bones=[];
  avatar.root.traverse(n=>{if(n.isBone&&!/^(hem-\d|bib|sleeve-wrist-[lr])$/.test(n.name))bones.push(n);});
  const results={};
  for(const id of ['walk','leash','eat','wash','morning']){
    const lifeId=id==='morning'?'wake':id;
    const spot=['eat','wash','morning'].includes(id)?station(lifeId,model.furniture,nav,nav.spawn()):null;
    avatar.hide();
    const hash=createHash('sha256');
    const buf=Buffer.alloc(7*8);
    for(let i=0;i<90;i++){
      const walking=id==='walk'||id==='leash';
      avatar.update({visible:true,dt:1/60,x:spot?.end.x??0,z:spot?.end.y??(walking?-i*1.8:0),
        yaw:spot?.yaw??(id==='leash'?Math.min(1.2,i*.025):0),
        walking,freeWalk:id==='walk',stepFacing:id==='leash',leashes:id==='leash',
        seated:!!spot?.seat,seatOffset:spot?.seat?.seatOffset??45,
        life:walking?null:{...spot,id:lifeId,t:i/60,weight:1,choreography:true}});
      for(const b of bones){
        const v=[b.position.x,b.position.y,b.position.z,b.quaternion.x,b.quaternion.y,b.quaternion.z,b.quaternion.w];
        for(let k=0;k<7;k++)buf.writeDoubleLE(v[k],k*8);
        hash.update(buf);
      }
    }
    results[id]=hash.digest('hex');
  }
  assert.deepEqual(results,EXPECTED);
});
// 12/28: free walking changes hand placement. Against 53f872a9 the largest
// sampled bone displacement is 20.94 cm (FingersL, frame 36); jobs and leash retain their hashes.
// Morning also produced the new hash on clean 08d180af and 3d61613e here.
// Compared all sampled bone world positions over 90 frames against both: 0.00 cm.
// 12/29: in this row wash follows eat, so it begins with him getting up from the table, which is slower now
// (at most 2.64 cm; morning 1.20 cm until frame 50). Run first in a fresh avatar, wash and morning are
// identical to ddd18c77 in all bone world positions over 90 frames: 0.00 cm.
const EXPECTED={
  walk:'1e79fccdaa92d6bcdf96754044382c7836e1ea873acf2a817daeea859ecc144b',
  leash:'d466fc95f22fb38fbefdc108e67a1b7bed30815e81950ec708869d34474243b8',
  eat:'f5b0a1dd0198eb7facbbb97cf805d0f892855afb641268cbb5b9da6db38d0d0d',
  wash:'870c94b2f468bee68473aad93feace582b8ba775c899a2f024aa2fc9690f1609',
  morning:'370d34b1781e562d276bd4a5cddb52fbdfac21fdd12fcf66a4f7367772975788'
};
