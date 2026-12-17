import test from 'node:test';
import assert from 'node:assert/strict';
import {createWeather} from '../weather.js';
import {seasonalCrowns} from './layers/trees.js';
test('streamed foliage follows the active season, restores bark and releases listeners',()=>{
 const w=createWeather({}),make=()=>({attributes:{color:{array:new Float32Array([.12,.25,.09,.21,.09,.05])}}});
 const forms=Array.from({length:5},make),far=make(),canopy=make(),rgb=()=>Array.from(forms[1].attributes.color.array);
 const old=rgb();w.setSeason('autumn');
 const stop=seasonalCrowns({forms,far,canopy});
 assert.ok(rgb()[0]>old[0]);assert.deepEqual(rgb().slice(3),old.slice(3));
 assert.ok(far.attributes.color.array[0]>old[0]);
 assert.ok(canopy.attributes.color.array[0]>old[0]);
 for(const season of ['spring','summer','winter']){w.setSeason(season);assert.notDeepEqual(rgb(),old)}
 w.setSeason('original');assert.deepEqual(rgb(),old);
 stop();w.setSeason('summer');assert.deepEqual(rgb(),old);w.setSeason('original');
});
