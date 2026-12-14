import test from 'node:test';
import assert from 'node:assert/strict';
import {decodeLayout, encodeLayout, makeShareUrl, validateLayout} from './layout_share.js';

const sample = [{id:'sofa-1',category:'daybed',name:'沙發床',x:25,y:50,w:98,d:191,h:60,angle:0,visible:true,style:'cloth'}];

test('round trips versioned layouts through URL fragments', () => {
  const hash = encodeLayout(sample);
  assert.deepEqual(decodeLayout(hash).furniture, sample);
  assert.match(makeShareUrl('https://example.test/home?x=1#old', sample), /^https:\/\/example\.test\/home\?x=1#layout=/);
});

test('rejects unsupported versions, unknown fields, invalid dimensions and duplicate IDs', () => {
  assert.throws(() => validateLayout({version:2,furniture:sample}));
  assert.throws(() => validateLayout({version:1,furniture:sample,unexpected:true}));
  assert.throws(() => validateLayout({version:1,furniture:[{...sample[0],unexpected:1}]}));
  assert.throws(() => validateLayout({version:1,furniture:[{...sample[0],w:0}]}));
  assert.throws(() => validateLayout({version:1,furniture:[...sample,...sample]}));
  assert.throws(() => decodeLayout('#layout=broken!'));
});
