import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {solve,cached,layoutKey,probes} from './room_probes.js';
const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
const sofa={x:785,y:125,w:70,d:100,h:84,category:'daybed'};
const at=(x,y)=>(Math.floor(y/10)*96+Math.floor(x/10))*4;
test('window and service door inject light only inside the corresponding rooms',()=>{
  const a=solve(model,[]),b=solve(model,[sofa]);
  assert.ok(a[at(785,25)]>a[at(785,300)]);
  assert.ok(a[at(85,575)]>a[at(405,575)]);
  assert.equal(a[at(420,300)+3],0);
  assert.ok(a[at(785,125)]>b[at(785,125)]);
  assert.ok(a[at(785,125)+1]>b[at(785,125)+1]);
  assert.equal(b[at(785,125)+2],84);
});
test('layout changes replace a single persistent bake; disabled storage is optional',()=>{
  let writes=0,value;
  const store={getItem:()=>value,setItem:(_,v)=>{writes++;value=v}};
  const a=cached(model,[sofa],store);
  assert.deepEqual(cached(model,[sofa,{category:'dog'}],store),a);
  assert.equal(writes,1);
  for(const patch of [{x:880},{angle:1},{visible:false}])cached(model,[{...sofa,...patch}],store);
  assert.equal(writes,4);
  assert.deepEqual(cached(model,[sofa],null),a);
  assert.equal(layoutKey([{...sofa,visible:false}]),layoutKey([]));
});
test('high tier reflection fades and a moving object rebakes only after settling',{skip:!process.env.THREE_MODULE},async()=>{
  const T=await import(process.env.THREE_MODULE);
  const gi=probes(T,model,450,340),shader={...T.ShaderLib.standard,uniforms:{}};
  gi.attach(shader,true);
  assert.match(shader.fragmentShader,/outgoingLight\+=probePower/);
  gi.update([sofa],1,0,{samples:7},.1);
  const v=gi.map.version;
  assert.ok(shader.uniforms.probePower.value.z>0);
  gi.update([{...sofa,x:800}],1,0,{},.05);assert.equal(gi.map.version,v);
  gi.update([{...sofa,x:800}],1,0,{},.2);assert.equal(gi.map.version,v+1);
  gi.disable();assert.equal(shader.uniforms.probePower.value.length(),0);
});
