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
