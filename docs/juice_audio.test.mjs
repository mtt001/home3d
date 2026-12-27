import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {unlockJuiceAudio,juiceMotor} from './juice_audio.js';
import {setClock} from './jrt_voice.js';

test('the activity button and typed submit unlock within their gesture handlers',()=>{
 const source=readFileSync(new URL('./nl_command.js',import.meta.url),'utf8');
 assert.match(source,/installActivities\(ctx,dock,text=>\{[\s\S]*?steps\.some\(s=>s\.kind==='juice'\)\)unlockJuiceAudio\(\);[\s\S]*?plans\.go/);
 assert.match(source,/panel\.onsubmit=e=>\{[\s\S]*?果汁[\s\S]*?unlockJuiceAudio\(\);/);
});

test('a user gesture resumes audio before the motor starts, respecting mute and quiet hours',async()=>{
 let enabled=true,created=0,resumed=0,tones=0,stopped=0;
 const doc={hidden:false,querySelector:()=>({getAttribute:()=>String(enabled)})};
 const old=globalThis.document;globalThis.document=doc;
 const node=()=>({connect(n){return n},frequency:{value:0,setValueAtTime(){},exponentialRampToValueAtTime(){}},Q:{},gain:{setValueAtTime(){},exponentialRampToValueAtTime(){},linearRampToValueAtTime(){}},start(){tones++},stop(){stopped++}});
 class Audio {
  constructor(){created++;this.state='suspended';this.currentTime=0;this.destination={};}
  resume(){resumed++;this.state='running';return Promise.resolve();}
  createOscillator(){return node()} createGain(){return node()} createBiquadFilter(){return node()}
  createBufferSource(){return node()} createBuffer(){return {getChannelData:()=>new Float32Array(4)}}
 }
 try{
  setClock(()=>new Date('2026-12-27T15:30:00+08:00'));
  juiceMotor(true);assert.equal(created,0);
  enabled=false;assert.equal(unlockJuiceAudio({AudioContext:Audio,document:doc}),null);
  enabled=true;
  const ctx=unlockJuiceAudio({AudioContext:Audio,document:doc});
  assert.equal(created,1);assert.equal(resumed,1);assert.equal(ctx.state,'running');
  juiceMotor(true);juiceMotor(true);
  const voices=tones;assert.ok(voices>1);assert.equal(stopped,0,'one steady motor, not a row of pulses');
  juiceMotor(false);assert.equal(stopped,voices);
  juiceMotor(true);assert.equal(tones,2*voices);
  enabled=false;juiceMotor(true);assert.equal(stopped,2*voices,'muting stops it at once');
  enabled=true;setClock(()=>new Date('2026-12-27T21:00:00+08:00'));juiceMotor(true);assert.equal(tones,2*voices);
  setClock(()=>new Date('2026-12-28T06:00:00+08:00'));doc.hidden=true;juiceMotor(true);assert.equal(tones,2*voices);
  doc.hidden=false;juiceMotor(true);await new Promise(r=>setTimeout(r,400));
  assert.equal(stopped,3*voices,'silent when the frames stop');
 }finally{globalThis.document=old;setClock();}
});
