import test from 'node:test';
import assert from 'node:assert/strict';
import {dog} from '../tools/dog_fine_fixture.mjs';
import {nesting} from './dog_naturals.js';
import {BALL_RADIUS} from './dog_jaw.js';

const dt=1/60,skip=!process.env.HOME3D_THREE_MODULE&&'Set HOME3D_THREE_MODULE';
const ids=['狗-1','狗-2'];

test('carried ball sits behind the nose and touches both lips',{skip},async()=>{
  for(const id of ids){
    const d=await dog(id),{T,root}=d;
    for(let i=0;i<120;i++)d.update(dt,{state:'stand',ballGrip:1,x:0,y:0,heading:0});
    root.updateMatrixWorld(true);
    const socket=root.userData.ballSocket||root.userData.fetchSocket;
    const mesh=root.getObjectByName('sculpt-head').children[0];
    const center=mesh.worldToLocal(socket.getWorldPosition(new T.Vector3()));
    const p=mesh.geometry.attributes.position,s=mesh.userData.mouthSample;
    let nose=-Infinity;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i),dy=y-center.y;
      if(y>.7&&Math.abs(z)<1.5)nose=Math.max(nose,x);
      // The visible front of the ball is clear of the sculpt. The upper
      // muzzle and lower lip can overlap its rim.
      const r2=BALL_RADIUS**2-dy*dy-z*z;
      if(r2>0&&dy<.5&&dy>-3.4)
        assert.ok(x<=center.x+Math.sqrt(r2)+.3,id+' fur through ball front');
    }
    assert.ok(center.x<nose-1,id+' centre behind nose');
    for(const i of [s-2,s]){
      const lip=new T.Vector3().fromBufferAttribute(p,i),gap=lip.distanceTo(center)-BALL_RADIUS;
      assert.ok(gap<.3,id+' lip gap '+gap.toFixed(2));
    }
  }
});

test('jaw eases open and shut in 0.15 seconds and holds through pant and sound',{skip},async()=>{
  const d=await dog(ids[0]),{root}=d;
  const step=extra=>d.update(dt,{state:'stand',x:0,y:0,heading:0,...extra});
  for(let i=0;i<9;i++){step({ballGrip:1,sound:true});assert.ok(Math.abs(root.userData.ballGrip-(i+1)/9)<.16);}
  assert.equal(root.userData.ballGrip,1);
  const mesh=root.getObjectByName('sculpt-head').children[0],p=mesh.geometry.attributes.position,s=mesh.userData.mouthSample;
  const lip=new d.T.Vector3().fromBufferAttribute(p,s);
  for(let i=0;i<9;i++)step({ballGrip:1,state:'walk',speed:150,x:i*2,sound:true});
  assert.equal(root.userData.ballGrip,1);
  assert.ok(lip.distanceTo(new d.T.Vector3().fromBufferAttribute(p,s))<.01,'pant and sound preserve the grip');
  for(let i=0;i<10;i++)step({ballGrip:0,tug:1});
  assert.equal(root.userData.ballGrip,0);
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
      d.update(dt,{state:'walk',speed:100,x,y:0,heading:0,phase:x*.18,hillside:true});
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
