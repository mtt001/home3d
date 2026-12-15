import test from 'node:test';
import assert from 'node:assert/strict';
import {sniffStops,sniffApproach,dogAttention,nearbyDogWalker,avoidParty} from './journey_behavior.js';
const segment={points:[[0,0,0],[100000,0,0]],lengths:[0,100000],length:100000};
test('sniffs approach mapped trees and poles beside the path',()=>{
 const stops=sniffStops(segment,[[18200,0,100],[40500,0,-120],[60000,0,1000]]);
 assert.deepEqual(stops[0].point,[18200,0,100]);assert.equal(stops[0].distance,18200);
 assert.equal(stops[1].dog,1);assert.ok(sniffApproach(stops,18100).weight>0);
 assert.equal(sniffApproach(stops,17000),null);
});
test('walkers and their dogs move aside for the walking party',()=>{
 const q={x:0,z:0,dx:0,dz:1};
 const p=avoidParty(q,[[0,0],[.8,0]],4,true);
 assert.ok(Math.abs(p.x)>.6);
 assert.deepEqual(avoidParty(q,[[20,20]],4),{x:0,z:0});
});
test('dogs glance at each other and detect a nearby dog walker',()=>{
 const dogs=[[0,0,0],[120,0,0]];
 assert.deepEqual(dogAttention(0,dogs,Math.PI/2/.34),dogs[1]);
 assert.equal(nearbyDogWalker([0,0],[{x:2,z:1,dog:false},{x:3,z:0,dog:true}]).x,3);
 assert.equal(nearbyDogWalker([0,0],[{x:10,z:0,dog:true}]),null);
});
