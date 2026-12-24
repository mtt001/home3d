import test from 'node:test';
import assert from 'node:assert/strict';
import {understand} from './companion.js';

test('the washing words start the real chores', () => {
  for (const [said, kind] of [['摺衣服', 'takein'], ['折衣服。', 'takein'], ['收衣服', 'takein'], ['幫我把衣服摺一摺', 'takein'],
    ['晾衣服', 'laundry'], ['洗衣服', 'laundry'], ['去摺棉被', 'bed']]) {
    const steps = understand(said).steps;
    assert.match(JSON.stringify(steps ?? null), new RegExp('"' + kind + '"'), said);
  }
});
