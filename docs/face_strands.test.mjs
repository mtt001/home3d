import {test} from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';
import {hairCards} from './face_strands.js';
import {movePose,makePose,ROUTINE} from './avatar_exercise.js';

const skip=!process.env.THREE_MODULE&&!process.env.HOME3D_THREE_MODULE;
test('both card layers end inside the scalp, keep tapered tips and reuse the scalp pigments',{skip},async()=>{
  const {THREE:T}=await load();
  for(const detailed of [true,false]){
    const cards=[];
    hairCards(T,(az,u,lift)=>[az,u,lift],(az,u)=>[az,u,1],detailed,
      (geometry,k,outer)=>cards.push({geometry,outer}));
    assert.equal(cards.length,detailed?42:9);
    assert.equal(cards.filter(c=>!c.outer).length,detailed?32:0);
    for(const {geometry:g} of cards){
      const {position:p,color}=g.attributes;
      assert.equal(p.count,12);
      assert.equal(g.index.count,24);
      assert.ok(g.index.array.every(i=>i<p.count));
      for(let i=0;i<p.count;i++){
        assert.equal(p.getX(i),color.getX(i));
        assert.equal(p.getY(i),color.getY(i));
      }
      for(const i of [0,10]){
        assert.equal(p.getX(i),p.getX(i+1));
        assert.ok(p.getZ(i)<0);
      }
      assert.ok(p.getZ(6)>0 && p.getX(6)<p.getX(7));
    }
  }
});

test('close cards and paired ear folds bake into the opaque owner mesh',{skip},async()=>{
  const {avatar,THREE:T}=await load();
  const mesh=avatar.root.getObjectByName('outfit-baked');
  const parts=mesh.userData.parts;
  assert.equal(parts.filter(p=>p.name==='outfit-antihelix').length,2);
  const cards=parts.filter(p=>p.name.startsWith('outfit-swept-lock-'));
  assert.equal(cards.length,42);
  assert.equal(mesh.material.transparent,false);
  const mask=mesh.geometry.attributes.bodyRegion;
  for(const card of cards){
    for(let i=0;i<card.vertexCount*(card.doubleSided?2:1);i++)
      assert.equal(mask.getX(card.vertexStart+i),3+i%12);
  }
  const shader={...T.ShaderLib.standard,uniforms:{}};
  mesh.material.onBeforeCompile(shader);
  assert.match(shader.fragmentShader,/feather\*\(/);
});

test('collar and both shoulder caps remain seated through a full arm raise and return',{skip},async()=>{
  const {avatar,THREE:T}=await load();
  const mesh=avatar.root.getObjectByName('outfit-baked');
  const part=name=>mesh.userData.parts.find(p=>p.name==='outfit-'+name);
  const point=(p,i)=>mesh.getVertexPosition(p.vertexStart+i,new T.Vector3());
  const pose=makePose();
  for(let f=-60;f<=60;f++){
    movePose(pose,ROUTINE[2],Math.max(0,f)/60);
    avatar.update({x:0,z:0,yaw:0,dt:1/60,visible:true,exercise:{pose}});
    if(f<0)continue;
    avatar.root.updateMatrixWorld(true);
    const collar=part('collar'),neck=part('neck');
    const ring=Array.from({length:28},(_,i)=>point(collar,2*28+i));
    for(let j=0;j<24;j++){
      for(let row=0;row<9;row++){
        const p=point(neck,row*24+j);
        const az=Math.atan2(p.z-.022,p.x);
        const lip=ring[(28+Math.round(14*az/Math.PI))%28];
        if(p.y>.85 && p.y<lip.y)
          assert.ok(Math.hypot(p.x,p.z-.022)<Math.hypot(lip.x,lip.z-.022),'collar at frame '+f);
      }
    }
    for(const side of ['l','r']){
      const cap=part('shoulder-cap-'+side),sleeve=part('continuous-sleeve-'+side);
      const box=new T.Box3();
      for(let i=0;i<cap.vertexCount;i++)box.expandByPoint(point(cap,i));
      const center=box.getCenter(new T.Vector3()),radius=box.getSize(new T.Vector3()).multiplyScalar(.5);
      let inside=0;
      for(let i=0;i<18;i++)
        if(point(sleeve,8*18+i).sub(center).divide(radius).length()<1)inside++;
      assert.ok(inside>=3,side+' shoulder gap at frame '+f);
    }
  }
});

test('the rolled sleeve closes onto bare skin through desk, jog, pet and squat flexion',{skip},async()=>{
  const {avatar,THREE:T}=await load();
  const mesh=avatar.root.getObjectByName('outfit-baked');
  const sleeves=mesh.userData.parts.filter(p=>p.name.startsWith('outfit-continuous-sleeve-'));
  const {skinWeight,position}=mesh.geometry.attributes;
  assert.equal(sleeves.length,2);
  const edge=[];
  for(const sleeve of sleeves)for(let i=0;i<18;i++){
    const lip=sleeve.vertexStart+19*18+i, skin=lip+18;
    assert.equal(skinWeight.getZ(lip),skinWeight.getZ(skin));
    const width=new T.Vector3().fromBufferAttribute(position,lip)
      .distanceTo(new T.Vector3().fromBufferAttribute(position,skin));
    assert.ok(width>.024 && width<.06,'fold width '+width);
    edge.push({lip,skin,width});
  }
  const poses=[
    {seated:true,life:{id:'desk',t:2,weight:1}},
    {exercise:{pose:movePose(makePose(),{id:'jog'},.2)}},
    {play:{phase:'pet',age:1,weight:1,bend:1,target:new T.Vector3(0,40.4,-38)}},
    {exercise:{pose:movePose(makePose(),ROUTINE[0],1.3)}}
  ];
  const a=new T.Vector3(),b=new T.Vector3();
  for(const pose of poses)for(let f=0;f<60;f++){
    avatar.update({x:0,z:0,yaw:0,dt:1/60,visible:true,...pose});
    avatar.root.updateMatrixWorld(true);
    for(const {lip,skin,width} of edge){
      const relative=mesh.getVertexPosition(lip,a).distanceTo(mesh.getVertexPosition(skin,b))/width;
      assert.ok(relative>.60 && relative<1.01,'cuff stretch '+relative);
    }
  }
});
