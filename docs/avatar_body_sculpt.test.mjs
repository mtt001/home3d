import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load} from '../tools/motion_fixture.mjs';
const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);
test('tailored body retains valid part ranges and normalized skin weights',{skip},async()=>{
 const {avatar}=await load(), mesh=avatar.root.getObjectByName('outfit-baked'), g=mesh.geometry;
 for(const p of mesh.userData.parts){
  assert.ok(p.indexStart>=0 && p.indexStart+p.indexCount<=g.index.count,p.name);
  assert.ok(p.vertexStart>=0 && p.vertexStart+p.vertexCount<=g.attributes.position.count,p.name);
 }
 const w=g.attributes.skinWeight, j=g.attributes.skinIndex;
 for(let i=0;i<w.count;i++){
  let total=0;
  for(let k=0;k<4;k++){const v=w.getComponent(i,k);assert.ok(v>=-1e-6);total+=v; if(v>0)assert.ok(j.getComponent(i,k)<mesh.skeleton.bones.length);}
  assert.ok(Math.abs(total-1)<1e-5, 'vertex '+i+' weight '+total);
 }
 const shirt=mesh.userData.parts.find(p=>p.name==='outfit-smooth-shirt-torso');
 assert.ok(shirt);
 const normal=g.attributes.normal, flat=g.clone();
 flat.computeVertexNormals();
 const reference=flat.attributes.normal;
 let changed=0;
 for(let i=shirt.vertexStart;i<shirt.vertexStart+shirt.vertexCount;i++){
  const x=normal.getX(i), y=normal.getY(i), z=normal.getZ(i);
  if(Math.hypot(x,y,z)<1e-8) continue; // degenerate lathe pole
  assert.ok(Math.abs(Math.hypot(x,y,z)-1)<1e-4,'unit normal '+i);
  const dot=x*reference.getX(i)+y*reference.getY(i)+z*reference.getZ(i);
  if(Math.hypot(reference.getX(i),reference.getY(i),reference.getZ(i))>.9){
   assert.ok(dot>.85,'normal faces away from cloth '+i);
   if(dot<.99999)changed++;
  }
 }
 assert.ok(changed>10,'baked relief must affect shirt normals');
 flat.dispose();
 const png=readFileSync(new URL('./assets/owner-shirt-normal.png',import.meta.url));
 assert.equal(png.subarray(1,4).toString(),'PNG');
 assert.equal(png.readUInt32BE(16),128);
 assert.equal(png.readUInt32BE(20),128);
});
