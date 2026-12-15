import test from 'node:test';
import assert from 'node:assert/strict';
import {createDisplayAvatarGuard} from './journey_owner_guard.js';
import {readFileSync} from 'node:fs';

const box=checked=>{const b={checked,events:0,dispatchEvent(){b.events++;return true;}};return b;};
const mk=b=>createDisplayAvatarGuard(()=>b,()=>({}));

test('the page\'s own person is hidden for the journey and restored afterwards (exactly one owner avatar)', () => {
  const b=box(true),g=mk(b);
  g.hide();assert.equal(b.checked,false);assert.equal(b.events,1);
  g.hide();assert.equal(b.events,1,'second hide is a no-op');
  g.restore();assert.equal(b.checked,true);assert.equal(b.events,2);
  g.restore();assert.equal(b.events,2);
});
test('a person that was off stays off', () => {
  const b=box(false),g=mk(b);g.hide();g.restore();assert.equal(b.checked,false);assert.equal(b.events,0);
});
test('no checkbox is fine', () => {
  const g=createDisplayAvatarGuard(()=>null);g.hide();g.restore();assert.equal(g.active,false);
});
test('journey_player hides the page person on start and restores it on every way out', () => {
  const src=readFileSync(new URL('./journey_player.js',import.meta.url),'utf8');
  assert.match(src,/createDisplayAvatarGuard\(\(\)=>document\.getElementById\('showAvatar'\)\)/);
  assert.ok(/displayAvatar\.hide\(\)/.test(src)&&/displayAvatar\.restore\(\)/.test(src));
});
