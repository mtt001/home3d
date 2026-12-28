import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {createNav} from './fpv_nav.js';
import {findMapPath} from './fpv_map_path.js';
import {advanceOwner,createPlayPose} from './owner_play.js';
import {createAvatarGait} from './avatar_rig.js';
import {createBallReturn} from './ball_return.js';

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
test('actual owner rig reaches, keeps both shoes fixed and restores mixer transforms',{skip:!modulePath},async(t)=>{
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
  const before=[parts.footL,parts.footR,parts.palmR,parts.palmL,parts.torso].map(at);
  const face=new T.Vector3(0,.2,-.075),faceAt=palm=>palm.localToWorld(face.clone());
  const down=palm=>new T.Vector3(0,0,-1).transformDirection(palm.matrixWorld).y; // palm-face normal, world y
  const feetKept=()=>at(parts.footL).distanceTo(before[0])<.001&&at(parts.footR).distanceTo(before[1])<.001;
  const restored=()=>[parts.footL,parts.footR,parts.palmR,parts.palmL,parts.torso].every((b,i)=>at(b).distanceTo(before[i])<.001);
  // Stroking: the flat palm (not the wrist) rests on the head top, palm face down, shoes planted.
  const target=new T.Vector3(3,40,-44);
  pose.apply({phase:'pet',age:1,weight:1,bend:1,target});
  assert.ok(faceAt(pose.palm).distanceTo(target)<3,faceAt(pose.palm).toArray().join(','));
  assert.ok(down(pose.palm)<-.8,'palm faces down onto the dog');
  assert.ok(feetKept());
  pose.restore();assert.ok(restored());
  // A taller dog head needs a shallower crouch than a short one.
  const hip=()=>at(parts.thighR).y;
  pose.apply({phase:'pet',age:1,weight:1,bend:1,target:new T.Vector3(3,62,-44)});const tall=hip();pose.restore();
  pose.apply({phase:'pet',age:1,weight:1,bend:1,target:new T.Vector3(3,34,-44)});const short=hip();pose.restore();
  assert.ok(tall>short+3,`crouch follows the head height ${tall} ${short}`);
  // Never into the floor.
  pose.apply({phase:'pet',age:1,weight:1,bend:1,target:new T.Vector3(3,-20,-40)});
  const lowest=Math.min(...[0,.1,.2,.3,.4].map(y=>pose.palm.localToWorld(new T.Vector3(0,y,-.075)).y));
  assert.ok(lowest>0,'palm stays above the floor '+lowest);
  pose.restore();assert.ok(restored());
  // Taking the ball: the ball grip point (5.5 under the ball centre) meets the mouth, palm up, fingers closed.
  const middle=pose.arms.sides.R.middle,rest=middle.quaternion.clone();
  const socket=new T.Vector3(4,30,-48);
  pose.apply({phase:'give',age:.7,weight:1,bend:1,target:socket});
  const ball=pose.palm.localToWorld(new T.Vector3(0,.24,0));ball.y+=5.5;
  assert.ok(ball.distanceTo(socket)<3,'ball sits in the hand at the mouth '+ball.toArray().join(','));
  assert.ok(down(pose.palm)>.6,'palm up under the ball');
  assert.ok(middle.quaternion.angleTo(rest)>.8,'fingers wrap round the ball');
  pose.restore();assert.ok(restored(),"restored");assert.ok(middle.quaternion.angleTo(rest)<2e-3,"fingers "+middle.quaternion.angleTo(rest));
  // Wind-up holds the ball; the fingers open as it leaves the hand.
  pose.apply({phase:'ready',age:.9,weight:1,bend:0});const held=middle.quaternion.angleTo(rest);pose.restore();
  pose.apply({phase:'throw',age:.2,weight:.6,bend:0});const thrown=middle.quaternion.angleTo(rest);pose.restore();
  assert.ok(held>.8&&thrown<.05,`grip ${held} -> ${thrown}`);
  // The elbow hangs below the shoulder while the ball is squeezed.
  pose.apply({phase:'tease',age:1,weight:1,bend:0,squeeze:1});
  const shoulder=at(parts.armR),elbow=at(parts.foreR);
  const origin=root.getWorldPosition(new T.Vector3());
  const right=root.localToWorld(new T.Vector3(1,0,0)).sub(origin).normalize();
  const outward=elbow.clone().sub(shoulder).dot(right);
  t.diagnostic('tease elbow below shoulder '+(shoulder.y-elbow.y).toFixed(1)+' cm, outward '+outward.toFixed(1)+' cm');
  assert.ok(elbow.y<shoulder.y-15,'elbow stays below shoulder');
  assert.ok(outward<6,'elbow stays near ribs '+outward);
  pose.restore();assert.ok(restored());
  // The ball is already at the chest when ready begins. Follow the actual tease -> ready path.
  const hand=play=>{pose.apply(play);const p=pose.palm.getWorldPosition(new T.Vector3());pose.restore();return p;};
  let last=hand({phase:'tease',age:2.7,weight:1,bend:0}),far=0;
  for(let i=0;i<=49;i++){
    const p=hand({phase:'ready',age:i/60,weight:1,bend:0});
    far=Math.max(far,p.distanceTo(last));last=p;
  }
  t.diagnostic('maximum pre-swing wrist step at 60 Hz: '+far.toFixed(2)+' cm');
  assert.ok(far<4,'pre-swing hand step per frame '+far);
  // A television command can arrive at the chest or anywhere in the wind-up.
  const returning=createBallReturn();
  for(const phase of ['tease','ready','throw']){
    const age=phase==='ready'?.65:phase==='throw'?.05:1;
    returning.begin(phase,age,1,.8);
    let p=hand({phase,age,weight:1,bend:0}),step=0;
    for(let i=0;i<30;i++){
      returning.tick(1/60);
      const g=returning.gesture;
      const next=hand(g??{phase,age,weight:0,bend:0});
      step=Math.max(step,next.distanceTo(p));p=next;
    }
    t.diagnostic(phase+' maximum return wrist step at 60 Hz: '+step.toFixed(2)+' cm');
    assert.ok(step<6,phase+' return step '+step);
  }

  // Leash clip: both hands crouch to the two harness buckles at once.
  const buckles=[new T.Vector3(-25,28,-50),new T.Vector3(25,30,-46)];
  pose.apply({bend:1,reaches:[{side:'L',target:buckles[0],weight:1,style:'clip'},{side:'R',target:buckles[1],weight:1,style:'clip'}]});
  const pinch=new T.Vector3(0,.36,-.03);
  assert.ok(parts.palmL.localToWorld(pinch.clone()).distanceTo(buckles[0])<3,'left fingertips on 瑪吉 buckle');
  assert.ok(parts.palmR.localToWorld(pinch.clone()).distanceTo(buckles[1])<3,'right fingertips on 莎拉 buckle');
  assert.ok(feetKept());
  pose.restore();assert.ok(restored());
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
