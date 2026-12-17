import test from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

const modulePath=process.env.HOME3D_THREE_MODULE;
test('dog expression, merged blink ranges, and fetch socket', {skip:!modulePath}, async()=>{
  const THREE=await import(pathToFileURL(modulePath));
  const {makeDogRig}=await import('./dog_rig.js');
  for(const name of ['瑪吉','莎拉']) {
    const {root,update}=makeDogRig(THREE,{name});
    assert.equal(root.userData.fetchSocket.name,'fetchSocket');
    assert.equal(root.userData.fetchSocket.parent.name,'head');
    const merged=root.getObjectByName('head-merged-cranium');
    assert.ok(merged);
    for(const side of [-1,1]) for(const part of [`glossy-eye-${side}`,`eye-glint-${side}`,`eye-glint-small-${side}`])
      assert.ok(merged.userData.mergedRanges[part]);
    for(let i=0;i<500;i++) update(.02,{state:'stand',playMood:i<100?'watch':undefined});
    for(let i=0;i<80;i++)update(.02,{state:"sit"});
    const rear=root.getObjectByName("rear-near-hip");
    assert.ok(rear.children[0].scale.y<.65,"hocks fold under the seated dog");
    assert.ok(Math.abs(rear.rotation.z+rear.parent.rotation.z+rear.children[0].rotation.z)<.8,"toes stay down");
    update(.02,{state:"walk",standImmediate:true});
    assert.equal(rear.children[0].scale.x,1);
    assert.ok(Number.isFinite(root.userData.fetchSocket.getWorldPosition(new THREE.Vector3()).x));
  }
});

test('both terriers tilt in anticipation without displacing the fetch socket', {skip:!modulePath}, async()=>{
  const T=await import(pathToFileURL(modulePath));
  const {makeDogRig}=await import('./dog_rig.js');
  for(const name of ['瑪吉','莎拉']){
    const idle=makeDogRig(T,{name}), alert=makeDogRig(T,{name});
    const getHead=dog=>dog.root.userData.fetchSocket.parent;
    const socket=alert.root.userData.fetchSocket.position.clone();
    for(let i=0;i<12;i++){
      idle.update(.02,{state:'stand'});
      alert.update(.02,{state:'stand',playMood:'fetch'});
    }
    assert.ok(Math.abs(getHead(idle).rotation.x-getHead(alert).rotation.x)>.01);
    assert.ok(socket.equals(alert.root.userData.fetchSocket.position));
  }
});
