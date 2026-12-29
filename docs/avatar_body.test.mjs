import {test} from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';
import {ROUTINE,makePose,movePose} from './avatar_exercise.js';

const skip = !process.env.THREE_MODULE && !process.env.HOME3D_THREE_MODULE;

test('dressed owner keeps neck and sleeve roots buried through exercise, desk, pet and head turns', {skip}, async () => {
  const {avatar, THREE:T, bone} = await load();
  const mesh = avatar.root.getObjectByName('outfit-baked');
  const part = name => mesh.userData.parts.find(p=>p.name==='outfit-'+name);
  const point = (p,i) => mesh.getVertexPosition(p.vertexStart+i,new T.Vector3());
  const fit = bone('head').getObjectByName('head-fit');
  avatar.root.traverse(n=>{if(n.material?.name==='Skin') assert.equal(n.material.visible,false)});
  function inspect(label) {
    avatar.root.updateMatrixWorld(true);
    const neck = part('neck');
    for(let i=0;i<24;i++){
      const top = fit.worldToLocal(mesh.localToWorld(point(neck,i)));
      assert.ok(Math.hypot(top.x/.443,(top.y-.07)/.58,(top.z-.045)/.413)<1,label+' skull gap');
      const root = point(neck,192+i);
      assert.ok(root.y<.82 && Math.hypot(root.x,root.z-.035)<.25,label+' exposed root');
      for(let j=1;j<=8;j++){
        const a=point(neck,j*24+i);
        assert.ok(a.distanceTo(point(neck,(j-1)*24+i))<.19,label+' neck stretch');
        if(a.y>.845 && a.y<.92)
          assert.ok(Math.hypot(a.x,a.z-.022)<.215,label+' through collar');
      }
    }
    for(const side of ['l','r']){
      const sleeve=part('continuous-sleeve-'+side);
      // The sleeve starts on the armhole edge of the shirt, joined at every vertex.
      const shirt=part('smooth-shirt-torso');
      for(let i=0;i<18;i++){
        const edge=point(sleeve,i);
        let near=Infinity;
        for(let v=0;v<shirt.vertexCount;v++)near=Math.min(near,point(shirt,v).distanceTo(edge));
        assert.ok(near<1e-4,label+' detached sleeve '+near);
      }
    }
  }
  const head=bone('head'), rest=head.quaternion.clone();
  for(const yaw of [-70,0,70]){
    head.quaternion.copy(rest); head.rotateY(yaw*Math.PI/180); inspect('yaw '+yaw);
  }
  head.quaternion.copy(rest);
  const poses = {desk:{seated:true,lookAt:{x:0,y:72,z:-40}},pet:{play:{phase:'pet',weight:1,bend:1,age:1,target:new T.Vector3(35,41,0)}},
    leash:{holdLeash:true},walk:{walking:true,walkDistance:65}};
  for(const id of ['coffee','read'])poses[id]={life:{id,t:1,weight:1}};
  for(const move of ROUTINE)for(const f of [0,.25,.5,.75])
    poses[move.id+f]={exercise:{pose:movePose(makePose(),move,f*(move.repTime||move.seconds))}};
  for(const [label,pose] of Object.entries(poses)){
    for(let i=0;i<15;i++){
      avatar.update({x:0,z:0,yaw:0,dt:1/15,visible:true,...pose});
      if(i%7===0)inspect(label);
    }
  }
});

test('close grain fades continuously in head space and leaves FACE unmasked', {skip}, async()=>{
  const {THREE:T,avatar,bone}=await load();
  const m=avatar.root.getObjectByName('outfit-baked'), fit=bone('head').getObjectByName('head-fit');
  const shader={...T.ShaderLib.standard,uniforms:{}};
  m.material.onBeforeCompile(shader);
  assert.match(shader.fragmentShader,/diffuseColor.rgb \*= 1.0 \+ bodyDetail/);
  assert.match(shader.vertexShader,/mat3\(skinMatrix\)\*comb/);
  assert.match(shader.fragmentShader,/dot\(eyeDir,fiber\)/);
  const camera=new T.PerspectiveCamera();
  for(const [distance,expected] of [[2,1],[6,.5],[10,0]]){
    camera.position.copy(fit.localToWorld(new T.Vector3(0,0,-distance)));
    camera.updateMatrixWorld();
    m.onBeforeRender(null,null,camera);
    assert.ok(Math.abs(shader.uniforms.bodyDetail.value-expected)<1e-5);
  }
  const face=m.userData.parts.find(p=>p.name==='outfit-oval-face');
  assert.ok(m.geometry.attributes.bodyRegion.array.slice(face.vertexStart,face.vertexStart+face.vertexCount).every(v=>v===0));
});

test('calibrated idle skull and hair occupy about one seventh and a half of standing height', {skip}, async()=>{
  const {avatar,THREE:T}=await load();
  for(let i=0;i<90;i++)avatar.update({x:0,z:0,yaw:0,dt:1/60,visible:true});
  avatar.root.updateMatrixWorld(true);
  const mesh=avatar.root.getObjectByName('outfit-baked');
  const box=new T.Box3(), v=new T.Vector3();
  for(const p of mesh.userData.parts){
    if(!/^outfit-(oval-face|swept-)/.test(p.name))continue;
    for(let i=0;i<p.vertexCount;i++)
      box.expandByPoint(mesh.localToWorld(mesh.getVertexPosition(p.vertexStart+i,v)));
  }
  const height=box.max.y-box.min.y;
  assert.ok(height>21 && height<24, 'head cm '+height);
  assert.ok(box.max.x-box.min.x<18.5);
  assert.ok(Math.abs(box.max.y/height-7.5)<.4);
  const torso=mesh.userData.parts.find(p=>p.name==='outfit-smooth-shirt-torso');
  const pos=mesh.geometry.attributes.position;
  let waist=0, chest=0;
  for(let i=torso.vertexStart;i<torso.vertexStart+torso.vertexCount;i++){
    if(Math.abs(pos.getY(i)+.10)<.01) waist=Math.max(waist,Math.abs(pos.getX(i)));
    if(Math.abs(pos.getY(i)-.60)<.01) chest=Math.max(chest,Math.abs(pos.getX(i)));
  }
  // The selected straight shirt is also the base of the indoor variants.
  if(mesh.userData.parts.some(p=>p.name==='outfit-throat'))
    assert.ok(waist>0 && chest/waist>=1.03 && chest/waist<=1.20,'draped shirt chest/waist '+chest/waist);
  else assert.ok(waist>0 && chest>1.32*waist,'rib cage broadens above waist');
});
