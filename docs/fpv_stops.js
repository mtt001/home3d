// Multi-stop queue for minimap navigation (owner 2026-12-14): tapping the
// minimap while already walking appends a stop instead of re-routing. Each
// leg is planned with the same map planner as a single tap (findMapPath).
// Pure logic, no DOM, so it can be unit-tested.

const finite = p => p && Number.isFinite(p.x) && Number.isFinite(p.y);
const copy = p => ({ x: p.x, y: p.y });

export function createStopQueue({ plan }) {
  if (typeof plan !== 'function') throw new TypeError('plan(from, target) is required');
  let legs = [];        // queued legs after the current one: {target, goal, path}
  let index = 0;        // 1-based number of the leg being walked (0 = idle)
  let total = 0;        // stops accepted in this run

  function makeLeg(from, target) {
    if (!finite(from) || !finite(target)) return null;
    const path = (plan(from, target) || []).filter(finite).map(copy);
    if (!path.length) return null;
    return { target: copy(target), goal: path.at(-1), path };
  }
  // Start a fresh run from the current position (not walking yet).
  function start(from, target) {
    legs = [];
    const leg = makeLeg(from, target);
    if (!leg) { index = 0; total = 0; return null; }
    index = 1; total = 1;
    return leg;
  }
  // Append a stop while walking. `lastGoal` is where the current leg ends.
  function add(lastGoal, target) {
    const from = legs.length ? legs.at(-1).goal : lastGoal;
    const leg = makeLeg(from, target);
    if (!leg) return null;
    legs.push(leg); total++;
    return leg;
  }
  // Current leg finished. Re-plan the next leg from where the walker really is,
  // so drift or a nudge never leaves it stuck; fall back to the queued path.
  function next(point) {
    while (legs.length) {
      const queued = legs.shift();
      const leg = makeLeg(point, queued.target) || (queued.path.length ? queued : null);
      index++;
      if (leg) return leg;
    }
    index = 0;
    return null;
  }
  function clear() { legs = []; index = 0; total = 0; }
  // Points for the minimap after the current leg, and the numbered stop ends.
  function pendingPath() { return legs.flatMap(leg => leg.path); }
  function stopGoals() { return legs.map(leg => leg.goal); }
  return {
    start, add, next, clear, pendingPath, stopGoals,
    get index() { return index; },
    get total() { return total; },
    get remaining() { return legs.length; },
  };
}
