import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorldLeashes} from '../avatar_leashes.js';
const path=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE,skip=!path;
const T=path?await import(path):null;

// He walks towards -z (yaw 0), so his right is +x. Hands swing fore and aft as he steps.
function rig(){
  const scene=new T.Scene(),ropes=createWorldLeashes({THREE:T,scene});
  const hands=[new T.Vector3(-22,100,0),new T.Vector3(22,100,0)],tips=[new T.Vector3(-40,40,80),new T.Vector3(40,40,80)];
  let t=0;
  const start=i=>{const p=ropes.meshes[i].geometry.attributes.position,v=new T.Vector3();
    for(let k=0;k<6;k++)v.add(new T.Vector3().fromBufferAttribute(p,k));return v.divideScalar(6);};
  const step=()=>{
    t+=1/60;const swing=Math.sin(t*6)*30;hands[0].z=swing;hands[1].z=-swing;
    ropes.update({hands,tips,yaw:0,dt:1/60});return [start(0),start(1)];
  };
  return {hands,tips,step};
}
const holds=(starts,hands)=>starts.map(s=>Math.abs(s.x-hands[0].x)<2?'left':Math.abs(s.x-hands[1].x)<2?'right':'between');

test('each hand holds the lead of the dog on its side, however his arms swing',{skip},()=>{
  const r=rig();
  // 瑪吉 a little left of 莎拉 and far behind: a swinging hand is no reason to cross over.
  r.tips[0].set(-15,40,140);r.tips[1].set(15,40,40);
  for(let i=0;i<240;i++)assert.deepEqual(holds(r.step(),r.hands),['left','right'],'frame '+i);
  const other=rig();other.tips[0].x=40;other.tips[1].x=-40;
  assert.deepEqual(holds(other.step(),other.hands),['right','left']);
});

test('when the dogs change sides he changes hands once, smoothly; not for every step',{skip},()=>{
  const r=rig();r.step();
  for(let i=0;i<300;i++){r.tips[0].x=8*Math.sin(i/9);r.tips[1].x=-8*Math.sin(i/9);
    assert.deepEqual(holds(r.step(),r.hands),['left','right'],'level dogs, frame '+i);}
  // They walk across each other; no frame moves a dog by more than a step.
  let last=r.step(),changes=0,most=0,was='left';
  for(let i=0;i<240;i++){
    r.tips[0].x=Math.min(40,-8+i);r.tips[1].x=-r.tips[0].x;
    const now=r.step(),side=holds(now,r.hands)[0];
    most=Math.max(most,Math.abs(now[0].x-last[0].x));last=now;
    if(side!=='between'&&side!==was){changes++;was=side;}
  }
  assert.equal(changes,1);assert.equal(was,'right');
  assert.ok(most<2.5,'largest sideways move in a frame '+most.toFixed(1)+' cm');
});

test('the avatar\'s palml is on his left for the yaw the walk gives it',{skip},async()=>{
  const {load}=await import('../../tools/motion_fixture.mjs');
  const {avatar,bone}=await load(),a=new T.Vector3(),b=new T.Vector3();
  for(const yaw of [0,1.6,-2.4]){
    for(let i=0;i<90;i++)avatar.update({visible:true,x:0,z:0,yaw,dt:1/30,walking:false,walkDistance:0,time:1+i/30});
    avatar.root.updateMatrixWorld(true);
    bone('palml').getWorldPosition(a);bone('palmr').getWorldPosition(b);
    assert.ok((b.x-a.x)*Math.cos(yaw)+(b.z-a.z)*Math.sin(yaw)>10,'yaw '+yaw);
  }
});

test('when the walk cuts to another place the hands are right at once',{skip},()=>{
  const r=rig();r.step();r.step();
  r.tips[0].x=80;r.tips[1].x=-80;   // the dogs are put down the other way round
  assert.deepEqual(holds(r.step(),r.hands),['right','left']);
});
