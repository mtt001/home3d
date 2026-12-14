import assert from 'node:assert/strict';
import {coarseQueryMatches, coarseParityCSS} from './touch_parity.js';

const viewport = {width:1376, height:1032, landscape:true};
const matches = query => {
  const width = query.match(/\((min|max)-width\s*:\s*(\d+)px\)/i);
  const height = query.match(/\((min|max)-height\s*:\s*(\d+)px\)/i);
  if (width && (width[1] === 'min' ? viewport.width < +width[2] : viewport.width > +width[2])) return false;
  if (height && (height[1] === 'min' ? viewport.height < +height[2] : viewport.height > +height[2])) return false;
  if (/\(orientation\s*:\s*landscape\)/i.test(query) && !viewport.landscape) return false;
  if (/\(orientation\s*:\s*portrait\)/i.test(query) && viewport.landscape) return false;
  return true;
};
const mediaMatcher = query => ({matches:/\(\s*any-pointer\s*:\s*coarse\s*\)/i.test(query) ? false : matches(query)});

assert.equal(coarseQueryMatches('(any-pointer: coarse)', mediaMatcher, true), true);
assert.equal(coarseQueryMatches('(any-pointer: coarse)', mediaMatcher, false), false);
assert.equal(coarseQueryMatches('(orientation: landscape) and (any-pointer: coarse) and (min-width: 900px)', mediaMatcher, true), true);
assert.equal(coarseQueryMatches('(orientation: portrait) and (any-pointer: coarse)', mediaMatcher, true), false);
assert.equal(coarseQueryMatches('(orientation: landscape) and (max-height: 600px) and (any-pointer: coarse)', mediaMatcher, true), false);
assert.equal(coarseQueryMatches('(max-width: 699px),(any-pointer: coarse)', mediaMatcher, true), true);
assert.equal(coarseQueryMatches('(max-width: 699px),(any-pointer: coarse)', mediaMatcher, false), false);

const style = {type:1,selectorText:'.fpv-hud .quick',style:{cssText:'gap:12px;'}};
const media = {type:4,conditionText:'(orientation: landscape) and (max-height: 600px) and (any-pointer: coarse)',cssRules:[style]};
const parity = coarseParityCSS([media], true);
assert.match(parity, /@media \(orientation: landscape\) and \(max-height: 600px\)/);
assert.match(parity, /html\.as-touch \.fpv-hud \.quick\{gap:12px;\}/);
console.log('touch parity regression checks passed');
