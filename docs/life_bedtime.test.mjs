import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { station } from './owner_life.js';
import { createNav } from './fpv_nav.js';
import { makeDogBrain } from './dog_brain.js';

const m = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
function atDesk() {
  const furniture = structuredClone(m.furniture), nav = createNav(m, () => furniture);
  const life = station('desk', furniture, nav, nav.spawn());
  const owner = { ...life.seat, id: 'desk', itemId: life.itemId, t: 10 };
  const brain = makeDogBrain(m, furniture);
  return { brain, room: hour => brain.setLivingRoom({ life: true, needs: true, owner, ownerActivity: owner, hour }) };
}
const run = (brain, seconds, until = () => false) => {
  let poses;
  for (let i = 0; i < seconds * 30; i++) { poses = brain.update(1 / 30); if (until(poses)) break; }
  return poses;
};
const company = poses => poses.filter(p => p.activity === 'desk').length;
const asleep = poses => poses.filter(p => p.sofa === 'sleep').length;

test('at bedtime both dogs leave the desk and sleep on the sofa while he works on (owner 12/21)', () => {
  const { brain, room } = atDesk();
  room(20);
  assert.equal(company(run(brain, 90, p => company(p) === 2)), 2, 'evening: they keep him company');
  room(23);
  assert.equal(asleep(run(brain, 150, p => asleep(p) === 2)), 2);
  const later = run(brain, 120);
  assert.equal(asleep(later), 2, 'and stay there');
});

test('「上沙發」 works while a dog keeps him company at the desk', () => {
  const { brain, room } = atDesk();
  room(10);
  run(brain, 90, p => company(p) === 2);
  for (const id of ['狗-1', '狗-2']) {
    const job = brain.requestSofa(id);
    assert.ok(job, id);
    run(brain, 60, () => job.state !== 'running');
    assert.equal(job.state, 'done', id);
  }
});

test('the page gives the dogs the time on screen, and the bark clock stays real', () => {
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  assert.match(html, /hour:cinema\?\.hour\?\?shownHour\?\?/);
  assert.match(html, /'home3d:solar',\(\{detail\}\)=>\{shownHour=detail&&!detail\.live\?/);
  const voice = readFileSync(new URL('./jrt_voice.js', import.meta.url), 'utf8');
  assert.doesNotMatch(voice, /home3d:solar|shownHour/);
});

test('the command panel closes when a walk starts, so it does not cover the owner', () => {
  const source = readFileSync(new URL('./nl_command.js', import.meta.url), 'utf8');
  assert.match(source, /contains\('journey-active'\);\s*if\(next&&!walking&&!panel\.hidden\)show\(false\)/);
});
