import test from 'node:test';
import assert from 'node:assert/strict';
const enabled=!!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
const probe=enabled?await import('../tools/dog_night_probe.mjs'):null;
const descent=enabled?await import('../tools/dog_descent_probe.mjs'):null;
const sculpt=enabled?await descent.loadSculpts():null;
for(const index of [0,1])for(const size of [0,1])for(const called of [false,true])
  test(`night place ${index}, dog ${size}, ${called?'called':'normal'}`,{skip:!enabled},()=>{
    const max={under:0,pawStep:0,bodyStep:0};
    for(let seed=0;seed<4;seed++){
      const r=probe.nightMotion(index,descent.dogs[size],called,seed,sculpt[size?'sara':'maji']);
      for(const key of Object.keys(max))max[key]=Math.max(max[key],r[key]);
      assert.ok(r.finished&&r.travel>30,JSON.stringify(r));
      // 莎拉 lies against the bolster at the foot end, out of his way; her paws still land on the quilt.
      assert.ok(r.under<=(index?22:1)&&r.contactUnder<=1,'pillow-inclusive penetration '+JSON.stringify(r));
      assert.ok(r.pawStep<=8&&r.bodyStep<=6,JSON.stringify(r));
      assert.ok(r.fore!==null&&r.hind!==null&&r.fore<r.hind,JSON.stringify(r));
    }
    console.log('NIGHT MOTION',index,size,called,JSON.stringify(max));
  });

test('both takeoffs are reachable grid cells',{skip:!enabled},()=>{
  for(const {place,cell,path} of probe.nightPaths()){
    console.log('NIGHT CELL',JSON.stringify({takeoff:place.takeoff,cell,steps:path.length}));
    assert.ok(cell&&Math.hypot(cell.x-place.takeoff.x,cell.y-place.takeoff.y)<.1,JSON.stringify({cell,place}));
    assert.ok(path.length&&Math.hypot(path.at(-1).x-cell.x,path.at(-1).y-cell.y)<.1,JSON.stringify(path));
  }
});

for(const hour of [20,22,2])for(const size of [0,1])
  test(`night sofa command ${hour}, dog ${size}`,{skip:!enabled},()=>{
    for(let seed=1;seed<=8;seed++){
      const scene=probe.commandScene(hour,seed);
      scene.run(1);
      const job=scene.brain.requestSofa('狗-'+(size+1));
      assert.ok(job,'command accepted');
      scene.run(40,()=>job.state!=='running');
      assert.equal(job.state,'done',JSON.stringify({hour,size,seed,reason:job.reason,time:scene.time}));
    }
  });

for(const index of [0,1])for(const size of [0,1])for(const called of [false,true])
  test(`night sculpt clearance ${index}, ${size}, ${called}`,{skip:!enabled},()=>{
    const r=probe.nightClearance(index,descent.dogs[size],called,sculpt[size?'sara':'maji']);
    console.log('NIGHT CLEARANCE',index,size,called,JSON.stringify(r));
    assert.ok(r.ascent&&r.descent);
    assert.ok(r.bolsterGap>=(index?-11.999:-1),'bolster envelope '+JSON.stringify(r));
    assert.ok(r.chairDepth<=1,'chair boxes '+JSON.stringify(r));
    assert.ok(r.pillowDepth<=(index?11.3:1),'pillow '+JSON.stringify(r));
    assert.ok(r.supportUnder<=(index?22:1),'quilt and mattress '+JSON.stringify(r));
  });
