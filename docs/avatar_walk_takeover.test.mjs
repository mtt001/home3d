// He walks to a chore and is steered away before he arrives: a hand trailing its swing used to catch up in one frame (16 cm).
import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';

const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
test('taking over in mid-walk moves no hand at a jump',{skip},async()=>{
  const {avatar,bone,THREE:T}=await load(),hands=['palml','palmr'].map(bone);
  for(const fps of [60,30])for(let n=0;n<8;n++){
    const dt=1/fps,on=Math.round(1.5*fps),off=on+Math.round((3+n*.15)*fps);
    let z=0,most=0,last=null;avatar.hide();
    for(let i=0;i<off+fps;i++){
      const walking=i>=on+fps*.2;if(walking)z-=95*dt;
      avatar.update({x:0,z,yaw:0,walking,walkDistance:-z,visible:true,dt,freeWalk:true,floorWalk:true,automatic:i>=on&&i<off});
      avatar.root.updateMatrixWorld(true);
      const now=hands.map(h=>avatar.root.worldToLocal(h.getWorldPosition(new T.Vector3())));
      if(last&&i>=off-1)now.forEach((p,k)=>{most=Math.max(most,p.distanceTo(last[k])*fps);});
      last=now;
    }
    assert.ok(most<200,`${fps} fps, start ${n}: a hand moves at ${most.toFixed(0)} cm/s`);
  }
});

test('leads put away just after he stops move no hand at a jump',{skip},async()=>{
  const {avatar,bone,THREE:T}=await load(),hands=['palml','palmr'].map(bone),dt=1/60;
  for(const after of [.05,.1])for(let n=0;n<4;n++){
    const stop=4+n*.13;let d=0,most=0,last=null;avatar.hide();
    for(let i=0;i<(stop+1.5)*60;i++){
      const t=i*dt,walking=t>1&&t<stop;if(walking)d+=95*dt;
      avatar.update({x:0,z:-d,yaw:0,walking,walkDistance:d,visible:true,dt,time:t,freeWalk:true,floorWalk:true,
        ...(t<stop+after?{holdLeash:[1,1]}:{})});
      avatar.root.updateMatrixWorld(true);
      const now=hands.map(h=>avatar.root.worldToLocal(h.getWorldPosition(new T.Vector3())));
      if(last&&t>=stop)now.forEach((p,k)=>{most=Math.max(most,p.distanceTo(last[k])*60);});
      last=now;
    }
    assert.ok(most<300,`${after} s after the halt: a hand moves at ${most.toFixed(0)} cm/s`);
  }
});
