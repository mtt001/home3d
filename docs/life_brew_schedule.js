// The morning pour-over finishes once per scheduled day. Its successor can
// continue until the next timetable row without restarting the brew.
export const MORNING_BREW_SECONDS = 44;
const day = ms => Math.floor((ms + 8 * 3600000) / 86400000);
const scheduledBrew = row => row?.[0] === 6.25 && row[1] === 'brew' && !row.asked;

export function createMorningBrew() {
  let finishedDay = null, interruptedDay = null;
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
        return true;
      }
      return false;
    },
    interrupt(id, elapsed, row, ms) {
      if (id !== 'brew' || elapsed <= 0 || elapsed >= MORNING_BREW_SECONDS || !scheduledBrew(row)) return false;
      interruptedDay = day(ms);
      return true;
    },
    reset() { finishedDay = interruptedDay = null; },
  };
}
