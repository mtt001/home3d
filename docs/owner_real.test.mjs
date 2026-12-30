import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load} from '../tools/motion_fixture.mjs';
import {fitReal} from './owner_real.js';

test('real cut is opt-in, compact and outside the initial page graph',()=>{
  const source=readFileSync(new URL('./avatar_rig.js',import.meta.url),'utf8');
  assert.match(source,/get\('figure'\)===['"]real['"][^{]*\{\s*try\{await \(await import\('\.\/owner_real.js'\)/);
  assert.doesNotMatch(readFileSync(new URL('./index.html',import.meta.url),'utf8'),/owner_real|owner-real-v1/);
  assert.ok(readFileSync(new URL('./assets/owner-real-v1.bin',import.meta.url)).length<=600000);
});

test('bad asset leaves B intact, good asset keeps B skin, joints and seams', {
  skip:!(process.env.THREE_MODULE||process.env.HOME3D_THREE_MODULE)
},async()=>{
  const prior=globalThis.location,fetch=globalThis.fetch;
  try{
    globalThis.location={search:''};
    const {avatar}=await load(),root=avatar.root,m=root.getObjectByName('outfit-baked');
    assert.equal(m.userData.figure,undefined);
    const g=m.geometry,attrs=g.attributes,base=g.clone(),joints=m.skeleton;
    const bytes=readFileSync(new URL('./assets/owner-real-v1.bin',import.meta.url));
    const bad=Buffer.from(bytes);bad[77]^=1;
    for(const value of [new Uint8Array(),bad]){
      globalThis.fetch=async()=>new Response(value);
      await assert.rejects(fitReal(root));
      for(const key in attrs)assert.deepEqual(attrs[key].array,base.attributes[key].array);
      assert.deepEqual(g.index.array,base.index.array);
    }
    globalThis.fetch=async()=>new Response(bytes);
    await fitReal(root);
    assert.equal(m.userData.figure,'real');
    assert.equal(m.skeleton,joints);
    assert.equal(g.index.count,base.index.count);
    for(const key of ['skinWeight','skinIndex','bodyRegion'])if(attrs[key])
      assert.deepEqual(attrs[key].array,base.attributes[key].array);
    const at=name=>m.userData.parts.find(p=>p.name==='outfit-'+name).vertexStart;
    const range=(a,i,n)=>a.array.slice(3*i,3*(i+n));
    const p=attrs.position,b=base.attributes.position;
    for(const side of ['l','r']){
      const arm=at('continuous-sleeve-'+side),leg=at('continuous-trouser-'+side);
      assert.deepEqual(range(attrs.color,arm,576),range(base.attributes.color,arm,576));
      assert.deepEqual(range(p,arm+25*18,7*18),range(b,arm+25*18,7*18));
      assert.notDeepEqual(range(p,arm+21*18,18),range(b,arm+21*18,18));
      for(const r of [9,14,21])assert.notDeepEqual(range(p,leg+r*18,18),range(b,leg+r*18,18));
    }
    const start=at('smooth-shirt-torso');
    assert.notDeepEqual(range(p,start,525),range(b,start,525));
    assert.equal(g.index.array.filter(i=>i>=start&&i<start+525&&(i-start)%21===0).length,0);
  }finally{globalThis.location=prior;globalThis.fetch=fetch}
});
