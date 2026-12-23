import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRoomLamps,HOLD,AMBIENT} from '../docs/room_lamps.js';

const M=JSON.parse(readFileSync(new URL('../docs/model.json',import.meta.url)));
const KITCHEN={x:250,y:600},LIVING={x:780,y:190},BATH={x:100,y:410};
const run=(lamps,seconds,point,awake)=>{for(let t=0;t<seconds;t+=1/30)lamps.step(1/30,point,awake)};

test('the lamp follows his room, comes on softly and the others fall back',()=>{
  const lamps=createRoomLamps(M);
  lamps.step(1/30,KITCHEN);
  assert.equal(lamps.here,'kitchen');
  assert.ok(lamps.level('kitchen')>0&&lamps.level('kitchen')<.4,'not a jump');
  run(lamps,.6,KITCHEN);
  assert.ok(lamps.level('kitchen')>.9);
  run(lamps,1,KITCHEN);
  assert.equal(lamps.level('dining'),AMBIENT);

  run(lamps,HOLD-1,LIVING);
  assert.ok(lamps.level('living')>.99&&lamps.level('kitchen')>.99,'still on just after he left');
  run(lamps,4,LIVING);
  assert.equal(lamps.level('kitchen'),0);
  assert.equal(lamps.level('dining'),AMBIENT);
});

test('quick room changes never move a lit lamp, and sleep puts them out',()=>{
  const lamps=createRoomLamps(M);
  run(lamps,1,KITCHEN);
  let before=lamps.slots.map(s=>({...s}));
  for(const point of [LIVING,BATH,KITCHEN,BATH])for(let i=0;i<40;i++){
    lamps.step(1/30,point);
    lamps.slots.forEach((s,k)=>{if(s.id!==before[k].id)assert.ok(before[k].level<.03)});
    before=lamps.slots.map(s=>({...s}));
  }
  run(lamps,1,BATH);
  assert.ok(lamps.level('bath')>.9,'the room he is in always gets a lamp');
  run(lamps,2,BATH,0);
  assert.ok(lamps.slots.every(s=>s.level===0));
});

test('the three scene lights are borrowed for one picture and put back',()=>{
  const lamps=createRoomLamps(M);
  run(lamps,1,KITCHEN);
  const vector=()=>({x:1,y:2,z:3,set(x,y,z){Object.assign(this,{x,y,z})},clone(){const v=vector();v.set(this.x,this.y,this.z);return v},copy(v){this.set(v.x,v.y,v.z)}});
  const lights=[0,1,2].map(()=>({position:vector(),intensity:7,distance:620,color:{hex:1,getHex(){return this.hex},setHex(h){this.hex=h}}}));
  lamps.apply(lights,{cx:0,cy:0,height:280,power:1});
  assert.equal(lights.length,3);
  assert.ok(lights[0].intensity>20000);
  assert.equal(lights[2].intensity,0);
  lamps.restore();
  for(const light of lights){
    assert.deepEqual([light.position.x,light.position.y,light.position.z],[1,2,3]);
    assert.deepEqual([light.intensity,light.distance,light.color.hex],[7,620,1]);
  }
});
