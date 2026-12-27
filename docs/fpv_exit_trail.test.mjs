import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {findPath} from './fpv_path.js';

// He stands at (0,0) in a pocket closed by furniture; the room is free from y >= 100.
const room=()=>({free:(x,y)=>Math.hypot(x,y)<12||y>=100&&y<=400&&Math.abs(x)<=300,furniture:[]});
test('asked away from the window he goes back the way he came in',()=>{
  const nav=room(),goal={x:120,y:260};
  assert.equal(findPath(nav,{x:0,y:0},goal).length,0,'closed in');
  nav.exitTrail=[{x:0,y:0},{x:-40,y:50},{x:-40,y:120}];
  const path=findPath(nav,{x:0,y:0},goal);
  assert.deepEqual(path.slice(0,2),[{x:-40,y:50},{x:-40,y:120}]);
  assert.ok(Math.hypot(path.at(-1).x-goal.x,path.at(-1).y-goal.y)<12);
  // Once he is anywhere else the trail means nothing.
  assert.equal(findPath(nav,{x:0,y:-300},goal).length,0);
  assert.ok(findPath(nav,{x:-200,y:200},goal).every(p=>p.y>=100));
});
test('the stand button reaches the sofa of the life mode',()=>{
  // The button is made later than this listener, so it must sit on the host.
  const s=readFileSync(new URL('./fpv.js',import.meta.url),'utf8');
  assert.match(s,/host\.addEventListener\?\.\('click',e=>\{\s*if\(life\.sitting&&e\.target\?\.closest\?\.\('\.fpv-events \.posture'\)\)/);
});
