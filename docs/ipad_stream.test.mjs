import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {decodeQueue,unpack} from './asset_stream.js';
import {packed} from './packed_models.js';
test('packed transfers restore every byte of the current Meshopt files',async()=>{
  for(const [src,dest] of Object.entries(packed)){
    const bytes=path=>readFile(new URL('./assets/'+path,import.meta.url));
    const raw=await bytes(src),file=await bytes(dest);
    assert.ok(file.length<raw.length);
    assert.deepEqual(Buffer.from(await unpack(new Response(file))),raw);
  }
  await assert.rejects(unpack(new Response('404',{status:404})));
  await assert.rejects(unpack(new Response('truncated')));
});
test('deferred decoders use separate idle slots and recover after failure',async()=>{
  const trace=[],queue=decodeQueue(resolve=>{trace.push('idle');resolve();});
  const one=queue(async()=>{trace.push(1);await Promise.resolve();trace.push(2);throw Error('decode');});
  const two=queue(()=>trace.push(3));
  await assert.rejects(one,/decode/);await two;
  assert.deepEqual(trace,['idle',1,2,'idle',3]);
});
