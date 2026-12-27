import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';
import {shirtProbe} from '../tools/shirt_probe.mjs';

const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);

test('fitted sleeve seams share the shirt edge and its normal', {skip}, async()=>{
  const {avatar,THREE:T}=await load();
  const mesh=avatar.root.getObjectByName('outfit-baked'),a=mesh.geometry.attributes;
  const shirt=mesh.userData.parts.find(p=>p.name==='outfit-smooth-shirt-torso');
  const vec=(attr,i)=>new T.Vector3().fromBufferAttribute(attr,i);
  for(const sleeve of mesh.userData.parts.filter(p=>/continuous-sleeve/.test(p.name))){
    for(let j=0;j<18;j++){
      const v=sleeve.vertexStart+j;
      let best=Infinity,edge=-1;
      for(let k=shirt.vertexStart;k<shirt.vertexStart+shirt.vertexCount;k++){
        const d=vec(a.position,v).distanceTo(vec(a.position,k));
        if(d<best){best=d;edge=k;}
      }
      assert.ok(best<1e-5,`${sleeve.name} edge gap ${best}`);
      assert.ok(vec(a.normal,v).distanceTo(vec(a.normal,edge))<1e-4,`${sleeve.name} hard seam ${j}`);
    }
  }
});

test('short sleeve turned edge follows its outer hem and remains cloth', {skip}, async()=>{
  const {avatar}=await load(),mesh=avatar.root.getObjectByName('outfit-baked');
  const a=mesh.geometry.attributes;
  for(const look of ['home','sport']){
    avatar.setOutfit(look);
    for(const s of mesh.userData.parts.filter(p=>/continuous-sleeve/.test(p.name))){
      for(let j=0;j<18;j++){
        const outer=s.vertexStart+13*18+j,inner=outer+18;
        for(const attr of [a.skinIndex,a.skinWeight])for(let k=0;k<4;k++)
          assert.ok(Math.abs(attr.getComponent(outer,k)-attr.getComponent(inner,k))<1e-6,
            `${look} ${s.name} hem ${j} component ${k}`);
        for(let k=0;k<3;k++)
          assert.ok(Math.abs(a.color.getComponent(outer,k)-a.color.getComponent(inner,k))<.15,
            `${look} ${s.name} unpainted hem ${j}`);
      }
    }
  }
});

test('bare arm colour reaches the separate skin side of the short hem', {skip}, async()=>{
  const {avatar}=await load(),mesh=avatar.root.getObjectByName('outfit-baked');
  const a=mesh.geometry.attributes;
  for(const look of ['home','sport']){
    avatar.setOutfit(look);
    for(const s of mesh.userData.parts.filter(p=>/continuous-sleeve/.test(p.name))){
      const at=(r,j)=>s.vertexStart+r*18+j;
      const skin=[0,1,2].map(k=>Array.from({length:18},(_,j)=>a.color.getComponent(at(23,j),k)/18).reduce((x,y)=>x+y,0));
      for(let j=0;j<18;j++){
        const lip=at(14,j),bare=at(15,j);
        for(let k=0;k<3;k++){
          assert.ok(Math.abs(a.position.getComponent(lip,k)-a.position.getComponent(bare,k))<1e-6,
            `${look} ${s.name} split edge ${j}`);
          for(let r=15;r<=20;r++)
            assert.ok(Math.abs(a.color.getComponent(at(r,j),k)-skin[k])<1e-6,
              `${look} ${s.name} cloth colour on skin ring ${r}, vertex ${j}`);
        }
      }
    }
  }
});

test('the underarm yoke follows a forward reach before the sleeve turns', {skip}, async()=>{
  const rig=await load(),{avatar,THREE:T}=rig,probe=shirtProbe(rig);
  const mesh=avatar.root.getObjectByName('outfit-baked'),a=mesh.geometry.attributes;
  const shirt=mesh.userData.parts.find(p=>p.name==='outfit-smooth-shirt-torso');
  const slot=mesh.skeleton.bones.findIndex(b=>b.name==='shirt-lift-l');
  assert.ok(slot>=0);
  const ids=[];
  for(let i=shirt.vertexStart;i<shirt.vertexStart+shirt.vertexCount;i++)
    for(let k=0;k<4;k++)if(a.skinIndex.getComponent(i,k)===slot&&a.skinWeight.getComponent(i,k)>.9){ids.push(i);break;}
  assert.ok(ids.length>0);
  const read=()=>{avatar.root.updateMatrixWorld(true);return ids.map(i=>mesh.getVertexPosition(i,new T.Vector3()));};
  avatar.hide();avatar.update({x:0,z:0,yaw:0,visible:true,dt:1/60});
  const rest=read();
  probe.raise(90,'front');
  const moved=read();
  assert.ok(Math.max(...moved.map((p,i)=>p.distanceTo(rest[i])))>.02,   // none at all before; more pushes the elbow into the shirt (kitchen_brew_torso)
    'the stationary underarm leaves a pointed fold behind the reaching sleeve');
});
