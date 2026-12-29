import test from 'node:test';
import assert from 'node:assert/strict';
import {measure} from '../tools/palms/measure.mjs';

test('plank keeps both palms stacked and planted on the owner rig', {timeout:20000},async()=>{
  const {plank}=await measure(['plank']);
  for(const [side,m] of Object.entries(plank)){
    assert.ok(m.contacts>0,side+' has no floor contact');
    for(const [key,max] of Object.entries({
      flare:15,extension:85,side:25,twist:80,backward:.1,height:.8,slide:.6,jump:2.5
    })){
      assert.ok(m[key],side+' missing '+key);
      assert.ok(m[key][0]<=max,side+' '+key+' '+m[key][0]+' > '+max+' at '+m[key][1]+' s');
    }
  }
});

test('push-up keeps the loaded wrist within range through the coached path', {timeout:20000},async()=>{
  const {measureTransitions}=await import('../tools/palms/transitions.mjs');
  const rows=await measureTransitions(['pushup'],false);
  for(const [phase,sides] of Object.entries(rows))for(const [side,m] of Object.entries(sides)){
    assert.ok(m.extension[0]<=85,phase+side+' extension '+m.extension[0]);
    assert.ok(m.height[0]<=.8,phase+side+' height');
    assert.ok(m.slide[0]<=.6,phase+side+' slide');
    assert.ok(m.jump[0]<=2.5,phase+side+' jump '+m.jump[0]);
  }
});

test('yoga floor palms stay at the surface without sliding', {timeout:20000},async()=>{
  const {measure}=await import('../tools/palms/measure.mjs');
  const {yoFloor}=await measure(['yoFloor']);
  for(const [side,m] of Object.entries(yoFloor)){
    assert.ok(m.contacts>0,side+' missing contact');
    assert.ok(m.height[0]<=.8,side+' height '+m.height[0]);
    assert.ok(m.slide[0]<=.6,side+' slide '+m.slide[0]);
  }
});

test('push-up and plank switches keep wrist speed continuous', {timeout:20000},async()=>{
  const {execFile}=await import('node:child_process');
  const {promisify}=await import('node:util');
  const {stdout}=await promisify(execFile)(process.execPath,['tools/palms/switch.mjs']);
  for(const line of stdout.trim().split('\n')){
    const {side,max}=JSON.parse(line);
    assert.ok(max<=2.5,side+' switch jump '+max);
  }
});

test('push-up and plank retain straight knees on both sides', {timeout:20000},async()=>{
  const {execFile}=await import('node:child_process');
  const {promisify}=await import('node:util');
  const {stdout}=await promisify(execFile)(process.execPath,['tools/palms/knees.mjs'],{maxBuffer:4000000});
  const rows=JSON.parse(stdout);
  for(const id of ['pushup','plank'])for(const row of rows[id]){
    assert.ok(row[0]>=168 && row[2]>=168,id+' knee '+row[0]+'/'+row[2]);
  }
});
