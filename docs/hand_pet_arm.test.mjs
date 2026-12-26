import test from 'node:test';
import assert from 'node:assert/strict';
import {inspect} from './hand_contact_geometry.mjs';

// Petting from the menu: he bends down without a full kneel. The free arm hangs to the knee, it is not held out.
test('the free arm rests at the knee while he pets a dog', {skip:!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE)},async()=>{
  const {load}=await import('../tools/motion_fixture.mjs');
  const {avatar,THREE:T}=await load();
  const bones={};avatar.root.traverse(b=>{if(b.isBone)bones[b.name.toLowerCase().replace(/[._]/g,'')]=b;});
  const at=b=>b.getWorldPosition(new T.Vector3()),s=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
  avatar.hide();
  const base={x:404.9,z:31.5,y:0,yaw:0,visible:true,dt:1/60};
  for(let i=0;i<60;i++)avatar.update(base);
  for(let i=0;i<140;i++){
    const age=i/60,k=s(age/.9);
    avatar.update({...base,play:{phase:'pet',knelt:false,age,bend:k,weight:k,hand:s((age-.4)/.5),
      target:new T.Vector3(412.9,40,-18.5),normal:new T.Vector3(.1,.9,.42).normalize(),wave:0,waveAge:0}});
  }
  avatar.root.updateMatrixWorld(true);
  const d=at(bones.lowerarml).sub(at(bones.upperarml)),angle=Math.acos(-d.y/d.length())*180/Math.PI;
  const {hands}=inspect(T,avatar.root,['l']);
  assert.ok(angle<54,'upper arm held out at '+angle.toFixed(0)+' degrees');
  assert.equal(hands.l.crossings,0,'hand in the trousers');
  assert.ok(hands.l.min<4,'hand floats '+hands.l.min.toFixed(1)+' cm above the thigh');
});

test('the free hand goes back to his side without a jump when petting ends', {skip:!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE)},async()=>{
  const {load}=await import('../tools/motion_fixture.mjs');
  const {avatar,THREE:T}=await load();
  let palm;avatar.root.traverse(b=>{if(b.isBone&&/^palm[._]?l$/i.test(b.name))palm=b;});
  const s=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);},END=6.4,fps=30;
  for(const knelt of [false,true]){
    avatar.hide();
    const base={x:404.9,z:31.5,y:0,yaw:0,visible:true,dt:1/fps};
    for(let i=0;i<40;i++)avatar.update(base);
    let last=null,peak=0;
    for(let i=0;i<=END*fps+20;i++){
      const age=i/fps,k=(knelt?1:s(age/.9))*s((END-age)/.9);
      avatar.update({...base,play:age<END?{phase:'pet',knelt,age,bend:k,weight:k,hand:s((age-.4)/.5)*s((END-age)/.6),
        target:new T.Vector3(412.9,40,-18.5),normal:new T.Vector3(.1,.9,.42).normalize(),wave:0,waveAge:0}:undefined});
      avatar.root.updateMatrixWorld(true);
      const now=palm.getWorldPosition(new T.Vector3());
      if(last&&age>END-.25)peak=Math.max(peak,now.distanceTo(last));   // hanging again: nothing left to move
      last=now;
    }
    assert.ok(peak<5,'knelt '+knelt+': the hand jumps '+peak.toFixed(1)+' cm in one frame');
  }
});
