import test from 'node:test';
import assert from 'node:assert/strict';
import {createViewMeshIndex} from './fpv.js';
import {createSightline} from './camera_occlusion.js';
import {createHomePerformance} from './world/home_performance.js';
const modulePath=process.env.HOME3D_THREE_MODULE;

test('index rebuilds once per generation, including during a single unchanged workout pose',()=>{
  let version=0, visits=0, restores=0;
  const member={isMesh:true}, other={isMesh:true,ignore:true}, group={isMesh:false};
  const roots=()=>[{traverseVisible(f){visits++;[member,other,group].forEach(f);}}];
  const index=createViewMeshIndex({roots,revision:()=>version,accept:m=>!m.ignore,onReplace:()=>restores++});
  index.sync();
  const identity=index.meshes;
  for(let i=0;i<120;i++)index.sync();
  assert.equal(visits,1);
  assert.deepEqual(identity,[member]);
  version++;
  index.sync();
  assert.equal(restores,1);
  assert.equal(visits,2);
  assert.equal(index.meshes,identity);
  index.sync(true); // A seat transition still forces a refresh, not a second teardown.
  assert.equal(visits,3);
  assert.equal(restores,1);
  index.clear();assert.equal(identity.length,0);
  index.sync();assert.equal(visits,4);
});
test('legacy callers without revision data can still refresh and remove the current targets',()=>{
  let visible=false;
  const screen={isMesh:true};
  const index=createViewMeshIndex({roots:()=>[{traverseVisible(f){if(visible)f(screen);}}],
    accept:()=>true,onReplace:()=>assert.fail('unknown revision')});
  index.sync();
  visible=true;index.sync(true);
  assert.deepEqual(index.meshes,[screen]);
  index.clear();assert.deepEqual(index.meshes,[]);
});

test('front camera during floor work sees through the late-batched chair and restores the originals',
  {skip:!modulePath},async()=>{
    const T=await import(modulePath);
    const scene=new T.Scene(),furnitureRoot=new T.Group(),openRoot=new T.Group(),lowerFloors=new T.Group();
    scene.add(furnitureRoot,openRoot,lowerFloors);
    const camera=new T.PerspectiveCamera(73,4/3,1,1000);
    camera.position.set(0,93.68,242.93);
    const targets=[new T.Vector3(0,25.95,88.8),new T.Vector3(0,32.68,167.45)];
    const owner=new T.Group();
    owner.userData.id='客廳掃描-5';furnitureRoot.add(owner);
    const material=new T.MeshLambertMaterial({color:0x81472c});
    for (const [height,y,z] of [[49,66,215],[4,42,240]]) {
      const part=new T.Mesh(new T.BoxGeometry(52,height,4),material);
      part.position.set(0,y,z);owner.add(part);
    }
    const p=createHomePerformance({THREE:T,scene,homeObjects:[furnitureRoot],furnitureRoot,openRoot,lowerFloors});
    const seen=new Map(),sight=createSightline(T,camera,o=>o.visible,seen);
    const index=createViewMeshIndex({
      roots:()=>[owner,...p.batches.children.filter(o=>o.userData.furniture&&o.userData.journeyOwner)],
      revision:()=>p.visibilityRevision,accept:()=>true,onReplace:sight.restore
    });
    p.setFpv(true);
    function settle(demonstrating=false){
      scene.updateMatrixWorld(true);
      for(let i=0;i<30;i++){
        index.sync();
        sight.update(index.meshes,new T.Vector3(),{targets,dt:1/60,demonstrating});
      }
    }
    scene.updateMatrixWorld(true);
    index.sync();
    assert.deepEqual(index.meshes,owner.children);
    const original=owner.children[0];
    for(let i=0;i<3;i++) {
      p.setWorld(true);
      const batch=p.batches.children.find(o=>o.userData.id===owner.userData.id);
      assert.ok(batch && !original.visible);
      const shared=batch.material;
      assert.ok(!index.meshes.includes(batch));
      settle();
      assert.equal(index.meshes.length,1);
      assert.equal(index.meshes[0],batch);
      assert.ok(batch.material.transparent && batch.material.opacity<=.26,'visible seat back must fade');
      assert.equal(shared.opacity,1);
      settle(true);
      assert.ok(batch.material.opacity<.05,'a chair 28 cm from the workout camera should be barely tinted');
      settle();
      assert.ok(Math.abs(batch.material.opacity-.25)<.005,'normal follow view keeps its ordinary fade');
      p.setWorld(false);
      settle();
      assert.ok(!seen.has(batch) && batch.material===shared);
      assert.ok(original.visible && original.material.opacity<=.26);
      sight.restore();
      assert.equal(original.material,material);
      assert.equal(material.opacity,1);
    }
  });

// createFPV needs a whole page; the two exits that leave him standing are checked in its source.
test('停 and 讓開 both end a walk that is under way',async()=>{
  const {readFileSync}=await import('node:fs');
  const source=readFileSync(new URL('./fpv.js',import.meta.url),'utf8');
  for(const name of ['stopOwner','releaseOwner']){
    const body=source.match(new RegExp('\\n\\s*'+name+'\\(\\)\\{(.*)\\},?\\n'))?.[1];
    assert.ok(body,name);
    for(const part of ['cancelMapNavigation()','route=[]','autoSeat=null'])assert.ok(body.includes(part),name+' leaves '+part);
  }
});
