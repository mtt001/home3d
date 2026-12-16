import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('built-in TV wall keeps its screen hook and adds procedural wood grain and drawer reveals', () => {
  const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
  const wall=html.slice(html.indexOf("} else if (o.type === 'tvwall')"),html.indexOf("} else if (o.type === 'cabinet')"));
  assert.match(wall,/tvScreen\.name='tvScreen'/);
  assert.match(wall,/createElement\('canvas'\)/);
  assert.match(wall,/bezierCurveTo/);
  assert.match(wall,/tableTop\*k\/4/);
});
