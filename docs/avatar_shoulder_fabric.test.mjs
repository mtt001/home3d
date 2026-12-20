import test from 'node:test';
import assert from 'node:assert/strict';
import * as exercise from './avatar_exercise.js';
import {load} from '../tools/motion_fixture.mjs';

const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);
const roll = exercise.WARMUP.find(m => m.id === 'shoulderRoll');
const heightRange = a => Math.max(...a) - Math.min(...a);
const pose = exercise.makePose();
const at = t => exercise.movePose?.(pose,roll,t);

test('a set of shoulder rolls slows at the two ends, not under every circle', () => {
  const h=1/120;
  const travel = t => at(t).protract;
  for(let i=1; i<20; i++) {
    const t=i*3, dir=i%10<5?-1:1;
    const prev=travel(t-h), bottom=travel(t), next=travel(t+h);
    assert.ok(Math.abs(bottom)<.0001);
    if (i%5===0) {
      assert.ok(Math.abs(prev)<.003 && Math.abs(next)<.003);
      assert.ok(prev*next>0);
    } else {
      assert.ok(dir*(next-prev)/(2*h)>7);
      assert.ok(Math.abs(prev+next-2*bottom)<.002);
    }
  }
});

test('the actual sleeve fabric follows both shoulders in both directions, then releases', {skip}, async t => {
  const {avatar,bone,THREE:T}=await load();
  avatar.hide(); t.after(()=>avatar.hide());
  const mesh=avatar.root.getObjectByName('outfit-baked');
  const frame = (p,dt=1/60) => {
    avatar.update({x:0,z:0,time:clock+=dt,dt,visible:true,yaw:0,exercise:{pose:p}});
    avatar.root.updateMatrixWorld(true);
  };
  const sleeves=['l','r'].map(side=>{
    const part=mesh.userData.parts.find(p=>p.name==='outfit-continuous-sleeve-'+side);
    const indices=Array.from({length:18},(_,j)=>part.vertexStart+8*18+j);
    const blend=mesh.userData.parts.find(p=>p.name==='outfit-shoulder-cap-'+side);
    const cap=Array.from({length:blend.vertexCount},(_,j)=>blend.vertexStart+j);
    return {indices,cap,hip:bone('upperleg'+side),side,guide:avatar.root.getObjectByName('shirt-yoke-'+side)};
  });
  const sum=new T.Vector3(),p=new T.Vector3();
  function sample(s,indices=s.indices) {
    sum.set(0,0,0);
    for (const i of indices) sum.add(mesh.getVertexPosition(i,p));
    return sum.multiplyScalar(1/indices.length).applyMatrix4(mesh.matrixWorld)
      .sub(s.hip.getWorldPosition(p)).clone();
  }
  let clock=0;
  for (let i=0;i<25;i++) frame(at(0));
  const initial=sleeves.map(s=>sample(s));
  for (const [i,s] of sleeves.entries()) {
    assert.ok(s.guide);
    assert.ok(initial[i].length()>45 && initial[i].length()<72,'shirt anchored before skeleton bind');
  }
  // Freeze the underlying idle clip to isolate the cloth from breathing.
  frame(at(1.35),0);
  frame(at(0),0);
  for (const [i,s] of sleeves.entries()) assert.ok(sample(s).distanceTo(initial[i])<.0002);
  for (const start of [3,18]) {
    const series=sleeves.map(()=>[]), seams=sleeves.map(()=>[]);
    for(let i=0;i<=180;i++) {
      frame(at(start+i/60));
      for (const [j,s] of sleeves.entries()) {
        const v=sample(s), path=series[j];
        if (i) assert.ok(v.distanceTo(path.at(-1))<.86,'cloth jump at '+i);
        path.push(v);
        seams[j].push(sample(s,s.cap).sub(v));
      }
    }
    for(const seam of seams) {
      // The old static cap stuck out in front when the sleeve moved back.
      assert.ok(heightRange(seam.map(v=>v.z))<2.15);
      assert.ok(heightRange(seam.map(v=>v.y))<1.6);
    }
    for(const path of series) {
      const range=heightRange(path.map(v=>v.z));
      assert.ok(range>6.3 && range<11,'front to back travel '+range);
      assert.ok(heightRange(path.map(v=>v.y))>3);
      assert.ok((path[45].z-path[135].z)*(start<15 ? 1 : -1)>6.2);
    }
  }
  frame(exercise.standPose());
  for(const s of sleeves)assert.equal(s.guide.position.length(),0);
});

test('upper fabric stays below a padded shoulder silhouette without pinning the sleeve', {skip}, async t => {
  const {avatar,bone,THREE:T}=await load();
  avatar.hide(); t.after(()=>avatar.hide());
  const mesh=avatar.root.getObjectByName('outfit-baked');
  // Sample the outer skin, independent of the hidden joint and seam cover.
  const sleeves=['l','r'].map(side=>({
    first:mesh.userData.parts.find(p=>p.name==='outfit-continuous-sleeve-'+side).vertexStart+4*18,
    hip:bone('upperleg'+side), crown:[]
  }));
  const p=new T.Vector3();
  for (let i=-20;i<=180;i++) {
    avatar.update({x:0,z:0,time:(i+21)/60,dt:1/60,visible:true,yaw:0,
      exercise:{pose:at(Math.max(0,i/60))}});
    if (i<0 || i%3) continue;
    avatar.root.updateMatrixWorld(true);
    for(const s of sleeves) {
      const y=s.hip.getWorldPosition(p).y;
      const heights=[];
      for(let j=s.first;j<s.first+9*18;j++)
        heights.push(mesh.getVertexPosition(j,p).applyMatrix4(mesh.matrixWorld).y-y);
      heights.sort((a,b)=>b-a);
      s.crown.push(heights.slice(0,12).reduce((a,b)=>a+b,0)/12);
    }
  }
  for(const {crown} of sleeves) {
    const rise=heightRange(crown);
    assert.ok(rise>1.25 && rise<2.96,'sleeve rise in cm '+rise);
    assert.ok(Math.max(...crown)<64.7,'shoulder peak in cm '+Math.max(...crown));
  }
});
