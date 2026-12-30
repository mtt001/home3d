// The morning pour-over finishes once per scheduled day. Its successor can
// continue until the next timetable row without restarting the brew.
export const MORNING_BREW_SECONDS = 44;
const day = ms => Math.floor((ms + 8 * 3600000) / 86400000);
const scheduledBrew = row => row?.[0] === 6.25 && row[1] === 'brew' && !row.asked;

const KEY = 'home3d.morningBrew';

// The day is remembered across a reload, so he brews once a day.
export function createMorningBrew(store = globalThis.window?.localStorage) {
  let finishedDay = null, interruptedDay = null;
  try { [finishedDay, interruptedDay] = JSON.parse(store.getItem(KEY)); } catch {}
  const save = () => { try { store.setItem(KEY, JSON.stringify([finishedDay, interruptedDay])); } catch {} };
  return {
    select(row, ms) {
      if (scheduledBrew(row) && interruptedDay === day(ms))
        return [row[0], 'read', '晨間閱讀 Morning reading'];
      if (finishedDay !== day(ms)) return row;
      if (scheduledBrew(row)) return [row[0], 'coffee', '喝咖啡 Coffee time', { fromBrew: true }];
      if (row?.[0] === 6.5 && row[1] === 'coffee' && !row.asked)
        return [row[0], row[1], row[2], { ...row[3], fromBrew: true }];
      return row;
    },
    complete(id, elapsed, row, ms) {
      if (id === 'brew' && elapsed >= MORNING_BREW_SECONDS && scheduledBrew(row)) {
        finishedDay = day(ms);
        save();
        return true;
      }
      return false;
    },
    interrupt(id, elapsed, row, ms) {
      if (id !== 'brew' || elapsed <= 0 || elapsed >= MORNING_BREW_SECONDS || !scheduledBrew(row)) return false;
      interruptedDay = day(ms);
      save();
      return true;
    },
    reset() { finishedDay = interruptedDay = null; },
  };
}

// Stopped in the middle of the pour-over: first his hands carry what they hold back to its place (s).
export const STOW = 1.5;
export const JUICE_STOW = 1.2;
// Juice: he works at the worktop beside the sink, and side-steps towards it to wash the fruit
// and to rinse the bell under the tap (cm along the counter).
export const JUICE_STEP = 44;
// And a small step towards the hob, so the fruit and milk are not poured across his body.
export const JUICE_BACK = -12;
// And to pour he stands square to the glass, so neither arm has to cross him.
export const JUICE_POUR = 14;
// While he is at the sink, or not yet at the beaker, the left arm has nothing to hold.
export function juiceAway(t) {
  const ease = x => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };
  return Math.max(ease((6.2 - t) / 1.4), ease((t - 30.4) / 1.4) * ease((38.4 - t) / 1.5), ease((t - 44.9) / 1.2));
}
export function juiceStep(life) {
  if (life?.id !== 'juice') return 0;
  const ease = x => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };
  const there = (from, to) => ease((life.t - from) / 1.4) * ease((to - life.t) / 1.4);
  return (JUICE_STEP * Math.max(there(1.9, 6.2), there(30.4, 37.4), there(35.8, 40.4) * 14 / JUICE_STEP) - JUICE_BACK * there(7, 21.6) - JUICE_POUR * ease((life.t - 39.2) / 1.4) * ease((52 - life.t) / .9)) *
    (life.stow == null ? 1 : 1 - ease(life.stow / JUICE_STOW));
}
export const BREW_STOW = 2.6;
// The dogs' meal at the counter (s).
export const MEAL_SECONDS = 38.6;   // the last 3 s: he takes up the two dishes
// Then he carries them to the feeding place (`feed` with fromKitchen). Its clock starts late in the
// 14 s feed cycle, so the dogs' own timing (sit, then eat from 10.9) begins as the dishes are down.
export const SERVE_FROM = 8.6, SERVE_SECONDS = 27;
export const SERVE_STOW = 3;   // told to stop with the dishes in his hands: down with them, then up (s)
const step = x => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };
/** How far he is down in the squat that sets the dishes on the floor, 0..1. */
export function serveLow(pose) {
  if (!pose?.fromKitchen) return 0;
  const k = pose.carry ? 0 : step((pose.t - SERVE_FROM) / 1.8) * (1 - step((pose.t - 11.1) / 1.3));
  if (pose.stow == null) return k;
  const s = pose.stow / SERVE_STOW;
  // Told to stop with the dishes in his hands: down with them first, then up.
  return pose.t > 10.8 ? k * (1 - step(s)) : (k + (1 - k) * step(s / .45)) * (1 - step((s - .55) / .45));
}
/** How far the dishes have left his hands for the floor, 0..1. */
export function servePlaced(pose) {
  if (pose.carry && pose.stow == null) return 0;
  const k = pose.carry ? 0 : step((pose.t - 10.4) / .4);
  return pose.stow == null ? k : Math.max(k, step((pose.stow / SERVE_STOW - .45) / .1));
}
