// The last sounds the site really played by itself, for the 「測試聲音」 page (owner 12/26: which one
// was the odd double thud?). In memory only: nothing is stored or sent, and nothing runs per frame.
const KEEP = 10, JOIN = 3000;
let list = [];
const watchers = new Set();

/** Each real playback point calls this once per sound (a loop once, when it starts). */
export function heard(key, at = Date.now()) {
  const i = list.findIndex(e => e.key === key && at - e.at < JOIN);
  const e = i < 0 ? { key, at, n: 1 } : list.splice(i, 1)[0];
  if (i >= 0) { e.at = at; e.n++; }
  list.unshift(e);
  if (list.length > KEEP) list.pop();
  for (const fn of watchers) fn();
}
/** Newest first. */
export const recent = () => list.map(e => ({ ...e }));
export const onHeard = fn => { watchers.add(fn); return () => watchers.delete(fn); };
export const clearLog = () => { list = []; };
