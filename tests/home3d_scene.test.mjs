import test from 'node:test';
import assert from 'node:assert/strict';
import {cameraPose,streetPose,horizontalFov,embedURL,streetSync} from '../docs/streetview_panel.js';
import {overviewPose} from '../docs/world/home_overview.js';

function request({camera,target,fov},aspect){
  const [x,y,z]=target.map((v,i)=>v-camera[i]);
  const pose=cameraPose(camera[0]/100,camera[2]/100,{x,y,z},{lat:25,lon:121});
  return new URL(embedURL({...pose,fov:horizontalFov(fov,aspect)},'mock')).searchParams;
}
test('overview request differs from street default and reset returns to corner after shops',()=>{
  for(const aspect of [.75,1,1.5]){
    const sample=kind=>request(streetPose(kind,aspect,0,0),aspect);
    const initial=sample('overview'),shops=sample('shops');
    assert.notEqual(initial.get('location'),request(overviewPose({cx:0,cy:0,aspect}),aspect).get('location'));
    assert.equal(initial.get('source'),'outdoor');
    assert.equal(initial.get('heading'),'113');
    assert.equal(shops.get('heading'),'28');
    assert.notEqual(initial.get('location'),shops.get('location'));
    assert.equal(sample('corner').toString(),initial.toString());
    assert.equal(+initial.get('fov'),Math.round(2*Math.atan(aspect*Math.tan(71*Math.PI/360))*180/Math.PI));
  }
});
test('load, failure, retry, stale frame and timeout',async()=>{
  let frame,message;
  const sync=streetSync({mount:{append:f=>frame=f},makeURL:x=>x,createFrame:()=>({remove(){}}),
    status:s=>message=s,timeout:5});
  sync.update('a');assert.match(message,/載入中/);
  frame.onerror();assert.match(message,/載入失敗/);
  const old=frame;
  sync.clear();sync.update('a');frame.onload();old.onerror();
  assert.match(message,/無街景/);
  sync.clear();sync.update('b');
  await new Promise(resolve=>setTimeout(resolve,20));
  assert.match(message,/逾時/);sync.clear();
});
