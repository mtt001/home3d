import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {createPlayPose} from './owner_play.js';
import {createAvatarGait} from './avatar_rig.js';
const modulePath=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
test('fetch gaze follows a moving target within the angular speed limit',{skip:!modulePath},async t=>{
  const T=await import(pathToFileURL(modulePath));
  const {GLTFLoader}=await import(pathToFileURL(modulePath.replace('/build/three.module.js','/examples/jsm/loaders/GLTFLoader.js')));
  const file=readFileSync(new URL('./assets/avatar.glb',import.meta.url));
  const gltf=await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength),'');
  const model=gltf.scene,root=new T.Group(),bones={};root.add(model);
  const mixer=new T.AnimationMixer(model);
  mixer.clipAction(gltf.animations.find(c=>/idle/i.test(c.name))).play();mixer.update(3.3);
  model.updateMatrixWorld(true);const bounds=new T.Box3().setFromObject(model,true),scale=170/(bounds.max.y-bounds.min.y);
  model.scale.multiplyScalar(scale);model.rotation.y=Math.PI;model.position.y=-bounds.min.y*scale;
  model.traverse(n=>{if(n.isBone)bones[n.name.toLowerCase()]=n;});
  const {parts}=createAvatarGait({THREE:T,model,bones,root}),pose=createPlayPose(T,root,parts),head=bones.head;
  for(const fps of [10,30,60]){
    let previous=null,maximum=0;
    for(let i=0;i<fps*3;i++){
      const target=new T.Vector3(i<fps?60:i<fps*2?-60:0,140,-60);
      pose.head({phase:'carry',age:i/fps,weight:1,gazeTarget:target},1/fps);
      const q=head.getWorldQuaternion(new T.Quaternion());
      if(previous)maximum=Math.max(maximum,q.angleTo(previous)*fps*180/Math.PI);
      previous=q;pose.restore();
    }
    t.diagnostic(fps+' Hz maximum '+maximum.toFixed(2)+' degrees/s');
    assert.ok(maximum<=200.01, fps+' Hz: '+maximum);
    assert.ok(maximum>30, fps+' Hz must turn to follow');
  }
  let previous=null,maximum=0,settled=0;
  const gazeTarget=new T.Vector3(20,130,-30);
  for(let i=0;i<90;i++){
    const target=new T.Vector3(i%2?.1:-.1,130,60);
    const play={phase:'tease',age:i/30,weight:1,bend:0,squeeze:1,target,gazeTarget};
    pose.apply(play);pose.head(play,1/30);
    const q=head.getWorldQuaternion(new T.Quaternion());
    if(previous){
      const rate=q.angleTo(previous)*30*180/Math.PI;
      maximum=Math.max(maximum,rate);if(i>60)settled=Math.max(settled,rate);
    }
    previous=q;pose.restore();
  }
  t.diagnostic('behind during squeeze maximum '+maximum.toFixed(2)+' degrees/s, settled '+settled.toFixed(2));
  assert.ok(settled<10,'the dog behind him must not keep turning his head');
  assert.ok(maximum<=200.01,'the passing dog must not flip his head');
});
