import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('a walk called off while it loads closes the route map; a failed load keeps it open to say why', () => {
  const src = readFileSync(new URL('./journey_player.js', import.meta.url), 'utf8');
  assert.match(src, /if\(!signal\.aborted\)\{\s*loadNotice\.textContent=[^}]*\}else document\.getElementById\('hikeClose'\)\?\.click\(\);/);
});
