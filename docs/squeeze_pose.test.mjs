import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';
import {measure} from './squeeze_measure.mjs';
import {ballOnCouplet} from './squeeze_frame.js';

test('the couplet is detected behind a ball, but not in front of it',()=>{
  const eye={x:700,y:186,z:263},ball={x:850,y:186,z:263};
  assert.equal(ballOnCouplet(eye,ball,0,0),true);
  assert.equal(ballOnCouplet(ball,eye,0,0),false);
});
test('forty living-room starts, both dog sides, through the squeeze',()=>{
  const m=measure();
  console.log('squeeze projection',m);
  assert.equal(m.starts,80);
  assert.equal(m.frames,80*176);
  assert.ok(m.lightBall/m.frames>=.9);
  assert.ok(m.minLight>=.9,'each start and dog side needs a light background');
  assert.ok(m.headAir/m.frames>=.99,'hair needs 8% headroom');
  assert.equal(m.bothDogs,m.frames);
  assert.equal(m.unsafe,0);
});

test('the shoulders turn and the head stays upright while squeezing',{skip:!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE)},async()=>{
  const {avatar,THREE:T,bone}=await load();
  const dt=1/60,V=()=>new T.Vector3(),at=n=>bone(n).getWorldPosition(V());
  const shoulder=()=>at('upperarmr').sub(at('upperarml')).normalize();
  const update=play=>{avatar.update({x:0,z:0,yaw:0,visible:true,dt,play});avatar.root.updateMatrixWorld(true);};
  for(let i=0;i<90;i++)update(undefined);
  const base=shoulder(),target=V().set(0,35,-100);
  let roll=0,turn=0,ballDistance=0;
  for(let i=0;i<75;i++){
    update({phase:'tease',age:i*dt,weight:Math.min(1,i/21),bend:0,squeeze:1,target});
    if(i<45)continue;
    const palm=bone('palmr');
    const ball=palm.localToWorld(V().set(0,.24,0));ball.y+=3.7*(1-.25)+1.2;
    ballDistance=Math.max(ballDistance,ball.distanceTo(at('torso')));
    const s=shoulder(),h=bone('head').getWorldQuaternion(new T.Quaternion());
    const x=V().set(1,0,0).applyQuaternion(h),y=V().set(0,1,0).applyQuaternion(h);
    roll=Math.max(roll,Math.abs(Math.atan2(x.y,y.y))*180/Math.PI);
    turn+=Math.abs(Math.atan2(base.x*s.z-base.z*s.x,base.x*s.x+base.z*s.z))*180/Math.PI/30;
  }
  console.log('squeeze rig', {turn,roll,ballDistance});
  assert.ok(turn>=20&&turn<=30,'shoulder turn '+turn);
  assert.ok(roll<6,'head roll '+roll);
  assert.ok(ballDistance<40,'ball should stay near the chest '+ballDistance);
});

test('he looks at the dog with one turn of the head, not two: never more than 70 degrees from his body',{skip:!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE)},async()=>{
  const {avatar,THREE:T,bone}=await load(),dt=1/60;
  for(const deg of [-150,-100,-60,-20,20,60,100,150]){
    const a=deg*Math.PI/180,x=Math.sin(a)*110,z=-Math.cos(a)*110,target=new T.Vector3(x,35,z);
    let most=0,step=0,last=null;
    for(let i=0;i<150;i++){
      const play=i<30?undefined:{phase:'tease',age:(i-30)*dt,weight:Math.min(1,(i-30)/21),bend:0,squeeze:0,target};
      // Before the squeeze he already watches the dog in his everyday way.
      avatar.update({x:0,z:0,yaw:0,visible:true,dt,play,lookAt:{x,y:35,z}});avatar.root.updateMatrixWorld(true);
      const f=new T.Vector3(0,0,1).applyQuaternion(bone('head').getWorldQuaternion(new T.Quaternion()));
      const yaw=Math.atan2(f.x,-f.z)*180/Math.PI;
      if(i>60)most=Math.max(most,Math.abs(yaw));
      if(last!==null&&i>=30)step=Math.max(step,Math.abs(yaw-last));
      last=yaw;
    }
    assert.ok(most<=70,deg+': head '+most.toFixed(0)+' degrees from his body');
    if(Math.abs(deg)<=60)assert.ok(Math.abs(last-deg)<12,deg+': looks at '+last.toFixed(0));
    assert.ok(step<9,deg+': '+step.toFixed(1)+' degrees in one frame');
  }
});
