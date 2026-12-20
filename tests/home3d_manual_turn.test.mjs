import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createNav } from '../docs/fpv_nav.js';
import { steerManual } from '../docs/fpv_route.js';
import { createHipTurn } from '../docs/avatar_pivot.js';
import { load } from '../tools/motion_fixture.mjs';

const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);
const open = {move:(p,x,y)=>({x:p.x+x,y:p.y+y})};
const gap=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));
const model=JSON.parse(readFileSync(new URL('../docs/model.json', import.meta.url)));

function controller(hz,{nav=open,start={x:0,y:0},yaw=0}={}) {
  let point=start, facing=yaw, driveX=0, driveY=0, distance=0;
  const dt=1/hz, turn=createHipTurn();
  return (heading, strength=1) => {
    const step=steerManual(nav,point,{x:strength*Math.sin(heading),y:-strength*Math.cos(heading),
      driveX,driveY,facing,dt});
    driveX=step.x;driveY=step.y;
    const from=point;
    point=nav.move(point,driveX*150*dt,driveY*150*dt);
    const dx=point.x-from.x,dy=point.y-from.y;
    const travel=Math.hypot(dx,dy), walking=travel>.001;
    distance+=travel;
    const angle=turn(step.bodyYaw-facing,dt,!walking);
    facing+=angle;
    return {point,walking,angle,travel,distance,facing,speed:travel*hz,
      error:walking?gap(Math.atan2(dx,-dy),facing):0};
  };
}

test('direct stick travel keeps forward acceleration and never slides through a half turn',()=>{
  for(const hz of [30,60,120]) {
    const straight=controller(hz);
    assert.ok(Math.abs(straight(0).speed-150*(1-Math.exp(-12/hz)))<1e-8);
    for(const goal of [-Math.PI,-Math.PI/2, Math.PI/4,Math.PI/2,Math.PI]) {
      const tick=controller(hz);
      let first=-1,row;
      for(let i=0;i<1.6*hz;i++){
        row=tick(goal);
        assert.ok(row.error<.40 && Math.abs(row.angle)<=4.4/hz);
        if(first<0 && row.walking)first=i/hz;
        if(first>=0)assert.ok(row.walking,'turn oscillated between idle and walk');
      }
      assert.ok(first>0 && first<.85);
      assert.ok(row.speed>148 && gap(goal,row.facing)<.001);
    }
  }
});

test('a reversal finishes braking on the old heading and releases no stale impulse',()=>{
  for(const hz of [30,60,120]){
    const tick=controller(hz);
    for(let i=0;i<hz;i++)tick(0);
    let prev=151,stopped=false,walked=false;
    for(let i=0;i<1.65*hz;i++){
      const row=tick(Math.PI);
      if(!stopped){
        assert.ok(row.speed<prev);
        prev=row.speed;
        if(!row.walking)stopped=true;
      }else if(row.walking)walked=true;
      assert.ok(row.error<.4);
    }
    assert.ok(stopped && walked);
  }
});

test('a wall slide follows the unobstructed axis and respects analog strength',()=>{
  const nav={move:(p,x,y)=>({x:p.x+x,y:Math.max(0,p.y+y)})};
  for (const strength of [.25,1]){
    const slide=controller(60,{nav,yaw:Math.PI/2});
    for(let i=0;i<90;i++){
      const row=slide(Math.PI/4,strength);
      assert.ok(row.walking && row.point.y===0);
      assert.ok(gap(row.facing,Math.PI/2)<1e-6);
      if(i===89)assert.ok(Math.abs(row.speed-150*Math.SQRT1_2*strength)<.001);
    }
  }
});

test('diagonal controls against real furniture never leave the clearance grid',()=>{
  const nav=createNav(model,()=>model.furniture),start={x:672,y:320};
  assert.ok(nav.free(start.x,start.y));
  const tick=controller(60,{nav,start});
  for (const heading of [Math.PI/2,.51,-Math.PI/4,Math.PI,2.3,0]){
    for(let i=0;i<160;i++){
      const {point}=tick(heading);
      assert.ok(nav.free(point.x,point.y));
    }
  }
});

test('the GLB alternates planted feet before the first reversed stride', {skip}, async()=>{
  const {avatar,feet,THREE}=await load();
  for(const hz of [30,60,120])for(const sign of [1,-1]){
    avatar.hide();
    const dt=1/hz, goal=sign*Math.PI, feetUp=[false,false],steps=[];
    let point={x:0,y:0},driveX=0,driveY=0,distance=0;
    for(let i=-hz;i<1.45*hz;i++){
      const facing=-avatar.root.rotation.y;
      const command=i<0?{x:0,y:0,bodyYaw:0}:steerManual(open,point,{x:Math.sin(goal),y:1,driveX,driveY,facing,dt});
      driveX=command.x;driveY=command.y;
      const length=150*dt*Math.hypot(driveX,driveY),walking=length>.001;
      point=open.move(point,driveX*dt*150,driveY*dt*150);
      distance+=length;
      avatar.update({x:point.x,z:point.y,yaw:command.bodyYaw,visible:true,walking,
        dt,walkDistance:distance,time:1+i*dt});
      if(i<0)continue;
      avatar.root.updateMatrixWorld(true);
      const pose=feet.map(f=>f.getWorldPosition(new THREE.Vector3()));
      assert.ok(gap(-avatar.root.rotation.y,facing)<=4.4*dt);
      assert.ok(Math.hypot(pose[0].x-pose[1].x,pose[0].z-pose[1].z)>11);
      if(walking)assert.ok(gap(goal,-avatar.root.rotation.y)<.40);
      else pose.forEach((p,j)=>{
        if(p.y>5.72&&!feetUp[j])steps.push(j);
        feetUp[j]=p.y>5.72;
      });
    }
    assert.ok(steps.length>=2 && steps.every((n,i)=>n!==steps[i-1]),steps.join(','));
    assert.ok(distance>70);
  }
});
