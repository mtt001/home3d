import assert from 'node:assert/strict';
import {resolveReticleTarget} from '../docs/fpv_target.js';

const isSeatFurniture = item => item?.category === 'chair';
const seat = {id:'seat-1', name:'客廳木椅', category:'chair'};
const furnitureById = new Map([[seat.id, seat]]);
const hit = (name, parent = null) => ({object:{name, visible:true, userData:{}, parent}, point:{x:0,y:1,z:0}});

assert.equal(resolveReticleTarget({hits:[hit('leaf-mesh', {visible:true,userData:{doorName:'浴廁門'}})], furnitureById, isSeatFurniture}), '浴廁門', 'uses the real animated door parent metadata');
assert.equal(resolveReticleTarget({hits:[hit('chair-mesh', {visible:true,userData:{id:seat.id}})], furnitureById, isSeatFurniture}), '客廳木椅', 'uses the localized furniture data name');
assert.equal(resolveReticleTarget({hits:[hit('wall'), hit('leaf-mesh', {visible:true,userData:{doorName:'浴廁門'}})], furnitureById, isSeatFurniture}), '', 'nearer wall blocks a door behind it');
assert.equal(resolveReticleTarget({hits:[hit('floor')], furnitureById, isSeatFurniture}), '', 'does not guess a door from floor or wall location');
assert.equal(resolveReticleTarget({hits:[], furnitureById, isSeatFurniture}), '', 'clears the label on a miss');
console.log('FPV target unit checks passed');
