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
test('unrelated actions retain the original joint transforms', {skip}, async()=>{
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
// 12/28: feet under the hips when standing. Against the old values: on the lead nothing moves, indoor walking
// < 1 cm in the first strides, at a counter the feet stand 2.2 cm closer; eating is byte for byte the same.
const EXPECTED={
  walk:'04a9564fcffa02646a8cd1dedf1815937808ff4691064aa700e761b83087f256',
  leash:'d466fc95f22fb38fbefdc108e67a1b7bed30815e81950ec708869d34474243b8',
  eat:'f5b0a1dd0198eb7facbbb97cf805d0f892855afb641268cbb5b9da6db38d0d0d',
  wash:'15a0aa5491f73153dc1d5efc9e33be3817960a3b14a499f3713c3a0f84dc513e',
  morning:'669768d1b051325c2453137318b8bfb8becce4d7e802409db5cd91a2b215a109'
};
