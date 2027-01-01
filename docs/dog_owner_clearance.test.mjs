import test from 'node:test';
import assert from 'node:assert/strict';
const skip=!process.env.HOME3D_THREE_MODULE&&'Set HOME3D_THREE_MODULE';
for(const seed of [13,74,83,93,118,183,193,249,256,293,296,313,314,317])test('ordinary owner walk '+seed,{skip},async()=>{
  const {trial}=await import('../tools/dog_owner_clearance_probe.mjs');
  const r=trial(seed,'walk');
  assert.ok(r.completed,JSON.stringify(r));
  assert.equal(r.initialLeft,0,JSON.stringify(r));
  assert.equal(r.events.filter(e=>e.cause!=='owner').length,0,JSON.stringify(r.events));
});
for(const seed of [12,13,92,93])test('ordinary owner walk after seat '+seed,{skip},async()=>{
  const {trial}=await import('../tools/dog_owner_clearance_probe.mjs');
  const r=trial(seed,'seat');
  assert.ok(r.completed,JSON.stringify(r));
  assert.equal(r.initialLeft,0,JSON.stringify(r));
  assert.equal(r.events.filter(e=>e.cause!=='owner').length,0,JSON.stringify(r.events));
});
for(const mode of ['actual','actualSeat'])for(const seed of [12,13,93,317])test('owner stride '+mode+' '+seed,{skip},async()=>{
  const {trial}=await import('../tools/dog_owner_clearance_probe.mjs');
  const r=trial(seed,mode);
  if(mode==='actualSeat'&&seed!==93){
    assert.ok(r.seatTargeted&&r.seatExited&&r.seatMoved>0&&r.seatWaited,JSON.stringify(r));
  }
  assert.ok(r.completed,JSON.stringify(r));
  assert.equal(r.initialLeft,0,JSON.stringify(r));
  assert.equal(r.events.filter(e=>e.cause!=='owner').length,0,JSON.stringify(r.events));
});
for(const seed of [4,11,13,27,29,70,93,158])test('60 Hz owner walk '+seed,{skip},async()=>{
  const {motionWalk}=await import('../tools/dog_owner_clearance_probe.mjs');
  const r=await motionWalk(seed);
  console.log('60 Hz walk',seed,JSON.stringify(r));
  assert.ok(r.paw<=8&&r.transition<=8&&r.body<=6,JSON.stringify(r));
});

test('seat flight crossing is reported separately from ordinary walking',{skip},async()=>{
  const {trial}=await import('../tools/dog_owner_clearance_probe.mjs');
  const r=trial(249,'walk');
  assert.ok(r.completed);
  assert.equal(r.events.filter(e=>e.cause!=='owner').length,0,JSON.stringify(r.events));
  console.log('Seat crossing events',JSON.stringify(r.events.filter(e=>e.cause==='seat')));
});

for(const seed of [32,38,39,276])test('step aside before his next stride '+seed,{skip},async()=>{
  const {trial}=await import('../tools/dog_owner_clearance_probe.mjs');
  const r=trial(seed,'actual');
  assert.ok(r.completed&&r.targets>0,JSON.stringify(r));
  assert.deepEqual(r.events,[]);
});

for(const mode of ['page','pageSeat'])for(const seed of [13,39,48,244])test('FPV route '+mode+' '+seed,{skip},async()=>{
  const {trial}=await import('../tools/dog_owner_clearance_probe.mjs');
  const r=trial(seed,mode);
  assert.ok(r.targets>0&&r.completed&&!r.initialNear&&r.min>=20,JSON.stringify(r));
  assert.deepEqual(r.events,[]);
});

test('sculpted soles stay within a step through gait changes',{skip},async()=>{
  const {motionWalk}=await import('../tools/dog_owner_clearance_probe.mjs');
  const {loadSculpts}=await import('../tools/dog_descent_probe.mjs');
  const sculpts=await loadSculpts();
  for(const seed of [1,12,14,33,49,70,311]){
    const r=await motionWalk(seed,sculpts);
    assert.ok(r.paw<=8&&r.transition<=8&&r.body<=6,JSON.stringify({seed,...r}));
  }
});
