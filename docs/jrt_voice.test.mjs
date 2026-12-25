import test from 'node:test';
import assert from 'node:assert/strict';
import { installVoice, setClock, quietHours } from './jrt_voice.js';

const day = () => new Date('2026-12-21T04:00:00Z');
const flush = () => new Promise(resolve => setImmediate(resolve));

function harness({ fail = false } = {}) {
  const saved = new Map(['window','document','fetch','localStorage'].map(k => [k, Object.getOwnPropertyDescriptor(globalThis,k)]));
  const docEvents = {}, winEvents = {}, buttons = [], plays = [], fetched = [], stopped = [], pending = [];
  const target = events => ({
    addEventListener(k, f) { events[k] = f; },
    removeEventListener(k) { delete events[k]; }
  });
  const button = () => {
    const events = {};
    return { ...target(events), events, setAttribute(k,v) { this[k] = v; }, remove() {} };
  };
  class AudioContext {
    constructor() { this.state = 'suspended'; this.currentTime = 1; this.destination = {}; }
    async resume() { this.state = 'running'; }
    close() { this.state = 'closed'; }
    createGain() { return { gain: { value: 1 }, connect() {} }; }
    createBufferSource() {
      return { playbackRate: { value: 1 }, connect() {}, stop() { stopped.push(this); },
        start(t, at, len) { plays.push({ buffer: this.buffer, t, at, len, rate: this.playbackRate.value }); } };
    }
    decodeAudioData(data, ok, no) {
      if (fail) no(Error('decode failed')); else ok(data);
    }
  }
  globalThis.document = { ...target(docEvents), hidden: false, createElement: button };
  globalThis.window = { ...target(winEvents), AudioContext };
  globalThis.localStorage = { getItem() { return null; }, setItem() {} };
  globalThis.fetch = url => {
    fetched.push(String(url));
    return new Promise(resolve => pending.push(() => resolve({
      ok: true, arrayBuffer: async () => String(url).split('/').pop()
    })));
  };
  setClock(day);
  const dispose = installVoice({ append(...els) { buttons.push(...els); } });
  const cue = (action, extra = {}) => {
    const detail = { id: '狗-1', action, result: {}, ...extra };
    winEvents['home3d:dog-cue']({ detail });
    return detail.result;
  };
  return { docEvents, winEvents, buttons, plays, fetched, stopped, pending, cue, dispose,
    async finishLoads() { pending.splice(0).forEach(f => f()); await flush(); },
    cleanup() {
      dispose(); setClock();
      for (const [k, d] of saved) { if (d) Object.defineProperty(globalThis,k,d); else delete globalThis[k]; }
    } };
}

test('first touch unlocks and loads both recordings; silence until decoded, repeats use only recordings', async () => {
  const h = harness();
  try {
    assert.equal(h.fetched.length, 0);
    assert.equal(h.cue('bark').played, false);
    await h.docEvents.pointerup();
    assert.equal(h.fetched.length, 2);
    assert.match(h.fetched[0], /dog_bark\.mp3$/);
    assert.match(h.fetched[1], /dog_voices\.mp3$/);
    assert.match(h.cue('bark').reason, /錄音尚未載入/);
    assert.equal(h.plays.length, 0);
    await h.finishLoads();
    assert.equal(h.cue('bark', { times: 3 }).played, true);
    assert.equal(h.plays.length, 3);
    assert.ok(h.plays.every(p => p.buffer === 'dog_bark.mp3'));
    assert.equal(new Set(h.plays.map(p => p.at)).size, 3);
    assert.ok(h.plays.every(p => p.rate === 1));
    h.docEvents.pointerdown && await h.docEvents.pointerdown();
    assert.equal(h.fetched.length, 2);
    await h.buttons[0].events.click();
    assert.equal(h.cue('bark').played, false);
    assert.ok(h.stopped.length >= 3);
    await h.buttons[0].events.click();
    assert.equal(h.cue('bark', { id: '狗-2', times: 1 }).played, true);
    assert.ok(h.plays.at(-1).rate > 1.1);
  } finally { h.cleanup(); }
});

test('approved clips retain offsets and levels; unsupported cues stay silent', async () => {
  const h = harness();
  try {
    await h.docEvents.touchend(); await h.finishLoads();
    const original = performance.now; let n = 0; performance.now = () => n += 1000;
    try {
      for (const action of ['tug','pet','ready']) assert.equal(h.cue(action).played, true);
      assert.deepEqual(h.plays.map(p => [p.at,p.len]), [[0,.62],[.74,.6],[1.46,.75]]);
      const count = h.plays.length;
      for (const action of ['bow','pant','squeak']) {
        const result = h.cue(action);
        assert.equal(result.played, false); assert.match(result.reason, /沒有錄音/);
      }
      assert.equal(h.plays.length, count);
    } finally { performance.now = original; }
  } finally { h.cleanup(); }
});

test('decode failure stays silent and reports a reason, including manual test', async () => {
  const h = harness({ fail: true });
  try {
    await h.docEvents.pointerup(); await h.finishLoads();
    assert.match(h.cue('bark').reason, /錄音尚未載入/);
    assert.match(h.cue('pet').reason, /錄音尚未載入/);
    await h.buttons[1].events.click();
    assert.match(h.buttons[1].textContent, /錄音尚未載入/);
    assert.equal(h.plays.length, 0);
  } finally { h.cleanup(); }
});

test('quiet hours include manual test and all recorded actions', async () => {
  assert.equal(quietHours(new Date('2026-12-21T12:59:00Z')), false);
  assert.equal(quietHours(new Date('2026-12-21T13:00:00Z')), true);
  assert.equal(quietHours(new Date('2026-12-21T21:59:00Z')), true);
  assert.equal(quietHours(new Date('2026-12-21T22:00:00Z')), false);
  const h = harness();
  try {
    await h.docEvents.pointerup(); await h.finishLoads();
    setClock(() => new Date('2026-12-21T14:00:00Z'));
    for (const action of ['bark','tug','pet','ready']) assert.match(h.cue(action).reason, /安靜時間/);
    await h.buttons[1].events.click();
    assert.match(h.buttons[1].textContent, /安靜時間/);
    assert.equal(h.plays.length, 0);
  } finally { h.cleanup(); }
});
