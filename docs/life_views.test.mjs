import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {station,direct} from './owner_life.js';
import {createNav} from './fpv_nav.js';
import {applyKitchenPhoto} from './kitchen_photo.js';
import {stretchHands} from './owner_life_pose.js';

// The evening stretch: both arms stay long from wide to overhead. The old straight-line
// wrist path folded the elbows out into a goalpost shape.
test('stretch raises long arms on an arc, never pulling the wrists in to the shoulders',()=>{
  let low=999,high=0;
  for(let i=0;i<=600;i++){
    const hands=stretchHands(i/30);
    hands.forEach(([x,,h],j)=>{
      const reach=Math.hypot(x-(j?19:-19),h-142);
      assert.ok(Math.abs(reach-54)<.01,`reach ${reach}`);
      assert.ok((j?x:-x)>=26,'the hands do not cross over the head');
      low=Math.min(low,h);high=Math.max(high,h);
    });
  }
  assert.ok(low<152&&high>190,`${low}..${high}`);
});

const M=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
applyKitchenPhoto(M.furniture);   // same kitchen as index.html
const nav=createNav(M,()=>M.furniture);

// Kitchen and balcony: the lens stands ahead of his shoulder line, so his face and both
// hands show. Both sat at or behind profile, filming the back of his head and shoulder.
for(const id of ['cook','balcony'])test(`${id} close shots look back at his face and hands`,()=>{
  const a=station(id,M.furniture,nav,nav.spawn());
  for(const t of [13,20,27,35,41]){
    const v=direct({dx:0,dz:100,y:150,targetY:80},a.end,M.walls,{...a,t,weight:1});
    const r=Math.hypot(v.dx,v.dz);
    const ahead=(v.dx*Math.sin(a.yaw)-v.dz*Math.cos(a.yaw))/r;
    assert.ok(ahead>.25,`t=${t} ahead=${ahead.toFixed(2)}`);
    assert.ok(r>55,`t=${t} radius=${r.toFixed(0)}`);
  }
});
