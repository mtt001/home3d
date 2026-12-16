import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CORE_HIDDEN_LAYERS,inUpperCore} from './journey_cull.js';
import {World,STREAM_BUDGET_MS} from './world.js';

test('core cull only inside the upper-floor core with a close follow camera',()=>{
  const lobby=[1060,0,560],cam=[1099,198,655];
  assert.equal(inUpperCore(lobby,'indoor-walk',cam),true);
  assert.equal(inUpperCore([1240,-400,340],'lift',[1240,-250,330]),true);              // riding the cabin
  assert.equal(inUpperCore([740,0,350],'indoor-walk',[700,200,300]),false);            // apartment windows show the street
  assert.equal(inUpperCore([1240,-1020,340],'lift-open',[1240,-850,330]),false);       // 1F lobby
  assert.equal(inUpperCore([1100,-300,0],'stairs',[1100,-150,0]),false);              // stairwell has windows
  assert.equal(inUpperCore(lobby,'indoor-walk',cam,'first'),false);
  assert.equal(inUpperCore(lobby,'indoor-walk',[1060,15000,560]),false);              // zoomed out above the roof
  assert.equal(inUpperCore(lobby,'indoor-walk',[1060,100,1400]),false);               // orbited far away
  assert.equal(inUpperCore(lobby,'outdoor-route',cam),false);
  assert.equal(inUpperCore(lobby,'indoor-walk',null),false);
});

test('core cull keeps the skyline layers',()=>{
  for(const id of ['terrain','buildings','trees','roads','sky','landmarks','water','home-shell','home-lobby','home-landings'])
    assert.ok(!CORE_HIDDEN_LAYERS.includes(id),id);
});

test('hidden layers hide loaded tiles and tiles built later, and come back',()=>{
  const objects=new Set(),world=new World({root:{add:o=>objects.add(o),remove:o=>objects.delete(o)},context:{}});
  world.addLayer({id:'lanes',region:[0,1].map(i=>({key:String(i),bounds:[0,0,10,10]})),build:(_,t)=>({key:t.key,visible:true}),dispose:()=>{}});
  world.addLayer({id:'terrain',region:[0,0,10,10],build:()=>({visible:true}),dispose:()=>{}});
  world.setEnabled(true);
  let clock=0;const now=()=>clock++;
  world.update(0,0,{budgetMs:1,now});
  world.setHiddenLayers(['lanes']);
  world.update(0,0);
  const lanes=[...world.layers.get('lanes').loaded.values()];
  assert.equal(lanes.length,2);assert.ok(lanes.every(o=>o.visible===false));
  assert.equal(world.layers.get('terrain').loaded.get('all').visible,true);
  world.setHiddenLayers([]);
  assert.ok(lanes.every(o=>o.visible===true));
});

test('seek and zoom streaming is budgeted per frame',()=>{
  const src=readFileSync(new URL('./world.js',import.meta.url),'utf8');
  assert.ok(STREAM_BUDGET_MS>0&&STREAM_BUDGET_MS<=8);
  // One budget rule: STREAM_BUDGET_MS at normal frame rates, more only when frames are already slow.
  assert.match(src,/backlog=!world\.update\(x,z,\{budgetMs:frameBudget\}\)/);
  assert.match(src,/frameBudget=dt>\.04\?Math\.min\(40,dt\*500\):STREAM_BUDGET_MS;/);
  assert.doesNotMatch(src,/\n\s*world\.update\(x,z\);/);
});
