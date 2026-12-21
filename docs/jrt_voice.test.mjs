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
  const node=()=>({frequency:param,gain:param,connect:dest=>dest,start:t=>starts.push(t),stop:t=>stops.push(t)});
  globalThis.document={...target,hidden:false,createElement:()=>button};
  globalThis.window={...target,AudioContext:class{
    constructor(){this.state='running';this.sampleRate=44100;this.currentTime=0}
    resume(){} close(){} createGain(){return node()} createBiquadFilter(){return node()}
    createOscillator(){return node()} createBufferSource(){return node()}
    createBuffer(_,n){return {getChannelData:()=>new Float32Array(n)}}
  }};
  try{
    for(const [action,hz,count] of [['invite',235,4],['chase',265,2],['squeak',810,2],['pant',95,4]]){
      const dispose=installVoice({append(){}});
      document.hidden=false;await events.click();
      events['home3d:dog-cue']({detail:{id:'狗-1',action}});
      assert.equal(starts.length,count);assert.equal(pitch[0],hz);
      dispose();starts.length=0;pitch.length=0;
    }
    for(const i of [1,2]){
      const dispose=installVoice({append(){}});
      starts.length=0;pitch.length=0;
      const bark=()=>events['home3d:dog-cue']({detail:{id:'狗-'+i,action:'call'}});
      document.hidden=false;bark();assert.equal(starts.length,0);
      await events.click();bark();bark();
      assert.equal(starts.length,2*i);
      assert.equal(pitch[0],i===1?210:210*1.32);
      document.hidden=true;events.visibilitychange();assert.equal(stops.at(-1),undefined);
      dispose();
    }
  }finally{delete globalThis.window;delete globalThis.document}
});
