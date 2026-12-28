import test from 'node:test';
import assert from 'node:assert/strict';
import {createBallView} from './ball_return_view.js';

class V {
  constructor(x=0,y=0,z=0){this.set(x,y,z);}
  set(x,y,z){this.x=x;this.y=y;this.z=z;return this;}
  copy(v){return this.set(v.x,v.y,v.z);}
  sub(v){return this.set(this.x-v.x,this.y-v.y,this.z-v.z);}
  multiplyScalar(k){return this.set(this.x*k,this.y*k,this.z*k);}
  addScaledVector(v,k){return this.set(this.x+v.x*k,this.y+v.y*k,this.z+v.z*k);}
}
function fixture(){
  const hand={localToWorld(v){v.y+=100;return v;}};
  const ball={position:new V(),scale:new V(),rotation:{x:0,y:0,set(){}}};
  const game={lead:'dog',phase:'tease',age:0,squeeze:0,ball:()=>null};
  const view=createBallView({T:{Vector3:V},ball,game,fpv:{playHand:hand},groups:new Map([['dog',{userData:{ballSocket:{}}}]]),cx:0,cy:0,ramp:x=>Math.max(0,Math.min(1,x))});
  return {view,ball,game,hand};
}
test('a stopped squeeze stays in the palm until the hand return ends',()=>{
  const {view,ball,game}=fixture();
  view.track('tease',.35,{weight:1});view.render(1/60);
  const y=ball.position.y;
  game.phase='';view.stop();view.render(0);
  assert.equal(ball.position.y,y);assert.ok(ball.visible);
  view.tick(.25);assert.equal(view.gesture.weight,.5);view.render(.25);assert.ok(ball.visible);
  view.tick(.25);view.render(.25);assert.equal(view.gesture,null);assert.equal(ball.visible,false);
});
test('a stopped throw already in flight falls to the floor and rolls',()=>{
  const {view,ball,game}=fixture();
  view.track('throw',.2,{weight:0});ball.position.set(0,50,0);
  game.phase='';view.stop();
  for(let i=0;i<180;i++){view.tick(1/60);view.render(1/60);}
  assert.ok(ball.visible);assert.ok(ball.position.y>=3.7);
});
