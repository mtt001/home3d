import test from 'node:test';
import assert from 'node:assert/strict';
import { installVoice } from './jrt_voice.js';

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
