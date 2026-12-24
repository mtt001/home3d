import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createPalms} from './journey_hands.js';

test('the palms are read every frame without a new vector or a new list',()=>{
  let made=0;
  const T={Vector3:class{constructor(){made++;this.x=this.y=this.z=0;}set(x,y,z){this.x=x;this.y=y;this.z=z;return this;}}};
  const bone=(name,x)=>({isBone:true,name,localToWorld(v){v.x+=x;return v;}});
  const bones=[bone('palmr',5),bone('palml',-5)];let walks=0;
  const read=createPalms(T,{traverse(f){walks++;bones.forEach(f);}});
  const first=read(0,0,0,0),{hands,held}=first,built=made;
  for(let i=0;i<600;i++){const now=read(i,0,0,0);assert.ok(now===first&&now.hands===hands&&now.held===held);}
  assert.equal(made,built,'vectors made after the first frame');assert.equal(built,2);
  assert.equal(walks,1,'the skeleton is searched once');
  assert.deepEqual([held[0].x,held[1].x],[-5,5]);assert.deepEqual([hands[0].x,hands[1].x],[5,-5]);
});

test('the walk frame makes no vector for his hands or the ropes',()=>{
  const src=readFileSync(new URL('./journey_player.js',import.meta.url),'utf8');
  const frame=src.slice(src.indexOf('avatar.root.updateMatrixWorld(true);'),src.indexOf('mobility.crossing=s.crossing;'));
  assert.ok(frame.length>200);
  assert.doesNotMatch(frame,/new T\.|\.traverse\(|\.map\(|\[\.\.\./);
});
