#!/usr/bin/env node
import assert from 'node:assert/strict';
import { createVoiceTour, TOUR_SEGMENTS, chooseVoice } from '../docs/voice_tour.js';

class FakeElement {
  constructor(ownerDocument) { this.ownerDocument = ownerDocument; this.children = []; this.listeners = {}; this.attributes = {}; this.value = ''; this.textContent = ''; }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = nodes; }
  addEventListener(name, callback) { this.listeners[name] = callback; }
  setAttribute(name, value) { this.attributes[name] = value; }
  click() { this.listeners.click?.(); }
  change() { this.listeners.change?.(); }
}
const document = { createElement() { return new FakeElement(document); } };
const host = new FakeElement(document);
const spoken = [];
class Utterance { constructor(text) { this.text = text; } }
const speech = {
  paused: false, speaking: false,
  voices: [
    { name: 'Remote zh-TW', lang: 'zh-TW', localService: false },
    { name: 'Local zh-TW', lang: 'zh-TW', localService: true },
  ],
  getVoices() { return this.voices; },
  speak(utterance) { spoken.push(utterance); this.speaking = true; },
  cancel() { this.speaking = false; this.paused = false; },
  pause() { this.paused = true; }, resume() { this.paused = false; },
};
const tour = createVoiceTour({ host, speech, Utterance });
const [details] = host.children;
const content = details.children[1];
const picker = content.children[1].children[0];
const [play, pause, resume, replay] = content.children[2].children;
const subtitle = content.children[3];
assert.equal(details.open, undefined, 'tour must remain opt-in until the user opens it');
assert.equal(subtitle.textContent, TOUR_SEGMENTS[0].text, 'initial subtitle matches the selected narration');
assert.equal(chooseVoice(speech.voices).name, 'Local zh-TW', 'local Traditional Chinese voice is preferred');
assert.equal(chooseVoice([{ name: 'English', lang: 'en-US', localService: true }]), null, 'do not force a non-Chinese voice for Chinese narration');
picker.value = 'dining'; picker.change();
assert.equal(subtitle.textContent, TOUR_SEGMENTS[2].text, 'segment selection updates the exact subtitle');
play.click();
assert.equal(spoken.at(-1).text, subtitle.textContent, 'spoken text and subtitle are identical');
assert.equal(spoken.at(-1).voice.name, 'Local zh-TW');
assert.equal(spoken.at(-1).lang, 'zh-TW');
spoken.at(-1).onend();
assert.equal(subtitle.textContent, TOUR_SEGMENTS[3].text, 'playback continues to the next segment');
assert.equal(spoken.at(-1).text, subtitle.textContent, 'each following segment keeps matching subtitles');
pause.click(); assert.equal(speech.paused, true, 'pause control pauses speech');
resume.click(); assert.equal(speech.paused, false, 'resume control resumes speech');
replay.click(); assert.equal(spoken.at(-1).text, subtitle.textContent, 'replay repeats the current segment');
speech.speaking = false;
tour.destroy(); assert.equal(host.children.length, 0, 'destroy removes the module UI');
const fallbackHost = new FakeElement(document);
createVoiceTour({ host: fallbackHost, speech: null, Utterance: undefined });
const fallbackContent = fallbackHost.children[0].children[1];
fallbackContent.children[2].children[0].click();
assert.match(fallbackContent.children[4].textContent, /仍可閱讀/, 'reading remains available without speech support');
console.log('voice tour unit checks passed');
