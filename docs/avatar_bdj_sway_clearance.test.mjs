import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';
import {BADUANJIN,makePose,movePose} from './avatar_exercise.js';
const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
test('hands skim the thighs without sinking into the trousers during the sweep', {skip},async t=>{
  const {avatar,THREE:T}=await load(),m=avatar.root.getObjectByName('outfit-baked'),g=m.geometry,idx=g.index;
  const pants=m.userData.parts.filter(p=>/continuous-trouser/.test(p.name));
  const hands=m.userData.parts.filter(p=>/smooth-hand|hand-fingers/.test(p.name));
  const V=()=>new T.Vector3(),verts=Array.from({length:g.attributes.position.count},V);
  const tris=pants.flatMap(p=>Array.from({length:p.indexCount/3},(_,j)=>[0,1,2].map(k=>idx.getX(p.indexStart+3*j+k))));
  const points=hands.flatMap(p=>Array.from({length:Math.ceil(p.vertexCount/20)},(_,j)=>p.vertexStart+j*20));
  const tri=new T.Triangle(),n=V(),q=V(),d=V(),move=BADUANJIN.find(m=>m.id==='bdjSway'),pose=makePose();
  let worst=Infinity;
  for(let i=-40;i<=24;i++){
    movePose(pose,move,move.repTime*(1+Math.max(0,i)/24*.9));
    avatar.update({x:0,z:0,yaw:0,dt:1/60,visible:true,exercise:{pose}});
    if(i<0)continue;
    avatar.root.updateMatrixWorld(true);
    for(const p of [...pants,...hands])for(let j=p.vertexStart;j<p.vertexStart+p.vertexCount;j++){
      m.getVertexPosition(j,verts[j]);verts[j].applyMatrix4(m.matrixWorld);
    }
    for(const h of points){
      let best=Infinity,sign=0;
      for(const [a,b,c] of tris){
        tri.set(verts[a],verts[b],verts[c]);tri.closestPointToPoint(verts[h],q);
        const sq=q.distanceToSquared(verts[h]);
        if(sq<best){best=sq;tri.getNormal(n);sign=Math.sign(d.subVectors(verts[h],q).dot(n));}
      }
      worst=Math.min(worst,Math.sqrt(best)*sign);
    }
  }
  t.diagnostic(`deepest sampled hand vertex ${worst.toFixed(2)} cm from trouser surface`);
  assert.ok(worst>-.8,'hand sinks into thigh');
});
