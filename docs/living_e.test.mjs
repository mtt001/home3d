import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {createCurtainState, curtainWidth, foldCurtain, CURTAIN_STORAGE_KEY, installLivingCurtain} from './living_curtain.js';
import {createTvState, screenBrightness, spillOpacity, TV_OFF_LEVEL, installLivingTv} from './living_tv.js';
import {rainGain, nearWindowFactor, jrtVoiceOn, installRoomRainAudio} from './room_rain_audio.js';

const run = (s, seconds, dt = 1 / 60) => { for (let t = 0; t < seconds; t += dt) s.step(dt); };

test('curtain state: open by default, toggles, eases monotonically, snaps', () => {
  const s = createCurtainState();
  assert.equal(s.open, true); assert.equal(s.value, 1); assert.equal(s.moving, false);
  assert.equal(s.toggle(), false); assert.equal(s.moving, true);
  let prev = s.value;
  for (let i = 0; i < 200; i++) { s.step(1 / 60); assert.ok(s.value <= prev); prev = s.value; }
  assert.equal(s.value, 0); assert.equal(s.moving, false);
  s.setOpen(true); s.step(.4); assert.ok(s.value > 0 && s.value < 1);
  s.snap(); assert.equal(s.value, 1);
  assert.equal(createCurtainState({open: false}).value, 0);
  s.step(-5); s.step(NaN); assert.equal(s.value, 1, 'bad dt is ignored');
});

test('curtain width: rest when open, across the window when closed, lean pulls aside without losing the choice', () => {
  const geo = {restW: 112, closedW: 222, keep: .5};
  assert.equal(curtainWidth({...geo, open: 1}), 112);
  assert.equal(curtainWidth({...geo, open: 0}), 222);
  const mid = curtainWidth({...geo, open: .5}); assert.ok(mid > 112 && mid < 222);
  // Lean: half the rest width at full pull, whether the owner had it open or closed.
  assert.equal(curtainWidth({...geo, open: 1, lean: 1}), 56);
  assert.equal(curtainWidth({...geo, open: 0, lean: 1}), 56);
  assert.equal(curtainWidth({...geo, open: 0, lean: 0}), 222);
  const s = createCurtainState({open: false});
  s.setLeanPull(1); assert.equal(s.open, false, 'lean never changes the stored choice');
  s.setLeanPull(0); assert.equal(curtainWidth({...geo, open: s.value, lean: s.lean}), 222);
  s.setLeanPull(7); assert.equal(s.lean, 1); s.setLeanPull('x'); assert.equal(s.lean, 0);
});

test('fold: right edge fixed on the wall, left edge follows width, pleats deepen when gathered, sway only while moving', () => {
  const w = 112, drop = 219, cols = 145, rows = 23, base = new Float32Array(cols * rows * 3);
  let k = 0;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { base[k++] = -w / 2 + w * c / (cols - 1); base[k++] = drop / 2 - drop * r / (rows - 1); base[k++] = 0; }
  const out = new Float32Array(base.length);
  const span = width => { foldCurtain(base, out, {w, drop, width}); let lo = Infinity, hi = -Infinity, zlo = Infinity, zhi = -Infinity;
    for (let i = 0; i < out.length; i += 3) { lo = Math.min(lo, out[i]); hi = Math.max(hi, out[i]); zlo = Math.min(zlo, out[i + 2]); zhi = Math.max(zhi, out[i + 2]); }
    return {lo, hi, depth: zhi - zlo}; };
  const open = span(112), closed = span(222), gathered = span(56);
  for (const s of [open, closed, gathered]) assert.ok(Math.abs(s.hi - w / 2) < 1e-4, 'right edge stays at the wall');
  assert.ok(Math.abs(closed.lo - (w / 2 - 222)) < 1e-4);
  assert.ok(Math.abs(open.lo + w / 2) < 1e-4);
  assert.ok(gathered.depth > open.depth && open.depth > closed.depth, 'pleats deepen as the cloth gathers');
  // y never changes; forward offset moves z only.
  foldCurtain(base, out, {w, drop, width: 112, forward: 6});
  for (let i = 1; i < out.length; i += 3) assert.equal(out[i], base[i]);
  const still = Float32Array.from(foldCurtain(base, out, {w, drop, width: 150, sway: 0, time: 1}));
  const moving = foldCurtain(base, new Float32Array(base.length), {w, drop, width: 150, sway: .8, time: 1});
  let topSame = true, hemMoved = false;
  for (let i = 0; i < out.length; i += 3) {
    const v = base[i + 1] / drop + .5;
    if (v > .999 && (moving[i] !== still[i] || moving[i + 2] !== still[i + 2])) topSame = false;
    if (v < .01 && Math.abs(moving[i + 2] - still[i + 2]) > .5) hemMoved = true;
  }
  assert.ok(topSame, 'the heading on the rod does not sway'); assert.ok(hemMoved, 'the hem ripples while moving');
});

test('TV state: on by default, fades, journey start switches it off once, manual on after that works', () => {
  const tv = createTvState();
  assert.equal(tv.on, true); assert.equal(tv.level, 1);
  tv.toggle(); run(tv, .1); assert.ok(tv.level > 0 && tv.level < 1); run(tv, .5); assert.equal(tv.level, 0);
  tv.setOn(true); run(tv, 1); assert.equal(tv.level, 1);
  assert.equal(tv.journey(false), true);
  assert.equal(tv.journey(true), false, 'rising edge: off'); assert.equal(tv.autoOff, true);
  tv.setOn(true); assert.equal(tv.journey(true), true, 'staying in the journey does not fight the user');
  tv.journey(false); assert.equal(tv.on, true);
  const off = createTvState({on: false}); assert.equal(off.level, 0); assert.equal(off.journey(true), false); assert.equal(off.autoOff, false);
});

test('TV screen brightness and light spill', () => {
  assert.equal(screenBrightness(0), TV_OFF_LEVEL); assert.equal(screenBrightness(1), 1);
  assert.ok(screenBrightness(.5) > TV_OFF_LEVEL && screenBrightness(.5) < 1);
  assert.equal(spillOpacity(0, 3), 0);
  for (let t = 0; t < 30; t += .37) { const o = spillOpacity(1, t, .4); assert.ok(o > .4 * .85 && o < .4 * 1.15); }
});

test('rain gain: silent unless raining and unmuted; open window and nearness raise loudness and brightness', () => {
  assert.equal(rainGain().gain, 0);
  assert.equal(rainGain({raining: true}).gain, 0, 'muted by default');
  assert.equal(rainGain({raining: true, muted: false, hidden: true}).gain, 0);
  assert.equal(rainGain({raining: false, muted: false, windowOpen: 1, near: 1}).gain, 0);
  const shut = rainGain({raining: true, muted: false}), open = rainGain({raining: true, muted: false, windowOpen: 1});
  const near = rainGain({raining: true, muted: false, windowOpen: 1, near: 1}), shutNear = rainGain({raining: true, muted: false, near: 1});
  assert.ok(shut.gain > 0 && shut.gain < .05, 'soft through the glass');
  assert.ok(open.gain > shut.gain && near.gain > open.gain && shutNear.gain > shut.gain);
  assert.ok(open.cutoff > shut.cutoff + 1500, 'open window is brighter');
  assert.ok(near.gain <= .15, 'never loud');
  assert.equal(nearWindowFactor(50), 1); assert.equal(nearWindowFactor(500), 0); assert.equal(nearWindowFactor(NaN), 0);
  assert.ok(nearWindowFactor(200) > nearWindowFactor(300));
});

test('rain reads the dog-voice switch without touching it', () => {
  const button = {attrs: {'aria-label': '開啟狗叫聲', 'aria-pressed': 'false'}, getAttribute(k) { return this.attrs[k]; }};
  const doc = {hidden: false, querySelector: () => button, addEventListener() {}, removeEventListener() {}};
  assert.equal(jrtVoiceOn(doc), false);
  button.attrs = {'aria-label': '關閉狗叫聲', 'aria-pressed': 'true'};
  assert.equal(jrtVoiceOn(doc), true);
  assert.equal(jrtVoiceOn({querySelector: () => null}), false, 'no switch = muted');
  let raining = true, open = 0;
  const handlers = {};
  const win = {addEventListener: (k, f) => { handlers[k] = f; }, removeEventListener() {}};
  const rain = installRoomRainAudio({isRaining: () => raining, getWindowOpen: () => open, getListener: () => ({dist: 100}), doc, win});
  rain.tick(.016); const a = rain.target.gain; assert.ok(a > 0);
  open = 1; rain.tick(.016); assert.ok(rain.target.gain > a);
  handlers.mute(); rain.tick(.016); assert.equal(rain.target.gain, 0, 'global mute event silences');
  button.attrs = {'aria-label': '開啟狗叫聲', 'aria-pressed': 'false'}; rain.tick(.016); assert.equal(rain.target.gain, 0);
  button.attrs = {'aria-label': '關閉狗叫聲', 'aria-pressed': 'true'}; rain.tick(.016); assert.ok(rain.target.gain > 0, 'switching the voice on again unmutes');
  raining = false; rain.tick(.016); assert.equal(rain.target.gain, 0);
  assert.equal(button.attrs['aria-pressed'], 'true', 'the voice switch is never written');
  rain.dispose();
});

test('wiring: window lean delegates to the one curtain state; index.html guards the new modules', () => {
  const lean = readFileSync(new URL('./window_lean.js', import.meta.url), 'utf8');
  assert.match(lean, /typeof curtainApi\?\.setLeanPull === 'function'/);
  assert.match(lean, /curtainApi\?\.covers\?\.\(ray\)/);
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  for (const name of ['installLivingCurtain', 'installLivingTv', 'installRoomRainAudio']) assert.match(html, new RegExp(`typeof \\w+\\.${name}==='function'`));
  for (const k of ['livingCurtain?.tick?.(dt)', 'livingTv?.tick?.(dt)', 'roomRain?.tick?.(dt)']) assert.ok(html.includes(k));
  assert.ok(html.includes('curtainApi:livingCurtain'));
  assert.equal(CURTAIN_STORAGE_KEY, 'home3d.livingCurtain');
});

const modulePath = process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE;
test('three: curtain mesh animates in place, skips batching, remembers closed; TV spill only while on', {skip: !modulePath}, async () => {
  const T = await import(pathToFileURL(modulePath));
  const store = new Map(), storage = {getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v)};
  const grp = new T.Group(), cloth = new T.Mesh(new T.PlaneGeometry(112, 219, 144, 22), new T.MeshStandardMaterial({map: new T.Texture()}));
  grp.add(cloth); const groups = new Map([['客廳-6', grp]]);
  const c = installLivingCurtain({T, groups, getItem: () => ({x: 849, w: 112, angle: 0}), closedLeftX: 683, storage});
  c.tick(.016);
  assert.notEqual(cloth.onBeforeRender, T.Object3D.prototype.onBeforeRender, 'home_performance leaves it unbatched');
  assert.equal(c.width, 112); assert.ok(grp.children.some(o => o.name === 'living curtain rod'));
  c.toggle(); assert.equal(store.get('home3d.livingCurtain'), 'closed');
  for (let i = 0; i < 200; i++) c.tick(1 / 60);
  assert.ok(Math.abs(c.width - (849 + 56 - 683)) < 1e-6);
  cloth.geometry.computeBoundingBox(); assert.ok(cloth.geometry.boundingBox.min.x < -150);
  c.setLeanPull(1); c.tick(.016); assert.equal(c.width, 56); c.setLeanPull(0); c.tick(.016); assert.equal(c.open, false);
  const again = installLivingCurtain({T, groups: new Map([['客廳-6', grp]]), storage});
  assert.equal(again.open, false, 'stored state restored');

  const scene = new T.Scene(), face = new T.MeshBasicMaterial({map: new T.Texture()}), dark = new T.MeshBasicMaterial();
  const screen = new T.Mesh(new T.BoxGeometry(98, 51, .8), [dark, dark, dark, dark, face, dark]); scene.add(screen);
  let playing = true; const program = {setPlaying: v => { playing = v; }, isPlaying: () => playing};
  let journey = false;
  const tv = installLivingTv({T, scene, getScreen: () => screen, program, storage, isJourney: () => journey});
  tv.tick(.016); assert.ok(tv.spill.every(m => m.visible)); assert.equal(face.color.r, 1);
  journey = true; for (let i = 0; i < 40; i++) tv.tick(1 / 60);
  assert.equal(tv.on, false); assert.ok(tv.spill.every(m => !m.visible), 'no extra draw calls when off');
  assert.ok(Math.abs(face.color.r - TV_OFF_LEVEL) < 1e-9); assert.equal(playing, false, 'programme frozen while off');
  tv.toggle(); assert.equal(store.get('home3d.livingTv'), 'on'); tv.tick(.016); assert.equal(playing, true);
});

test('rain applies the pending level on first gesture and accumulates gradual changes', async()=>{
  const handlers={}, levels=[];
  const doc={addEventListener:(name,fn)=>{handlers[name]=fn},removeEventListener(){}};
  const param=()=>({value:0,setTargetAtTime(value){this.value=value}});
  const connect=dest=>dest;
  class AudioContext{
    sampleRate=1000; state='running'; currentTime=0;
    createBuffer(){return {getChannelData:()=>new Float32Array(2000)}}
    createGain(){
      const gain=param();
      gain.setTargetAtTime=value=>{gain.value=value;levels.push(value)};
      return {gain,connect};
    }
    createBiquadFilter(){return {frequency:param(),Q:param(),connect}}
    createBufferSource(){return {connect,start(){},stop(){}}}
  }
  let open=0;
  const rain=installRoomRainAudio({doc,win:{AudioContext},isRaining:()=>true,
    isMuted:()=>false,getWindowOpen:()=>open});
  rain.tick(.016);
  handlers.pointerup();
  rain.tick(.016);
  assert.ok(rain.level>0,'stationary listener hears rain after audio unlock');
  const initial=rain.level;
  for(let i=1;i<=100;i++){open=i/100;rain.tick(.016)}
  assert.ok(rain.level>initial+.05);
  assert.ok(levels.length<100,'coalesce sub-threshold adjustments');
  doc.hidden=true;rain.tick(.016);assert.equal(rain.level,0);
  rain.dispose();
  await new Promise(resolve=>setTimeout(resolve,5));
  assert.equal(rain.running,false,'queued gesture cannot reopen audio after disposal');
});

test('half-drawn cloth lies between open and shut and survives a temporary lean',()=>{
  const state=createCurtainState(),dims={restW:112,closedW:222};
  state.setFraction(.5);state.step(1);
  assert.equal(curtainWidth({...dims,open:state.value}),167);
  state.setLeanPull(1);state.setLeanPull(0);
  assert.equal(state.target,.5);
  state.setFraction(-.4);state.snap();assert.equal(state.value,0);
});
test('window audio swaps ears on turning around, with centred fallback',async()=>{
  const {rainPan}=await import('./room_rain_audio.js');
  assert.equal(rainPan(100,0,0),.8);
  assert.equal(rainPan(100,0,Math.PI),-.8);
  assert.equal(rainPan(0,-100,0),0);
  assert.equal(rainPan(),0);
});

test('FPV drag owns the pointer, remembers half-open and ignores sleeping HUD', {skip:!modulePath}, async()=>{
  const T=await import(pathToFileURL(modulePath));
  const camera=new T.PerspectiveCamera(60,1,1,500);
  camera.position.z=105;camera.updateMatrixWorld();
  const group=new T.Group();
  group.add(new T.Mesh(new T.PlaneGeometry(112,219,32,16),new T.MeshStandardMaterial({map:new T.Texture()})));
  const events={},on=(name,fn)=>events[name]=fn;
  let sleeping=true,stopped=0,saved;
  const canvas={ownerDocument:{addEventListener:on},addEventListener:on,closest:()=>sleeping,
    getBoundingClientRect:()=>({left:0,top:0,width:500,height:500})};
  const c=installLivingCurtain({T,camera,canvas,fpv:{active:true},groups:new Map([['客廳-6',group]]),
    storage:{getItem:()=>saved,setItem:(_,v)=>saved=v}});
  c.tick(.016);group.updateMatrixWorld();
  function emit(type,x){
    events[type]({type,target:canvas,isPrimary:true,button:0,pointerId:1,clientX:x,clientY:250,
      preventDefault(){},stopImmediatePropagation(){stopped++}});
  }
  emit('pointerdown',250);assert.equal(stopped,0);
  sleeping=false;emit('pointerdown',250);emit('pointermove',120);emit('pointerup',120);
  assert.equal(stopped,3);assert.equal(saved,'half');assert.equal(c.state.target,.5);
});
