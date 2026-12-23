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

const shot=(a,t)=>direct({dx:0,dz:100,y:150,targetY:80},a.end,M.walls,{...a,t,weight:1});
const ahead=(a,v)=>(v.dx*Math.sin(a.yaw)-v.dz*Math.cos(a.yaw))/Math.hypot(v.dx,v.dz);

// Balcony: the lens stands ahead of his shoulder line, so face, hands, can and plant show.
test('balcony close shots look back at his face and hands',()=>{
  const a=station('balcony',M.furniture,nav,nav.spawn());
  for(const t of [13,20,27,35,41]){
    const v=shot(a,t);
    assert.ok(ahead(a,v)>.25,`t=${t} ahead=${ahead(a,v).toFixed(2)}`);
    assert.ok(Math.hypot(v.dx,v.dz)>55,`t=${t}`);
  }
});

test('cook opens from in front of him, so his face shows',()=>{
  const a=station('cook',M.furniture,nav,nav.spawn());
  for(const t of [1,5,9]) assert.ok(ahead(a,shot(a,t))>.3,`t=${t} ahead=${ahead(a,shot(a,t)).toFixed(2)}`);
});

// Cook: a clean side view. Further round to the front the range hood covers his head.
test('cook close shots stay at his side, clear of the range hood',()=>{
  const a=station('cook',M.furniture,nav,nav.spawn());
  for(const t of [13,16,27,30,35]) assert.ok(Math.abs(ahead(a,shot(a,t)))<.25,`t=${t} ahead=${ahead(a,shot(a,t)).toFixed(2)}`);
});

// Feeding: the pour is watched from about his chest height, so his bowed face, the jar,
// both bowls and the dogs read in one picture.
test('the feeding pour is filmed low enough to see his face',()=>{
  const a=station('feed',M.furniture,nav,nav.spawn());
  for(const t of [4,8,19,23,35]){
    const v=shot(a,t);
    assert.ok(v.y<=150&&v.targetY>=75,`t=${t} eye=${v.y.toFixed(0)}`);
  }
});
