// 「測試聲音」 page (owner 12/26: he heard an odd double thud): every sound the site can make, each
// with a fixed number, and the last ones it really played. Loaded on the first opening. Each sound
// is made by the same function, or from the same recording, as in the house; none of it is logged.
import { voiceClips, quietHours, soundKey } from './jrt_voice.js';
import { dogVoiceCuts } from './dog_voice_cuts.js';
import { playlist, NAMES } from './bark_menu.js';
import { recent, onHeard } from './sound_log.js';
import { footstepSound } from './fpv_footprints.js';
import { ringSound, motorSound } from './life_house_fx.js';
import { dryerSound } from './dog_bath.js';
import { rainGain, rainLoop, rumbleSound } from './room_rain_audio.js';
import { jogTick, savedJogVolume } from './jog_beat.js';
import { fireworkSynth } from './new_year_show.js';
import { JOURNEY, JOURNEY_LEVEL, STREET_LEVEL, streetStep, journeyNoise, streetBed, burstSound } from './world/journey_audio.js';
import { TOUR_SEGMENTS, tourUtterance } from './voice_tour.js';
import { say } from './companion.js';
import { blenderSound } from './juice_audio.js';
import {squeakSound} from './ball_squeak_audio.js';

const NIGHT = '21:00–06:00 安靜時間，狗狗不叫';
const MARKS = 'home3d.sound.odd';
const LOOP = 2;

// A synthesised sound: `play(ctx, out)` makes it into `out` and returns what has to be stopped.
const synth = (key, name, when, seconds, play, loop) => ({ key, name, when, seconds, play, loop });
const loop = (key, name, when, play) => synth(key, name, when, LOOP, play, true);
const speech = (key, name, when, text) => ({ key, name, when, text });

function journey(key, name, when, parts, seconds) {
  return synth(key, name, when, seconds, (ctx, out) => {
    const master = ctx.createGain(); master.gain.value = JOURNEY_LEVEL; master.connect(out);
    const noise = journeyNoise(ctx);
    return parts.map(p => burstSound(ctx, noise, master, ...p));
  });
}
// Rain and thunder at the level heard indoors with the window shut.
const indoorRain = () => rainGain({ raining: true, muted: false, near: .3 });

const WHEN = {
  single: '叫過來、聽懂指令、撿到或找到球、邀你玩時叫一聲',
  double: '找到球坐好後、邀你玩或追著玩時叫兩聲',
  hungry: '主人在廚房準備狗飯，瑪吉催促',
  whine: '等不到飯時嗚咽',
  ready: '跑到主人面前等丟球',
  tug: '玩拔河，咬住繩子時',
  pet: '手摸到牠時',
  pant: '在家跑快時喘氣',
  squeak: '咬到啾啾球時'
};
// The same rows as the 「狗叫」 page's 全部播放, one dog at a time.
const dogSounds = d => playlist(d).map(c => ({
  key: soundKey(d, c.parts[0].file, c.parts[0].at), dog: d, parts: c.parts,
  name: NAMES[d] + '・' + c.label + (c.n > 1 ? ' ' + (c.i + 1) + '／' + c.n : ''),
  when: WHEN[c.kind] + '（在家，' + NAMES[d] + '）'
}));
const ownerRecordings = new Set(dogVoiceCuts.ownerSingle);

export const SECTIONS = [
  ['主人與家裡', [
    synth('phone', '手機鈴聲（兩個高音）', '主人講電話前響鈴，客廳，最多響三次', .6, (ctx, out) => { ringSound(ctx, out); return []; }),
    loop('vacuum', '吸塵器馬達', '主人吸地板時，客廳', (ctx, out) => [motorSound(ctx, out)]),
    synth('foot-wood', '腳步聲・木地板（低沉的咚）', '「腳步聲：開」時主人走路，客廳與房間，每步一聲', .5, (ctx, out) => [footstepSound(ctx, false, out)]),
    synth('foot-tile', '腳步聲・磁磚（較脆）', '「腳步聲：開」時主人走路，廚房、浴廁、後陽台', .5, (ctx, out) => [footstepSound(ctx, true, out)]),
    loop('dryer', '吹風機', '幫狗狗吹毛時', (ctx, out) => [dryerSound(ctx, out)]),
    speech('tour', '語音導覽（朗讀）', '按「語音導覽」播放段落時', TOUR_SEGMENTS[0].text.split('。')[0]),
    speech('reply', '指令回覆（朗讀）', '指令面板打開「朗讀回覆」時', '好，正在進行。')
  ]],
  ['天氣', [
    loop('rain', '雨聲', '下雨時，靠近或打開客廳窗戶更大聲', (ctx, out) => {
      const { source, filter, gain } = rainLoop(ctx), at = indoorRain();
      gain.gain.value = at.gain; filter.frequency.value = at.cutoff;
      gain.connect(out); source.start();
      return [source];
    }),
    synth('thunder', '打雷（低沉隆隆）', '暴風雨時，每 20–32 秒一次', 3.7, (ctx, out) => {
      const level = ctx.createGain(); level.gain.value = indoorRain().gain; level.connect(out);
      return [rumbleSound(ctx, rainLoop(ctx).source.buffer, level)];
    })
  ]],
  ['運動', [
    loop('jog', '超慢跑節拍（每分 180 下）', '超慢跑時每步一聲，左右高低不同', (ctx, out) => {
      const volume = savedJogVolume();
      return Array.from({ length: LOOP * 3 }, (_, i) => jogTick(ctx, i + 1, ctx.currentTime + i / 3, volume, out).osc);
    })
  ]],
  ['狗狗瑪吉', dogSounds(0).filter(s => !ownerRecordings.has(s.parts[0].file))],
  ['狗狗莎拉', dogSounds(1)],
  ['散步', [
    loop('street', '街道背景聲', '散步走在戶外街上時', (ctx, out) => {
      const master = ctx.createGain(); master.gain.value = JOURNEY_LEVEL; master.connect(out);
      const { source, gain } = streetBed(ctx, journeyNoise(ctx), master);
      gain.gain.value = STREET_LEVEL;
      return [source];
    }),
    journey('step-indoor', '腳步聲・出門途中（低沉的咚）', '散步出門、回家在大樓內走路，每步一聲（散步聲音開）', JOURNEY['step-indoor'], .5),
    journey('step-street', '腳步聲・街上（咚加細響）', '散步在街上走路，每步一聲（散步聲音開）', streetStep(0), .5),
    journey('bell', '項圈鈴鐺', '遇到朋友，或狗狗停下來聞時', JOURNEY.bell, .5),
    journey('scooter', '機車經過', '散步時機車靠近', JOURNEY.scooter, 1.7),
    journey('bird', '公園鳥叫', '走在公園時，約 6 秒一次', JOURNEY.bird, .5),
    journey('lift', '電梯到達叮咚（兩個音）', '出門或回家，電梯門打開時', JOURNEY.lift, .6)
  ]],
  ['跨年', [
    synth('fw-launch', '煙火升空', '跨年夜或按「放煙火」，窗外', 1.3, (ctx, out) => { const fw = fireworkSynth(ctx, out); fw.launch(); return [...fw.live]; }),
    synth('fw-boom', '煙火爆開（悶悶的砰、劈啪）', '跨年夜或按「放煙火」，窗外', 1.5, (ctx, out) => { const fw = fireworkSynth(ctx, out); fw.boom(); return [...fw.live]; })
  ]],
  ['廚房', [loop('blender', '調理機馬達', '主人打果汁時，廚房', (ctx, out) => blenderSound(ctx, out))]],
  ['玩球', [{...synth('ball-squeak','橡膠球吱聲','丟球前主人壓球，跟隨狗叫聲開關與安靜時間',.3,(ctx,out)=>[squeakSound(ctx,out)]),night:true}]],
  ['瑪吉新增錄音', dogSounds(0).filter(s => ownerRecordings.has(s.parts[0].file))]
];
export const SOUNDS = SECTIONS.flatMap(([, rows]) => rows);
SOUNDS.forEach((s, i) => { s.n = String(i + 1).padStart(2, '0'); });
const byKey = new Map(SOUNDS.map(s => [s.key, s]));
const clock = at => new Date(at + 8 * 3600000).toISOString().slice(11, 19);

export function createSoundPage({ list, heading, row, back, barks }, { win = window, doc = document, later = setTimeout, clear = clearTimeout } = {}) {
  let ctx = null, current = null, unwatch = null, marked = [], markLine = null, slots = [], none = null, more = null;
  try { const saved = JSON.parse(win.localStorage.getItem(MARKS)); if (Array.isArray(saved)) marked = saved.filter(k => byKey.has(k)); } catch {}
  const oddButtons = new Set();

  function stop() {
    if (!current) return;
    const { sources, out, timer, spoken, dog, button } = current;
    current = null;
    clear(timer);
    button.setAttribute('aria-pressed', 'false');
    for (const s of sources) { try { s.stop(); } catch {} }
    out?.disconnect();
    if (spoken) win.speechSynthesis?.cancel?.();
    if (dog) win.dispatchEvent(new win.CustomEvent('home3d:dog-clip-stop'));
  }
  // Called inside the tap, which is what lets an iPad start the sound.
  function audio() {
    const AC = win.AudioContext || win.webkitAudioContext;
    if (!AC) return null;
    if (!ctx || ctx.state === 'closed') ctx = new AC();
    if (ctx.state !== 'running') ctx.resume?.()?.catch?.(() => {});
    return ctx;
  }
  function play(s, button, note) {
    stop();
    const job = { button, sources: [] };
    let seconds = s.seconds, why = '';
    try {
      if (s.night && quietHours()) why = '🌙 21:00–06:00 安靜時間，玩具也不響';
      else if (s.parts) {
        const result = { played: false, reason: '聲音還沒載入', duration: 0 };
        if (quietHours()) result.reason = '🌙 ' + NIGHT;
        else win.dispatchEvent(new win.CustomEvent('home3d:dog-clip', { detail: { parts: s.parts, result } }));
        if (result.played) { job.dog = true; seconds = result.duration; }
        else why = result.reason;
      } else if (s.text) {
        const spoken = win.speechSynthesis, U = win.SpeechSynthesisUtterance;
        if (!spoken || !U) why = '此裝置沒有可用語音';
        else {
          spoken.cancel?.();
          if (s.key === 'tour') spoken.speak(tourUtterance(U, s.text, spoken.getVoices?.() || []));
          else if (!say(spoken, U, s.text, false)) why = '此裝置沒有本機語音';
          job.spoken = !why; seconds = 4;
        }
      } else {
        const c = audio();
        if (!c) why = '此裝置不能播放聲音';
        else {
          job.out = c.createGain(); job.out.connect(c.destination);
          if (s.loop) {
            job.out.gain.setValueAtTime(1, c.currentTime + LOOP - .4);
            job.out.gain.linearRampToValueAtTime(0, c.currentTime + LOOP);
          }
          job.sources = s.play(c, job.out);
        }
      }
    } catch { why = '播放失敗'; }
    note.textContent = why ? '沒有播放：' + why : note.dataset.text;
    if (why) { job.out?.disconnect(); return; }
    current = job;
    button.setAttribute('aria-pressed', 'true');
    job.timer = later(stop, seconds * 1000 + 100);
  }

  function paintMarks() {
    const numbers = marked.map(k => byKey.get(k).n).sort();
    markLine.textContent = '你標記的：' + (numbers.join('、') || '還沒有（聽到怪聲就按「⚠︎ 怪」）');
    for (const b of oddButtons) b.setAttribute('aria-pressed', String(marked.includes(b.dataset.key)));
  }
  function mark(key) {
    marked = marked.includes(key) ? marked.filter(k => k !== key) : [...marked, key];
    try { win.localStorage.setItem(MARKS, JSON.stringify(marked)); } catch {}
    paintMarks();
  }
  function add(tag, text, className) {
    const el = doc.createElement(tag);
    el.textContent = text; if (className) el.className = className;
    list.append(el); return el;
  }
  // One sound: play it, or mark its number. The sound may be set later (the recent list).
  function line(sound) {
    const box = add('div', '', 'sound-line'), line = { box, sound };
    const b = row('', () => play(line.sound, b, line.note), box), text = doc.createElement('span');
    b.className = 'bark-row'; b.setAttribute('aria-pressed', 'false');
    line.label = doc.createElement('span'); line.note = doc.createElement('small');
    text.append(line.label, line.note); b.append(text);
    line.odd = row('⚠︎ 怪', () => mark(line.odd.dataset.key), box);
    line.odd.className = 'sound-odd';
    oddButtons.add(line.odd);
    return line;
  }
  function fill(line, s, title, note) {
    line.sound = s;
    line.label.textContent = title;
    line.note.textContent = line.note.dataset.text = note;
    line.odd.dataset.key = s.key;
    line.odd.setAttribute('aria-label', '標記 ' + s.n + ' 是怪聲');
  }
  // The rows hold still while he reads: a new sound only offers to refresh, so a tap never marks another one.
  function fresh() { more.textContent = '有新的聲音，點這裡更新'; }
  function paintRecent() {
    const heardNow = recent().filter(e => byKey.has(e.key));
    slots.forEach((slot, i) => {
      const e = heardNow[i];
      slot.box.hidden = !e;
      if (!e) return;
      const s = byKey.get(e.key);
      fill(slot, s, s.n + '　' + s.name + (e.n > 1 ? '　×' + e.n : ''), clock(e.at));
    });
    none.hidden = !!heardNow.length;
    more.textContent = '更新最近聽到的聲音';
    paintMarks();
  }

  function show() {
    win.dispatchEvent(new win.CustomEvent('home3d:dog-owner-load'));
    stop(); unwatch?.();
    heading.textContent = '測試聲音';
    list.replaceChildren(); oddButtons.clear();
    row('返回玩具與聲音', back);
    row('狗叫（情境）', barks);
    markLine = add('p', '');
    add('p', '最近聽到的聲音（新的在上）', 'bark-head');
    more = row('更新最近聽到的聲音', paintRecent);
    none = add('p', '還沒有聽到聲音');
    slots = Array.from({ length: 10 }, () => line(SOUNDS[0]));
    for (const [title, rows] of SECTIONS) {
      const dogs = !!rows[0].parts;
      add('p', title + (dogs ? (quietHours() ? '　🌙 ' : '　') + NIGHT : ''), 'bark-head');
      for (const s of rows) fill(line(s), s, s.n + '　' + s.name, s.when);
    }
    paintRecent();
    unwatch = onHeard(fresh);
    list.scrollTop = 0;
  }
  doc.addEventListener('visibilitychange', () => { if (doc.hidden) stop(); });
  win.addEventListener('pagehide', stop);
  return { show, cancel: stop, leave() { stop(); unwatch?.(); unwatch = null; } };
}
