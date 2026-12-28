import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {sculptedHands} from '../tools/hands_fixture.mjs';
import {load} from '../tools/motion_fixture.mjs';
import {station} from './owner_life.js';
import {createNav} from './fpv_nav.js';
import {applyKitchenPhoto} from './kitchen_photo.js';
import {loadDogMeal} from './kitchen_coffee.js';

let hands;
const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
for(const id of ['bowls','brew'])test(id+' sleeve and arm surfaces clear the fridge in page coordinates',{skip},async t=>{
  const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  applyKitchenPhoto(m.furniture);
  const nav=createNav(m,()=>m.furniture),p=station(id,m.furniture,nav,nav.spawn());
  const f=m.furniture.find(o=>o.id==='廚房-14'),c=Math.cos(f.angle),s=Math.sin(f.angle);
  // The camera page centres the world. The furniture catalogue stays in plan coordinates.
  const points=m.rooms.flatMap(r=>r.points).concat(m.walls.flatMap(w=>[[w.x0,w.y0],[w.x1,w.y1]]));
  const [cx,cy]=[0,1].map(i=>{const a=points.map(q=>q[i]);return (Math.max(...a)+Math.min(...a))/2});
  await loadDogMeal();
  const {avatar,THREE:T}=await load(),meshes=[],v=new T.Vector3();
  hands??=await sculptedHands(T,avatar.root);
  avatar.root.traverse(mesh=>{
    if(!mesh.isSkinnedMesh)return;
    const {skinIndex:si,skinWeight:sw}=mesh.geometry.attributes,idx=[];
    for(let i=0;i<si.count;i++){
      let b=0;
      for(let j=1;j<4;j++)if(sw.getComponent(i,j)>sw.getComponent(i,b))b=j;
      if(/arm|clav|shoulder|sleeve|elbow|shirt-lift|shirt-swing|palm|hand|finger|thumb/i.test(mesh.skeleton.bones[si.getComponent(i,b)].name))idx.push(i);
    }
    if(idx.length)meshes.push({mesh,idx});
  });
  assert.ok(meshes.some(o=>o.mesh===hands.mesh));
  const outfit=avatar.root.getObjectByName('outfit-baked');
  const soles=outfit.userData.parts.filter(q=>q.name.startsWith('outfit-sneaker-sole-'));
  assert.equal(soles.length,2);
  const palms=['PalmL','PalmR'].map(n=>avatar.root.getObjectByName(n));
  const previous=palms.map(()=>new T.Vector3());
  let depth=-Infinity,when,part,handStep=0,air=-Infinity;
  for(let i=0;i<=p.lasts*60;i++){
    const time=i/60;
    const life={...p,choreography:true,t:time,weight:Math.min(1,time*1.6)};
    avatar.update({x:p.end.x-cx,z:p.end.y-cy,cx,cy,yaw:p.yaw,visible:true,dt:1/60,
      life});
    hands.update(life,1/60,i===0);
    avatar.root.updateMatrixWorld(true);
    let low=Infinity;
    for(const sole of soles)for(let j=0;j<sole.vertexCount;j++){
      outfit.getVertexPosition(sole.vertexStart+j,v).applyMatrix4(outfit.matrixWorld);
      low=Math.min(low,v.y);
    }
    air=Math.max(air,low);
    for(let j=0;j<2;j++){
      palms[j].getWorldPosition(v);
      if(i)handStep=Math.max(handStep,v.distanceTo(previous[j]));
      previous[j].copy(v);
    }
    for(const {mesh,idx} of meshes)for(const j of idx){
      mesh.getVertexPosition(j,v).applyMatrix4(mesh.matrixWorld);
      const x=v.x+cx-f.x,z=v.z+cy-f.y;
      const d=Math.min(f.w/2-Math.abs(x*c-z*s),f.d/2-Math.abs(x*s+z*c),v.y,f.h-v.y);
      if(d>depth){depth=d;when=time;part=mesh.name;}
    }
  }
  t.diagnostic(JSON.stringify({depth,when,part,handStep,air}));
  assert.ok(Number.isFinite(depth)&&depth<=.5,'arm penetrates fridge by '+depth+' cm at '+when);
  assert.ok(air<.001,'both shoes off floor');
  assert.ok(handStep<=8,'palm discontinuity');
});
