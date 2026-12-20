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

import {readFileSync} from 'node:fs';
import {breakdown} from '../docs/area_basis.js';
import {detectAR,arHint} from '../docs/ar_export.js';
test('area sum, model precision and discrepancy threshold',()=>{
  const {rooms}=JSON.parse(readFileSync(new URL('../docs/model.json',import.meta.url)));
  const rows=breakdown(rooms),total=rows.pop();
  for(const r of rows)assert.equal(r.measured.toFixed(2),r.area.toFixed(2));
  assert.equal(total.area.toFixed(2),'64.25');
  assert.equal((total.area/3.305785).toFixed(2),'19.44');
  assert.ok(!total.warning);
  assert.ok(breakdown([{...rooms[0],area:9}])[0].warning);
});
test('AR checks Quick Look, immersive AR, unsupported, denied and timeout',async()=>{
  const link={relList:{supports:t=>t==='ar'}};
  assert.equal(await detectAR({userAgent:'iPhone'},link),'quicklook');
  assert.equal(await detectAR({platform:'MacIntel',maxTouchPoints:5},link),'quicklook');
  assert.equal(await detectAR({userAgent:'iPad'},{}),'none');
  const xr=isSessionSupported=>detectAR({xr:{isSessionSupported}},link,5);
  assert.equal(await xr(async t=>t==='immersive-ar'),'webxr');
  assert.equal(await xr(async()=>false),'none');
  assert.equal(await xr(async()=>{throw Error()}),'unknown');
  assert.equal(await xr(()=>new Promise(()=>{})),'unknown');
  assert.match(arHint('none'),/此裝置不支援 AR.*iPhone/);
  assert.match(arHint('checking'),/載入中/);
});
