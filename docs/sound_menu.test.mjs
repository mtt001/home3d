import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { SOUNDS, SECTIONS, createSoundPage } from './sound_menu.js';
import { heard, recent, clearLog } from './sound_log.js';
import { installVoice, setClock } from './jrt_voice.js';

const read = f => readFileSync(new URL(f, import.meta.url), 'utf8');

test('every sound has one number and keeps it', () => {
  assert.deepEqual(SECTIONS.map(s => s[0]), ['主人與家裡', '天氣', '運動', '狗狗瑪吉', '狗狗莎拉', '散步', '跨年', '廚房', '玩球', '瑪吉新增錄音']);
  assert.equal(SOUNDS.find(s=>s.n==='43').key, 'd0:dog_voices.mp3@0.74');
  assert.equal(SOUNDS.find(s=>s.n==='60').key, 'd1:dog_voices.mp3@0.74');
  assert.equal(new Set(SOUNDS.map(s => s.key)).size, SOUNDS.length);
  SOUNDS.forEach((s, i) => assert.equal(s.n, String(i + 1).padStart(2, '0')));
  // He reads these numbers back to us: a change of order is a change he must be told about.
  const at = key => SOUNDS.find(s => s.key === key).n;
  assert.deepEqual(['phone', 'foot-wood', 'thunder', 'jog', 'd0:a-single-01.mp3', 'd1:sara-single.mp3', 'street', 'fw-boom'].map(at),
    ['01', '03', '09', '10', '11', '55', '72', '80']);
  assert.equal(SOUNDS.length, 84);
  for (const s of SOUNDS) assert.ok(s.name && s.when, s.key);
});

test('every recording is listed', () => {
  const listed = new Set(SOUNDS.flatMap(s => (s.parts || []).map(p => p.file)));
  assert.deepEqual([...listed].sort(), readdirSync(new URL('./assets/', import.meta.url)).filter(f => f.endsWith('.mp3')).sort());
});

// A new source of sound must be listed in sound_menu.js, logged, and then counted here.
test('every place that makes a sound is known, and tells the log', () => {
  const known = { 'ball_squeak_audio.js': 1, 'juice_audio.js': 2, 'dog_bath.js': 1, 'fpv_footprints.js': 1, 'jog_beat.js': 1, 'jrt_voice.js': 1, 'life_house_fx.js': 2,
    'new_year_show.js': 2, 'room_rain_audio.js': 2, 'world/journey_audio.js': 3, 'voice_tour.js': 1, 'companion.js': 1 };
  const found = {};
  const files = readdirSync(new URL('./', import.meta.url), { recursive: true })
    .filter(f => f.endsWith('.js') && !f.startsWith('owner-v7'));
  for (const f of files) {
    const n = read('./' + f).match(/createOscillator\(|createBufferSource\(|new Audio\(\)\.|new Utterance\(|new Audio\(['"`]/g)?.length;
    if (n) found[f] = n;
  }
  assert.deepEqual(found, known);
  // The footstep's recipe is in fpv_footprints.js; fpv.js plays it.
  for (const f of Object.keys(known)) assert.match(read('./' + (f === 'fpv_footprints.js' ? 'fpv.js' : f)), /heard\(/, f);
});

test('the log joins repeats within 3 s and keeps the last ten', () => {
  clearLog();
  heard('phone', 1000); heard('rain', 1500); heard('phone', 3900);
  assert.deepEqual(recent().map(e => [e.key, e.n, e.at]), [['phone', 2, 3900], ['rain', 1, 1500]]);
  heard('phone', 7000);
  assert.deepEqual(recent().map(e => [e.key, e.n]), [['phone', 1], ['phone', 2], ['rain', 1]]);
  for (let i = 0; i < 20; i++) heard('s' + i, 10000 + i);
  assert.equal(recent().length, 10);
  assert.equal(recent()[0].key, 's19');
});

function page({ hour = 12 } = {}) {
  setClock(() => new Date(Date.UTC(2026, 11, 26, hour - 8)));
  const el = tag => ({ tag, children: [], dataset: {}, attributes: {}, textContent: '', className: '',
    append(...c) { this.children.push(...c); }, replaceChildren() { this.children = []; },
    setAttribute(k, v) { this.attributes[k] = v; } });
  const sent = [], saved = {}, started = [];
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} });
  const node = () => ({ gain: param(), frequency: param(), Q: param(), playbackRate: param(), threshold: param(), ratio: param(), attack: param(),
    connect(to) { return to; }, disconnect() {}, start() { started.push(this); }, stop() { this.stopped = true; },
    getChannelData: () => new Float32Array(8) });
  const win = {
    AudioContext: class { constructor() { this.currentTime = 0; this.sampleRate = 8; this.state = 'suspended'; this.destination = node(); }
      resume() { this.state = 'running'; return Promise.resolve(); }
      createGain() { return node(); } createOscillator() { return node(); } createBufferSource() { return node(); }
      createBiquadFilter() { return node(); } createDynamicsCompressor() { return node(); } createBuffer() { return node(); } },
    localStorage: { getItem: k => saved[k] ?? null, setItem: (k, v) => { saved[k] = v; } },
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
    dispatchEvent(e) { sent.push(e.type); if (e.type === 'home3d:dog-clip') Object.assign(e.detail.result, { played: true, duration: .5 }); },
    addEventListener() {}
  };
  const list = el('div'), heading = el('strong');
  const row = (label, fn, parent = list) => { const b = el('button'); b.textContent = label; b.onclick = fn; parent.append(b); return b; };
  const doc = { createElement: el, addEventListener() {} };
  const p = createSoundPage({ list, heading, row, back() {}, barks() {} }, { win, doc, later: () => 1, clear() {} });
  p.show();
  const lines = () => list.children.filter(c => c.className === 'sound-line');
  // The ten rows of 最近聽到 come first, then one per sound.
  const line = key => { const [play, odd] = lines()[10 + SOUNDS.findIndex(s => s.key === key)].children; return { play, odd, note: play.children[0].children[1] }; };
  return { p, list, line, lines, sent, saved, started };
}

test('a tap plays that sound, stops the one before it, and is not logged', () => {
  clearLog();
  const h = page();
  try {
    for (const s of SOUNDS) if (!s.text) {
      const { play } = h.line(s.key);
      play.onclick();
      assert.equal(play.attributes['aria-pressed'], 'true', s.key);
    }
    assert.ok(h.started.length);
    h.line('vacuum').play.onclick();
    const motor = h.started.at(-1);
    h.line('dryer').play.onclick();
    assert.equal(motor.stopped, true);
    assert.equal(h.line('vacuum').play.attributes['aria-pressed'], 'false');
    h.p.leave();
    assert.equal(h.started.at(-1).stopped, true);
    assert.deepEqual(recent(), []);
  } finally { setClock(); }
});

test('dogs stay silent from 21:00 to 06:00, the other sounds do not', () => {
  const h = page({ hour: 22 });
  try {
    const dog = h.line('d0:a-single-01.mp3');
    dog.play.onclick();
    assert.ok(!h.sent.includes('home3d:dog-clip'));
    assert.match(dog.note.textContent, /安靜時間/);
    h.line('phone').play.onclick();
    assert.equal(h.line('phone').play.attributes['aria-pressed'], 'true');
  } finally { setClock(); }
});

test('叫聲關 mutes the recordings played from the page', () => {
  const win = new EventTarget(), doc = new EventTarget();
  const before = { window: globalThis.window, document: globalThis.document, localStorage: globalThis.localStorage };
  globalThis.window = win; globalThis.localStorage = { getItem: () => 'off', setItem() {} };
  globalThis.document = Object.assign(doc, { createElement: () => Object.assign(new EventTarget(), { setAttribute() {}, remove() {} }) });
  setClock(() => new Date('2026-12-26T04:00:00Z'));
  try {
    const dispose = installVoice({ append() {} });
    const result = {};
    win.dispatchEvent(Object.assign(new Event('home3d:dog-clip'), { detail: { parts: SOUNDS.find(s => s.parts).parts, result } }));
    assert.equal(result.played, false);
    assert.equal(result.reason, '叫聲已關閉');
    dispose();
  } finally { setClock(); Object.assign(globalThis, before); }
});

test('the newest sound shows first with its time and number, and a mark is kept', () => {
  clearLog();
  const h = page();
  try {
    heard('foot-wood', Date.UTC(2026, 11, 26, 4, 5, 6)); heard('foot-wood', Date.UTC(2026, 11, 26, 4, 5, 7));
    assert.equal(h.lines()[0].hidden, true, 'the list holds still while he reads');
    const more = h.list.children.find(c => c.textContent === '有新的聲音，點這裡更新');
    more.onclick();
    assert.equal(more.textContent, '更新最近聽到的聲音');
    const [play, odd] = h.lines()[0].children;
    assert.equal(play.children[0].children[0].textContent, '03　腳步聲・木地板（低沉的咚）　×2');
    assert.equal(play.children[0].children[1].textContent, '12:05:07');
    odd.onclick();
    assert.equal(h.saved['home3d.sound.odd'], '["foot-wood"]');
    assert.ok(h.list.children.some(c => c.textContent === '你標記的：03'));
    assert.equal(h.line('foot-wood').odd.attributes['aria-pressed'], 'true');
    odd.onclick();
    assert.equal(h.saved['home3d.sound.odd'], '[]');
  } finally { setClock(); }
});

test('the row in 玩具與聲音 opens the page, which is loaded only then', () => {
  const menu = read('./home_menu.js');
  assert.match(menu, /\['測試聲音','\.bark-test',true\]/);
  assert.match(menu, /if\(key==='\.bark-test'\)\{showSounds\(\);return;\}/);
  assert.match(menu, /import\('\.\/sound_menu\.js'\)/);
  assert.doesNotMatch(menu, /^import .*sound_menu/m);
});

test('the ball squeak keeps the quiet hours, its test button included', async () => {
  for (const [hour, sounds] of [[12, true], [22, false]]) {
    const h = page({ hour }), row = h.line('ball-squeak');
    await row.play.onclick(); await new Promise(r => setTimeout(r));
    assert.equal(h.started.length > 0, sounds, hour + ':00');
    if (!sounds) assert.match(row.note.textContent, /安靜時間/);
  }
});
