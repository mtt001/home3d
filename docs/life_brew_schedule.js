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
// The dogs' meal at the counter (s).
export const MEAL_SECONDS = 36;
