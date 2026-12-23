import test from 'node:test';
import assert from 'node:assert/strict';
import { installVoice, setClock, quietHours } from './jrt_voice.js';

// Daytime unless a test says otherwise: barks are silent 21:00–06:00 (owner 12/21).
setClock(() => new Date(Date.UTC(2026, 11, 21, 12 - 8, 0)));

test('adds a default-on toggle and dispose removes it and listeners', () => {
  const listeners = new Map();
  const buttonListeners = new Map();
  const button = { attrs: {}, setAttribute(k,v){this.attrs[k]=v}, addEventListener(k,v){buttonListeners.set(k,v)}, removeEventListener(){} , remove(){this.removed=true} };
  globalThis.document = { hidden:false, createElement(){return button}, addEventListener(k,v){listeners.set(`d:${k}`,v)}, removeEventListener(k){listeners.delete(`d:${k}`)} };
  globalThis.window = { addEventListener(k,v){listeners.set(k,v)}, removeEventListener(k){listeners.delete(k)} };
  const menu = { append(el){this.child=el} };
  const dispose = installVoice(menu);
  assert.equal(menu.child, button);
  assert.equal(button.attrs['aria-pressed'], 'true');
  assert.ok(listeners.has('home3d:dog-cue'));
  dispose();
  assert.equal(button.removed, true);
  assert.equal(listeners.size, 0);
  delete globalThis.document; delete globalThis.window;
});

test('no autoplay, individual bark bursts and visibility cut-off',async()=>{
  const events={},pitch=[],starts=[],stops=[];
  const button={setAttribute(){},addEventListener:(k,v)=>events[k]=v,removeEventListener(){},remove(){}};
  const target={addEventListener:(k,v)=>events[k]=v,removeEventListener(){}};
  const param={setValueAtTime:v=>pitch.push(v),exponentialRampToValueAtTime(){}};
  const node=()=>({frequency:param,gain:param,Q:param,connect:dest=>dest,start:t=>starts.push(t),stop:t=>stops.push(t)});
  globalThis.document={...target,hidden:false,createElement:()=>button};
  globalThis.window={...target,AudioContext:class{
    constructor(){this.state='running';this.sampleRate=44100;this.currentTime=0}
    resume(){} close(){} createGain(){return node()} createBiquadFilter(){return node()}
    createOscillator(){return node()} createBufferSource(){return node()} createWaveShaper(){return node()}
    createBuffer(_,n){return {getChannelData:()=>new Float32Array(n)}}
  }};
  try{
    for(const [action,hz,count] of [['invite',[400,480],6],['chase',[400,480],3],['squeak',[810,810],2],['pant',[95,95],4]]){
      const dispose=installVoice({append(){}});
      document.hidden=false;await events.click();
      events['home3d:dog-cue']({detail:{id:'狗-1',action}});
      assert.equal(starts.length,count,action);assert.ok(pitch[0]>=hz[0]&&pitch[0]<=hz[1],action+' '+pitch[0]);
      dispose();starts.length=0;pitch.length=0;
    }
    for(const i of [1,2]){
      const dispose=installVoice({append(){}});
      starts.length=0;pitch.length=0;
      const bark=()=>events['home3d:dog-cue']({detail:{id:'狗-'+i,action:'call'}});
      document.hidden=false;bark();assert.equal(starts.length,0);
      await events.click();bark();bark();
      assert.equal(starts.length,3*i);
      const lo=560*.78*.95*(i===2?1.18:1),hi=560*.78*1.05*(i===2?1.18:1);
      assert.ok(pitch[0]>=lo-.01&&pitch[0]<=hi+.01,String(pitch[0]));
      document.hidden=true;events.visibilitychange();assert.equal(stops.at(-1),undefined);
      dispose();
    }
  }finally{delete globalThis.window;delete globalThis.document}
});

test('瑪吉叫 plays three yaps and reports why when it cannot', async () => {
  const events = {}, starts = [];
  const button = { setAttribute(){}, addEventListener:(k,v)=>events['b:'+k]=v, removeEventListener(){}, remove(){} };
  const target = { addEventListener:(k,v)=>events[k]=v, removeEventListener(){} };
  const param = { setValueAtTime(){}, exponentialRampToValueAtTime(){} };
  const node = () => ({ frequency:param, gain:param, Q:param, connect:d=>d, start:t=>starts.push(t), stop(){} });
  globalThis.document = { ...target, hidden:false, createElement:()=>({ ...button }) };
  globalThis.window = { ...target, AudioContext:class {
    constructor(){ this.state='running'; this.sampleRate=44100; this.currentTime=0; }
    resume(){} close(){} createGain(){return node()} createBiquadFilter(){return node()} createOscillator(){return node()}
    createBufferSource(){return node()} createWaveShaper(){return node()} createBuffer(_,n){return {getChannelData:()=>new Float32Array(n)}}
  }};
  try {
    const dispose = installVoice({ append(){} });
    const before = { played:true, reason:'' };
    events['home3d:dog-cue']({ detail:{ id:'狗-1', action:'bark', result:before } });
    assert.equal(before.played, false); assert.match(before.reason, /點一下畫面/);
    await events.pointerup();
    const after = { played:false, reason:'' };
    events['home3d:dog-cue']({ detail:{ id:'狗-1', action:'bark', result:after } });
    assert.equal(after.played, true); assert.equal(starts.length, 9);
    dispose();
  } finally { delete globalThis.window; delete globalThis.document; }
});

test('a loaded CC0 recording plays as separate barks, pitched up for 莎拉 (owner 12/21)', async () => {
  const events = {}, plays = [], fetched = [];
  const button = { setAttribute(){}, addEventListener:(k,v)=>events['b:'+k]=v, removeEventListener(){}, remove(){} };
  const target = { addEventListener:(k,v)=>events[k]=v, removeEventListener(){} };
  const param = { value:1, setValueAtTime(){}, exponentialRampToValueAtTime(){}, linearRampToValueAtTime(){} };
  const node = () => ({ frequency:param, gain:{...param}, Q:param, playbackRate:{ value:1 }, connect:d=>d, start(t, at, len){ plays.push({ t, at, len, rate:this.playbackRate.value, buffer:this.buffer }); }, stop(){} });
  const decoded = { duration:2.04 };
  globalThis.document = { ...target, hidden:false, createElement:()=>button };
  globalThis.window = { ...target, AudioContext:class {
    constructor(){ this.state='running'; this.sampleRate=44100; this.currentTime=0; this.destination={}; }
    resume(){} close(){} createGain(){return node()} createBiquadFilter(){return node()} createOscillator(){return node()}
    createBufferSource(){return node()} createWaveShaper(){return node()} createBuffer(_,n){return {getChannelData:()=>new Float32Array(n)}}
    decodeAudioData(data, ok){ ok(decoded); }
  } };
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url) => { fetched.push(String(url)); return { ok:true, arrayBuffer: async () => new ArrayBuffer(8) }; };
  try {
    const dispose = installVoice({ append(){} });
    await events.pointerup?.(); await events.click?.();
    await new Promise((r) => setTimeout(r, 0));
    assert.match(fetched[0], /assets\/dog_bark\.mp3$/);
    events['home3d:dog-cue']({ detail:{ id:'狗-1', action:'bark' } });
    assert.equal(plays.length, 3);
    assert.ok(plays.every((p) => p.buffer === decoded && p.len > .15 && p.len < .3 && p.rate <= 1 && p.rate > .85));
    assert.equal(new Set(plays.map((p) => p.at)).size, 3, 'three different barks');
    plays.length = 0;
    events['home3d:dog-cue']({ detail:{ id:'狗-2', action:'bark' } });
    assert.ok(plays[0].rate > 1.1, '莎拉 is higher');
    dispose();
  } finally { globalThis.fetch = realFetch; delete globalThis.window; delete globalThis.document; }
});

test('quiet hours 21:00–06:00: every bark stays silent with a reason, test button included (owner 12/21)', async () => {
  assert.equal(quietHours(new Date(Date.UTC(2026, 11, 21, 20 - 8, 59))), false);
  assert.equal(quietHours(new Date(Date.UTC(2026, 11, 21, 21 - 8, 0))), true);
  assert.equal(quietHours(new Date(Date.UTC(2026, 11, 22, 3 - 8, 0))), true);
  assert.equal(quietHours(new Date(Date.UTC(2026, 11, 22, 6 - 8, 0))), false);
  const events = {}, starts = [];
  const button = { setAttribute(){}, addEventListener:(k,v)=>events['b:'+k]=v, removeEventListener(){}, remove(){}, textContent:'' };
  const target = { addEventListener:(k,v)=>events[k]=v, removeEventListener(){} };
  const param = { value:1, setValueAtTime(){}, exponentialRampToValueAtTime(){}, linearRampToValueAtTime(){} };
  const node = () => ({ frequency:param, gain:{...param}, Q:param, playbackRate:{value:1}, connect:d=>d, start:t=>starts.push(t), stop(){} });
  globalThis.document = { ...target, hidden:false, createElement:()=>({...button}) };
  globalThis.window = { ...target, AudioContext:class {
    constructor(){ this.state='running'; this.sampleRate=44100; this.currentTime=0; this.destination={}; }
    resume(){} close(){} createGain(){return node()} createBiquadFilter(){return node()} createOscillator(){return node()}
    createBufferSource(){return node()} createWaveShaper(){return node()} createBuffer(_,n){return {getChannelData:()=>new Float32Array(n)}}
  } };
  setClock(() => new Date(Date.UTC(2026, 11, 21, 22 - 8, 30)));
  try {
    const dispose = installVoice({ append(){} });
    await events.click();
    const detail = { id:'狗-1', action:'bark', result:{} };
    events['home3d:dog-cue']({ detail });
    assert.equal(detail.result.played, false); assert.match(detail.result.reason, /安靜時間/);
    assert.equal(starts.length, 0);
    const manual = { id:'狗-1', action:'bark', manual:true, result:{} };
    events['home3d:dog-cue']({ detail:manual });
    assert.equal(manual.result.played, false, 'even the test button stays quiet'); assert.equal(starts.length, 0);
    dispose();
  } finally { setClock(() => new Date(Date.UTC(2026, 11, 21, 12 - 8, 0))); delete globalThis.window; delete globalThis.document; }
});

test('growl, grunt and whine clips play for tug, petting and waiting; 莎拉 is higher (owner 12/21)', async () => {
  const events = {}, plays = [];
  const button = { setAttribute(){}, addEventListener:(k,v)=>events['b:'+k]=v, removeEventListener(){}, remove(){} };
  const target = { addEventListener:(k,v)=>events[k]=v, removeEventListener(){} };
  const node = () => ({ gain:{ value:1 }, playbackRate:{ value:1 }, connect:d=>d, stop(){}, start(t, at, len){ plays.push({ at, len, rate:this.playbackRate.value, buffer:this.buffer }); } });
  globalThis.document = { ...target, hidden:false, createElement:()=>({...button}) };
  globalThis.window = { ...target, AudioContext:class {
    constructor(){ this.state='running'; this.currentTime=0; this.destination={}; }
    resume(){} close(){} createGain(){return node()} createBufferSource(){return node()}
    decodeAudioData(data, ok){ ok(data.file); }
  } };
  const realFetch = globalThis.fetch, realNow = performance.now;
  let now = 0; performance.now = () => now += 1000;
  globalThis.fetch = async (url) => ({ ok:true, arrayBuffer: async () => ({ file:String(url).split('/').pop() }) });
  try {
    const dispose = installVoice({ append(){} });
    await events.click();
    await new Promise((r) => setTimeout(r, 5));
    const cue = (id, action) => events['home3d:dog-cue']({ detail:{ id, action } });
    for (const action of ['tug', 'pet', 'ready']) cue('狗-1', action);
    cue('狗-2', 'tug');
    assert.equal(plays.length, 4, 'one clip per cue');
    assert.ok(plays.every((p) => p.buffer === 'dog_voices.mp3' && p.at + p.len <= 3.5));
    assert.equal(new Set(plays.slice(0, 3).map((p) => p.at)).size, 3, 'three different sounds');
    assert.ok(plays[3].rate > plays[0].rate);
    plays.length = 0; cue('狗-1', 'bark');
    assert.ok(plays.length === 3 && plays.every((p) => p.buffer === 'dog_bark.mp3'), 'barks keep the bark recording');
    plays.length = 0; setClock(() => new Date(Date.UTC(2026, 11, 21, 23 - 8, 0)));
    for (const action of ['tug', 'pet', 'ready']) cue('狗-1', action);
    assert.equal(plays.length, 0, 'quiet hours cover the new sounds');
    dispose();
  } finally { setClock(() => new Date(Date.UTC(2026, 11, 21, 12 - 8, 0))); performance.now = realNow; globalThis.fetch = realFetch; delete globalThis.window; delete globalThis.document; }
});
