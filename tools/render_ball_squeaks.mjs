// Offline listening evidence using the same samples as the Web Audio source.
import {renderSqueak} from '../docs/ball_squeak_audio.js';
import {writeFileSync} from 'node:fs';
const out=process.argv[2];
if(!out)throw Error('Usage: node tools/render_ball_squeaks.mjs OUTPUT.wav');
const rate=48000,a=renderSqueak(0,rate),b=renderSqueak(1,rate),gap=Math.round(.42*rate);
const samples=new Float32Array(a.length+b.length+gap);
samples.set(a);samples.set(b,a.length+gap);
const w=Buffer.alloc(44+samples.length*2);
w.write('RIFF');w.writeUInt32LE(w.length-8,4);w.write('WAVEfmt ',8);
w.writeUInt32LE(16,16);w.writeUInt16LE(1,20);w.writeUInt16LE(1,22);
w.writeUInt32LE(rate,24);w.writeUInt32LE(rate*2,28);w.writeUInt16LE(2,32);
w.writeUInt16LE(16,34);w.write('data',36);w.writeUInt32LE(samples.length*2,40);
samples.forEach((v,i)=>w.writeInt16LE(Math.round(v*32767),44+2*i));
writeFileSync(out,w);
