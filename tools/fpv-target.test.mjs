import assert from 'node:assert/strict';
import {resolveReticleTarget} from '../docs/fpv_target.js';

const isSeatFurniture = item => item?.category === 'chair';
const seat = {id:'seat-1', name:'客廳木椅', category:'chair'};
const furnitureById = new Map([[seat.id, seat]]);
const openings = [{type:'door', name:'浴廁門', x0:10, y0:0, x1:10, y1:80, hinge:'end', side:1, style:'entry'}];
const hit = (name, point, parent = null) => ({object:{name, visible:true, userData:{}, parent}, point});

assert.equal(resolveReticleTarget({hits:[hit('leaf', {x:10,z:40})], furnitureById, openings, isSeatFurniture}), '浴廁門', 'labels a directly hit door using localized opening name');
assert.equal(resolveReticleTarget({hits:[hit('chair-mesh', {x:2,z:2}, {visible:true,userData:{id:seat.id}})], furnitureById, openings, isSeatFurniture}), '客廳木椅', 'labels the directly hit named seat');
assert.equal(resolveReticleTarget({hits:[hit('wall', {x:30,z:40}), hit('leaf', {x:10,z:40})], furnitureById, openings, isSeatFurniture}), '', 'nearer wall blocks a door behind it');
assert.equal(resolveReticleTarget({hits:[hit('leaf', {x:10,z:40})], furnitureById, openings, isSeatFurniture, isIgnored:object => object.name === 'leaf'}), '', 'ignores filtered non-scene hits');
assert.equal(resolveReticleTarget({hits:[], furnitureById, openings, isSeatFurniture}), '', 'clears the label on a miss');
assert.equal(resolveReticleTarget({hits:[hit('door', {x:10,z:40})], furnitureById, openings, isSeatFurniture, originX:100}), '', 'translates scene coordinates before matching plan openings');
console.log('FPV target unit checks passed');
