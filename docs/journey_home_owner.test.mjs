import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// The departure is filmed inside the flat with the home still drawn: a figure left at the desk was a second owner.
test('while he is out walking the home figure of him is hidden, not left as it was',()=>{
  const src=readFileSync(new URL('./fpv.js',import.meta.url),'utf8');
  const branch=src.match(/if \(document\.body\?\.classList\?\.contains\('journey-active'\)\) \{([^}]*)\}/);
  assert.ok(branch,'the walk branch of update()');
  assert.match(branch[1],/avatar\.hide\(\);.*return;/);
});
