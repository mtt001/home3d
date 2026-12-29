import test from 'node:test';
import assert from 'node:assert/strict';
import { dogVoiceCuts } from './dog_voice_cuts.js';
import { installVoice, setClock, quietHours } from './jrt_voice.js';

const day = () => new Date('2026-12-21T04:00:00Z');
const flush = () => new Promise(resolve => setImmediate(resolve));
const durations = {
  ...Object.fromEntries(Object.values(dogVoiceCuts).flat().map(f=>[f, .46])),
  'sara-single.mp3': .42, 'sara-double.mp3': .74, 'pant.mp3': 5, 'squeak.mp3': .75, 'dog_voices.mp3': 3.5,
  'pant-2.mp3': 1.5, 'pant-3.mp3': 1.5, 'squeak-41.mp3': .78, 'squeak-42.mp3': .22,
  'squeak-43.mp3': .78, 'squeak-44.mp3': .6, 'squeak-45.mp3': .6, 'squeak-46.mp3': .78, 'squeak-48.mp3': .78
};

function setup() {
  const saved = new Map(['window','document','fetch','localStorage'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
  const doc = {}, win = {}, buttons = [], requests = [], plays = [], stops = [];
  let resumes = 0, fail = '', time = 0;
  const target = events => ({
    addEventListener(k,f){ events[k]=f }, removeEventListener(k){ delete events[k] }
  });
  const button = () => {
    const events = {};
    return { ...target(events), events, setAttribute(k,v){this[k]=v}, remove(){this.removed=true} };
  };
  class AudioContext {
    constructor(){this.state='suspended';this.currentTime=2;this.destination={}}
    async resume(){resumes++;this.state='running'}
    close(){this.state='closed'}
    createGain(){return {gain:{value:1, events:[], setValueAtTime(v,t){this.events.push([v,t])},
      linearRampToValueAtTime(v,t){this.events.push([v,t])}},connect(){}}}
    createBufferSource(){return {playbackRate:{value:1},connect(g){this.gain=g.gain},
      start(t,at,len){plays.push({file:this.buffer.file,t,at,len,rate:this.playbackRate.value,gain:this.gain})},
      stop(){stops.push(this)}}}
    decodeAudioData(data,ok,no){if(data===fail) no(Error('decode')); else ok({file:data,duration:durations[data]})}
  }
  globalThis.document = {...target(doc),hidden:false,createElement:button};
  globalThis.window = {...target(win),AudioContext};
  globalThis.localStorage = {getItem(){return null},setItem(){}};
  globalThis.fetch = async url => {
    const file=String(url).split('/').pop(); requests.push(file);
    return {ok:true,arrayBuffer:async()=>file};
  };
  setClock(day);
  const originalNow = performance.now;
  performance.now = () => time += 1000;
  const dispose = installVoice({append(...els){buttons.push(...els)}});
  const cue = (action, id='狗-1', times=3) => {
    const result={}; win['home3d:dog-cue']({detail:{action,id,times,result}}); return result;
  };
  return {doc,win,buttons,requests,plays,stops,cue,dispose,
    get resumes(){return resumes}, fail(file){fail=file},
    async unlock(){await doc.pointerup();await flush()},
    cleanup(){dispose();setClock();performance.now=originalNow;
      for(const [k,d] of saved){if(d) Object.defineProperty(globalThis,k,d);else delete globalThis[k]}}
  };
}

test('first touch predecodes all recordings, no autoplay, toggle and visibility stop playback', async () => {
  const h=setup();
  try {
    assert.equal(h.buttons[0]['aria-pressed'],'true');
    assert.equal(h.requests.length,0);
    assert.equal(h.cue('bark').played,false);
    await h.unlock();
    assert.deepEqual([...h.requests].sort(),Object.keys(durations).filter(f=>!dogVoiceCuts.ownerSingle.includes(f)).sort());
    assert.equal(h.plays.length,0);
    assert.equal(h.cue('bark').played,true);
    document.hidden=true; h.doc.visibilitychange(); assert.equal(h.stops.length,2);
    document.hidden=false;
    await h.buttons[0].events.click();
    assert.equal(h.cue('bark').played,false);
    await h.buttons[0].events.click();
    assert.equal(h.cue('bark', '狗-2', 1).played,true);
    h.dispose(); assert.equal(h.buttons[0].removed,true);
  } finally {h.cleanup()}
});

test('one, two and three barks use the selected whole recordings, with fades and no pitch shift', async () => {
  const h=setup();
  try {
    await h.unlock();
    for(const [id,times,expected] of [
      ['狗-1',1,['a-single-01.mp3']],['狗-1',2,['a-double-01.mp3']],
      ['狗-1',3,['a-double-02.mp3','a-single-02.mp3']],
      ['狗-2',1,['sara-single.mp3']],['狗-2',2,['sara-double.mp3']],
      ['狗-2',3,['sara-double.mp3','sara-single.mp3']]
    ]) {
      const start=h.plays.length;
      assert.equal(h.cue('bark',id,times).played,true);
      const plays=h.plays.slice(start);
      assert.deepEqual(plays.map(p=>p.file),expected);
      for(const p of plays){
        assert.equal(p.rate,1); assert.equal(p.len,durations[p.file]);
        assert.equal(p.gain.events[0][0],0); assert.equal(p.gain.events.at(-1)[0],0);
      }
      if(plays.length===2) assert.ok(Math.abs(plays[1].t-plays[0].t-plays[0].len-.12)<1e-8);
    }
  } finally {h.cleanup()}
});

test('actions use selected extras and original voices; bow stays silent', async () => {
  const h=setup();
  try {
    await h.unlock();
    for(const action of ['call','pick','find','invite','chase','invite','chase','pant','squeak','tug','pet','ready','ready']){
      assert.equal(h.cue(action,'狗-2').played,true,action);
    }
    assert.deepEqual(h.plays.slice(0,7).map(p=>p.file),[
      'sara-single.mp3','sara-single.mp3','sara-single.mp3','sara-double.mp3',
      'sara-single.mp3','sara-double.mp3','sara-single.mp3'
    ]);
    assert.ok(h.plays[7].file.startsWith('pant')); assert.ok(h.plays[7].len <= 1.55);
    assert.ok(h.plays[8].file.startsWith('squeak'));
    assert.deepEqual(h.plays.slice(9).map(p=>[p.file,p.at,p.len,p.rate]),[
      ['dog_voices.mp3',0,.62,1.15],['dog_voices.mp3',.74,.6,1.15],
      ['dog_voices.mp3',1.46,.75,1.15],['dog_voices.mp3',2.33,.99,1.15]
    ]);
    const n=h.plays.length;
    assert.match(h.cue('bow').reason,/沒有錄音/); assert.equal(h.plays.length,n);
  } finally {h.cleanup()}
});

test('decode failure is silent, truthful manual test and retry only missing files', async () => {
  const h=setup();
  try {
    h.fail('sara-single.mp3'); await h.unlock();
    assert.equal(h.cue('bark','狗-2',1).played,false);
    assert.match(h.cue('bark','狗-2',1).reason,/尚未載入/);
    assert.equal(h.plays.length,0);
    await flush();
    const loaded = h.requests.length;
    h.fail(''); await h.doc.touchend(); await flush();
    assert.deepEqual(h.requests.slice(loaded),['sara-single.mp3']);
    assert.equal(h.resumes,1);
    await h.buttons[1].events.click(); assert.match(h.buttons[1].textContent,/汪汪汪/);
    assert.equal(h.plays.length,2);
  } finally {h.cleanup()}
});

test('quiet hours cover every cue and manual test', async () => {
  assert.equal(quietHours(new Date('2026-12-21T12:59:00Z')),false);
  assert.equal(quietHours(new Date('2026-12-21T13:00:00Z')),true);
  assert.equal(quietHours(new Date('2026-12-21T21:59:00Z')),true);
  assert.equal(quietHours(new Date('2026-12-21T22:00:00Z')),false);
  const h=setup();
  try {
    await h.unlock(); setClock(()=>new Date('2026-12-21T14:00:00Z'));
    for(const a of ['bark','call','pant','squeak','tug','pet','ready','bow']) assert.match(h.cue(a).reason,/安靜時間/);
    await h.buttons[1].events.click(); assert.match(h.buttons[1].textContent,/安靜時間/);
    assert.equal(h.plays.length,0);
  } finally {h.cleanup()}
});

test('rotation excludes the last clip across dogs even with constant randomness and cancellation', async () => {
  const h=setup(), random=Math.random;
  Math.random=()=>0;
  try {
    await h.unlock();
    for(const action of ['pant','squeak']) {
      let last;
      for(let i=0;i<12;i++){
        assert.equal(h.cue(action, i<3?'狗-1':'狗-2').played,true);
        const file=h.plays.at(-1).file;
        assert.notEqual(file,last); last=file;
        if(i===3){h.win.mute(); document.hidden=true; h.doc.visibilitychange(); document.hidden=false}
      }
    }
    assert.ok(h.stops.length>0);
  } finally {Math.random=random;h.cleanup()}
});

test('partial decode rotates only available clips and never repeats across dogs', async () => {
  const h=setup(), random=Math.random;
  Math.random=()=>.5;
  try {
    h.fail('pant-2.mp3'); await h.unlock();
    let last;
    for(let i=0;i<24;i++){
      assert.equal(h.cue('pant',i%2?'狗-1':'狗-2').played,true);
      const file=h.plays.at(-1).file;
      assert.notEqual(file,'pant-2.mp3'); assert.notEqual(file,last); last=file;
    }
  } finally {Math.random=random;h.cleanup()}
});

test('all scheduled cues respect the Taipei quiet boundary including delayed third bark', async () => {
  const h=setup();
  try {
    await h.unlock();
    setClock(()=>new Date('2026-12-21T12:59:59.800Z'));
    for(const action of ['bark','call','pant','squeak','tug','pet','ready']){
      const result=h.cue(action);
      assert.equal(result.played,false,action); assert.match(result.reason,/安靜時間/);
    }
    assert.equal(h.plays.length,0);
    setClock(()=>new Date('2026-12-21T12:59:59.400Z'));
    assert.equal(h.cue('bark','狗-1',1).played,true);
    assert.equal(h.cue('bark','狗-1',3).played,false);
  } finally {h.cleanup()}
});

test('muting resets actual test feedback immediately and re-enable does not revive it', async () => {
  const h=setup();
  try {
    await h.unlock();
    await h.buttons[1].events.click();
    assert.match(h.buttons[1].textContent,/汪汪汪/);
    await h.buttons[0].events.click();
    assert.match(h.buttons[1].textContent,/測試叫聲/);
    await h.buttons[0].events.click();
    assert.match(h.buttons[1].textContent,/測試叫聲/);
  } finally {h.cleanup()}
});

test('meal sources stop on phase changes and mute; rotations use only approved cuts',async()=>{
  const h=setup();
  try {
    await h.unlock();
    const cue=detail=>h.win['home3d:dog-meal-voice']({detail});
    for(const [kind,key] of [['hungry','hungry'],['whine','whine']]){
      let last;
      for(let i=0;i<12;i++){
        cue({kind});
        const file=h.plays.at(-1).file;
        assert.ok(dogVoiceCuts[key].includes(file));
        assert.notEqual(file,last);last=file;
      }
    }
    const n=h.stops.length;
    cue({kind:'stop'});assert.ok(h.stops.length>n);
    cue({kind:'whine'});
    await h.buttons[0].events.click();
    const plays=h.plays.length;
    cue({kind:'hungry'});assert.equal(h.plays.length,plays);
    setClock(()=>new Date('2026-12-21T14:00:00Z'));
    await h.buttons[0].events.click();
    cue({kind:'whine'});assert.equal(h.plays.length,plays);
  } finally {h.cleanup()}
});

test('meal audio stops on hidden and mute and cannot start in quiet hours',async()=>{
  const h=setup();
  try {
    await h.unlock();
    const cue=()=>h.win['home3d:dog-meal-voice']({detail:{kind:'whine'}});
    cue();let n=h.stops.length;
    document.hidden=true;h.doc.visibilitychange();assert.ok(h.stops.length>n);
    const plays=h.plays.length;cue();assert.equal(h.plays.length,plays);
    document.hidden=false;cue();n=h.stops.length;h.win.mute();assert.ok(h.stops.length>n);
    setClock(()=>new Date('2026-12-21T14:00:00Z'));
    const before=h.plays.length;cue();assert.equal(h.plays.length,before);
  } finally {h.cleanup()}
});

test('owner recordings load on demand, rotate only for Maji and obey quiet hours', async () => {
  const h=setup();
  try {
    await h.unlock();
    assert.ok(dogVoiceCuts.ownerSingle.every(f=>!h.requests.includes(f)));
    assert.equal(h.cue('bark','狗-2',1).played,true);
    assert.ok(dogVoiceCuts.ownerSingle.every(f=>!h.requests.includes(f)));
    h.cue('bark','狗-1',1); await flush();
    assert.ok(dogVoiceCuts.ownerSingle.every(f=>h.requests.includes(f)));
    const played=new Set();
    for(let i=0;i<15;i++){assert.equal(h.cue('bark','狗-1',1).played,true);played.add(h.plays.at(-1).file);}
    assert.ok(dogVoiceCuts.ownerSingle.every(f=>played.has(f)));
    setClock(()=>new Date('2026-12-21T14:00:00Z'));
    const result={},parts=[{file:dogVoiceCuts.ownerSingle[0],level:.72}];
    h.win['home3d:dog-clip']({detail:{parts,result}});
    assert.equal(result.played,false);assert.match(result.reason,/安靜時間/);
    assert.match(h.cue('bark','狗-1',1).reason,/安靜時間/);
    await h.buttons[1].events.click();assert.match(h.buttons[1].textContent,/安靜時間/);
  } finally {h.cleanup()}
});
