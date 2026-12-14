import assert from 'node:assert/strict';
import {coarseMediaQuery, touchCSS} from './touch_parity.js';

const coarse = '(any-pointer: coarse)';
assert.equal(coarseMediaQuery(`${coarse} and (min-width:900px)`, true), '(min-width:0px) and (min-width:900px)');
assert.equal(coarseMediaQuery(`(orientation:landscape) and ${coarse} and (max-height:600px)`, true), '(orientation:landscape) and (min-width:0px) and (max-height:600px)');
assert.equal(coarseMediaQuery(`(orientation:landscape) and (max-height:600px) and ${coarse}`, true), '(orientation:landscape) and (max-height:600px) and (min-width:0px)');
assert.equal(coarseMediaQuery(`(max-width:699px),${coarse}`, true), '(max-width:699px),(min-width:0px)');
assert.equal(coarseMediaQuery(`(orientation:landscape) and ${coarse}`, false), `(orientation:landscape) and ${coarse}`);
assert.equal(touchCSS(`@media ${coarse}{.touch{display:block}}`, true), '@media (min-width:0px){.touch{display:block}}');
console.log('touch parity regression checks passed');
