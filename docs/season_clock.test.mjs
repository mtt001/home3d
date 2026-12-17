import test from 'node:test';
import assert from 'node:assert/strict';
import {seasonOf,lampPower,shower} from './season_clock.js';
import {taipei,lighting} from './solar_math.js';
import {buildTrees} from './trees.js';
import {createWeather} from './weather.js';
test('Taipei calendar and automatic warm lamps',()=>{
  assert.equal(seasonOf(taipei(new Date('2026-02-28T16:00Z')).day),'spring');
  assert.deepEqual(['01','04','07','10'].map(m=>seasonOf('2026-'+m+'-15')),['winter','spring','summer','autumn']);
  assert.equal(lampPower(-8),1);assert.equal(lampPower(12),0);assert.ok(lampPower(2)>0);
  const sun=m=>lighting(new Date('2026-'+m+'-15T12:00+08:00'),'sunny').elevation;
  assert.ok(sun('07')>sun('01'));
  assert.equal(shower('2026-07-15',300),false);
});
test('almonds leaf out, lose leaves and recover; camphor remains',{skip:!process.env.HOME3D_THREE_MODULE},async()=>{
  const T=await import(process.env.HOME3D_THREE_MODULE),trees=buildTrees(T,new T.Group()),w=createWeather(T,{trees});
  const leaf=trees.children.find(o=>o.name.includes('foliage')),n=leaf.count;
  const a=leaf.instanceMatrix.array.slice();
  w.setSeason('winter');assert.ok(leaf.count>0&&leaf.count<n);
  w.setSeason('spring');assert.equal(leaf.count,n);assert.notDeepEqual(leaf.instanceMatrix.array,a);
  w.setSeason('original');assert.deepEqual(leaf.instanceMatrix.array,a);
});
