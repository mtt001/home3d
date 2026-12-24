import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {cannot} from './voice_sense.js';
import {understand} from './companion.js';

test('folding the washing is answered plainly, with two things he can do, before any sound-alike', () => {
  for (const said of ['摺衣服', '折衣服。', '幫我把衣服摺一摺', '去摺棉被']) {
    const no = cannot(said);
    assert.ok(no, said);
    assert.match(no.why, /還不會/);
    assert.equal(no.choices.length, 2);
    for (const choice of no.choices) assert.ok(understand(choice).steps, choice);
  }
  for (const said of ['換衣服', '洗碗', '轉一圈', '瑪吉坐下']) assert.equal(cannot(said), null, said);
  assert.match(readFileSync(new URL('./nl_command.js', import.meta.url), 'utf8'), /const no=cannot\(text\);\s*if\(no\)return \{options:no\.choices,error:no\.why\};/);
});
