import test from 'node:test';
import assert from 'node:assert/strict';
import {direct} from './owner_life.js';
import {dispenser} from './life_portions.js';

test('at the kitchen counter and the fridge the lens is in front of him, so his face shows',()=>{
  const view={dx:0,dz:200,y:170,targetX:0,targetY:100,targetZ:0};
  for(const id of ['coffee','brew','bowls','fridge','wash'])for(const t of [1,6,13]){
    const yaw=Math.PI, shot=direct(view,{x:0,y:0},[],{id,t,weight:1,yaw},false);
    const front=(Math.sin(yaw)*shot.dx-Math.cos(yaw)*shot.dz)/Math.hypot(shot.dx,shot.dz);
    assert.ok(front>.2,`${id} t=${t}: ${front.toFixed(2)}`);
  }
});

test('the dog food dispenser is held out in front, so his elbows are not pushed back',()=>{
  for(let t=0;t<14;t+=.5){const d=dispenser(t);assert.ok(d.depth>=31-1e-9&&(d.pour>0||d.depth===36),`t=${t} ${d.depth}`);}
});

test('washing keeps the lens below the cupboards through every reel change',()=>{
  const view={dx:0,dz:200,y:170,targetX:0,targetY:100,targetZ:0};
  let last;
  for(let i=0;i<=450;i++){
    const shot=direct(view,{x:0,y:0},[],{id:'wash',t:i/10,weight:1,yaw:Math.PI},false);
    assert.ok(shot.y<160 && shot.dz<30 && shot.dx>95);
    if(last)assert.ok(Math.hypot(shot.dx-last.dx,shot.y-last.y,shot.dz-last.dz,shot.targetY-last.targetY)<1);
    last=shot;
  }
});
