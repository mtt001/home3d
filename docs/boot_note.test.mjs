import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');
function setup(){
  const note={textContent:'正在載入房間…',dataset:{}},root={dataset:{}};
  const listeners={},timers=[];let changed;
  const window={};
  vm.runInNewContext(read('./boot_note.js'),{window,
    document:{documentElement:root,querySelector:()=>note},
    MutationObserver:class{constructor(f){changed=f;}observe(){}},
    setTimeout:f=>timers.push(f),clearTimeout(){},
    addEventListener:(type,f)=>{listeners[type]=f;}});
  return {note,root,window,fail:(target,message)=>listeners.error({target,message}),
    ready(){root.dataset.home3dReady='true';changed();},slow:()=>timers.forEach(f=>f())};
}

test('the note names the stage that was reached',()=>{
  const s=setup();assert.equal(s.note.textContent,'正在載入房間…');
  s.ready();assert.equal(s.note.textContent,'正在準備畫面…');
  s.slow();assert.equal(s.note.textContent,'正在準備畫面…（仍在準備，請稍候）');
});

test('a module that cannot load or a script error is said plainly and stays',()=>{
  for(const target of ['window','script']){
    const s=setup();s.fail(target==='window'?s.window:{tagName:'SCRIPT'});
    assert.match(s.note.textContent,/載入失敗/);assert.ok('failed' in s.note.dataset);
    s.ready();s.slow();assert.match(s.note.textContent,/載入失敗/);
  }
});

test('a broken picture and errors after the first frame do not claim failure',()=>{
  const s=setup();s.fail({tagName:'IMG'});assert.equal(s.note.textContent,'正在載入房間…');
  s.fail(s.window,'ResizeObserver loop completed with undelivered notifications.');
  assert.equal(s.note.textContent,'正在載入房間…');
  s.root.dataset.home3dDrawn='true';s.fail(s.window);
  assert.equal(s.note.textContent,'正在載入房間…');
});

test('the note stays until a frame is drawn and nothing else covers it',()=>{
  const css=read('./indoor_ui.css');
  assert.doesNotMatch(css,/data-home3d-ready\] \.home-boot/);
  assert.doesNotMatch(css,/data-status=loading\] \.home-boot/);
  assert.match(css,/html:not\(\[data-home3d-drawn\]\) #stage :is\(\.home-status,\.command-stack\)\{display:none\}/);
  assert.match(read('./index.html'),/class="home-boot"[^\n]*\n\s*<script src="boot_note\.js">/);
});

test('the page marks the first picture only after a frame that was drawn',()=>{
  // Held frames return before the mark.
  assert.match(read('./index.html'),/compileGate\(scene,camera[^\n]*\)return;[\s\S]*?\n  firstPicture\(\);\n\}/);
});
