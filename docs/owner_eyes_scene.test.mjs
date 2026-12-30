import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
// The caller hands over a direction of zero for a dog nearby while he is busy; that is not a look.
test('only a real turn to a dog counts as looking away from the page',()=>{
  const s=readFileSync(new URL('./owner_portrait.js',import.meta.url),'utf8');
  const line=s.match(/const away=(.+);/)[1],away=(args,activity)=>new Function('args','activity','return '+line)(args,activity);
  assert.equal(away([0,0,0,0],{id:'read'}),false);
  assert.equal(away([0,0,0,null],{id:'read'}),false);
  assert.equal(away([0,0,0,.3],{id:'read'}),true);
  assert.equal(away([0,0,0,0],{id:'read',readerGlance:.8}),true);
});
