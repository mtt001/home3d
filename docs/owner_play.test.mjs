import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {createNav} from './fpv_nav.js';
import {findMapPath} from './fpv_map_path.js';
import {advanceOwner,createPlayPose} from './owner_play.js';
import {createAvatarGait} from './avatar_rig.js';

test('visible owner walks from entrance to living room without jumping and turns to the dog',()=>{
  const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const nav=createNav(m,()=>m.furniture),p=nav.spawn(),target={x:840,y:340};
  const route=findMapPath(nav,p,target,m);
  assert.ok(route.length);
  for(let i=0;i<400&&route.length;i++){
    assert.ok(advanceOwner(p,route,1/60)<=106/60);
    assert.ok(nav.free(p.x,p.y));
  }
  assert.equal(route.length,0);assert.equal(p.x,target.x);assert.equal(p.y,target.y);
  for(let i=0;i<90;i++)advanceOwner(p,[],1/60,{x:p.x-60,y:p.y});
  assert.ok(Math.sin(p.yaw)<-.99);
});

const modulePath=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
test('actual owner rig reaches, keeps both shoes fixed and restores mixer transforms',{skip:!modulePath},async()=>{
  const T=await import(pathToFileURL(modulePath));
  const {GLTFLoader}=await import(pathToFileURL(modulePath.replace('/build/three.module.js','/examples/jsm/loaders/GLTFLoader.js')));
  const file=readFileSync(new URL('./assets/avatar.glb',import.meta.url));
  const gltf=await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.length),'');
  const model=gltf.scene,root=new T.Group(),bones={};root.add(model);
  const mixer=new T.AnimationMixer(model);
  mixer.clipAction(gltf.animations.find(c=>/idle/i.test(c.name))).play();mixer.update(3.3);
  model.updateMatrixWorld(true);const bounds=new T.Box3().setFromObject(model,true);
  const scale=170/(bounds.max.y-bounds.min.y);
  model.scale.multiplyScalar(scale);model.rotation.y=Math.PI;model.position.y=-bounds.min.y*scale;
  model.traverse(n=>{if(n.isBone)bones[n.name.toLowerCase()]=n;});
  const {parts}=createAvatarGait({THREE:T,model,bones,root});
  const pose=createPlayPose(T,root,parts),at=b=>b.getWorldPosition(new T.Vector3());
  const before=[parts.footL,parts.footR,parts.palmR,parts.torso].map(at);
  const target=new T.Vector3(3,40,-44);
  pose.apply({phase:'pet',age:1,weight:1,bend:1,target});
  assert.ok(at(pose.palm).distanceTo(target)<1,at(pose.palm).toArray().join(','));
  assert.ok(at(parts.footL).distanceTo(before[0])<.001&&at(parts.footR).distanceTo(before[1])<.001);
  pose.restore();
  [parts.footL,parts.footR,parts.palmR,parts.torso].forEach((b,i)=>assert.ok(at(b).distanceTo(before[i])<.001));
});

test('successive strokes include both dogs without changing fetch order',async()=>{
  const {makeDogBrain}=await import('./dog_brain.js');
  const {createDogPlay}=await import('./dog_play.js');
  const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const brain=makeDogBrain(m,m.furniture),game=createDogPlay();
  for(const [action,id] of [['pet','狗-1'],['pet','狗-2'],['fetch','狗-1']]){
    assert.ok(game.start(brain,{x:840,y:340,yaw:-Math.PI/2},action));
    assert.equal(game.lead,id);
    game.stop();
  }
});
