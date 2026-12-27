import test from 'node:test';
import assert from 'node:assert/strict';
import {unlockJuiceAudio,juiceMotor} from './juice_audio.js';
import {setClock} from './jrt_voice.js';

test('a user gesture resumes audio before the motor starts, respecting mute and quiet hours',async()=>{
 let enabled=true,created=0,resumed=0,tones=0;
 const doc={hidden:false,querySelector:()=>({getAttribute:()=>String(enabled)})};
 const old=globalThis.document;globalThis.document=doc;
 const node=()=>({connect(n){return n},frequency:{value:0},gain:{setValueAtTime(){},exponentialRampToValueAtTime(){}},start(){tones++},stop(){}});
 class Audio {
  constructor(){created++;this.state='suspended';this.currentTime=0;this.destination={};}
  resume(){resumed++;this.state='running';return Promise.resolve();}
  createOscillator(){return node()} createGain(){return node()} createBiquadFilter(){return node()}
 }
 try{
  setClock(()=>new Date('2026-12-27T15:30:00+08:00'));
  juiceMotor(true);assert.equal(created,0);
  enabled=false;assert.equal(unlockJuiceAudio({AudioContext:Audio,document:doc}),null);
  enabled=true;
  const ctx=unlockJuiceAudio({AudioContext:Audio,document:doc});
  assert.equal(created,1);assert.equal(resumed,1);assert.equal(ctx.state,'running');
  juiceMotor(true);assert.equal(tones,1);
  ctx.currentTime=1;enabled=false;juiceMotor(true);assert.equal(tones,1);
  enabled=true;setClock(()=>new Date('2026-12-27T21:00:00+08:00'));juiceMotor(true);assert.equal(tones,1);
  setClock(()=>new Date('2026-12-28T06:00:00+08:00'));doc.hidden=true;juiceMotor(true);assert.equal(tones,1);
 }finally{globalThis.document=old;setClock();}
});
