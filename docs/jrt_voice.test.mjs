import test from 'node:test';
import assert from 'node:assert/strict';
import { installVoice } from './jrt_voice.js';

test('adds opt-in toggle and dispose removes it and listeners', () => {
  const listeners = new Map();
  const buttonListeners = new Map();
  const button = { attrs: {}, setAttribute(k,v){this.attrs[k]=v}, addEventListener(k,v){buttonListeners.set(k,v)}, removeEventListener(){} , remove(){this.removed=true} };
  globalThis.document = { hidden:false, createElement(){return button}, addEventListener(k,v){listeners.set(`d:${k}`,v)}, removeEventListener(k){listeners.delete(`d:${k}`)} };
  globalThis.window = { addEventListener(k,v){listeners.set(k,v)}, removeEventListener(k){listeners.delete(k)} };
  const menu = { append(el){this.child=el} };
  const dispose = installVoice(menu);
  assert.equal(menu.child, button);
  assert.equal(button.attrs['aria-pressed'], 'false');
  assert.ok(listeners.has('home3d:dog-cue'));
  dispose();
  assert.equal(button.removed, true);
  assert.equal(listeners.size, 0);
  delete globalThis.document; delete globalThis.window;
});
