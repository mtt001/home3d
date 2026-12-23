import test from 'node:test';
import assert from 'node:assert/strict';
import {dress} from '../docs/dog_fur.js';
import {makeDogRig} from '../docs/dog_rig.js';
const three=process.env.THREE_MODULE||process.env.HOME3D_THREE_MODULE;
for(const id of ['狗-1','狗-2']){
  test(id+' closes eyes and nuzzles only within palm reach, then releases',{skip:!three},async()=>{
    const T=await import(three),{root,update}=makeDogRig(T,{id});
    const head=root.getObjectByName('head'),holder=new T.Group();
    holder.name='sculpt-head';
    const mesh=new T.Mesh(new T.SphereGeometry(),new T.MeshStandardMaterial({vertexColors:true}));
    holder.add(mesh);head.add(holder);
    root.userData.furStep=dress(T,root,1,id==='狗-2');
    const shader={...T.ShaderLib.standard,uniforms:{}};
    mesh.material.onBeforeCompile(shader);
    const palm=new T.Group(),pose={state:'sit',x:123,y:-67,heading:1.7,playMood:'pet',petHand:palm};
    for(let i=0;i<90;i++)update(1/60,pose);
    const eyes=shader.uniforms.sleep;
    assert.equal(eyes.value,0);
    let min=Infinity,max=-Infinity;
    // Ear tips, in head space: further towards -x is further back.
    const merged=head.children.find(c=>c.userData.mergedRanges?.['folded-ear-1']),[a,b]=merged.userData.mergedRanges['folded-ear-1'];
    const earX=()=>{const p=merged.geometry.attributes.position;let s=0;for(let i=a;i<b;i++)s+=p.getX(i);return s/(b-a);};
    const loose=earX();
    for(let i=0;i<150;i++){
      head.getWorldPosition(palm.position);palm.position.y+=11;
      const previous=eyes.value;
      update(1/60,pose);
      assert.ok(Math.abs(eyes.value-previous)<.16);
      min=Math.min(min,head.position.z);max=Math.max(max,head.position.z);
    }
    assert.ok(eyes.value>.95&&max-min>1.6);
    assert.ok(earX()<loose-.08,`ears back ${loose} ${earX()}`);
    for(let i=0;i<90;i++)update(1/60,{...pose,petHand:null});
    assert.ok(eyes.value<.001&&Math.abs(head.position.z)<.01);
  });
  test(id+' gait preserves stance positions with enhanced swing',{skip:!three},async()=>{
    const T=await import(three);
    for(const speed of [35,140]){
      const a=makeDogRig(T,{id}),b=makeDogRig(T,{id});
      b.root.userData.furStep=dress(T,b.root,2,id==='狗-2');
      const hips=['front-near','front-far','rear-near','rear-far'].map(n=>n+'-hip');
      let contacts=0,extension=0;
      for(let i=0;i<180;i++){
        const pose={x:i*speed/60,speed,phase:i*speed/60*2*Math.PI/35,state:speed>100?'chase':'walk'};
        a.update(1/60,pose);b.update(1/60,pose);
        for(const [j,name] of hips.entries()){
          const u=a.root.getObjectByName(name),v=b.root.getObjectByName(name);
          const delta=Math.abs(u.rotation.z-v.rotation.z);
          if(a.root.userData.pawContacts[j]){
            assert.equal(delta,0);
            assert.ok(u.position.distanceTo(v.position)<1e-6);
            contacts++;
          }else extension=Math.max(extension,delta);
        }
      }
      assert.ok(contacts>50);
      if(speed>100)assert.ok(extension>.25);
    }
  });
}
