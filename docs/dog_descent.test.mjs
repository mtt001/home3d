import test from 'node:test';
import assert from 'node:assert/strict';

const modulePath=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
const probe=modulePath?await import('../tools/dog_descent_probe.mjs'):null;
const sculpts=probe?await probe.loadSculpts():null;

test('local support follows the seat rotation and ends at its edge',{skip:!probe},()=>{
  const f={x:10,y:20,angle:Math.PI/2};
  const rects=[{x:2,z:3,w:4,d:6,y:40}];
  assert.equal(probe.surfaceHeight(f,rects,7,22),40);
  assert.equal(probe.surfaceHeight(f,rects,0,22),0);
});

for(const index of [0,1,2,3,4])for(const size of [0,1])for(const called of [false,true])
  test(`descent ${index}, size ${size}, ${called?'called':'normal'}`,{skip:!probe},()=>{
    const cases=probe.scenarios(),scenario=cases[index];
    const dog=probe.dogs[size];
    const sculpt=sculpts[size?'sara':'maji'];
    for(let seed=0;seed<2;seed++){
      const r=probe.measure({dog,scenario,called,seed,sculpt});
      const say=JSON.stringify(r);
      assert.ok(r.finished&&r.travel>30,'descent did not finish '+say);
      assert.ok(r.contactUnder<=1,'local support penetration '+say);
      assert.ok(r.extension<=1.05+1e-6,'leg extension '+say);
      assert.ok(r.pawStep<=8&&r.bodyStep<=6,'60 Hz step '+say);
      assert.ok(r.fore!==null&&r.hind!==null&&r.fore<r.hind,'forefeet must land first '+say);
      assert.ok(r.chestGive>0,'chest must move after touchdown '+say);
      if(scenario.f.category==='armchair')assert.ok(r.chairClearance>=-1,'chair clearance '+say);
    }
  });
