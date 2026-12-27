import test from 'node:test';
import assert from 'node:assert/strict';
import {dog} from '../tools/dog_fine_fixture.mjs';
import {nesting} from './dog_naturals.js';

const dt=1/60,skip=!process.env.HOME3D_THREE_MODULE&&'Set HOME3D_THREE_MODULE';
const ids=['狗-1','狗-2'];

test('ball touches the lip without cutting into the muzzle',{skip},async()=>{
  for(const id of ids){
    const d=await dog(id),{T,root}=d;
    for(let i=0;i<120;i++)d.update(dt,{state:'stand',playMood:'carry',x:0,y:0,heading:0});
    root.updateMatrixWorld(true);
    const socket=root.userData.ballSocket||root.userData.fetchSocket;
    const mesh=root.getObjectByName('sculpt-head').children[0];
    const center=mesh.worldToLocal(socket.getWorldPosition(new T.Vector3()));
    const g=mesh.geometry,p=g.attributes.position,ix=g.index;
    const tri=new T.Triangle(),q=new T.Vector3();let distance=Infinity;
    for(let i=0;i<ix.count;i+=3){
      tri.a.fromBufferAttribute(p,ix.getX(i));tri.b.fromBufferAttribute(p,ix.getX(i+1));tri.c.fromBufferAttribute(p,ix.getX(i+2));
      tri.closestPointToPoint(center,q);distance=Math.min(distance,q.distanceTo(center));
    }
    assert.ok(distance>=3.4&&distance<=4.5,id+' nearest muzzle surface '+distance.toFixed(2)+' cm (ball radius 4.3)');
  }
});

test('the lower lip rolls into the chin',{skip},async()=>{
  for(const id of ids){
    const {head}=await dog(id),p=head.geometry.attributes.position,s=head.userData.mouthSample;
    assert.ok(Number.isInteger(s));
    const depth=p.getY(s-2)-p.getY(s+1);
    assert.ok(depth<1.1,id+' lower lip depth '+depth.toFixed(2)+' cm');
  }
});

test('continuous slopes retain the walking gait; real treads can bound',{skip},async()=>{
  for(const id of ids)for(const grade of [.10,.25,-.25]){
    const d=await dog(id);let most=0;
    d.root.rotation.order='YZX';d.root.rotation.z=Math.atan(grade);
    for(let i=0;i<180;i++){
      const x=i*100*dt;d.root.position.y=grade*x;
      d.update(dt,{state:'walk',speed:100,x,y:0,heading:0,phase:x*.18});
      most=Math.max(most,d.root.userData.stairGait||0);
    }
    assert.ok(most<.01,id+' grade '+grade+' stair blend '+most.toFixed(2));
  }
  const d=await dog(ids[0]);let most=0;
  for(let i=0;i<180;i++){
    const x=i*100*dt;d.root.position.y=x*.4;
    d.update(dt,{state:'walk',speed:100,x,y:0,heading:0,phase:x*.18,pawFloor:x=>Math.floor(x/25)*10});
    most=Math.max(most,d.root.userData.stairGait||0);
  }
  assert.ok(most>.8,'treads use the stair gait');
});

async function slide(id,initial,next){
  const d=await dog(id);let prev;
  for(let i=0;i<240;i++)prev=d.step(initial);
  const total=[0,0,0,0];let lifted=0;
  for(let i=0;i<420;i++){
    const now=d.step(next(i));
    for(let k=0;k<4;k++){
      if(prev[k].y<1&&now[k].y<1)total[k]+=Math.hypot(now[k].x-prev[k].x,now[k].z-prev[k].z);
      if(now[k].y>2)lifted++;
    }
    prev=now;
  }
  return {total,lifted};
}

test('bow and sit transfers lift moving paws instead of dragging them',{skip},async()=>{
  for(const id of ids)for(const [initial,next] of [
    [{state:'stretch',actionTime:0},()=>({state:'sit'})],
    [{state:'sit'},()=>({state:'stretch',actionTime:0})]
  ]){
    const {total,lifted}=await slide(id,initial,next);
    assert.ok(Math.max(...total)<=2.05,id+' planted slide '+total);
    assert.ok(lifted>0,id+' paws lift');
  }
});

test('Sara steps around into her nest',{skip},async()=>{
  const {total,lifted}=await slide(ids[1],{state:'stand'},i=>({state:'stand',activity:'nest',actionTime:i*dt,heading:nesting(i*dt)}));
  assert.ok(Math.max(...total)<=2.05,'planted slide '+total);
  assert.ok(lifted>0,'paws lift');
});
