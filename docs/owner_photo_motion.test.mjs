import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';
import {createGames,IDS,PHOTO} from './dog_games.js';

const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
test('photo kneel moves the drawn hips and wrists continuously as the hands land', {skip}, async t=>{
  const {avatar,bone,THREE:T}=await load();
  const owner={...PHOTO,yaw:-Math.PI/2};
  const poses=IDS.map((id,i)=>({id,x:PHOTO.x-11,y:PHOTO.y+(i?35:-44),heading:0}));
  const brain={poses,playPoint:p=>p,
    playMove(id,p,s,token){Object.assign(poses.find(d=>d.id===id),p,{token,playArrived:true});return true;},
    playHold(id,h,state,w,token){poses.find(d=>d.id===id).token=token;return true;},
    ownsMove:t=>poses.some(d=>d.token===t),isPlaying:()=>true,playEnd(){}};
  let play=null;
  const fpv={playOwner:owner,setPlayActor:a=>{play=a?.gesture??null;}};
  const props={backPoint(r,t,out,normal){normal.set(0,1,0);return out.set(PHOTO.x-11,32,r.z);}};
  const groups=new Map(poses.map(d=>[d.id,{z:d.y}]));
  const games=createGames({T,fpv,brain:()=>brain,groups,cx:0,cy:0},props);
  assert.equal(games.start('photo',{dogs:IDS}),'');
  const names=['hips','palml','palmr'],at=n=>bone(n).getWorldPosition(new T.Vector3());
  let prev=null,body=0,wrist=0,deep=false,bf=0,wf=0;
  for(let i=0;i<500;i++){
    play=null;games.tick(1/60);
    avatar.update({x:owner.x,z:owner.y,yaw:owner.yaw,dt:1/60,visible:true,play});
    avatar.root.updateMatrixWorld(true);
    const now=names.map(at);
    if(prev){const b=now[0].distanceTo(prev[0]),w=Math.max(...now.slice(1).map((p,j)=>p.distanceTo(prev[j+1])));
      if(b>body){body=b;bf=i;} if(w>wrist){wrist=w;wf=i;}
    }
    if(play?.reaches?.some(r=>r.weight>.9))deep=true;
    prev=now;
    games.measure(avatar.playHand);
  }
  t.diagnostic(`hips ${body.toFixed(2)} cm at ${bf}, wrist ${wrist.toFixed(2)} cm at ${wf}`);
  assert.ok(deep,'hands never reached the dogs');
  assert.ok(body<8 && wrist<15,`drawn frame step hips ${body.toFixed(2)} cm, wrist ${wrist.toFixed(2)} cm at ${bf}/${wf}`);
});
