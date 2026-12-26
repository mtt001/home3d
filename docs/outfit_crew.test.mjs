import test from 'node:test';
import assert from 'node:assert/strict';
const skip=!process.env.HOME3D_THREE_MODULE;
test('the T-shirt has a whole crew neck: it stands on the shirt edge all round and clears the neck',{skip},async()=>{
  const {load}=await import('../tools/motion_fixture.mjs');
  const {avatar}=await load();
  const {makeWardrobe}=await import('./outfit_variants.js');
  const v=makeWardrobe(avatar.root);assert.ok(v.wear('sport'));
  const mesh=avatar.root.getObjectByName('outfit-baked'),p=mesh.geometry.attributes.position.array,parts=mesh.userData.parts;
  const band=parts.filter(q=>q.name==='outfit-collar').reduce((a,b)=>b.vertexCount>a.vertexCount?b:a);
  const shirt=parts.find(q=>q.name==='outfit-smooth-shirt-torso'),neck=parts.find(q=>q.name==='outfit-neck');
  const at=(q,i)=>[0,1,2].map(k=>p[3*(q.vertexStart+i)+k]),rings=shirt.vertexCount/25;
  for(let c=0;c<28;c++){
    const top=at(band,56+c),turn=(((6-24*c/28)%24)+24)%24,edge=at(shirt,Math.round(turn)%24*rings+rings-2);
    assert.ok(top[1]>edge[1]+.005&&top[1]<edge[1]+.06,`column ${c} stands ${top[1]-edge[1]}`);
    let skin=0;
    for(let i=0;i<neck.vertexCount;i++){const n=at(neck,i);if(Math.abs(n[1]-top[1])<.05&&Math.cos(Math.atan2(n[0],n[2]-.03)-Math.atan2(top[0],top[2]-.03))>.95)skin=Math.max(skin,Math.hypot(n[0],n[2]-.03));}
    assert.ok(Math.hypot(top[0],top[2]-.03)>skin-.012,`column ${c} is inside the neck`);
  }
  assert.ok(v.wear('day'));
});
