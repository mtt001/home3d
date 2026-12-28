import {heard} from './sound_log.js';

// Deterministic rubber reed and a little air. The second squeeze changes pitch and flutter.
export function renderSqueak(variant,rate){
  const n=Math.round(rate*.23), data=new Float32Array(n);
  let phase=0,noise=12345+variant;
  for(let i=0;i<n;i++){
    const t=i/rate, rise=Math.min(1,t/.06), fall=Math.max(0,Math.min(1,(t-.12)/.11));
    const f=(900+1400*rise)*(1-.54*fall)*(1+.045*Math.sin(t*(245+variant*19)));
    phase+=2*Math.PI*f/rate;
    noise=(Math.imul(noise,1664525)+1013904223)>>>0;
    const env=Math.min(1,t/.009)*Math.min(1,(.23-t)/.04)*(1-.65*fall);
    data[i]=.22*env*(Math.sin(phase)+.22*Math.sin(2*phase)+(.025+.18*fall)*(noise/2147483648-1));
  }
  return data;
}
export function squeakSound(ctx,out=ctx.destination,variant=0,log=false){
  const data=renderSqueak(variant,ctx.sampleRate), buffer=ctx.createBuffer(1,data.length,ctx.sampleRate);
  buffer.getChannelData(0).set(data);
  const source=ctx.createBufferSource();source.buffer=buffer;source.connect(out);source.start();
  if(log)heard('ball-squeak');
  return source;
}
