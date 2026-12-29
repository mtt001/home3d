import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dogVoiceCuts } from './dog_voice_cuts.js';
import { installVoice, setClock, voiceClips } from './jrt_voice.js';
import { createBarkPage, createQueue, createWatch, playlist, KINDS, SITUATIONS } from './bark_menu.js';

const DAY = () => new Date('2026-12-26T04:00:00Z');       // 12:00 Taipei
const NIGHT = () => new Date('2026-12-26T14:00:00Z');     // 22:00 Taipei
const ALL = [...Object.values(dogVoiceCuts).flat(), 'sara-single.mp3', 'sara-double.mp3', 'dog_voices.mp3',
  'pant.mp3', 'pant-2.mp3', 'pant-3.mp3', 'squeak.mp3', ...[41, 42, 43, 44, 45, 46, 48].map(n => `squeak-${n}.mp3`)];
const flush = () => new Promise(ok => setImmediate(ok));

function element(tag = 'div') {
  const events = {}, attributes = {};
  const el = {
    tag, events, children: [], textContent: '', className: '', dataset: {},
    append(...kids) { for (const k of kids) { this.children.push(k); k.parentElement = this; } },
    replaceChildren() { this.children = []; },
    setAttribute(k, v) { attributes[k] = v; }, getAttribute: k => attributes[k] ?? null,
    addEventListener(k, f) { events[k] = f; }, removeEventListener(k) { delete events[k]; }, remove() {}, focus() {},
    get firstChild() { return this.children[0]; }
  };
  return el;
}
// A window with listeners in the order they were added, a clock that is stepped by hand, and jrt_voice.js on it.
async function setup({ dog = 0, clock = DAY, muted = false } = {}) {
  const saved = new Map(['window', 'document', 'fetch', 'localStorage'].map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  const listeners = [], docEvents = {}, plays = [], notices = [], sent = [], pressed = [], timers = [];
  let now = 0, id = 0, choice = dog, stored = muted ? 'off' : 'on';
  const win = {
    addEventListener(type, f) { listeners.push({ type, f }); },
    removeEventListener(type, f) { const i = listeners.findIndex(l => l.type === type && l.f === f); if (i >= 0) listeners.splice(i, 1); },
    dispatchEvent(e) { for (const l of listeners.filter(l => l.type === e.type)) l.f(e); },
    AudioContext: class {
      state = 'suspended'; currentTime = 0; destination = {};
      async resume() { this.state = 'running'; }
      close() {}
      createGain() { return { gain: { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {} }, connect() {} }; }
      createBufferSource() {
        const node = { playbackRate: { value: 1 }, connect() {}, stop() { node.stopped = true; },
          start(t, at, len) { Object.assign(node, { file: node.buffer.file, from: now + t * 1000, to: now + (t + len / node.playbackRate.value) * 1000 }); plays.push(node); } };
        return node;
      }
      decodeAudioData(file, ok) { ok({ file, duration: file === 'dog_voices.mp3' ? 3.5 : .5 }); }
    }
  };
  const later = (f, ms = 0) => { timers.push({ f, at: now + ms, id: ++id }); return id; };
  const clear = t => { const i = timers.findIndex(x => x.id === t); if (i >= 0) timers.splice(i, 1); };
  const run = (ms = 1e7) => {
    const end = now + ms;
    for (;;) {
      timers.sort((a, b) => a.at - b.at || a.id - b.id);
      if (!timers.length || timers[0].at > end) break;
      const t = timers.shift(); now = t.at; t.f();
    }
  };
  let voice;
  const doc = { hidden: false, createElement: element, addEventListener(k, f) { (docEvents[k] ||= []).push(f); }, removeEventListener() {},
    querySelector: () => voice };
  globalThis.window = win; globalThis.document = doc;
  globalThis.localStorage = { getItem: () => stored, setItem: (k, v) => { stored = v; } };
  globalThis.fetch = async url => ({ ok: true, arrayBuffer: async () => String(url).split('/').pop() });
  setClock(clock);
  const ui = element();
  const dispose = installVoice(ui);
  voice = ui.children[0];
  voice.click = () => voice.events.click();
  await docEvents.click[0](); await flush(); await flush();
  const list = element(), heading = element('strong');
  const row = (label, fn, parent = list) => { const b = element('button'); b.textContent = label; b.click = fn; parent.append(b); return b; };
  const ctx = { stage: { homeNotice: t => notices.push(t), querySelectorAll: () => [] }, dogs: () => [], fpv: { active: true } };
  const page = createBarkPage({ ctx, list, heading, row, dog: () => choice, remember: i => { choice = i; }, close: () => page.leave(),
    back: () => pressed.push('back'), send: key => { sent.push(key); return { state: 'running' }; },
    execute: fn => fn() }, { win, doc, later, clear });
  page.show(); await flush(); await flush();
  const rows = () => list.children.flatMap(c => c.tag === 'div' && c.className === 'who' ? c.children : [c]);
  const nameOf = b => b.label?.textContent ?? b.textContent;
  const find = name => rows().find(b => nameOf(b) === name);
  return {
    page, list, win, doc, docEvents, plays, notices, sent, run, later, clear, find, nameOf, rows, voice, ctx,
    names: () => rows().map(nameOf), tap: name => find(name).click(),
    note: name => find(name).small.textContent,
    cleanup() {
      dispose(); setClock();
      for (const [k, d] of saved) { if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]; }
    }
  };
}
const overlap = plays => plays.some((a, i) => plays.slice(i + 1).some(b => b.from < a.to - 1 && a.from < b.to - 1));

test('every recording in the lists is reachable from 全部播放 and from the rows', () => {
  const files = list => new Set(list.flatMap(j => j.parts.map(p => p.file)));
  assert.deepEqual([...files(playlist(2))].sort(), [...ALL].sort());
  const cuts = playlist(2).flatMap(j => j.parts).filter(p => p.file === 'dog_voices.mp3').map(p => p.at);
  assert.deepEqual([...new Set(cuts)].sort(), [0, .74, 1.46, 2.33].sort());
  for (const second of [false, true]) {
    const triple = new Set(voiceClips(second).triple.flat().map(p => p.file));
    for (const clip of [...voiceClips(second).single, ...voiceClips(second).double]) assert.ok(triple.has(clip[0].file));
    for (const kind of Object.keys(voiceClips(second))) assert.ok(KINDS.some(k => k[0] === kind), kind);
  }
});

test('each tap plays the next recording, goes through all of them and says which', async () => {
  const h = await setup();
  try {
    for (const [name, files] of [['叫一聲', [...dogVoiceCuts.single, ...dogVoiceCuts.ownerSingle]], ['叫兩聲', dogVoiceCuts.double],
      ['催吃飯', [...dogVoiceCuts.hungry, ...dogVoiceCuts.hungryDouble]], ['嗚咽抱怨', dogVoiceCuts.whine]]) {
      const start = h.plays.length;
      for (let i = 0; i < files.length; i++) { h.tap(name); h.run(); }
      assert.deepEqual(h.plays.slice(start).map(p => p.file), files);
      assert.equal(h.note(name), `播放了：瑪吉 第 ${files.length}／${files.length} 段`);
      h.tap(name); assert.equal(h.plays.at(-1).file, files[0]);
    }
  } finally { h.cleanup(); }
});

test('莎拉 has no meal rows; 瑪吉 has them', async () => {
  const h = await setup({ dog: 1 });
  try {
    for (const name of ['催吃飯', '嗚咽抱怨', '準備狗飯催促', '等不到飯嗚咽']) assert.equal(h.find(name), undefined, name);
    for (const name of ['叫一聲', '等丟球的嗚嗚聲', '拔河低吼', '被摸的滿足聲', '喘氣', '啾啾玩具']) assert.ok(h.find(name), name);
    h.tap('瑪吉');
    assert.ok(h.find('催吃飯') && h.find('等不到飯嗚咽'));
  } finally { h.cleanup(); }
});

test('一起 and 全部播放 never sound two at once', async () => {
  const h = await setup({ dog: 2 });
  try {
    h.tap('叫三聲'); h.run();
    assert.equal(h.plays.length, 4);
    assert.deepEqual(h.plays.slice(2).map(p => p.file), ['sara-double.mp3', 'sara-single.mp3']);
    h.tap('全部播放'); h.run();
    assert.equal(h.plays.length, 4 + playlist(2).length);
    assert.equal(overlap(h.plays), false);
    assert.equal(h.find('全部播放').getAttribute('aria-pressed'), 'false');
    assert.match(h.note('全部播放'), /播完了/);
  } finally { h.cleanup(); }
});

test('全部播放 turns into 停止 and stops on each way out', async () => {
  const ways = {
    停止: h => h.tap('停止'), 其他聲音: h => { h.tap('叫一聲'); h.run(); }, 情境: h => h.tap('叫過來'),
    關選單: h => h.page.leave(), 換狗: h => h.tap('莎拉'), 指令: h => h.win.dispatchEvent({ type: 'home3d:command' }),
    藏頁面: h => { h.doc.hidden = true; h.docEvents.visibilitychange.forEach(f => f()); },
    pagehide: h => h.win.dispatchEvent({ type: 'pagehide' }),
    靜音: h => { h.voice.click(); }, 停止鍵: h => h.page.cancel()
  };
  for (const [way, act] of Object.entries(ways)) {
    const h = await setup();
    try {
      h.tap('全部播放'); h.run(3000);
      assert.equal(h.find('停止').getAttribute('aria-pressed'), 'true');
      assert.match(h.note('停止'), /瑪吉・叫一聲 第 \d+／13 段/);
      const before = h.plays.length, live = h.plays.at(-1);
      act(h);
      const after = h.plays.length;
      h.run();
      assert.equal(h.plays.length, after, way + ' went on playing');
      assert.ok(live.stopped, way + ' left the last one sounding');
      assert.ok(after <= before + 1, way);
    } finally { h.cleanup(); }
  }
});

test('quiet hours: nothing sounds, the page says so once, rows say why', async () => {
  const h = await setup({ clock: NIGHT, dog: 2 });
  try {
    assert.equal(h.list.children.filter(c => /安靜時間/.test(c.textContent)).length, 1);
    for (const name of ['叫一聲', '叫三聲', '催吃飯（瑪吉）', '啾啾玩具', '全部播放']) { h.tap(name); h.run(); assert.match(h.note(name), /沒有播放：.*安靜時間/); }
    h.tap('叫過來');
    h.win.dispatchEvent({ type: 'home3d:dog-cue', detail: { id: '狗-1', action: 'call' } });
    h.run();
    assert.equal(h.plays.length, 0);
    assert.ok(h.notices.some(t => /🔇 .*安靜時間/.test(t)));
    assert.ok(!h.notices.some(t => /完成|聽到：/.test(t)));
    assert.deepEqual(h.sent, ['call'], 'the situation still runs, silently');
  } finally { h.cleanup(); }
});

test('muted: silent with a reason, and the switch is on the page', async () => {
  const h = await setup({ muted: true });
  try {
    h.tap('叫一聲'); h.run();
    assert.equal(h.plays.length, 0);
    assert.equal(h.note('叫一聲'), '沒有播放：叫聲已關閉');
    await h.find('🔊 叫聲開').click(); await flush(); await flush();
    assert.equal(h.find('🔊 叫聲開'), undefined);
    h.tap('叫一聲');
    assert.equal(h.plays.length, 1);
  } finally { h.cleanup(); }
});

test('the page leaves the normal rotation alone', async () => {
  const h = await setup();
  try {
    const bark = () => { const result = {}; h.win.dispatchEvent({ type: 'home3d:dog-cue', detail: { id: '狗-1', action: 'bark', times: 1, result } }); return result; };
    bark();
    for (let i = 0; i < 5; i++) { h.tap('叫一聲'); h.run(); }
    assert.equal(bark().reason, '正在試聽叫聲');   // the dogs' own sounds stay out of a test
    h.win.dispatchEvent({ type: 'home3d:dog-clip-stop' });   // by itself this ends with the recording
    await new Promise(ok => setTimeout(ok, 430));
    assert.equal(bark().played, true);
    assert.deepEqual([h.plays[0].file, h.plays.at(-1).file], dogVoiceCuts.single.slice(0, 2));
  } finally { h.cleanup(); }
});

test('a situation starts the menu command and reports the sound that the scene made', async () => {
  const h = await setup();
  try {
    h.tap('找到球叼回來');
    assert.deepEqual(h.sent, ['search']);
    const cue = (action, times) => { h.win.dispatchEvent({ type: 'home3d:dog-cue', detail: { id: '狗-1', action, times } }); h.run(10); };
    cue('bark', 1);
    assert.match(h.notices.at(-1), /聽到：汪（一聲）/);
    h.run(2000); cue('bark', 2);
    assert.match(h.notices.at(-1), /找到球叼回來　🔊 聽到：汪（兩聲）/);
    const n = h.notices.length; h.run(); assert.equal(h.notices.length, n, 'the watch ends with the last sound');
  } finally { h.cleanup(); }
});

test('a situation in which nothing sounds is never reported as heard', () => {
  const said = [], timers = [];
  const watch = createWatch({ addEventListener() {}, removeEventListener() {} }, (s, t) => said.push(t), f => timers.push(f), () => {});
  watch.start(SITUATIONS[0]); timers[0]();
  assert.deepEqual(said, ['🔇 這次沒有聽到叫聲，請再試一次']);
});

test('a queue that is refused stops at once', () => {
  const sent = [];
  const queue = createQueue(type => sent.push(type), () => assert.fail('no timer'), () => {});
  let why;
  queue.play([{ parts: [] }, { parts: [] }], null, r => { why = r; });
  assert.deepEqual(sent, ['home3d:dog-clip']);
  assert.equal(why, '聲音還沒載入');
});

test('every situation has a way in or a line on how to hear it; the menu row follows 叫過來', () => {
  for (const s of SITUATIONS) assert.ok(s.how || s.want && (s.command || s.toy || s.move || s.scene), s.id);
  const menu = readFileSync(new URL('./home_menu.js', import.meta.url), 'utf8');
  assert.match(menu, /if\(key==='call'\)row\('狗叫',showBarks\)/);
  assert.match(menu, /import\('\.\/bark_menu\.js'\)/);
  assert.doesNotMatch(menu, /^import .*bark_menu/m);
});

test('the page stays open when a life activity starts by itself', () => {
  const menu = readFileSync(new URL('./home_menu.js', import.meta.url), 'utf8');
  assert.match(menu, /if\('barks' in panel\.dataset\)openedDuring=currentAction\(\);\s*else if/);
  assert.match(menu, /leaveBarks\(\)\{barkPage\+\+;delete panel\.dataset\.barks;/);
});
