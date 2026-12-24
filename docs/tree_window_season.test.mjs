import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
// The simpler crowns drawn from the window kept their summer green in every season.
test('the crowns seen from a window are repainted with the seasons too',()=>{
  const s=readFileSync(new URL('./world/layers/trees.js',import.meta.url),'utf8');
  assert.match(s,/seasonalCrowns\(\{forms,far,canopy,farCrown\}\)/);
  const strengths=/strength=\[([^\]]+)\]\[i\]/.exec(s)[1].split(',').map(Number);
  assert.equal(strengths.length,8);
  assert.equal(strengths[7],strengths[5]);
});
