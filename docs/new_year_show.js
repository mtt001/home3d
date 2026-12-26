// 跨年守夜: fireworks seen through the living-room window, their sound, and what the household does.
// Fetched only on New Year's Eve or after 「放煙火」. Plan cm; scene = (x-cx, height, y-cy).
// He and the dogs are moved only through the page's own public functions (一起看窗外, startScene).
import {LIVE,phaseOf,sinceMidnight,newYearNight} from './new_year_clock.js';
export {LIVE};
import {quietHours} from './jrt_voice.js';
import {heard} from './sound_log.js';
import {jrtVoiceOn} from './room_rain_audio.js';
import {load} from './adaptive_load.js';
import {unlockFireworks,closeFireworks,hasFireworksContext} from './new_year_audio.js';
import {ownerRequestActive} from './owner_life.js';

export const DEMO={countdown:10,length:65};
export const RISE=1.2,SLOTS=8,SPARKS=120,POOL=SLOTS*SPARKS*3+SLOTS;
export const perBurst=strain=>[SPARKS,80,48][strain]??48;
const COLOURS=[[1,.52,.08],[1,.08,.12],[.08,.38,1],[.12,1,.3],[.66,.12,1],[1,.22,.55]];
const rand=(k,n)=>{const v=Math.sin(k*127.1+n*311.7)*43758.5453;return v-Math.floor(v);};

/**
 * Launch time (s from midnight) of shell k; its burst is RISE later, the first one at 00:00.
 * Bursts are never closer than .5 s, so no second holds more than three flashes.
 */
export function launchAt(k,length,calm=false){
  if(calm)return -RISE+k*1.8;
  const finale=length-45,gap=.95,n=Math.floor(finale/gap);
  if(k<n)return -RISE+k*gap+(k?rand(k,1)*.3:0);
  return -RISE+n*gap+.3+(k-n)*.6;
}
export const lastLaunch=length=>length-3-RISE;
export const closeShot=t=>t>=8&&Math.floor(t/8)%2===1;

/** The rocket and the bang, into `dest`. */
export function fireworkSynth(ctx,dest=ctx.destination){
  const out=ctx.createGain();out.gain.value=.5;
  // Many bursts at once are held under full scale.
  const press=ctx.createDynamicsCompressor();
  press.threshold.value=-18;press.ratio.value=12;press.attack.value=.003;
  out.connect(press).connect(dest);
  const noise=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate);
  const d=noise.getChannelData(0);
  for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
  const live=new Set();
  function voice(source,at,peak,attack,length,filter){
    const gain=ctx.createGain(),t=ctx.currentTime+at;
    gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(peak,t+attack);
    gain.gain.exponentialRampToValueAtTime(.0001,t+length);
    if(filter)source.connect(filter).connect(gain);else source.connect(gain);
    gain.connect(out);
    live.add(source);source.onended=()=>live.delete(source);
    source.start(t);source.stop(t+length+.02);
  }
  function tone(type,from,to,at,peak,attack,length){
    const o=ctx.createOscillator(),t=ctx.currentTime+at;o.type=type;
    o.frequency.setValueAtTime(from,t);o.frequency.exponentialRampToValueAtTime(to,t+length);
    voice(o,at,peak,attack,length);
  }
  function hiss(type,frequency,at,peak,attack,length){
    const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter();
    source.buffer=noise;filter.type=type;filter.frequency.value=frequency;
    voice(source,at,peak,attack,length,filter);
  }
  return {
    live,
    silence(){for(const node of live){try{node.stop();}catch{}}live.clear();},
    launch:()=>tone('sine',520,1500,0,.035,.25,RISE),
    // The bang arrives after the light, as from across the valley; then the crackle.
    boom(){
      hiss('lowpass',420,.35,.45,.012,.9);tone('sine',90,38,.35,.3,.01,.6);
      for(let i=0;i<7;i++)hiss('highpass',3500,.8+i*.07+Math.random()*.04,.06,.003,.035);
    },
  };
}

/** The one place the quiet hours give way (owner 12/25): the fireworks, on New Year's night. */
export const fireworksMaySound=ms=>newYearNight(ms)&&sinceMidnight(ms)>=0&&sinceMidnight(ms)<LIVE.length;

export function createFireworkSound({win=globalThis.window,doc=globalThis.document,now=()=>Date.now()}={}){
  let ctx=null,synth=null,preview=false;
  const unlock=()=>{
    const AC=win?.AudioContext||win?.webkitAudioContext;if(!AC)return;
    try{
      if(!ctx){
        ctx=unlockFireworks(win);
        synth=fireworkSynth(ctx);
      }
      if(ctx.state!=='running')ctx.resume?.()?.catch?.(()=>{});
    }catch{ctx=null;}
  };
  const silence=()=>synth?.silence();
  const gestures=['pointerup','touchend','click','keydown'];
  const hidden=()=>{if(doc?.hidden)silence();};
  const onMute=()=>silence();
  const checkSound=()=>{if(!jrtVoiceOn(doc))silence();};
  for(const type of gestures)doc?.addEventListener?.(type,unlock,true);
  doc?.addEventListener?.('visibilitychange',hidden);
  doc?.addEventListener?.('click',checkSound);
  win?.addEventListener?.('mute',onMute);
  if(win?.navigator?.userActivation?.hasBeenActive)unlock();
  else if(hasFireworksContext(win))unlock();
  const allowed=()=>!doc?.hidden&&jrtVoiceOn(doc)&&(fireworksMaySound(now())||preview&&!quietHours(new Date(now())))&&ctx?.state==='running';
  const play=(name,key)=>{if(!ctx&&hasFireworksContext(win))unlock();if(!allowed()||synth.live.size>24)return false;synth[name]();heard(key);return true;};
  return {
    silence,
    setPreview(v){preview=v;},
    release(){silence();closeFireworks();ctx=null;synth=null;for(const type of gestures)doc?.removeEventListener?.(type,unlock,true);},
    tick:()=>false,
    launch:()=>play('launch','fw-launch'),
    boom:()=>play('boom','fw-boom'),
    dispose(){
      silence();
      for(const type of gestures)doc?.removeEventListener?.(type,unlock,true);
      doc?.removeEventListener?.('visibilitychange',hidden);
      doc?.removeEventListener?.('click',checkSound);
      win?.removeEventListener?.('mute',onMute);
      closeFireworks();ctx=null;
    },
  };
}

/** Two draw calls at most: one fixed set of points outside, one soft patch of light inside the window. */
export function createFireworks({T,scene,g,cx,cy,calm=false}){
  const at=new Float32Array(POOL*3),colour=new Float32Array(POOL*3);
  const geometry=new T.BufferGeometry();
  const positions=new T.BufferAttribute(at,3),colours=new T.BufferAttribute(colour,3);
  geometry.setAttribute('position',positions);geometry.setAttribute('color',colours);
  const sizes=new Float32Array(POOL).fill(calm?6:7),sizeAttr=new T.BufferAttribute(sizes,1);
  geometry.setAttribute('sparkSize',sizeAttr);
  const dot=new Uint8Array(16*16*4);
  for(let y=0;y<16;y++)for(let x=0;x<16;x++){
    const v=Math.max(0,1-Math.hypot(x-7.5,y-7.5)/7.5);
    dot.set([255,255,255,Math.round(255*Math.min(1,v*2))],(y*16+x)*4);
  }
  const map=new T.DataTexture(dot,16,16);map.needsUpdate=true;
  const material=new T.PointsMaterial({size:calm?6:7,sizeAttenuation:false,vertexColors:true,map,
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,fog:false});
  material.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float sparkSize;\n'+shader.vertexShader.replace('gl_PointSize = size;','gl_PointSize = sparkSize;');
  };
  const points=new T.Points(geometry,material);
  points.name='new-year-fireworks';points.frustumCulled=false;points.renderOrder=-1;
  points.userData.excludeFromAR=true;points.raycast=()=>{};
  // Out of the window and across the roofs. The object sits out there, so glass is drawn over it.
  const distance=20000,origin=g.plan(146,0),away=g.plan(146,-distance),ux=(g.plan(246,0).x-origin.x)/100,uz=(g.plan(246,0).y-origin.y)/100;
  const out={x:(away.x-origin.x)/distance,z:(away.y-origin.y)/distance};
  points.position.set(away.x-cx,9300,away.y-cy);
  scene.add(points);
  let glow=null,glowMap=null;
  if(!calm){
    const soft=new Uint8Array(32*32*4);
    for(let y=0;y<32;y++)for(let x=0;x<32;x++){
      const v=Math.max(0,1-Math.abs(x-15.5)/15.5)*Math.max(0,1-Math.abs(y-15.5)/15.5);
      soft.set([255,255,255,Math.round(255*v)],(y*32+x)*4);
    }
    glowMap=new T.DataTexture(soft,32,32);glowMap.needsUpdate=true;
    glow=new T.Mesh(new T.PlaneGeometry(260,200),new T.MeshBasicMaterial({map:glowMap,transparent:true,opacity:0,
      depthWrite:false,blending:T.AdditiveBlending,fog:false}));
    const spot=g.plan(130,80);
    glow.position.set(spot.x-cx,3,spot.y-cy);
    glow.rotation.set(-Math.PI/2,0,-Math.atan2(uz,ux));
    glow.name='new-year-glow';glow.userData.excludeFromAR=true;glow.raycast=()=>{};
    scene.add(glow);
  }
  // Fixed directions, spread evenly over a ball.
  const dirs=new Float32Array(SPARKS*3);
  for(let i=0;i<SPARKS;i++){
    // Scrambled, so that the first 48 of them are still a whole ball.
    const j=(i*47)%SPARKS,y=1-2*(j+.5)/SPARKS,r=Math.sqrt(1-y*y),a=j*2.399963;
    dirs.set([r*Math.cos(a),y,r*Math.sin(a)],i*3);
  }
  const slots=Array.from({length:SLOTS},()=>({on:false,t:0,x:0,y:0,z:0,c:0,r:0,n:0,burst:false}));
  const LIFE=calm?3.6:2.7;
  let next=0,glowAge=9;
  at.fill(0);
  function launch(k,age=0,close=false,wideScale=1){
    const s=slots[next++%SLOTS];
    // The strip of sky between the roofs and the top of the window, seen from render()'s camera: 21 to 27 degrees up.
    const wide=wideScale>1;
    const side=(close?1385:1000)+((k%4)-1.5)*(close?1700:950)+(rand(k,2)-.5)*250,depth=(rand(k,3)-.5)*500,
      height=(close?14200:9400)+rand(k,4)*(close?250:350);
    s.on=true;s.burst=false;s.t=age;s.c=Math.floor(rand(k,5)*COLOURS.length);
    s.r=(close?1300:2500)+rand(k,6)*(close?350:450);s.n=perBurst(load.strain);
    s.x=ux*side+out.x*depth;s.z=uz*side+out.z*depth;s.y=height-9300;
    s.wide=wide&&!close;
    if(s.wide){
      // Project the wide burst onto the clear upper pane, just outside the
      // sash. The distant roofs otherwise occlude the centre of the burst.
      const p=g.plan(153+(k%4-1.5)*4,-20);
      s.px=p.x-cx-points.position.x;s.pz=p.y-cy-points.position.z;
      s.py=198+rand(k,4)*3-points.position.y;s.pr=15+rand(k,6)*2;
    }
  }
  function step(dt,onBurst,directed=false){
    glowAge+=dt;
    for(let j=0;j<SLOTS;j++){
      const s=slots[j],shell=SLOTS*SPARKS*3+j;
      if(!s.on)continue;
      const projected=directed&&s.wide;
      const x=projected?s.px:s.x,y=projected?s.py:s.y,z=projected?s.pz:s.z,radiusBase=projected?s.pr:s.r;
      s.t+=dt;
      const a=s.t-RISE,col=COLOURS[s.c],r=col[0],gr=col[1],b=col[2];
      if(a<0){
        const u=s.t/RISE,k=calm?0:.55*u;
        sizes[shell]=projected?3:calm?6:7;
        at[shell*3]=x;at[shell*3+1]=y-(projected?12:3500)*(1-u)*(1-u);at[shell*3+2]=z;
        colour[shell*3]=k;colour[shell*3+1]=k*.8;colour[shell*3+2]=k*.55;
        continue;
      }
      colour[shell*3]=colour[shell*3+1]=colour[shell*3+2]=0;
      if(!calm&&a<.15){
        at[shell*3]=x;at[shell*3+1]=y;at[shell*3+2]=z;
        colour[shell*3]=colour[shell*3+1]=colour[shell*3+2]=2*(1-a/.15);
      }
      if(!s.burst){s.burst=true;glowAge=0;if(glow)glow.material.color.setRGB(r,gr,b);onBurst?.();}
      const done=a>=LIFE;
      const spread=radiusBase*(calm?.55+.45*a/LIFE:1-Math.exp(-3.2*a));
      const bright=done?0:Math.min(1,a/(calm?.9:.08))*(1-a/LIFE)**(calm?1:.9);
      for(let i=0;i<SPARKS;i++){
        const d=i*3;
        for(let trail=0;trail<3;trail++){
          const p=((j*SPARKS+i)*3+trail)*3,prev=Math.max(0,a-trail*.06);
          const radius=trail?radiusBase*(calm?.55+.45*prev/LIFE:1-Math.exp(-3.2*prev)):spread;
          const v=i<s.n?bright*(1-trail*.35)*(a<trail*.06?0:1):0;
          sizes[p/3]=projected?3:calm?6:7;
          at[p]=x+dirs[d]*radius;at[p+1]=y+dirs[d+1]*radius-(calm?0:(projected?1:220)*prev*prev);at[p+2]=z+dirs[d+2]*radius;
          colour[p]=r*v;colour[p+1]=gr*v;colour[p+2]=b*v;
        }
      }
      if(done)s.on=false;
    }
    // Up over a quarter second and slowly out: a tint on the floor, never a flash of the screen.
    if(glow)glow.material.opacity=.2*Math.min(1,glowAge/.25)*Math.max(0,1-glowAge/1.6);
    positions.needsUpdate=colours.needsUpdate=sizeAttr.needsUpdate=true;
  }
  return {points,glow,slots,colour,launch,step,
    dispose(){
      scene.remove(points);geometry.dispose();material.dispose();map.dispose();
      if(glow){scene.remove(glow);glow.geometry.dispose();glow.material.dispose();glowMap.dispose();}
    }};
}

function createSign(host,doc){
  const el=doc.createElement('div');el.className='new-year-sign';el.setAttribute('role','status');
  el.style.cssText='position:absolute;left:50%;top:32%;transform:translateX(-50%);z-index:72;pointer-events:none;'+
    'white-space:nowrap;text-align:center;font-weight:700;font-family:system-ui;color:#fff3d6;text-shadow:0 2px 14px #000c';
  host.append(el);
  let shown='';
  return {
    say(text){
      if(text===shown)return;
      shown=text;el.textContent=text;el.style.top=text.length<3?'32%':'8%';el.style.fontSize=text.length<3?'clamp(48px, 8vmin, 110px)':'clamp(24px, 4vmin, 44px)';
    },
    remove(){el.remove();},
  };
}

// Automatic night entry yields to ongoing activities. A daytime menu request explicitly asks for the show.
const LIVE_RESTING=[null,undefined,'tv','coffee','sleep','brush'];
const BACK_LABEL='主人 → 回到剛才的事';

/**
 * ctx: T, scene, host, camera, controls, cx, cy, g (window geometry), fpv, windowLean(), daylight,
 * busy() → the user has something of their own going (a walk, a game, care, a workout …).
 */
export function createNewYearShow(ctx,{doc=globalThis.document,win=globalThis.window,
  calm=()=>false,now=()=>Date.now(),
  sound=createFireworkSound({win,doc,now})}={}){
  const {fpv,host}=ctx;
  const reduced=!!new URLSearchParams(win?.location?.search).has('nyeCalm');
  const motion=win?.matchMedia?.('(prefers-reduced-motion: reduce)');
  const shotEye=ctx.g.plan(145,250),shotAim=ctx.g.plan(145,0);
  const closeEye=ctx.g.plan(110,95),closeAim=ctx.g.plan(145,-400);
  const blind=ctx.scene.getObjectByName?.('venetian blind');
  let blindVisible=null,lightRevision=null;
  let mode=null,t=0,k=0,works=null,sign=null,ticket=null,before=null,period=null,second=null;
  let gathered=false,arrived=false,request=null,waited=0,tookOver=false,retry=0,ending=null,pendingPlay=null,touched=-1e9,clock=0;
  let approachScene=null,liveTicket=null,liveWait=0;
  let phaseSecond=NaN,phase=null;
  const pointers=new Map();
  function releaseCamera(){
    if(liveTicket){
      const pending=liveTicket;liveTicket=null;tookOver=true;
      pending.fail?.('已取消窗邊邀請');
    }
    if(frameAim&&ctx.controls?.target){
      ctx.controls.target.copy(frameAim);
      ctx.controls.update?.();
    }
    cameraReleased=true;
  }
  const note=e=>{
    if(e.type==='keydown'){
      if(mode&&['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','w','a','s','d'].includes(e.key)){
        touched=clock;releaseCamera();
      }
      return;
    }
    if(e.type==='pointerdown'){
      if(!e.target?.closest?.('canvas,.fpv-input'))return;
      pointers.set(e.pointerId,[e.clientX,e.clientY]);
      if(mode&&e.target?.closest?.('.fpv-input')){touched=clock;releaseCamera();}
      return;
    }
    if(e.type==='pointerup'||e.type==='pointercancel'){pointers.delete(e.pointerId);return;}
    const p=pointers.get(e.pointerId);
    if(!p||!e.buttons||Math.hypot(e.clientX-p[0],e.clientY-p[1])<10)return;
    touched=clock;if(mode)releaseCamera();
  };
  const inputTypes=['pointerdown','pointermove','pointerup','pointercancel','keydown'];
  for(const type of inputTypes)win?.addEventListener?.(type,note,{capture:true,passive:true});
  let cameraReleased=false,shotBlend=0;
  const lean=()=>ctx.windowLean?.();
  const length=()=>mode==='live'?LIVE.length:DEMO.length;

  function begin(next){
    mode=next;k=0;second=null;shotBlend=0;gathered=arrived=tookOver=cameraReleased=false;retry=0;ending=null;
    sign??=createSign(host,doc);
  }
  // He goes to the window and the dogs come to his feet: the page's own 一起看窗外.
  function gather(){
    if(ownerRequestActive(host)||fpv.walkPath||(mode==='live'&&!liveTicket&&fpv.active&&!fpv.ownerScene&&!ctx.autonomousPlay?.())||(mode==='live'&&clock-touched<=15)||ctx.busy?.()||!lean()||lean().busy||!host.homeTogether)return;
    // A game the dogs invited themselves to can give way. A ticketed game
    // remains busy, as do care, workouts and navigation.
    if(ctx.autonomousPlay?.())ctx.yieldAutonomousPlay?.();
    if(ctx.busy?.())return;
    approachScene=fpv.ownerScene;
    request=host.homeTogether({standOnly:true,newYearGather:true});
    if(request?.state==='fail'&&approachScene&&!ownerRequestActive(host)&&!fpv.ownerScene)
      fpv.resumeAutonomous?.();
    gathered=request?.state!=='fail';arrived=false;waited=0;
  }
  let oldFov=null,frameEye=null,frameAim=null,frameFov=null,frameAt=null;
  function unframe(){
    frameEye=frameAim=frameFov=frameAt=null;
    if(oldFov!==null){ctx.camera.fov=oldFov;ctx.camera.updateProjectionMatrix?.();oldFov=null;}
  }
  function render(){
    if(cameraReleased&&clock-touched>20)cameraReleased=false;
    if(!mode||!gathered||tookOver||cameraReleased||!lean()?.together){unframe();return;}
    // Let the ordinary window camera follow the walk. A fixed window shot
    // cannot keep the moving owner in frame.
    const approaching=lean()?.phase!=='look';
    if(approaching){
      // Follow the walk directly. At the window the sequencer changes to a
      // fixed composition in one frame; travel to that pose at a bounded rate.
      const {camera}=ctx;
      const direction=camera.position.clone();
      if(camera.getWorldDirection){
        camera.getWorldDirection(direction);
        direction.multiplyScalar(200).add(camera.position);
      }else direction.copy(ctx.controls.target);
      if(frameEye){
        const dt=Math.min(.05,Math.max(0,clock-frameAt));
        const dx=camera.position.x-frameEye.x,dy=camera.position.y-frameEye.y,dz=camera.position.z-frameEye.z;
        const distance=Math.hypot(dx,dy,dz);
        const follow=lean()?.phase==='walk'?1:1-Math.exp(-dt*5);
        const a=Math.min(follow,12.5/Math.max(1,distance),700*dt/Math.max(1,distance));
        frameEye.set(frameEye.x+dx*a,frameEye.y+dy*a,frameEye.z+dz*a);
        frameAim.set(frameAim.x+(direction.x-frameAim.x)*a,
          frameAim.y+(direction.y-frameAim.y)*a,frameAim.z+(direction.z-frameAim.z)*a);
        camera.position.copy(frameEye);
        camera.lookAt?.(frameAim.x,frameAim.y,frameAim.z);
      }else{
        frameEye=camera.position.clone();
        frameAim=direction;
      }
      frameFov=camera.fov??45;
      frameAt=clock;
      return;
    }

    const {camera,cx,cy}=ctx;
    const mix=approaching?0:shotBlend*shotBlend*(3-2*shotBlend);
    const lerp=(a,b)=>a+(b-a)*mix;
    // Preserve the horizontal coverage on narrow screens by backing up.
    // A very wide vertical lens stretches the people at the edges.
    const wideFov=88;
    const landscapeWide=mode==='live' && (camera.aspect||1)>1;
    const dolly=landscapeWide?1.28:Math.min(1.6,Math.max(1,1.15/(camera.aspect||1)));
    const fov=lerp(wideFov,20);
    if(oldFov===null)oldFov=camera.fov??45;
    // The ordinary camera runs earlier in the frame. Keep the rendered shot
    // independently so that its starting point is the last displayed pose.
    const now=clock;
    const dt=frameAt===null?1/60:Math.min(.05,Math.max(0,now-frameAt));
    frameAt=now;
    const eye=camera.position.clone();
    const aim=camera.position.clone();
    if(!frameEye){
      frameEye=camera.position.clone();
      frameAim=ctx.controls?.target?.clone?.()??aim.clone();
      frameFov=camera.fov??45;
    }
    if(approaching){
      eye.copy(camera.position);
      aim.copy(ctx.controls.target);
    }else{
      eye.set(lerp(shotEye.x,closeEye.x)-cx,85,lerp(shotEye.y,closeEye.y)-cy);
      aim.set(lerp(shotAim.x,closeAim.x)-cx,lerp(landscapeWide?90:105,472),lerp(shotAim.y,closeAim.y)-cy);
      eye.set(aim.x+(eye.x-aim.x)*(1+(dolly-1)*(1-mix)),
        aim.y+(eye.y-aim.y)*(1+(dolly-1)*(1-mix)),
        aim.z+(eye.z-aim.z)*(1+(dolly-1)*(1-mix)));
      if(landscapeWide)eye.y+=20*(1-mix);
    }
    const distance=Math.hypot(eye.x-frameEye.x,eye.y-frameEye.y,eye.z-frameEye.z);
    const ease=Math.min(1-Math.exp(-dt*3),12.5/Math.max(1,distance));
    const blend=(v,to)=>v.set(v.x+(to.x-v.x)*ease,v.y+(to.y-v.y)*ease,v.z+(to.z-v.z)*ease);
    blend(frameEye,eye);blend(frameAim,aim);
    frameFov+=((approaching?(camera.fov??45):fov)-frameFov)*ease;
    camera.position.copy(frameEye);
    if(camera.fov!==frameFov){camera.fov=frameFov;camera.updateProjectionMatrix?.();}
    camera.lookAt?.(frameAim.x,frameAim.y,frameAim.z);

  }
  function quietPicture(){
    unframe();ctx.setFestivalNight?.(false);ctx.setFestivalDry?.(false);
    ctx.setShowCurtain?.(false);
    if(blind&&blindVisible!==null){blind.visible=blindVisible;blindVisible=null;}
    works?.dispose();works=null;sign?.remove();sign=null;sound.silence();sound.release?.();sound.setPreview?.(false);
    if(period!==null){if(ctx.daylight?.period==='night'&&ctx.daylight.revision===lightRevision)ctx.daylight.setPeriod(period);period=null;lightRevision=null;}
  }
  // The page's own 關窗, once he is at the sill: pressed any earlier the button would open it again.
  const closeWindow=()=>{if(lean()?.phase==='look')host.querySelector('.window-lean button')?.click();};
  /** The show is over or stopped: the lights as they were, the window shut, then back to before (or to bed). */
  function finish(){
    const was=mode;mode=null;
    const pending=liveTicket;liveTicket=null;pending?.fail?.('窗邊邀請已結束');
    quietPicture();
    // Not yet begun or still on his way: that request is taken back.
    if(request?.state==='running')request.cancel?.();
    request=null;
    if((gathered||was==='demo'&&before?.inherited)&&!tookOver&&!cameraReleased&&!ownerRequestActive(host)&&!ctx.busy?.()&&!fpv.walkPath){ending={was,before,age:0};closeWindow();}
    before=null;
    const done=ticket;ticket=null;done?.done?.();
  }
  function snapshot(){
    return {active:fpv.active,scene:fpv.ownerScene,eye:ctx.camera.position.clone(),
      target:ctx.controls.target.clone(),turning:ctx.controls.autoRotate};
  }
  function restore({was,before:b}){
    ending=null;
    if(was==='live'){
      if(ownerRequestActive(host)||ctx.busy?.()||cameraReleased)return;
      if(b&&!b.active){
        fpv.setActive(false);ctx.camera.position.copy(b.eye);ctx.controls.target.copy(b.target);
        ctx.controls.autoRotate=b.turning;ctx.controls.update();return;
      }
      if(!b)return;
      fpv.setActive(true,{avatar:true});fpv.startScene?.('sleep','主人 → 熄燈睡覺');return;
    }
    if(ctx.busy?.()||ownerRequestActive(host)||fpv.walkPath||!b)return;
    if(b.active){fpv.setActive(true,{avatar:true});if(b.scene)fpv.startScene?.(b.scene,BACK_LABEL);return;}
    ctx.camera.position.copy(b.eye);ctx.controls.target.copy(b.target);
    ctx.controls.autoRotate=b.turning;ctx.controls.update();
  }

  function play(request){
    if(mode==='live'){
      if(ctx.busy?.()||ownerRequestActive(host)||doc?.body?.classList?.contains('journey-active')){
        request?.fail?.('主人正在忙碌，完成後再放煙火');return;
      }
      if(liveTicket){request?.fail?.('已在召集窗邊');return;}
      liveTicket=request;liveWait=0;
      if(request)request.stop=()=>{if(liveTicket===request){liveTicket=null;tookOver=true;}};
      cameraReleased=false;touched=-1e9;tookOver=false;retry=0;arrived=false;
      if(lean()?.together&&lean()?.phase==='look'&&(!lean().beside||lean().beside.ready())){
        gathered=true;liveTicket=null;request?.done?.();return;
      }
      gathered=!!lean()?.together;
      // The new explicit request supersedes an unoccupied navigation path.
      if(fpv.walkPath)fpv.releaseOwner?.();
      return;
    }
    if(mode){cameraReleased=false;touched=-1e9;request?.fail?.('煙火已開始');return;}
    if(doc?.body?.classList?.contains('journey-active')){request?.fail?.('主人正在外面，回家後再放煙火');return;}
    if(ending){
      if(pendingPlay){pendingPlay.cancel?.();}
      pendingPlay=request;
      if(request)request.stop=()=>{if(pendingPlay===request)pendingPlay=null;};
      return;
    }
    before=snapshot();
    begin('demo');t=-DEMO.countdown;ticket=request??null;
    sound.setPreview?.(true);
    if(blind){blindVisible=blind.visible;blind.visible=false;}
    ctx.setFestivalNight?.(true);ctx.setFestivalDry?.(true);
    if(ticket)ticket.stop=()=>{if(mode==='demo')finish();};
    // By day the page's own night light, for the length of the show.
    if(!quietHours(new Date(now()))&&ctx.daylight){period=ctx.daylight.period;ctx.daylight.setPeriod('night');lightRevision=ctx.daylight.revision;}
    gather();
  }

  function tick(dt,ms,suppressed=false){
    clock+=dt;
    if(request?.state==='fail'&&gathered){
      gathered=false;
      if(approachScene&&!ownerRequestActive(host)&&!fpv.walkPath&&!fpv.ownerScene)
        fpv.resumeAutonomous?.();
    }
    if(ending){
      if(!lean()?.busy){
        const saved=ending.before;
        if(pendingPlay){
          ending=null;
          const next=pendingPlay;pendingPlay=null;play(next);
          if(mode==='demo')before=saved?{...saved,inherited:true}:null;
        }else if(!ownerRequestActive(host)&&!fpv.walkPath)restore(ending);else ending=null;
      }
      else if((ending.age+=dt)>40){ending=null;pendingPlay?.fail?.('窗邊動作尚未結束，請稍後再試');pendingPlay=null;}
      else closeWindow();   // still on his way when it ended: asked again once he is there
    }
    if(suppressed&&mode!=='demo')return;
    if(mode!=='demo'){
      const sec=Math.floor(ms/1000);
      if(sec!==phaseSecond){phaseSecond=sec;phase=phaseOf(ms);}
      const on=phase==='gather'||phase==='count'||phase==='fireworks';
      if(on&&mode!=='live'){
        const previous=snapshot();begin('live');before=previous;
        if(blind){blindVisible=blind.visible;blind.visible=false;}
        ctx.setFestivalNight?.(true);ctx.setFestivalDry?.(true);
        if(ctx.daylight){period=ctx.daylight.period;ctx.daylight.setPeriod('night');lightRevision=ctx.daylight.revision;}
      }
      else if(!on&&mode==='live'){finish();return;}
      if(mode!=='live')return;
      t=sinceMidnight(ms);
    }else{
      t+=Math.min(dt,.5);
      if(t>=DEMO.length){finish();return;}
    }
    // Indoors again, or out of the door: the user wants him elsewhere, and he is left there.
    // The page starts him a picture or two after it is asked, so wait to see him set off first.
    if(gathered&&(ctx.busy?.()||ownerRequestActive(host))){
      gathered=false;tookOver=true;
    }
    if(liveTicket){
      if((liveWait+=dt)>30||ctx.busy?.()||ownerRequestActive(host)||doc?.body?.classList?.contains('journey-active')){
        const pending=liveTicket;liveTicket=null;tookOver=true;pending.fail?.('主人無法到窗邊，請稍後再試');
      }else if(gathered&&lean()?.together&&lean()?.phase==='look'&&(!lean().beside||lean().beside.ready())){
        const pending=liveTicket;liveTicket=null;pending.done?.();
      }
    }
    if(gathered&&lean()?.busy)arrived=true;
    else if(gathered&&arrived&&(fpv.walkPath||fpv.ownerScene||ownerRequestActive(host)||doc?.body?.classList?.contains('journey-active'))){gathered=false;tookOver=true;}
    else if(gathered&&!arrived&&(waited+=dt)>5)gathered=false;
    if(mode&&!gathered&&!tookOver&&!cameraReleased&&(retry-=dt)<=0){
      retry=2;
      if(liveTicket||mode==='demo'||clock-touched>15&&LIVE_RESTING.includes(fpv.ownerScene))gather();
    }
    // Give the daytime invitation time for both dogs to arrive before
    // changing to the close picture.
    const closeTarget=lean()?.phase==='look'&&closeShot(mode==='demo'?t-8:t)?1:0;
    const rate=Math.min(1,dt/1.5);
    shotBlend+=Math.max(-rate,Math.min(rate,closeTarget-shotBlend));
    ctx.setShowCurtain?.(gathered&&!cameraReleased&&!tookOver);
    const whole=Math.floor(t);
    if(t<-LIVE.countdown){sign.say('');return;}
    if(t<0){
      sign.say(String(-whole));
      if(whole!==second)second=whole;
      return;
    }
    sign.say(mode==='live'||t<DEMO.length-5?'新年快樂':'');
    const still=reduced||!!motion?.matches||calm();
    if(!works){
      works=createFireworks({T:ctx.T,scene:ctx.scene,g:ctx.g,cx:ctx.cx,cy:ctx.cy,calm:still});
      // Opened part way through: from the next shell on, none of the missed ones.
      k=0;while(launchAt(k,length(),still)<t-RISE-1)k++;
    }
    // A jump of the clock is skipped over, never fired off all at once.
    while(launchAt(k,length(),still)<t-1&&!(k===0&&t<1))k++;
    const due=launchAt(k,length(),still);
    if(due<=t&&due<=lastLaunch(length())){
      const close=lean()?.phase!=='look'||closeShot(mode==='demo'?t-8:t);
      works.launch(k++,Math.max(0,t-due),close,!close?1.2:1);sound.launch();
    }
    works.step(Math.min(dt,.1),sound.boom,
      gathered&&!cameraReleased&&!tookOver&&lean()?.phase==='look'&&shotBlend<.01&&frameFov>86);
  }

  return {
    tick,play,render,

    stop(){
      if(mode==='live'){gathered=false;tookOver=true;}
      if(mode)finish();
    },
    /** The dogs stay up: they are not called back to bed. */
    get awake(){return !!mode&&gathered;},
    get needsTick(){return !!mode||!!ending;},
    get mode(){return mode;},
    get time(){return t;},
    get works(){return works;},
    dispose(){
      const pending=liveTicket;liveTicket=null;pending?.fail?.('窗邊邀請已結束');
      quietPicture();mode=null;sound.dispose();
      for(const type of inputTypes)win?.removeEventListener?.(type,note,{capture:true});
    },
  };
}
