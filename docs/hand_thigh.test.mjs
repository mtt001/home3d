import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';

const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);

// Use the posed skin, including finger tips. Deduplicate ray hits at shared edges.
function penetration(T,root,side){
  root.updateMatrixWorld(true);
  const m=root.getObjectByName('outfit-baked'), g=m.geometry, idx=g.index;
  const parts=m.userData.parts, v=()=>new T.Vector3(), tri=new T.Triangle();
  const ray=new T.Ray(v(),new T.Vector3(.713,.337,.619).normalize()), hit=v(), near=v();
  const solids=parts.filter(p=>/continuous-trouser/.test(p.name)).map(p=>{
    const triangles=[], box=new T.Box3();
    for(let k=p.indexStart;k<p.indexStart+p.indexCount;k+=3){
      const t=new T.Triangle(...[0,1,2].map(j=>m.localToWorld(m.getVertexPosition(idx.getX(k+j),v()))));
      triangles.push(t);box.expandByPoint(t.a).expandByPoint(t.b).expandByPoint(t.c);
    }
    return {triangles,box};
  });
  let depth=0;
  const re=new RegExp('^outfit-(smooth-hand|hand-fingers|thumb|finger)-'+side+'(?:-|$)');
  for(const p of parts.filter(p=>re.test(p.name)))for(let j=0;j<p.vertexCount;j+=64){
    const point=m.localToWorld(m.getVertexPosition(p.vertexStart+j,v()));
    for(const {triangles,box} of solids){
      if(!box.containsPoint(point))continue;
      ray.origin.copy(point);
      let votes=0;
      for(const dir of [[.713,.337,.619],[-.53,.81,.23],[.21,-.63,.74]]){
        ray.direction.set(...dir).normalize();
        const hits=[];
        for(const t of triangles)if(ray.intersectTriangle(t.a,t.b,t.c,false,hit))hits.push(hit.distanceTo(point));
        hits.sort((a,b)=>a-b);
        if(hits.filter((d,i)=>!i||d-hits[i-1]>1e-4).length%2===1)votes++;
      }
      if(votes<2)continue;
      let d=Infinity;
      for(const t of triangles)d=Math.min(d,t.closestPointToPoint(point,near).distanceTo(point));
      depth=Math.max(depth,d);
    }
  }
  return depth;
}

test('offering hands clear trouser skin through kneeling entry and exit', {skip}, async()=>{
  for(const xyz of [[10.86,28.24,-33.87],[-33.01,25.56,.23]]){
    const {avatar,THREE:T}=await load();
    const target=new T.Vector3(...xyz);
    avatar.hide();
    for(let i=0;i<90;i++)avatar.update({x:0,z:0,yaw:0,visible:true,dt:1/60});
    let max=0;
    for(let i=0;i<=90;i++){
      const w=Math.min(1,i/30,(90-i)/30);
      avatar.update({x:0,z:0,yaw:0,visible:true,dt:1/60,
        play:{phase:'give',age:i/60,weight:w,bend:w,target}});
      if(i>=1&&i<=89){const d=penetration(T,avatar.root,'l');if(d>max){max=d;console.log('depth',xyz,i,d);}}
    }
    assert.ok(max<=1,'left hand penetration '+max+' cm');
  }
});

test('seated and petting hands clear trouser skin', {skip}, async()=>{
  const {avatar,THREE:T}=await load();
  let max=0;
  for(let i=0;i<=120;i++){
    avatar.update({x:0,z:0,yaw:0,visible:true,dt:1/60,seated:true,seatOffset:42});
    if(i===90)for(const s of ['l','r']){const d=penetration(T,avatar.root,s);console.log('sit',s,d);max=Math.max(max,d);}
  }
  avatar.hide();
  const target=new T.Vector3(3,40,-44);
  for(let i=0;i<=240;i++){
    const w=Math.min(1,i/60);
    avatar.update({x:0,z:0,yaw:0,visible:true,dt:1/60,play:{phase:'pet',age:i/60,weight:w,bend:w,target,normal:new T.Vector3(0,1,0)}});
    if(i>0){const d=penetration(T,avatar.root,'l');if(d>max)console.log('pet',i,d);max=Math.max(max,d);}
  }
  assert.ok(max<=1,'hand penetration '+max+' cm');
});
