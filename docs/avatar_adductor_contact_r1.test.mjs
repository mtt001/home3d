import test from 'node:test';
import assert from 'node:assert/strict';
import {MOBILITY,makePose,movePose} from './avatar_exercise.js';
import {load} from '../tools/motion_fixture.mjs';
const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE)&&'no Three.js';
for(const hz of [30,60])test(`adductor fingertips rest on trousers at ${hz} Hz`,{skip},async t=>{
  const {avatar,THREE:T}=await load(),m=avatar.root.getObjectByName('outfit-baked'),g=m.geometry,idx=g.index;
  const pants=m.userData.parts.filter(p=>/continuous-trouser/.test(p.name));
  const tips=m.userData.parts.filter(p=>/outfit-finger-[lr]-[0-3]-c$/.test(p.name));
  assert.equal(tips.length,8);
  const V=()=>new T.Vector3(),verts=Array.from({length:g.attributes.position.count},V);
  const tris=pants.flatMap(p=>Array.from({length:p.indexCount/3},(_,j)=>[0,1,2].map(k=>idx.getX(p.indexStart+3*j+k))));
  const tri=new T.Triangle(),n=V(),q=V(),d=V(),move=MOBILITY.find(m=>m.id==='adductor'),pose=makePose();
  let low=Infinity,high=-Infinity;const ranges=[[Infinity,-Infinity],[Infinity,-Infinity]];
  for(const side of [0,1])for(let i=-30;i<=Math.round(1.6*hz);i++){
    movePose(pose,move,side*16+3.2+Math.max(0,i)/hz*.15);
    avatar.update({x:0,z:0,yaw:0,dt:1/hz,visible:true,exercise:{pose}});
    if(i<0||i%Math.max(1,Math.round(hz/10)))continue;
    avatar.root.updateMatrixWorld(true);
    for(const p of [...pants,...tips])for(let j=p.vertexStart;j<p.vertexStart+p.vertexCount;j++){
      m.getVertexPosition(j,verts[j]);verts[j].applyMatrix4(m.matrixWorld);
    }
    let lowest=Infinity;
    for(const p of tips){
      // Test the lowest point of each fingertip in world space.
      let tip=verts[p.vertexStart];
      for(let j=p.vertexStart+1;j<p.vertexStart+p.vertexCount;j++)if(verts[j].y<tip.y)tip=verts[j];
      let best=Infinity,sign=0;
      for(const [a,b,c] of tris){
        tri.set(verts[a],verts[b],verts[c]);tri.closestPointToPoint(tip,q);
        const sq=q.distanceToSquared(tip);
        if(sq<best){best=sq;tri.getNormal(n);sign=Math.sign(d.subVectors(tip,q).dot(n));}
      }
      lowest=Math.min(lowest,Math.sqrt(best)*sign);
    }
    ranges[side][0]=Math.min(ranges[side][0],lowest);ranges[side][1]=Math.max(ranges[side][1],lowest);
    low=Math.min(low,lowest);high=Math.max(high,lowest);
  }
  t.diagnostic(JSON.stringify(ranges));
  t.diagnostic(`lowest fingertip clearance range ${low.toFixed(2)} to ${high.toFixed(2)} cm`);
  assert.ok(low>=0&&high<=.8,`clearance ${low.toFixed(2)} to ${high.toFixed(2)} cm`);
});
