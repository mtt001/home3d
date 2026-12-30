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
    const hash=createHash('sha256'),retained=createHash('sha256');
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
        if(id==='morning'&&!/^UpperArm[LR]$/.test(b.name))retained.update(buf);
        if(id==='eat'&&!mealReach.test(b.name))retained.update(buf);
      }
    }
    results[id]=hash.digest('hex');
    if(UNTOUCHED[id])assert.equal(retained.digest('hex'),UNTOUCHED[id],id+' unaffected joints');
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
// 12/30: the walk itself changed (arms, shoulders, head: at most 11.70 cm free, 6.63 cm with leads). Eat follows
// the walk with leads here and differs until frame 10; run first in a fresh avatar it is identical to a69c2b7a
// in all bone world positions over 90 frames: 0.00 cm.
// S6 deliberately swivels both upper arms in wake and brings the tray
// reach forward in eat. Keep the full post-change hash below. Additionally
// pin all 78 other wake bones and 50 other meal bones to bca5069f.
// The pack lag samples matrix updates during the arm solve, even indoors.
const mealReach=/^(UpperArm[LR]|LowerArmL|Palm[LR]|Thumb1L|forearm-twist-[lr]-[123]|fseg-l-[0-3]-[abc]|hike-pack-bob|shirt-lift-l|shirt-swing-l-[012]|sleeve-elbow-l)$/;
const UNTOUCHED={
  eat:'42c591a68716e692e0d731e2b3abd5d7f7f5d1196cafd75ae71f33382afb552d',
  morning:'e9f8c244d82fb1f66847468edf29a79ebf20470996946d0faaa5850592ae18e0'
};
const EXPECTED={
  walk:'a411fdacb68e2ca85a9d35a353bddc05944225e1e948e57e84d0aa1b7f43179c',
  leash:'9a1c4e99e3189df936dea4953a475ace5fc3948f8a06ec48ff2fe1380f978226',
  eat:'326094412573ed90208f3f5a544961c7518c2f41b5250e96658a6c7be00c2846',
  wash:'870c94b2f468bee68473aad93feace582b8ba775c899a2f024aa2fc9690f1609',
  morning:'feb2a00b637834f256c88995f5cd3dc2efc5d96e53c636ed110c40b982e473c6'
};
