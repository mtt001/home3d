import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load} from '../tools/motion_fixture.mjs';
import {createCarry,IDS} from './dog_carry.js';
import {makeDogBrain} from './dog_brain.js';
import {makeDogRig} from './dog_rig.js';
import {PALM_FACE} from './owner_play.js';

test('pickup tucks both elbows and keeps the palms on the carried dog through return',
  {skip:!process.env.HOME3D_THREE_MODULE&&!process.env.THREE_MODULE},async()=>{
  const {avatar,THREE:T,bone}=await load();
  const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const V=()=>new T.Vector3(), palmPoint=new T.Vector3(...PALM_FACE);
  const found={};avatar.root.traverse(n=>{if(n.isBone)found[n.name.toLowerCase()]??=n;});
  const first=n=>found[n];
  const legs=['lowerlegl','lowerlegr'].map(first);
  const joints=['upperarml','upperarmr','lowerarml','lowerarmr','palml','palmr'].map(first);
  for(const id of IDS){
    const brain=makeDogBrain(model,model.furniture);brain.setLivingRoom({hour:10});
    const groups=new Map(IDS.map(d=>[d,makeDogRig(T,{id:d}).root]));
    const d=brain.poses.find(p=>p.id===id), owner={x:d.x+45,y:d.y+35,yaw:0};
    let gesture=null;
    const fpv={active:true,avatarRoot:avatar.root,playOwner:owner,walkPath:null,
      setPlayActor(a){gesture=a?.gesture},placeOwner(p){Object.assign(owner,p);return true},
      walkOwner(p){Object.assign(owner,p);return ()=>{}},releaseOwner(){}};
    const carry=createCarry({T,fpv,brain:()=>brain,groups,cx:0,cy:0,free:()=>true});
    assert.equal(carry.start(id),null);
    let held=0,maxElbow=0,maxContact=0,maxStep=0,maxReturn=0,prevLeg=null,prev=null,returned=false;
    for(let f=0;f<480;f++){
      if(f===300)assert.equal(carry.down(),null);
      brain.update(1/60);carry.tick(1/60);
      avatar.update({visible:true,dt:1/60,x:owner.x,z:owner.y,yaw:owner.yaw,play:gesture});
      avatar.root.updateMatrixWorld(true);carry.render();
      const pos=joints.map(b=>b.getWorldPosition(V()));
      const rotations=joints.map(b=>b.quaternion.clone());
      if(prev&&['rise','held','lower'].includes(carry.phase))
        rotations.forEach((q,i)=>maxStep=Math.max(maxStep,q.angleTo(prev[i])*180/Math.PI));
      const legQ=legs.map(b=>b.quaternion.clone());
      if(prevLeg&&carry.phase==='release')legQ.forEach((q,i)=>maxReturn=Math.max(maxReturn,q.angleTo(prevLeg[i])*180/Math.PI));
      prevLeg=legQ;prev=rotations;
      if(carry.at.k>0&&['rise','held','lower'].includes(carry.phase)){
        const contacts=carry.contacts();
        for(const [i,s] of ['l','r'].entries()){
          const actual=first('palm'+s).localToWorld(palmPoint.clone());
          const err=actual.distanceTo(i?contacts.right:contacts.left);
          maxContact=Math.max(maxContact,err);
        }
      }
      if(carry.phase==='held'){
        held++;
        const mid=pos[0].clone().add(pos[1]).multiplyScalar(.5),right=pos[1].clone().sub(pos[0]).normalize();
        for(const p of pos.slice(2,4))maxElbow=Math.max(maxElbow,Math.abs(p.clone().sub(mid).dot(right)));
      }
      if(f>300&&carry.phase==='idle')returned=true;
    }
    console.log(JSON.stringify({id,held,maxElbow,maxContact,maxStep,maxReturn,returned}));
    assert.ok(held>50&&returned);
    assert.ok(maxElbow<30,'elbows should stay beside the ribs');
    assert.ok(maxContact<.3,'palm contact');
    assert.ok(maxStep<55,'arm continuity');
    assert.ok(maxReturn<15,'release leg continuity');
    carry.cancel();
  }
});
