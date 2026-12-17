import test from 'node:test';
import assert from 'node:assert/strict';
import {createUmbrella,UMBRELLA_RADIUS} from './journey_umbrella.js';

const threePath=process.env.THREE_MODULE;
test('umbrella attaches to world-space owner hand and toggles/disposes cleanly',{skip:!threePath},async()=>{
  const T=await import(threePath);
  const party=new T.Group(),u=createUmbrella(T,party);
  assert.equal(party.children.length,1);
  const hand=new T.Vector3(10,110,20);
  u.update(hand,true);assert.equal(party.children[0].visible,true);assert.deepEqual(party.children[0].position.toArray(),hand.toArray());
  u.update(hand,false);assert.equal(party.children[0].visible,false);
  assert.equal(UMBRELLA_RADIUS,65);u.dispose();assert.equal(party.children.length,0);
});
