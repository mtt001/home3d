import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {SHOPFRONT,shopfrontLayout,shopfrontLayer,bayEdges} from './layers/shopfront.js';
const T=process.env.HOME3D_THREE_MODULE?await import(pathToFileURL(process.env.HOME3D_THREE_MODULE).href):null;
const t3=(name,fn)=>test(name,{skip:!T&&'Set HOME3D_THREE_MODULE to a Three.js module path'},fn);

// Printed 1F plan dimensions along the 20M road (cm), west to east: shops D, C, B, A.
const DRAWING={D:668,C:623,B:680,A:565,total:2536};

test('shop widths match the 1F plan table and the existing bay divisions',()=>{
  assert.deepEqual(SHOPFRONT.shops.map(s=>s.id),['D','C','B','A']);
  for(const s of SHOPFRONT.shops)assert.equal(s.width,DRAWING[s.id]);
  assert.equal(SHOPFRONT.shops.reduce((n,s)=>n+s.width,0),DRAWING.total);
  assert.deepEqual(bayEdges(),[0,668,1291,1971,2536]);
  const L=shopfrontLayout();
  L.bays.forEach((b,i)=>assert.equal(b.b-b.a,SHOPFRONT.shops[i].width));
  assert.equal(L.signs.length,4);
});

test('each shop has door, mullions, signboard, interior hint; paving covers the frontage',()=>{
  const L=shopfrontLayout(),by=f=>L.items.filter(i=>i.finish===f);
  for(const b of L.bays){
    assert.ok(b.d0>b.a+40&&b.d1<b.b-40);
    const inBay=by('frame').filter(i=>i.c[0]>b.a&&i.c[0]<b.b&&i.s[0]<=6&&i.s[1]>150);
    assert.ok(inBay.length>=6,'mullions '+b.id);
    assert.ok(by('counter').some(i=>i.c[0]>b.a&&i.c[0]<b.b));
    assert.ok(by('floor').some(i=>i.c[0]>b.a&&i.c[0]<b.b));
    assert.equal(by('sign').filter(i=>i.c[0]>b.a&&i.c[0]<b.b).length,1);
  }
  const span=f=>by(f).filter(i=>i.s[0]===SHOPFRONT.total);
  assert.ok(span('balcony').length===1&&span('yard').length===1);
  const g=SHOPFRONT.grade,bal=span('balcony')[0],yard=span('yard')[0];
  assert.equal(bal.c[1]+bal.s[1]/2,g+30);assert.equal(yard.c[1]+yard.s[1]/2,g+15);
  assert.equal(new Set(L.items.map(i=>i.finish)).size<=14,true);
});

test('no shop names, street numbers or addresses in the source',()=>{
  const src=readFileSync(new URL('./layers/shopfront.js',import.meta.url),'utf8');
  assert.equal(SHOPFRONT.sign.label,'店面');
  for(const word of ['中信','麗康','房屋','診所','路','號'])assert.ok(!src.replace(/20M road|20M計畫道路/g,'').includes(word),word);
});

t3('layer builds within the draw-call budget and disposes',()=>{
  const transform={altitude:0,gradeCm:-1065,planToWorld:(x,z)=>[x/100,z/100]};
  const layer=shopfrontLayer(),g=layer.build({THREE:T,transform});
  let calls=0;g.traverse(o=>{if(o.isMesh)calls++;});
  assert.ok(calls>0&&calls<=25,'draw calls '+calls);
  let disposed=0;g.traverse(o=>o.geometry?.addEventListener('dispose',()=>disposed++));
  layer.dispose(g);assert.equal(disposed,calls);
});
