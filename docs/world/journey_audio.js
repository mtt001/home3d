// All sounds are synthesized locally. No audio context is created until enabled.
export function createJourneyAudio(){
  let ctx=null,master=null,street=null,noise=null,enabled=false,lastStep=null,lastType=null,lastSound=-Infinity;
  let bell=false,passing=false,nextBird=0;
  function prepare(){
    const Audio=globalThis.AudioContext??globalThis.webkitAudioContext;
    if(!Audio)return false;
    ctx=new Audio();master=ctx.createGain();master.gain.value=0;master.connect(ctx.destination);
    noise=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*2),ctx.sampleRate);
    const samples=noise.getChannelData(0);let seed=173;
    for(let i=0;i<samples.length;i++){seed=(seed*16807)%2147483647;samples[i]=(seed/2147483647)*2-1;}
    const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter();
    source.buffer=noise;source.loop=true;filter.type='lowpass';filter.frequency.value=420;
    street=ctx.createGain();street.gain.value=0;source.connect(filter);filter.connect(street);street.connect(master);source.start();
    return true;
  }
  function burst(type,frequency,volume,duration){
    const now=ctx.currentTime,g=ctx.createGain(),filter=ctx.createBiquadFilter();
    filter.type='bandpass';filter.frequency.value=frequency;filter.Q.value=.7;
    g.gain.setValueAtTime(.0001,now);g.gain.exponentialRampToValueAtTime(volume,now+.012);
    g.gain.exponentialRampToValueAtTime(.0001,now+duration);
    let source;
    if(type==='noise'){source=ctx.createBufferSource();source.buffer=noise;source.connect(filter);}
    else{source=ctx.createOscillator();source.type='sine';source.frequency.value=frequency;source.connect(filter);}
    filter.connect(g);g.connect(master);source.start(now);source.stop(now+duration+.02);
    source.onended=()=>{source.disconnect();filter.disconnect();g.disconnect();};
  }
  async function toggle(){
    if(enabled){mute();return false;}
    try{
      if(!ctx&&!prepare())return false;
      await ctx.resume();enabled=true;lastStep=null;lastType=null;lastSound=-Infinity;
      master.gain.setTargetAtTime(.55,ctx.currentTime,.05);return true;
    }catch{return false;}
  }
  function mute(){
    bell=passing=false;nextBird=0;
    enabled=false;lastStep=null;lastType=null;
    if(ctx){master.gain.setTargetAtTime(0,ctx.currentTime,.04);street.gain.setTargetAtTime(0,ctx.currentTime,.1);}
  }
  function update(s, gait){
    if(!enabled||!ctx)return;
    const now=ctx.currentTime;
    street.gain.setTargetAtTime(s.playing&&s.type==='outdoor-route' ? .075 : 0,now,.25);
    if(s.neighbourhood&&s.playing){
      // Edge-trigger the collar and passing engine. Hysteresis keeps a
      // stopped scooter from retriggering at the edge of earshot.
      if((s.friend||s.sniff)&&!bell){
        burst('tone',2430,.033,.16);burst('tone',3250,.023,.21);
      }
      bell=s.friend||s.sniff;
      if(s.scooter<9&&!passing){
        passing=true;
        burst('noise',310,.14,1.65);burst('tone',98,.046,1.4);
      }
      if(s.scooter>14)passing=false;
      if(s.park&&now>=nextBird){
        nextBird=now+5.8;
        burst('tone',2650,.024,.17);burst('tone',3190,.019,.27);
      }
    }else{bell=passing=false;}
    const step=Math.floor(s.walkDistance/65);
    // Match the skinned avatar's actual touchdown. With a hidden or
    // unloaded avatar the original distance-based sound still works.
    const touchdown = gait?.tracked ? Boolean(gait.contact) : step !== lastStep;
    if(s.playing&&s.moving&&lastStep!==null&&touchdown&&Math.abs(step-lastStep)<=5&&now-lastSound>.12){
      burst('noise',180,.22,.095);lastSound=now;
      if(s.type==='outdoor-route'){
        burst('tone',1900+(step%2)*260,.045,.085);
        if(step%4===0)burst('noise',720,.035,.19);
      }
    }
    if(s.playing&&s.type==='lift-open'&&lastType!=='lift-open'){
      burst('tone',880,.18,.45);burst('tone',1320,.06,.4);
    }
    lastStep=step;lastType=s.type;
  }
  return {toggle,mute,update,get enabled(){return enabled;},dispose(){mute();ctx?.close();ctx=null;}};
}
