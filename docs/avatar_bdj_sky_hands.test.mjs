import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';
import {BADUANJIN,makePose,movePose} from './avatar_exercise.js';
const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
test('the palms rise overhead without fingers crossing', {skip},async t=>{
  const {avatar,THREE:T}=await load(),m=avatar.root.getObjectByName('outfit-baked'),g=m.geometry,idx=g.index;
  const parts=m.userData.parts.filter(p=>/smooth-hand|hand-fingers/.test(p.name));
  const left=parts.filter(p=>p.name.endsWith('-l')),right=parts.filter(p=>p.name.endsWith('-r'));
  const tris=right.flatMap(p=>Array.from({length:p.indexCount/3},(_,j)=>[0,1,2].map(k=>idx.getX(p.indexStart+3*j+k))));
  const V=()=>new T.Vector3(),v=Array.from({length:g.attributes.position.count},V),tri=new T.Triangle(),q=V();
  const move=BADUANJIN.find(m=>m.id==='bdjSky'),pose=makePose();
  let nearest=Infinity,count=0;
  for(let i=-40;i<=16;i++){
    movePose(pose,move,move.repTime*(1+.5+Math.max(0,i)/16*.12));
    avatar.update({x:0,z:0,yaw:0,dt:1/60,visible:true,exercise:{pose}});
    if(i<0)continue;
    avatar.root.updateMatrixWorld(true);
    for(const p of parts)for(let j=p.vertexStart;j<p.vertexStart+p.vertexCount;j++){
      m.getVertexPosition(j,v[j]);v[j].applyMatrix4(m.matrixWorld);
    }
    let close=Infinity;
    for(const p of left)for(let j=p.vertexStart;j<p.vertexStart+p.vertexCount;j+=4){
      let best=Infinity;
      for(const [a,b,c] of tris){
        tri.set(v[a],v[b],v[c]);tri.closestPointToPoint(v[j],q);
        const sq=q.distanceToSquared(v[j]);
        if(sq<best)best=sq;
      }
      close=Math.min(close,Math.sqrt(best));
    }
    nearest=Math.min(nearest,close);count++;
  }
  t.diagnostic(`frames ${count}, nearest hand vertices ${nearest.toFixed(2)} cm`);
  assert.ok(count>10&&nearest>1&&nearest<7,'overhead fingers cross or separate too far');
});
