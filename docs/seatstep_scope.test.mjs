import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {station} from './owner_life.js';
import {createNav} from './fpv_nav.js';
import {load} from '../tools/motion_fixture.mjs';

const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
// Hash the actual local joint transforms from the pre-seatstep rig. Keeping
// every component (cloth bones of the shirt hem and apron aside) catches changes even when a contact remains within tolerance.
test('unrelated actions retain the original joint transforms', {skip}, async t=>{
  // His face is sleepier at night (face_context.js), which turns the head a little: always the same hour here.
  t.mock.method(Date.prototype,'getHours',()=>3);
  const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const nav=createNav(model,()=>model.furniture);
  const {avatar}=await load();
  const bones=[];
  avatar.root.traverse(n=>{if(n.isBone&&!/^(hem-\d|bib)$/.test(n.name))bones.push(n);});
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
// 12/29: all five again, he stands with straighter knees (F3-2).
// sampled bone displacement is 20.94 cm (FingersL, frame 36); jobs and leash retain their hashes.
// Morning also produced the new hash on clean 08d180af and 3d61613e here.
// Compared all sampled bone world positions over 90 frames against both: 0.00 cm.
const EXPECTED={
  walk:'b0a192c8a0ba3718199534e8d0ebf9cffd5b383840881e81745472b5b44a1a37',
  leash:'276ca80ac8ced027f1a4506dd58618d49ba8f2a1e3c57281df7dc49a294a89b9',
  eat:'a6ce09089ea379c54b4e70ccdea043a0110ab1ec73ae640650b2825c67aed242',
  wash:'40c27b4d03b8bc4cf67b654eb4b637861df3f9259ad6d075be9ce3079461d679',
  morning:'dd3f86b35e1da3afa279fc6d9fb670bcd4f1a1190c823c8985677c3a209d821f'
};
