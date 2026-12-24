import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {SHOWER_DETAIL,createShowerDetail} from './shower_detail.js';

const shower={category:'shower',x:117,y:342,w:90,d:100,h:200,angle:Math.PI/2};

test('the detail keeps the exact tray footprint and dog-bath standing height with real Three geometry',{skip:!process.env.HOME3D_THREE_MODULE},async()=>{
  assert.ok(process.env.HOME3D_THREE_MODULE,'HOME3D_THREE_MODULE must point to the installed Three module');
  const T=await import(process.env.HOME3D_THREE_MODULE),group=new T.Group();
  assert.equal(createShowerDetail(T,group,shower),true);
  const tray=group.getObjectByName('shower-tiled-tray');
  assert.ok(tray?.material.polygonOffset);
  tray.geometry.computeBoundingBox();
  assert.equal(tray.geometry.boundingBox.min.y+tray.position.y,0);
  assert.equal(tray.geometry.boundingBox.max.y+tray.position.y,SHOWER_DETAIL.trayTop);
  assert.deepEqual([tray.geometry.boundingBox.max.x-tray.geometry.boundingBox.min.x,
    tray.geometry.boundingBox.max.z-tray.geometry.boundingBox.min.z],[shower.w,shower.d]);
  assert.equal(group.getObjectByName('shower-flush-drain').position.y,SHOWER_DETAIL.trayTop);

  // The local riser point, placed with the model's -90 degree furniture yaw,
  // lands at the existing dog_bath wall holder (76,112,336).
  const mount=group.getObjectByName('shower-chrome-fittings').userData.mount;
  const rotated=new T.Vector3(mount.x,0,mount.z).applyAxisAngle(new T.Vector3(0,1,0),-shower.angle);
  assert.ok(Math.abs((shower.x+rotated.x)-76)<1e-8);
  assert.equal(mount.y,112);
  assert.ok(Math.abs((shower.y+rotated.z)-336)<1e-8);

  const bounds=new T.Box3().setFromObject(group);
  assert.ok(Math.abs((bounds.max.x-bounds.min.x)-shower.w)<1e-5);
  assert.ok(Math.abs((bounds.max.z-bounds.min.z)-shower.d)<1e-5);
  const drawObjects=[],triangles={count:0};
  group.traverse(o=>{
    if(o.isMesh||o.isLineSegments)drawObjects.push(o);
    if(o.isMesh){
      const index=o.geometry.index;
      triangles.count+=(index?index.count:o.geometry.attributes.position.count)/3*(o.isInstancedMesh?o.count:1);
    }
  });
  assert.equal(drawObjects.length,5,'4 mesh draws plus one batched grout draw');
  assert.equal(group.getObjectByName('shower-chrome-fittings').count,4);
  assert.equal(triangles.count,316,'4 mesh draws contain 316 triangles total');
});

test('index uses the optional namespace call and preserves the original three-box fallback',()=>{
  const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
  assert.match(html,/loadOptional\('\.\/shower_detail\.js'\)/);
  assert.match(html,/showerDetail\?\.createShowerDetail\?\.\(THREE,g,f\)/);
  const start=html.indexOf("} else if (f.category === 'shower') {");
  const end=html.indexOf("} else if (f.category === 'plant')",start);
  const branch=html.slice(start,end);
  assert.match(branch,/g\.add\(box\(w, 3, d, c, 0, 1\.5, 0\)\)/);
  assert.match(branch,/g\.add\(box\(3, h, 3, '#b0bec5', 0, h\/2, d\/2-3\)\)/);
  assert.match(branch,/g\.add\(box\(18, 3, 18, '#b0bec5', 0, h, d\/2-12\)\)/);
});
