// Small first-person event layer: posture, nearby sights, and dog greetings.
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const angleTo = (from, to) => Math.atan2(to.x - from.x, from.y - to.y);
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function createEvents({ host, M, getDogBrain, nav, getTVScreen, originX = 0, originY = 0, onPose, onManual }) {
  let active = false, crouched = false, mode = null, targetYaw = 0, targetPitch = 0, previousPose = null, previousCrouched = false;
  let yaw = 0, pitch = 0, orbit = 0, chased = new Set();
  const root = document.createElement('div');
  root.className = 'fpv-events';
  root.innerHTML = `<style>
    .fpv-events{position:absolute;right:18px;bottom:18px;z-index:40;display:flex;flex-direction:column;gap:9px;align-items:flex-end;font-family:-apple-system,BlinkMacSystemFont,"PingFang TC",sans-serif;pointer-events:none}
    .fpv-events button{pointer-events:auto;border:1px solid #ffffff55;border-radius:18px;padding:11px 16px;color:#fff;background:linear-gradient(145deg,#233b50ee,#101c2bee);box-shadow:0 8px 25px #06132166, inset 0 1px #ffffff2b;font:600 14px -apple-system,BlinkMacSystemFont,"PingFang TC",sans-serif;letter-spacing:.03em;backdrop-filter:blur(12px);cursor:pointer;transition:transform .18s,background .18s,opacity .18s}
    .fpv-events button:hover{transform:translateY(-2px);background:linear-gradient(145deg,#35627c,#172b40)}
    .fpv-events button:active{transform:scale(.97)} .fpv-events button:disabled{opacity:.38;cursor:default;transform:none}
    .fpv-events .posture{font-size:12px;padding:8px 13px;color:#e5f4ff}
    @media(max-width:600px){.fpv-events{right:14px;bottom:155px;gap:7px}.fpv-events button{padding:10px 13px;font-size:13px}}
  </style>
  <button class="posture" type="button" aria-label="切換蹲下姿勢">↧ 蹲下　C</button>
  <button class="tv" type="button">📺　坐下看電視</button>
  <button class="window" type="button">🌿　看看窗景</button>`;
  const posture = root.querySelector('.posture'), tvButton = root.querySelector('.tv'), windowButton = root.querySelector('.window');
  tvButton.hidden = true; windowButton.hidden = true;
  const windows = () => Array.isArray(M?.openings) ? M.openings.filter(o => o.type === 'window' && o.name === '客廳臨街窗') : [];
  // Aim from the actual screen center and its local +Z face normal.
  const tvs = () => {
    const screen = getTVScreen?.();
    if (!screen) return [];
    screen.updateWorldMatrix(true, false);
    const center = new screen.position.constructor(), normal = new screen.position.constructor();
    screen.getWorldPosition(center);
    screen.getWorldDirection(normal);
    return [{ x:center.x + originX, y:center.z + originY, height:center.y, nx:normal.x, ny:normal.z }];
  };
  function nearest(point, list, getPoint) {
    let best = null, bestD = Infinity;
    for (const item of list) { const p = getPoint(item), d = distance(point, p); if (d < bestD) { best = { item, point:p, distance:d }; bestD = d; } }
    return best;
  }
  function windowPoint(o) { return { x:(o.x0+o.x1)/2, y:(o.y0+o.y1)/2, height:((o.sill??90)+(o.top??220))/2 }; }
  function syncButtons(point) {
    const tv = point && nearest(point, tvs(), f => f), win = point && nearest(point, windows(), windowPoint);
    tvButton.hidden = !active || !tv || (mode !== 'tv' && tv.distance > 240);
    windowButton.hidden = !active || !win || (mode !== 'window' && win.distance > 240);
    tvButton.textContent = mode === 'tv' ? '↩　離開電視視角' : '📺　坐下看電視';
    windowButton.textContent = mode === 'window' ? '↩　離開窗景視角' : '🌿　看看窗景';
  }
  function manual(pose) {
    mode = null; previousPose = null;
    if (pose) { yaw = pose.yaw; pitch = targetPitch = pose.pitch; }
  }
  function setMode(name, point) {
    if (mode === name) {
      mode = null;
      if (previousPose) { yaw = previousPose.yaw; pitch = targetPitch = previousPose.pitch; point.x=previousPose.x; point.y=previousPose.y; crouched=previousCrouched; posture.textContent = crouched ? '↥ 站起　C' : '↧ 蹲下　C'; onPose?.(previousPose); }
      previousPose = null;
      return;
    }
    const candidate = name === 'tv' ? nearest(point, tvs(), f => f) : nearest(point, windows(), windowPoint);
    if (!candidate || candidate.distance > 240) return;
    onManual?.();
    if (!mode) { previousPose = { yaw, pitch, x:point.x, y:point.y }; previousCrouched = crouched; }
    mode = name;
    if (name === 'tv') { crouched = true; posture.textContent = '↥ 站起　C'; }
    let destination;
    if (name === 'tv') {
      const screen = candidate.item;
      const distanceFromScreen = 230;
      destination = { x:screen.x - screen.nx * distanceFromScreen, y:screen.y - screen.ny * distanceFromScreen };
    } else {
      const win = candidate.item;
      const dx=win.x1-win.x0, dy=win.y1-win.y0, length=Math.hypot(dx,dy)||1;
      // Window lies on its segment; stand 80 cm into the room (positive Y side here).
      destination = { x:candidate.point.x, y:candidate.point.y + 80 };
    }
    if (!nav?.free?.(destination.x, destination.y)) {
      const dx=destination.x-candidate.point.x, dy=destination.y-candidate.point.y, length=Math.hypot(dx,dy)||1;
      let found=null;
      for (let d=name==='tv'?220:80; d>=120; d-=10) {
        const test={x:candidate.point.x+dx/length*d,y:candidate.point.y+dy/length*d};
        if (nav.free(test.x,test.y)) { found=test; break; }
      }
      if (found) destination=found;
    }
    point.x=destination.x; point.y=destination.y;
    targetYaw = angleTo(point, candidate.point);
    targetPitch = Math.atan2((candidate.item.height ?? 100) - 100, Math.hypot(candidate.point.x-point.x, candidate.point.y-point.y));
  }
  function clearChase() {
    const brain = getDogBrain?.();
    for (const id of chased) brain?.clearChaseTarget?.(id) ?? brain?.setChaseTarget?.(id, null);
    chased.clear();
  }
  function reset() { mode = null; crouched = false; orbit = 0; pitch = targetPitch = 0; clearChase(); posture.textContent = '↧ 蹲下　C'; }
  function setActive(value) {
    active = !!value;
    if (active) { if (!root.isConnected) host.append(root); }
    else { reset(); root.remove(); }
  }
  posture.addEventListener('click', () => { crouched = !crouched; posture.textContent = crouched ? '↥ 站起　C' : '↧ 蹲下　C'; });
  tvButton.addEventListener('click', () => { if (lastPoint) setMode('tv', lastPoint); });
  windowButton.addEventListener('click', () => { if (lastPoint) setMode('window', lastPoint); });
  let lastPoint = null;
  function keydown(e) { if (active && !e.repeat && e.key.toLowerCase() === 'c' && !e.target.closest?.('input,textarea,select')) { e.preventDefault(); posture.click(); } }
  window.addEventListener('keydown', keydown, true);
  function update(point, playerYaw, dt = 0) {
    if (!active || !point) return;
    lastPoint = point;
    if (mode) {
      const list = mode === 'tv' ? tvs() : windows(), getPoint = mode === 'tv' ? f => f : windowPoint;
      const found = nearest(point, list, getPoint);
      if (!found || found.distance > 300) manual();
      else { targetYaw = angleTo(point, found.point); targetPitch = Math.atan2((found.point.height ?? 100) - 100, found.distance); }
    }
    let desiredYaw = mode ? targetYaw : playerYaw;
    let delta = Math.atan2(Math.sin(desiredYaw-yaw), Math.cos(desiredYaw-yaw));
    yaw += delta * (1 - Math.exp(-Math.max(0, dt) * (mode ? 5 : 16)));
    pitch += (targetPitch-pitch) * (1 - Math.exp(-Math.max(0, dt) * 5));
    if (mode) onPose?.({ yaw, pitch });
    else yaw = playerYaw;
    syncButtons(point);
    const brain = getDogBrain?.(), dogs = brain?.poses || [];
    if (!brain) { chased.clear(); return; }
    const nearby = new Set();
    for (const dog of dogs) if (distance(point, dog) < 210) {
      nearby.add(dog.id); orbit += Math.max(0,dt) * 1.2;
      const a = orbit + (dogs.indexOf(dog) * Math.PI * 2 / Math.max(1,dogs.length));
      brain.setChaseTarget?.(dog.id, { x:point.x + Math.cos(a)*58, y:point.y + Math.sin(a)*58 });
    }
    for (const id of chased) if (!nearby.has(id)) brain.clearChaseTarget?.(id) ?? brain.setChaseTarget?.(id,null);
    chased = nearby;
  }
  return { update, reset, setActive, height:() => crouched ? 100 : 160, manual };
}
