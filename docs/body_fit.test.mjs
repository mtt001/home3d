import test from 'node:test';
import assert from 'node:assert/strict';
const skip=!process.env.HOME3D_THREE_MODULE&&'needs HOME3D_THREE_MODULE';
test('his clothes are draped over the body: small moves, sound normals, same triangles and weights',{skip},async()=>{
  const {bodyFit,applyBodyFit}=await import('./body_fit.js');
  const {load}=await import('../tools/motion_fixture.mjs');
  bodyFit.on=false;let sewn;try{sewn=(await load()).avatar.root;}finally{bodyFit.on=true;}
  const a=sewn.getObjectByName('outfit-baked'),g=a.geometry,h=g.clone(),b={userData:a.userData};
  assert.ok(applyBodyFit(h,a.userData.parts)>=14,'every garment has its fit');
  assert.deepEqual([...h.index.array],[...g.index.array]);
  for(const name of ['skinIndex','skinWeight'])assert.deepEqual([...h.attributes[name].array],[...g.attributes[name].array],name);
  const p=g.attributes.position.array,q=h.attributes.position.array,n=h.attributes.normal.array;
  let moved=0,most=0;
  for(let i=0;i<p.length;i+=3){
    const d=Math.hypot(q[i]-p[i],q[i+1]-p[i+1],q[i+2]-p[i+2]);
    assert.ok(Number.isFinite(d));if(d>1e-6)moved++;most=Math.max(most,d);
  }
  assert.ok(moved>2000,`only ${moved} vertices moved`);assert.ok(most<.2,`a vertex moved ${most}`);
  for(const part of b.userData.parts)if(/shirt|sleeve|trouser|leg/.test(part.name))
    for(let i=part.vertexStart;i<part.vertexStart+part.vertexCount;i++){
      const l=Math.hypot(n[3*i],n[3*i+1],n[3*i+2]);assert.ok(Math.abs(l-1)<.02,`${part.name} normal ${l}`);
    }
  // A garment of another cut is left as it was sewn.
  const other=g.clone(),before=[...other.attributes.position.array];
  assert.equal(applyBodyFit(other,a.userData.parts.map(x=>({...x,vertexCount:x.vertexCount-1}))),0);
  assert.deepEqual([...other.attributes.position.array],before);
});
