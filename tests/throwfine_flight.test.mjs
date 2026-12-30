// The ball used to hang where it was let go while the hand ran on past it.
import test from 'node:test';
import assert from 'node:assert/strict';
let T=null;try{T=await import(process.env.HOME3D_THREE_MODULE||'three');}catch{}
const {createBallView}=T?await import('../docs/ball_return_view.js'):{};

test('a thrown ball leaves the hand at once and flies under gravity to its bounce',{skip:!T},()=>{
  for(const fps of [10,30,60]){
    const hand=new T.Object3D(),anchor=new T.Object3D(),ball=new T.Object3D(),dt=1/fps;
    anchor.userData.ballSocket=new T.Object3D();
    hand.position.set(20,110,-60);hand.updateMatrixWorld(true);
    const game={phase:'ready',age:1.29,lead:'a',squeeze:0,ball:()=>null};
    const view=createBallView({T,ball,game,fpv:{playHand:hand},groups:new Map([['a',anchor]]),cx:0,cy:0,ramp:t=>t,GIVE_TIME:1,GIVE_LATER:0});
    view.render(dt);
    const from=ball.position.clone(),bounce={x:20,y:-140};let last=from.clone(),top=from.y,first=0;
    game.phase='throw';game.ball=()=>({x:0,y:0,height:4,weight:0,bounce});
    for(let i=1;i*dt<.58;i++){
      game.age=i*dt;view.render(dt);
      const step=last.z-ball.position.z;if(i===1)first=step/dt;
      assert.ok(Math.abs(step/dt-first)<1,'even speed over the ground');
      top=Math.max(top,ball.position.y);last=ball.position.clone();
    }
    assert.ok(first>100,'it starts at '+first.toFixed(0)+' cm/s');
    assert.ok(top>from.y+2&&top<from.y+25,'rises '+(top-from.y).toFixed(1));
    assert.ok(Math.abs(last.z-bounce.y)<16&&last.y<60,'comes down at the bounce');
  }
});
