import test from 'node:test';
import assert from 'node:assert/strict';
import {audit} from '../tools/motion_qa.mjs';

test('tug planted pads retain clearance margin',{
  skip:!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE)
},async t=>{
  const {rows}=await audit();
  const tug=rows.find(row=>row.name==='tug');
  t.diagnostic('Maximum planted paw error: '+tug?.paw+' cm');
  assert.ok(tug&&tug.paw<=1.9,JSON.stringify(tug));
});
