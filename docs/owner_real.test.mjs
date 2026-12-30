import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load} from '../tools/motion_fixture.mjs';
import {fitReal} from './owner_real.js';
// Decode only dimensions in Node so the actual hand and portrait meshes mount.
globalThis.window={};globalThis.self=globalThis;
globalThis.createImageBitmap=async()=>({width:1,height:1});

test('real cut is the home default with a B override and parallel loading',()=>{
  const source=readFileSync(new URL('./avatar_rig.js',import.meta.url),'utf8');
  assert.ok(source.includes("get('figure')?.toLowerCase()!=='b'")&&source.indexOf("import('./owner_real.js')")<source.indexOf('await stream.loadCharacter'));
  assert.doesNotMatch(readFileSync(new URL('./index.html',import.meta.url),'utf8'),/owner_real|owner-real-v2/);
  assert.ok(readFileSync(new URL('./assets/owner-real-v2.bin',import.meta.url)).length<=600000);
});

test('bad asset leaves B intact, good asset keeps B skin, joints and seams', {
  skip:!(process.env.THREE_MODULE||process.env.HOME3D_THREE_MODULE)
},async()=>{
  const prior=globalThis.location,fetch=globalThis.fetch;
  try{
    globalThis.location={search:'?figure=B'};
    const {avatar,THREE}=await load(),root=avatar.root,m=root.getObjectByName('outfit-baked');
    assert.equal(m.userData.figure,undefined);
    const g=m.geometry,attrs=g.attributes,base=g.clone(),joints=m.skeleton;
    const bytes=readFileSync(new URL('./assets/owner-real-v2.bin',import.meta.url));
    const bad=Buffer.from(bytes);bad[77]^=1;
    for(const value of [new Uint8Array(),bad]){
      globalThis.fetch=async()=>new Response(value);
      await assert.rejects(fitReal(THREE,root));
      for(const key in attrs)assert.deepEqual(attrs[key].array,base.attributes[key].array);
      assert.deepEqual(g.index.array,base.index.array);
    }
    globalThis.fetch=async()=>new Response(bytes);
    await fitReal(THREE,root);
    assert.equal(m.userData.figure,'real');
    assert.equal(m.skeleton,joints);
    assert.ok(g.index.count<base.index.count);
    for(const key of ['skinWeight','skinIndex','bodyRegion'])if(attrs[key])
      assert.deepEqual(attrs[key].array.slice(0,base.attributes[key].array.length),base.attributes[key].array);
    const at=name=>m.userData.parts.find(p=>p.name==='outfit-'+name).vertexStart;
    const range=(a,i,n)=>a.array.slice(3*i,3*(i+n));
    const p=attrs.position,b=base.attributes.position;
    for(const side of ['l','r']){
      const arm=at('continuous-sleeve-'+side),leg=at('continuous-trouser-'+side);
      assert.deepEqual(range(p,arm+25*18,7*18),range(b,arm+25*18,7*18));
      assert.notDeepEqual(range(p,arm+10*18,18),range(b,arm+10*18,18));
      assert.ok(!g.index.array.some(i=>i>=leg&&i<leg+540));
      assert.ok(!g.index.array.some(i=>i>=arm+21*18&&i<arm+576));
    }
    const skin=root.getObjectByName('real-forearms'),legs=root.getObjectByName('real-trousers');
    assert.equal(skin.geometry.index.count/3,1149);
    assert.equal(legs.geometry.index.count/3,1504);
    assert.equal(skin.geometry.attributes.position.count,678);
    assert.equal(skin.skeleton,legs.skeleton);
    assert.equal(skin.morphTargetInfluences.length,9);
    assert.equal(legs.morphTargetInfluences.length,3);
    assert.ok(skin.skeleton.bones.every(b=>joints.bones.includes(b)||b.name==='Body'));
    assert.equal(legs.material.normalMap.image.width,512);
    assert.equal(legs.material.normalMap,m.material.normalMap);
    for(const mesh of [skin,legs]){
      const a=mesh.geometry.attributes.skinWeight;
      for(let i=0;i<a.count;i++)assert.ok(Math.abs(a.getX(i)+a.getY(i)+a.getZ(i)+a.getW(i)-1)<.0001);
      assert.equal(new Set(mesh.geometry.index.array).size,a.count);
    }
    const start=at('smooth-shirt-torso');
    assert.notDeepEqual(range(p,start,525),range(b,start,525));
  }finally{globalThis.location=prior;globalThis.fetch=fetch}
});

test('actual load path is atomic, optional and reversible through all seven looks',{
  skip:!(process.env.THREE_MODULE||process.env.HOME3D_THREE_MODULE)
},async t=>{
  const {THREE}=await load();
  const {createAvatar}=await import('./avatar_rig.js');
  const {LOOKS}=await import('./outfit_variants.js');
  const prior=globalThis.location,fetch=globalThis.fetch;
  let mode,requests=0;
  globalThis.fetch=async request=>{
    const url=new URL(typeof request==='string'?request:request.url);
    if(url.protocol==="blob:")return fetch(url);
    assert.equal(url.protocol,'file:');
    if(url.pathname.endsWith('/owner-real-v2.bin')){
      requests++;
      if(mode==='fail')return new Response(null,{status:503});
    }
    return new Response(readFileSync(url));
  };
  const warnings=[];
  t.mock.method(console,'warn',(...args)=>warnings.push(args[0]));
  async function build(state){
    mode=state;
    globalThis.location={search:state==='off'?'?figure=b':''};
    const a=createAvatar({THREE,scene:new THREE.Scene(),onError:e=>{throw e}});
    await a.load();
    a.update({visible:true,x:0,z:0,yaw:0,dt:1/30,time:0});
    assert.ok(a.root.visible);
    return a;
  }
  try{
    const mesh=root=>root.getObjectByName('outfit-baked');
    const standard=mesh((await build('off')).root);
    assert.equal(requests,0);
    const fallback=mesh((await build('fail')).root);
    assert.equal(requests,1);
    assert.ok(warnings.includes('Using standard figure'));
    assert.equal(fallback.userData.figure,undefined);
    for(const k of ['position','color','normal','skinIndex','skinWeight'])
      assert.deepEqual(fallback.geometry.attributes[k].array,standard.geometry.attributes[k].array);
    assert.deepEqual(fallback.geometry.index.array,standard.geometry.index.array);
    const a=await build('real'),root=a.root,model=mesh(root),g=model.geometry;
    assert.equal(requests,2);
    assert.equal(model.userData.figure,'real');
    const original=g.clone(),legs=root.getObjectByName('real-trousers');
    const pack=root.getObjectByName('hike-pack').geometry.attributes;
    const oldPack=standard.parent.getObjectByName('hike-pack').geometry.attributes;
    for(let i=0;i<pack.aCarry.count;i++)if(pack.aCarry.getX(i)>0)
      for(const axis of ['getX','getY','getZ'])assert.equal(pack.position[axis](i),oldPack.position[axis](i));
    let invalidations=0;
    legs.geometry.addEventListener('dispose',()=>invalidations++);
    const index=g.index;
    const cloth=legs.geometry.clone(),cut=legs.userData.cut.slice();
    const oldLegs=model.userData.parts.filter(p=>p.name.includes('trouser'));
    const verify=kind=>{
      assert.equal(g.index,index);
      if(['home','sport','christmas','jacket'].includes(kind)){
        for(const part of model.userData.parts.filter(p=>/^outfit-(placket|shirt-button|breast-pocket|pocket-flap)/.test(p.name)))
          assert.equal(part.indexCount,0,kind+' '+part.name);
      }
      assert.equal(model.userData.figure,'real');
      assert.equal(root.getObjectByName('real-trousers'),legs);
      assert.ok(legs.visible&&oldLegs.every(part=>part.indexCount===0));
      assert.equal(root.getObjectByName('outfit-apron').visible,false);
      assert.equal(root.getObjectByName('real-forearms').visible,['day','home','sport','apron'].includes(kind));
      assert.ok(!g.index.array.some(i=>oldLegs.some(p=>i>=p.vertexStart&&i<p.vertexStart+p.vertexCount)));
      // Compare the actual cut before contact pressure. The top of the
      // trousers now deforms every tick to follow the untucked shirt.
      if(kind==='home')assert.notDeepEqual(legs.userData.cut,cut);
      else assert.deepEqual(legs.userData.cut,cut);
      const current=legs.geometry.attributes.position.array;
      for(let i=0;i<current.length;i+=3){
        assert.ok(Number.isFinite(current[i]+current[i+1]+current[i+2]));
        if(legs.userData.cut[i+1]<60){
          for(let k=i;k<i+3;k++)assert.equal(current[k],legs.userData.cut[k]);
        }
      }
    };
    let clock=performance.now();
    t.mock.method(performance,"now",()=>clock);
    const wear=kind=>{
      a.hide();a.setOutfit(kind);clock+=500;
      verify(kind);
      a.update({visible:true,x:0,z:0,yaw:0,dt:1/30,time:0});
      assert.equal(a.outfit,kind);
      verify(kind);
      assert.equal(root.getObjectByName('real-trousers').visible,true);
      assert.equal(root.getObjectByName('real-forearms').visible,['day','home','sport','apron'].includes(kind));
    };
    for(const kind of Object.keys(LOOKS)){
      wear(kind);
      wear('day');
      for(const k of ['position','color','normal','skinIndex','skinWeight'])
        assert.deepEqual(g.attributes[k].array,original.attributes[k].array,kind+' '+k);
      assert.deepEqual(g.index.array,original.index.array);
    }
    wear('home');
    assert.equal(invalidations,3);
    const bottom=legs.geometry.index;
    assert.equal(bottom.count,1600*3);
    for(const seated of [false,true]){
      for(let i=1;i<=60;i++)a.update({visible:true,x:0,z:0,yaw:0,dt:1/30,time:i/30,seated});
      root.updateMatrixWorld(true);
      const at=k=>legs.getVertexPosition(bottom.getX(k),new THREE.Vector3()).applyMatrix4(legs.matrixWorld);
      for(let k=1504*3;k<bottom.count;k+=6){
        const lip=at(k).distanceTo(at(k+4));
        assert.ok(lip>=1&&lip<=1.5,'shorts return '+lip);
      }
    }
    wear('jacket');
    const head=root.getObjectByName('owner-v7-r5'),cam=new THREE.PerspectiveCamera();
    cam.position.set(245,118,-410);cam.updateMatrixWorld();
    function triangles(cap){
      a.setGear({cap,pack:cap});
      for(let i=1;i<=60;i++)a.update({visible:true,x:0,z:0,yaw:0,dt:1/30,time:i/30,freeWalk:true});
      root.updateMatrixWorld(true);head.onBeforeRender(null,null,cam);
      let total=0;
      root.traverseVisible(o=>{
        if(o.isMesh&&o.material.visible)total+=Math.min(o.geometry.drawRange.count,
          o.geometry.index?.count??o.geometry.attributes.position.count)/3;
      });
      return total;
    }
    const bare=triangles(false);
    // Standing: the turned edge must overlap the top band all round.
    // Compare local garment features, independent of the avatar scale.
    const torso=model.userData.parts.find(o=>o.name==='outfit-smooth-shirt-torso');
    const inverse=g=>g.matrixWorld.clone().invert();
    const chest=model.skeleton.bones.find(o=>o.name.toLowerCase()==='torso');
    const point=(o,i)=>o.getVertexPosition(i,new THREE.Vector3())
      .applyMatrix4(o.matrixWorld).applyMatrix4(inverse(chest));
    const opening=Array.from({length:24},(_,j)=>point(model,torso.vertexStart+21*j+2));
    const belt=Array.from({length:32},(_,j)=>point(legs,bottom.getX(6*j)));
    const width=ring=>Math.max(...ring.map(v=>v.x))-Math.min(...ring.map(v=>v.x));
    const depth=ring=>Math.max(...ring.map(v=>v.z))-Math.min(...ring.map(v=>v.z));
    assert.ok(Math.max(...opening.map(v=>v.y))<Math.min(...belt.map(v=>v.y)));
    assert.ok(width(belt)<width(opening)&&depth(belt)<depth(opening));
    const seat=Array.from({length:32},(_,j)=>point(legs,bottom.getX(3*192+6*j+4)));
    assert.ok(width(seat)>.89*width(opening),'seat must support the shirt edge '+width(seat)+' '+width(opening));
    assert.ok(triangles(true)<=35100);
    assert.equal(triangles(false),bare);
    wear('day');
    // Visible change, including the instant between the swap callback
    // and the next tick. Exercise successive looks without hiding.
    for(const kind of [...Object.keys(LOOKS),'day']){
      clock+=600;a.setOutfit(kind);verify(kind);
      a.update({visible:true,x:1,z:1,walking:true,walkDistance:7,yaw:0,dt:1/30,time:1});
      verify(kind);
    }
    assert.deepEqual(legs.userData.cut,cut);
    for(const k of ['normal','color','uv1'])assert.deepEqual(legs.geometry.attributes[k].array,cloth.attributes[k].array);
    assert.equal(requests,2);

    const arm=root.getObjectByName('real-forearms'),woven=legs.material.normalMap;
    const resources=[g,model.material,arm.geometry,legs.geometry,arm.material,legs.material,
      woven,head.geometry];
    arm.skeleton.computeBoneTexture();
    resources.push(arm.skeleton.boneTexture);
    const freed=[];
    for(const resource of resources)resource.addEventListener('dispose',()=>freed.push(resource));
    const scene=new THREE.Scene();
    a.hide();scene.add(root);await Promise.resolve();
    assert.equal(freed.length,0,'hide and reparent preserve the figure');
    root.removeFromParent();await Promise.resolve();
    assert.equal(freed.length,resources.length);
    assert.equal(new Set(freed).size,resources.length);
    assert.equal(root.getObjectByName('real-trousers'),undefined);
    assert.equal(arm.skeleton.boneTexture,null);
    const next=await build('real');
    const newCloth=mesh(next.root);
    assert.notEqual(newCloth.material.normalMap,woven);
    assert.ok(next.root.getObjectByName('owner-v7-r5').geometry.attributes.position);
    assert.equal(requests,3);
    newCloth.geometry.dispose();
    assert.equal(next.root.getObjectByName('real-forearms'),undefined);
  }finally{globalThis.location=prior;globalThis.fetch=fetch}
});

test('slow, unavailable and malformed clothing stays B for the visit, including mid-load toon',{
  skip:!(process.env.THREE_MODULE||process.env.HOME3D_THREE_MODULE),timeout:90000
},async t=>{
  const {THREE:T}=await load(),{createAvatar}=await import('./avatar_rig.js');
  const {createToonMode}=await import('./toon.js');
  const original=globalThis.fetch,doc=globalThis.document,loc=globalThis.location;
  const bytes=readFileSync(new URL('./assets/owner-real-v2.bin',import.meta.url));
  const damaged=Buffer.from(bytes);damaged[95]^=1;
  t.mock.method(console,'warn',()=>{});
  globalThis.document={createElement:()=>({getContext:()=>({
    createLinearGradient:()=>({addColorStop(){}}),fillRect(){}
  })})};
  try{
    globalThis.location={search:''};
    for(const scenario of ['404','html','corrupt','late','hang','ready']){
      let release,started;
      const requested=new Promise(done=>{started=done});
      globalThis.fetch=async req=>{
        const url=new URL(typeof req==='string'?req:req.url);
        if(url.protocol==='blob:')return original(url);
        if(!url.pathname.endsWith('owner-real-v2.bin'))return new Response(readFileSync(url));
        started();
        if(scenario==='404')return new Response(null,{status:404});
        if(scenario==='html')return new Response('<html>missing</html>');
        if(scenario==='corrupt')return new Response(damaged);
        return new Promise(done=>{release=()=>done(new Response(bytes))});
      };
      const scene=new T.Scene(),a=createAvatar({THREE:T,scene,onError:e=>{throw e}});
      const mode=createToonMode(T,scene,{addEventListener(){},setAttribute(){},classList:{toggle(){}}});
      const loading=a.load();
      await requested;mode.setEnabled(true);
      if(scenario==='ready')release();
      let timer;
      try{
        await Promise.race([loading,new Promise((_,fail)=>{timer=setTimeout(()=>fail(Error(scenario+' stalled')),12000)})]);
      }finally{clearTimeout(timer)}
      mode.applyTree(a.root);
      const mesh=a.root.getObjectByName('outfit-baked');
      assert.ok(mesh.material.isMeshToonMaterial);
      if(scenario==='late'){release();await new Promise(done=>setTimeout(done,100))}
      a.update({visible:true,x:0,z:0,yaw:0,dt:1/30,time:0});
      mode.setEnabled(false);
      assert.equal(!!mesh.userData.figure,scenario==='ready',scenario);
      assert.equal(!!a.root.getObjectByName('real-trousers'),scenario==='ready');
      if(scenario==='ready')assert.ok(mesh.material.normalMap);
      scene.remove(a.root);
    }
  }finally{globalThis.fetch=original;globalThis.document=doc;globalThis.location=loc}
});
