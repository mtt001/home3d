import test from 'node:test';
import assert from 'node:assert/strict';
import {parse} from './nl_grammar.js';

const labels=t=>parse(t).steps?.map(s=>[s.kind,s.dog]);
test('voice phrases without punctuation split into steps',()=>{
  assert.deepEqual(labels('瑪吉過來坐下'),[['call',0],['sit',0]]);
  assert.deepEqual(labels('莎拉過來，坐下'),[['call',1],['sit',1]]);
  assert.deepEqual(labels('瑪吉 蹦蹦轉一圈'),[['spin',0]]);
  assert.deepEqual(labels('莎拉趴下'),[['down',1]]);
  assert.deepEqual(labels('Maggie sit'),[['sit',0]]);
});
test('two names together mean both dogs',()=>{
  for(const t of ['瑪吉莎拉過來','瑪吉/莎拉過來','莎拉和瑪吉坐下'])assert.equal(parse(t).steps[0].dog,2,t);
});
test('common mishearings of the names still reach the right dog',()=>{
  assert.equal(parse('馬吉轉圈').steps[0].dog,0);
  assert.equal(parse('沙拉坐下').steps[0].dog,1);
});
test('trailing connectors still fail closed',()=>{
  assert.ok(!parse('瑪吉過來再').steps);
  assert.ok(!parse('瑪吉不要坐下').steps);
});

test('bark test command and spoken fetch variants (owner 12/21)', () => {
  for (const [text, kind, dog] of [['瑪吉叫','bark',0],['瑪吉 叫','bark',0],['莎拉叫一聲','bark',1],['瑪吉汪汪','bark',0],['瑪吉去撿球球','fetch',0],['撿球','fetch',2]]) {
    const r = parse(text);
    assert.equal(r.steps?.[0]?.kind, kind, text);
    assert.equal(r.steps[0].dog, dog, text);
  }
  assert.equal(parse('瑪吉叫過來').steps[0].kind, 'call');
});

test('去玩玩 runs, hops and frees the dogs in the real home (owner 12/22)', async t => {
  const {dogRomp} = await import('./nl_actions.js'), {makeDogBrain} = await import('./dog_brain.js'), {createBus} = await import('./command_feedback.js');
  const {readFileSync} = await import('node:fs');
  t.mock.timers.enable({apis: ['setTimeout', 'Date']});
  const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
  for (const dog of [0, 1, 2]) {
    const b = makeDogBrain(model, model.furniture), from = b.poses.map(p => ({x: p.x, y: p.y})), far = [0, 0];
    b.setLivingRoom?.({hour: 10});
    let n = 0;
    const ticket = createBus()('test', '去玩玩', x => dogRomp({kind: 'romp', dog}, {brain: () => b}, x, () => (n = (n + .37) % 1)));
    let steps = 0;
    for (; steps < 400 && ticket.state === 'running'; steps++) {
      b.update(.1); t.mock.timers.tick(100);
      b.poses.forEach((p, i) => far[i] = Math.max(far[i], Math.hypot(p.x - from[i].x, p.y - from[i].y)));
    }
    assert.equal(ticket.state, 'done', dog + ' ' + ticket.detail);
    for (const i of dog === 2 ? [0, 1] : [dog]) { assert.ok(far[i] > 50, 'ran ' + far[i]); assert.ok(!b.isPlaying(b.poses[i].id)); }
  }
});

test('a dog command is answered with one bark; owner commands and 「瑪吉叫」 are not', async () => {
  const {runPlan} = await import('./nl_actions.js');
  const old = [globalThis.dispatchEvent, globalThis.CustomEvent], barks = [];
  globalThis.CustomEvent = class { constructor(t, o) { this.type = t; this.detail = o.detail; } };
  globalThis.dispatchEvent = e => { if (e.detail?.action === 'bark') barks.push([e.detail.id, e.detail.times]); return true; };
  try {
    const run = t => { barks.length = 0; try { runPlan(parse(t).steps, {allowed: () => false}); } catch {} return barks.slice(); };
    assert.deepEqual(run('瑪吉找球球'), [['狗-1', 1]]);
    assert.deepEqual(run('莎拉坐下'), [['狗-2', 1]]);
    assert.deepEqual(run('去玩玩'), [['狗-1', 1]]);
    assert.deepEqual(run('關燈'), []);
    assert.deepEqual(run('瑪吉叫'), []);
  } finally { [globalThis.dispatchEvent, globalThis.CustomEvent] = old; }
});
