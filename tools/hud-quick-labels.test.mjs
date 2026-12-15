import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { quickPresentation, createHUD } from '../docs/fpv_hud.js';

const states = new Map();
const host = { querySelector(selector) { return states.get(selector); } };
const control = (pressed, textContent = '') => ({
  textContent, getAttribute: name => name === 'aria-pressed' ? String(pressed) : null
});
const doc = { getElementById: id => id === 'btoon' ? states.get('toon') : null };
states.set('.fpv-events .posture', control(false, '↧ 蹲下　C'));
states.set('.fpv-events .avatar', control(false));
states.set('.fpv-events .dog-view', control(false));
states.set('.fpv-input .footstep', control(false));
states.set('toon', control(false));
let labels = quickPresentation(host, doc);
assert.equal(labels.posture.label, '蹲下');
assert.equal(labels.avatar.label, '第三人稱');
assert.equal(labels.footstep.label, '腳步聲關');
assert.equal(labels.dog.label, '狗狗視角');
assert.equal(labels.toon.label, '動畫風關');
states.set('.fpv-events .posture', control(false, '↥ 站起　C'));
for (const key of ['.fpv-events .avatar', '.fpv-events .dog-view', '.fpv-input .footstep', 'toon']) states.set(key, control(true));
labels = quickPresentation(host, doc);
assert.deepEqual(labels.posture, { label:'站起', pressed:true });
assert.deepEqual(labels.avatar, { label:'第一人稱', pressed:true });
assert.deepEqual(labels.footstep, { label:'腳步聲開', pressed:true });
assert.deepEqual(labels.dog, { label:'退出狗狗視角', pressed:true });
assert.deepEqual(labels.toon, { label:'動畫風開', pressed:true });
assert.equal(labels.exit.label, '退出');
assert.equal(labels.tv.label, '坐下看電視');

let markup = '';
const root = { setAttribute() {}, querySelector() { return {}; }, addEventListener() {}, set innerHTML(value) { markup = value; } };
globalThis.document = { documentElement:{ classList:{ contains:() => true } }, createElement:() => root };
createHUD({ host:{ append() {} } });
for (const action of ['posture','avatar','footstep','exit','dog','tv','toon']) {
  assert.match(markup, new RegExp('data-action="' + action + '"[^>]*>.*?quick-icon.*?quick-label'));
}
assert.match(markup, /quick-icon svg\{width:32px;height:32px\}/);
assert.match(markup, /font:600 18px\/1.2/);
assert.match(markup, /repeat\(4,minmax\(0,1fr\)\)/);
assert.match(markup, /\(min-width:0px\) and \(max-width:600px\) and \(orientation:portrait\)/);
assert.match(markup, /\+ 170px\)!important/);
assert.match(markup, /\.fpv-input \.hint\{bottom:-25px/);
assert.match(markup, /quick-label,\.fpv-input \.hint\{[^}]*background:rgba\(30,22,18,\.82\)/);
assert.match(markup, /\(orientation:landscape\) and \(max-height:600px\) and \(min-width:0px\)/);
const source = readFileSync(new URL('../docs/fpv_events.js', import.meta.url), 'utf8');
assert.match(source, /crouched \? '↥ 站起/);
assert.match(source, /enabled \? '👤　第一人稱/);
console.log('HUD quick labels and touch layout checks passed');
