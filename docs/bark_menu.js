// 「狗叫」 page of the 狗狗 menu (owner 12/26): every recording, and every situation in which the dogs
// make a sound. Loaded on the first opening. It asks jrt_voice.js for one chosen recording, or starts
// the same command as the menu does and reports what was then really heard.
import { voiceClips, quietHours } from './jrt_voice.js';

export const NAMES = ['瑪吉', '莎拉'];
const IDS = ['狗-1', '狗-2'];
const QUIET = '21:00–06:00 安靜時間，狗狗不叫';
const GAP = 350;
export const KINDS = [['single', '叫一聲'], ['double', '叫兩聲'], ['triple', '叫三聲'], ['hungry', '催吃飯'],
  ['whine', '嗚咽抱怨'], ['ready', '等丟球的嗚嗚聲'], ['tug', '拔河低吼'], ['pet', '被摸的滿足聲'], ['pant', '喘氣'], ['squeak', '啾啾玩具']];
const BARKS = new Set(['single', 'double', 'triple', 'hungry']);
const MEAL = new Set(['hungry', 'whine']);
export const dogsOf = choice => choice === 2 ? [0, 1] : [choice];
const clipsOf = [voiceClips(false), voiceClips(true)];

/** Every recording of the chosen dog or dogs, in the order 全部播放 takes them. 叫三聲 is made of the
 * one- and two-bark recordings, so it adds no recording and is not repeated here. */
export function playlist(choice) {
  return dogsOf(choice).flatMap(d => KINDS.filter(([kind]) => kind !== 'triple' && clipsOf[d][kind])
    .flatMap(([kind, label]) => clipsOf[d][kind].map((parts, i) => ({ d, kind, label, i, n: clipsOf[d][kind].length, parts }))));
}

/** One recording after the other, never two at once. */
export function createQueue(emit, later = setTimeout, clear = clearTimeout) {
  let timer, run = 0, busy = false, ended = null;
  function stop(reason = '') {
    run++; clear(timer);
    if (!busy) return;
    busy = false;
    emit('home3d:dog-clip-stop', {});
    ended?.(reason);
  }
  function play(jobs, step, end) {
    stop();
    const mine = ++run; busy = true; ended = end;
    let k = 0;
    (function next() {
      if (mine !== run) return;
      const job = jobs[k++];
      if (!job) { busy = false; end?.(''); return; }
      const result = { played: false, reason: '聲音還沒載入', duration: 0 };
      emit('home3d:dog-clip', { parts: job.parts, result });
      step?.(job, result);
      if (!result.played) { busy = false; end?.(result.reason); return; }
      timer = later(next, result.duration * 1000 + GAP);
    })();
  }
  return { play, stop, get busy() { return busy; } };
}

// The real situations. `want` names the cue actions (and meal sounds) that belong to each.
export const SITUATIONS = [
  { id: 'call', name: '叫過來', note: '聽到叫牠先應一聲，出發時再叫', command: 'call', want: ['call', 'bark'], wait: 20 },
  { id: 'heard', name: '聽懂指令（汪一聲）', note: '下「握手」指令，聽懂時汪一聲', command: 'shake', want: ['bark'], wait: 10 },
  { id: 'search', name: '找到球叼回來', note: '聞到、叼回來坐好後叫兩聲，約半分鐘', command: 'search', want: ['find', 'pick', 'bark'], last: d => d.action === 'bark' && d.times === 2, wait: 60 },
  { id: 'invite', name: '蹦蹦轉一圈', note: '聽懂時汪一聲，接著轉圈', command: 'spin', want: ['bark', 'invite'], wait: 15 },
  { id: 'fetch', name: '等你丟球', note: '跑到面前嗚嗚等你丟，幾秒後；撿到球再叫一聲', command: 'fetch', want: ['ready', 'pick'], last: d => d.action === 'pick', wait: 45 },
  { id: 'tug', name: '拔河', note: '丟出拔河繩，狗狗咬住時低吼', toy: '🪢 拔河', want: ['tug'], wait: 30 },
  { id: 'squeak', name: '拋啾啾球', note: '拋球，狗狗咬到時啾啾叫', toy: '🎾 拋球', want: ['squeak'], wait: 30 },
  { id: 'pet', name: '摸摸頭', note: '手摸到時發出滿足聲', command: 'pet', want: ['pet'], wait: 60 },
  { id: 'hungry', name: '準備狗飯催促', note: '主人走去準備狗飯，瑪吉在旁邊看，約 40 秒後催叫', scene: true, maji: true, want: ['hungry'], wait: 90 },
  { id: 'whine', name: '等不到飯嗚咽', note: '主人走去準備狗飯，瑪吉看到就嗚咽，約半分鐘後', scene: true, maji: true, want: ['whine'], wait: 90 },
  { id: 'workout', name: '運動時在旁邊叫', note: '開始開合跳，狗狗跟著跳起來時發出邀玩叫，約半分鐘內', move: 'jacks', want: ['invite'], wait: 90 },
  { id: 'pant', name: '跑一跑喘氣', note: '讓牠們去玩玩，跑快時喘氣（需「個性開」，不一定每次）', command: 'romp', want: ['pant'], wait: 30 },
  { id: 'chase', name: '追逐', how: '狗狗自己追著玩時後面那隻會叫。這裡不能指定，讓牠們在家自由活動就會遇到。' },
  { id: 'street', name: '趴窗邊看街上叫', how: '白天電視關著，狗狗自己上椅子看窗外時偶爾叫一聲。' },
  { id: 'walk', name: '散步時喘氣', how: '室外散步的狗狗沒有喘氣聲；在家跑快時才聽得到（上面「跑一跑喘氣」）。' }
];
const HEARD = { call: '汪（一聲）', find: '汪（一聲）', pick: '汪（一聲）', invite: '邀玩叫', ready: '嗚嗚聲', tug: '拔河低吼',
  squeak: '啾啾聲', pet: '滿足聲', pant: '喘氣', hungry: '催飯叫', whine: '嗚咽' };
const heardText = d => d.action === 'bark' ? '汪（' + ['一', '兩', '三'][(d.times || 3) - 1] + '聲）' : HEARD[d.action || d.kind];

/** Listens for the sounds of one situation and says what was really heard. */
export function createWatch(win, say, later = setTimeout, clear = clearTimeout) {
  let stop = () => {};
  return {
    stop: () => stop(),
    start(s, ticket = () => null) {
      stop();
      let heard = false, why = '', open = true;
      const cue = ({ detail }) => {
        if (!detail || !s.want.includes(detail.action || detail.kind)) return;
        // jrt_voice.js writes its answer on the cue, in the same turn: read it after that.
        later(() => {
          const result = detail.result;
          if (!open || !result) return;
          if (result.played) { heard = true; say(s, '🔊 聽到：' + heardText(detail)); }
          else if (result.reason && result.reason !== '剛叫過') { why = result.reason; if (!heard) say(s, '🔇 ' + why); }
          if (s.last ? s.last(detail) : result.played) stop();
        }, 0);
      };
      win.addEventListener('home3d:dog-cue', cue);
      win.addEventListener('home3d:dog-meal-voice', cue);
      const timer = later(() => {
        const t = ticket();
        stop();
        if (!heard) say(s, '🔇 ' + (t?.state === 'fail' && t.detail || why || '這次沒有聽到叫聲，請再試一次'));
      }, s.wait * 1000);
      stop = () => {
        open = false; clear(timer); stop = () => {};
        win.removeEventListener('home3d:dog-cue', cue);
        win.removeEventListener('home3d:dog-meal-voice', cue);
      };
    }
  };
}

export function createBarkPage(env, { win = window, doc = document, later = setTimeout, clear = clearTimeout } = {}) {
  const { ctx, list, heading, row } = env;
  const emit = (type, detail) => win.dispatchEvent(new CustomEvent(type, { detail }));
  const queue = createQueue(emit, later, clear);
  const next = {}, said = {}, lines = {};
  let shown = false, allButton = null;
  const notice = text => ctx.stage.homeNotice?.(text);
  const watch = createWatch(win, (s, text) => {
    said[s.id] = text; if (lines[s.id]) lines[s.id].textContent = text; notice(s.name + '　' + text);
  }, later, clear);
  const voiceButton = () => doc.querySelector('#dogActions [aria-label$="狗叫聲"]');
  const muted = () => voiceButton()?.getAttribute('aria-pressed') === 'false';
  const stop = () => queue.stop();

  function add(tag, text, className) {
    const el = doc.createElement(tag);
    el.textContent = text; if (className) el.className = className;
    list.append(el); return el;
  }
  // A row with a small second line; VoiceOver reads both.
  function line(name, note, fn) {
    const b = row('', fn), box = doc.createElement('span'), label = doc.createElement('span'), small = doc.createElement('small');
    label.textContent = name; small.textContent = note;
    box.append(label, small); b.append(box); b.className = 'bark-row';
    b.label = label; b.small = small;
    return b;
  }
  const nod = d => {
    const pose = (ctx.dogs?.() || []).find(p => p.id === IDS[d]);
    if (pose && pose.state !== 'sleep' && pose.sofa !== 'sleep') emit('home3d:dog-reply', { id: IDS[d] });
  };
  const count = kind => dogsOf(env.dog()).filter(d => clipsOf[d][kind])
    .map(d => (env.dog() === 2 ? NAMES[d] + ' ' : '') + '共 ' + clipsOf[d][kind].length + ' 段').join('、');

  function tapKind(kind, b) {
    watch.stop(); stop();
    const jobs = dogsOf(env.dog()).filter(d => clipsOf[d][kind]).map(d => {
      const n = clipsOf[d][kind].length, i = (next[d + kind] || 0) % n;
      return { d, kind, i, n, parts: clipsOf[d][kind][i] };
    });
    const played = [];
    queue.play(jobs, (job, result) => {
      if (!result.played) return;
      next[job.d + job.kind] = job.i + 1;
      if (BARKS.has(job.kind)) nod(job.d);
      played.push(NAMES[job.d] + ' 第 ' + (job.i + 1) + '／' + job.n + ' 段');
      b.small.textContent = '播放了：' + played.join('、');
    }, reason => { if (reason) b.small.textContent = '沒有播放：' + reason; });
  }
  function playAll() {
    if (queue.busy && allButton?.getAttribute('aria-pressed') === 'true') { stop(); return; }
    watch.stop(); stop();
    const b = allButton, jobs = playlist(env.dog());
    const state = (on, text) => {
      b.setAttribute('aria-pressed', String(on));
      b.label.textContent = on ? '停止' : '全部播放';
      b.small.textContent = text;
    };
    let done = 0;
    queue.play(jobs, (job, result) => {
      if (!result.played) return;
      done++;
      if (BARKS.has(job.kind)) nod(job.d);
      state(true, NAMES[job.d] + '・' + job.label + ' 第 ' + (job.i + 1) + '／' + job.n + ' 段（' + done + '／' + jobs.length + '）');
    }, reason => state(false, reason ? '沒有播放：' + reason : done === jobs.length ? '播完了，共 ' + done + ' 段' : '已停止（' + done + '／' + jobs.length + '）'));
  }

  // The 🐾 玩具 buttons of dog_toy_view.js, pressed for him once they are on the screen.
  function toy(label) {
    const find = () => [...ctx.stage.querySelectorAll('button')].find(b => b.textContent === label);
    if (!ctx.fpv.active) ctx.fpv.setActive?.(true, { avatar: true });
    // The toys wait for him to be free, so a game or a chore ends first.
    ctx.play?.game?.stop?.(); ctx.fpv.stopOwner?.();
    let tries = 30;
    (function press() {
      const button = find(), panel = button?.parentElement, box = panel?.parentElement;
      if (button && !box.hidden && ctx.fpv.playOwner) {
        if (panel.hidden) box.firstElementChild.click();
        button.click();
        return;
      }
      if (--tries > 0) return later(press, 150);
      watch.stop(); notice('現在不能丟玩具：請先到室內，結束手邊的事再試');
    })();
  }
  // The other games do not start while the toys are out.
  const putToysAway = () => [...ctx.stage.querySelectorAll('button')].find(b => b.textContent === '✕ 收玩具')?.click();
  function situation(s) {
    stop(); watch.stop();
    let ticket = null;
    env.close();
    if (!s.toy) putToysAway();
    // A dog that is still in a game does not watch him fill the bowls or train beside him.
    if (s.scene || s.move) ctx.play?.game?.stop?.();
    watch.start(s, () => ticket);
    if (quietHours()) notice('🌙 ' + QUIET + '，動作照做');
    if (s.command) ticket = env.send(s.command);
    else if (s.toy) toy(s.toy);
    else if (s.move) ticket = env.execute(() => ctx.fpv.chooseExercise(s.move));
    else ticket = env.execute(() => {
      if (!ctx.fpv.active) ctx.fpv.setActive?.(true, { avatar: true });
      return ctx.fpv.startScene('feed', '準備狗狗的飯');
    });
    // Refused at once: the menu has said why.
    if (ticket?.state === 'fail') watch.stop();
  }

  function show(focus) {
    stop(); shown = true;
    emit('home3d:dog-owner-load', {});
    heading.textContent = '狗叫';
    list.replaceChildren();
    row('返回狗狗', () => env.back());
    if (quietHours()) add('p', '🌙 ' + QUIET);
    const group = add('div', '', 'who');
    group.role = 'group'; group.setAttribute('aria-label', '選擇狗狗');
    [...NAMES, '一起'].forEach((name, i) => row(name, () => { env.remember(i); watch.stop(); show(i); }, group)
      .setAttribute('aria-pressed', String(i === env.dog())));
    if (muted()) line('🔊 叫聲開', '叫聲目前關閉，點這裡打開', () => { voiceButton()?.click(); });
    add('p', '聲音（點一下換下一段）', 'bark-head');
    allButton = line('全部播放', '共 ' + playlist(env.dog()).length + ' 段', playAll);
    allButton.setAttribute('aria-pressed', 'false');
    for (const [kind, label] of KINDS) {
      if (!dogsOf(env.dog()).some(d => clipsOf[d][kind])) continue;
      const name = label + (MEAL.has(kind) && env.dog() === 2 ? '（瑪吉）' : '');
      const b = line(name, count(kind), () => tapKind(kind, b));
    }
    add('p', '情境（讓狗狗真的做一次）', 'bark-head');
    for (const s of SITUATIONS) {
      if (s.maji && env.dog() === 1) continue;
      if (s.how) { const box = add('div', s.name, 'bark-how'), small = doc.createElement('small'); small.textContent = s.how; box.append(small); continue; }
      const b = line(s.name, said[s.id] || s.note, () => situation(s));
      lines[s.id] = b.small;
    }
    if (focus === undefined) list.scrollTop = 0;
    else [...group.children][focus]?.focus({ preventScroll: true });
  }

  const hidden = () => { if (doc.hidden) { stop(); watch.stop(); } };
  doc.addEventListener('visibilitychange', hidden);
  win.addEventListener('pagehide', () => { stop(); watch.stop(); });
  win.addEventListener('home3d:command', stop);
  // 叫聲開/關 changed: stop, and show or remove the switch row.
  let wasMuted = muted();
  win.addEventListener('home3d:voice-status', () => {
    const now = muted();
    if (now === wasMuted) return;
    wasMuted = now;
    if (shown && heading.textContent === '狗叫') show(env.dog()); else stop();
  });
  return { show: () => show(), cancel() { watch.stop(); stop(); }, leave() { shown = false; for (const k of Object.keys(lines)) delete lines[k]; stop(); } };
}
