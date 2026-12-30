import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';
import {createExercise,FITNESS} from './avatar_exercise.js';
const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
test('triceps release leaves room beside the head',{skip},async()=>{
  const {avatar,THREE:T,bone}=await load();
  const mesh=avatar.root.getObjectByName('Cylinder002_2'),g=mesh.geometry,idx=g.index;
  const count=idx?idx.count:g.attributes.position.count;
  const V=()=>new T.Vector3(),a=V(),b=V(),c=V(),d=V(),e=V(),q=V(),u=V(),v=V(),w=V();
  const tri=new T.Triangle(),ray=new T.Ray(),nodes=['lowerarml','palml','lowerarmr','palmr'].map(bone);
  const points=nodes.map(V),clamp=x=>Math.max(0,Math.min(1,x));
  function edge(a,b,c,d){
    u.copy(b).sub(a);v.copy(d).sub(c);w.copy(a).sub(c);
    const aa=u.dot(u),bb=u.dot(v),cc=v.dot(v),dd=u.dot(w),ee=v.dot(w),den=aa*cc-bb*bb;
    let s=den>1e-9?clamp((bb*ee-cc*dd)/den):0;
    const t=cc>1e-9?clamp((bb*s+ee)/cc):0;
    s=aa>1e-9?clamp((bb*t-dd)/aa):0;
    return w.addScaledVector(u,s).addScaledVector(v,-t).lengthSq();
  }
  function distance(a,b,c,d,e){
    ray.origin.copy(a);ray.direction.copy(b).sub(a);
    const len=ray.direction.length();ray.direction.normalize();
    if(ray.intersectTriangle(c,d,e,false,q)&&q.distanceTo(a)<=len)return 0;
    tri.set(c,d,e);
    let m=tri.closestPointToPoint(a,q).distanceToSquared(a);
    m=Math.min(m,tri.closestPointToPoint(b,q).distanceToSquared(b));
    return Math.min(m,edge(a,b,c,d),edge(a,b,d,e),edge(a,b,e,c));
  }
  const ex=createExercise({routine:FITNESS,coached:true});ex.start();ex.goTo('mobility-set');ex.goTo('triceps');
  let stopped=false,best=Infinity;
  for(let i=0;i<1200;i++){
    const s=ex.update(1/60);
    avatar.update({x:0,z:0,yaw:0,visible:true,dt:1/60,exercise:s.active?s:null});
    avatar.root.updateMatrixWorld(true);
    if(stopped){
      nodes.forEach((n,j)=>n.getWorldPosition(points[j]));
      for(let j=0;j<count;j+=3){
        [a,b,c].forEach((p,k)=>mesh.getVertexPosition(idx?idx.getX(j+k):j+k,p).applyMatrix4(mesh.matrixWorld));
        for(let k=0;k<4;k+=2)best=Math.min(best,distance(points[k],points[k+1],a,b,c));
      }
    }
    if(!stopped&&!s.preparing&&s.move==='triceps'&&s.seconds>=4.8-1e-8){ex.stop();stopped=true;}
    if(stopped&&!s.active)break;
  }
  assert.ok(stopped);
  assert.ok(Math.sqrt(best)>4.4,'head axis clearance '+Math.sqrt(best)+' cm');
});
