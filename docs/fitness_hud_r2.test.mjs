import test from 'node:test';
import assert from 'node:assert/strict';
import { createHUD } from './fpv_hud.js';

// Exercise the generated markup and the panel cache without a browser.
function makeHUD() {
  class Element {
    constructor() {
      this.dataset = {};
      this.attrs = {};
      this.children = [];
      this.classList = { add() {}, remove() {} };
    }
    setAttribute(key, value) { this.attrs[key] = String(value); }
    getAttribute(key) { return this.attrs[key]; }
    addEventListener() {}
    append(child) { child.parent = this; this.children.push(child); }
    remove() { this.parent.children = this.parent.children.filter(child => child !== this); }
    querySelector(selector) {
      if (selector === '.c') return this.count ??= { textContent: '' };
      return this.cells?.[selector] ?? null;
    }
    querySelectorAll(selector) {
      if (selector === '.wp-row') return this.children.filter(child => child.className === 'wp-row');
      return [];
    }
  }
  const root = new Element(), panel = new Element(), host = new Element();
  const head = new Element(), series = new Element(), current = new Element();
  const choices = Array.from({ length: 4 }, () => new Element());
  series.querySelectorAll = selector => selector === 'button' ? choices : [];
  panel.cells = { '.wp-head': head, '.wp-series': series, '.wp-current': current,
    '.wp-tip': new Element() };
  root.querySelector = selector => selector === '.workout-panel' ? panel : null;
  const previous = globalThis.document;
  globalThis.document = { documentElement:{classList:{contains:()=>false}}, createElement: tag => tag === 'div' ? root : new Element() };
  try {
    const hud = createHUD({ host });
    return { hud, root, panel, head, choices, series, current };
  } finally {
    // Row creation also uses document.
    globalThis.document = previous;
  }
}

test('stretch and area changes refresh the panel even with identical move IDs', () => {
  const { hud, panel, head, choices, current } = makeHUD();
  const previous = globalThis.document;
  globalThis.document = { createElement: () => {
    const row = { dataset: {}, attrs: {}, setAttribute(key, value) { this.attrs[key] = value; },
      querySelector() { return this.count ??= { textContent: '' }; },
      remove() { this.parent.children = this.parent.children.filter(child => child !== this); } };
    return row;
  } };
  try {
    const moves = [{ id: 'reach', name: '伸展', en: 'Stretch', seconds: 20 }];
    const state = { active: true, program: 'stretch', series: 'stretch',
      move: 'reach', count: 12, total: 20 };
    hud.setWorkout(state, moves);
    assert.equal(choices[0].textContent, '全身 6 式');
    assert.match(head.innerHTML, /aria-pressed="true">拉筋/);
    assert.equal(current.textContent, '伸展 12s');
    hud.setWorkout({ ...state, program: 'area', area: 'stretch', series: undefined }, moves);
    assert.match(head.innerHTML, /aria-pressed="false">拉筋/);
    assert.equal(panel.querySelector('.wp-series').hidden,true);
    assert.equal(panel.querySelectorAll('.wp-row')[0].attrs['aria-current'],'true');
    assert.equal(panel.querySelectorAll('.wp-row').length, 1);
    assert.equal(current.textContent, '伸展 12s');
    hud.setWorkout({ ...state, program: 'stretch', series: 'mobility' }, moves);
    assert.equal(choices[1].getAttribute('aria-pressed'), 'true');
    assert.equal(current.textContent, '伸展 12s');
  } finally {
    globalThis.document = previous;
  }
});

test('generated area labels use the Chinese separator and replay names the movement', () => {
  const { root } = makeHUD();
  const areaMarkup = root.innerHTML.match(/<div class="wp-areas wp-series"[\s\S]*?<\/div>/)[0];
  const labels = [...areaMarkup.matchAll(/>([^<>]+)<\/button>/g)].map(match => match[1]);
  assert.deepEqual(labels, ['上半身・Upper body', '核心・Core', '下半身・Lower body', '伸展・Stretch']);
  assert.match(root.innerHTML, /data-move="repeat" aria-label="重播這個動作 Replay current movement"/);
});

test('view controls retain 44px targets and review labels stay on one line', () => {
  const { root } = makeHUD();
  assert.match(root.innerHTML, /\.wp-view button\{[^}]*min-width:44px;min-height:44px/);
  assert.match(root.innerHTML, /\.wp-review button:is\(\[data-move=rate\],\[data-move=repeat\]\)\{[^}]*white-space:nowrap/);
});
