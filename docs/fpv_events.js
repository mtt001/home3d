// Small first-person event layer: posture, nearby sights, and dog greetings.
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const angleTo = (from, to) => Math.atan2(to.x - from.x, from.y - to.y);
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
import * as seats from './fpv_seats.js';
import { seatPose } from './fpv_seats.js';

// Keep approaching dogs on their own side of the walking line. The previous
// pair of fixed ±Y targets could lead a dog directly across the next step.
// Choose destinations only. The brain still owns all movement and collisions.
export function walkingCompanions() {
  let x, y, forwardX, forwardY, walking = 0;
  const lanes = new Map();
  function reset() { x = y = undefined; walking = 0; lanes.clear(); }
  function update(p, yaw, dt) {
    const dx = p.x - x, dy = p.y - y, movement = Math.hypot(dx, dy);
    if (!Number.isFinite(movement) || movement > 36) {
      reset();
      forwardX = Math.sin(yaw); forwardY = -Math.cos(yaw);
    } else if (movement > .1) {
      forwardX = dx / movement; forwardY = dy / movement;
      walking = .3;
    } else walking = Math.max(0, walking - dt);
    x = p.x; y = p.y;
  }
  function target(dog, dogs, brain) {
    const cross = d => (d.y - y) * forwardX - (d.x - x) * forwardY;
    const along = (dog.x - x) * forwardX + (dog.y - y) * forwardY;
    const offset = cross(dog);
    // A little hysteresis stops a dog directly ahead flipping sides.
    const index = dogs.indexOf(dog);
    const side = Math.abs(offset) > 8 ? Math.sign(offset) : lanes.get(dog.id) || (index ? 1 : -1);
    lanes.set(dog.id, side);
    const paired = dogs.some(d => d !== dog && distance(d, dog) < 180 && side * cross(d) > 0);
    const stagger = paired ? (index ? 34 : -34) : 0;
    let ahead = (walking ? -39 : 0) + stagger;
    // If caught in front, move out of the stride first, before following.
    if (walking && along > -15 && along < 135 && Math.abs(offset) < 43) ahead = along + 15;
    const at = (f, r) => ({ x: x + forwardX * f - forwardY * r, y: y + forwardY * f + forwardX * r });
    const flank = at(ahead, side * 61);
    const free = brain.playPoint?.(flank);
    if (!free || side * cross(free) >= 39) return flank;
    // A narrow corridor may not have space abreast. Fall in single file.
    return at(-68 - index * 58, side * 16);
  }
  return { reset, update, target };
}

export function createEvents({ host, M, getDogBrain, getDogGuideId = () => null, getTVScreen, getFurniture, originX = 0, originY = 0, onPose, onManual, onAvatarToggle, onLeashesToggle, nav, onSeatApproach }) {
  let active = false, crouched = false, dogView = false, mode = null, seated = null, targetYaw = 0, targetPitch = 0, previousPose = null, previousCrouched = false;
  let yaw = 0, pitch = 0, chased = new Set();
  const root = document.createElement('div');
  root.className = 'fpv-events';
  root.innerHTML = `<style>
    .fpv-events{position:absolute;right:18px;bottom:18px;z-index:40;display:flex;flex-direction:column;gap:9px;align-items:flex-end;font-family:-apple-system,BlinkMacSystemFont,"PingFang TC",sans-serif;pointer-events:none}
    .fpv-events button{pointer-events:auto;border:1px solid #ffffff55;border-radius:18px;padding:11px 16px;color:#fff;background:linear-gradient(145deg,#233b50ee,#101c2bee);box-shadow:0 8px 25px #06132166, inset 0 1px #ffffff2b;font:600 14px -apple-system,BlinkMacSystemFont,"PingFang TC",sans-serif;letter-spacing:.03em;backdrop-filter:blur(12px);cursor:pointer;transition:transform .18s,background .18s,opacity .18s}
    .fpv-events button:hover{transform:translateY(-2px);background:linear-gradient(145deg,#35627c,#172b40)}
    .fpv-events button:active{transform:scale(.97)} .fpv-events button:disabled{opacity:.38;cursor:default;transform:none}
    .fpv-events .posture{font-size:12px;padding:8px 13px;color:#e5f4ff}
    .fpv-events .dog-view{font-size:12px;padding:8px 13px;color:#fff0d7;touch-action:manipulation}
    .fpv-events .dog-view[hidden]{display:none}
    .fpv-events .dog-view[aria-pressed="true"]{background:linear-gradient(145deg,#805c2eee,#392918ee)}
    .fpv-events .seat-confirm{background:#245c48ee}.fpv-events .seat-confirm[hidden]{display:none}
    .fpv-events .hint{color:#fff;background:#172b40e8;border-radius:12px;padding:8px 12px;font-size:13px}.fpv-events .hint[hidden]{display:none}
    @media(max-width:600px){.fpv-events{right:14px;bottom:max(250px,calc(env(safe-area-inset-bottom) + 230px));gap:5px}.fpv-events button{padding:8px 11px;font-size:12px}}
  </style>
  <button class="avatar" type="button" aria-pressed="false">👤　第三人稱　V</button>
  <button class="leashes" type="button" aria-pressed="false" title="顯示或收起連到瑪吉、莎拉胸背帶的牽繩">🐕　開啟雙牽繩</button>
  <button class="dog-view" type="button" aria-pressed="false" hidden>🐕 狗狗視角</button>
  <button class="posture" type="button" aria-label="切換蹲下姿勢">↧ 蹲下　C</button>
  <button class="seat-confirm" type="button" hidden>🪑　坐下</button>
  <span class="hint" role="status" hidden></span>
  <button class="tv" type="button">📺　坐下看電視</button>
  <button class="window" type="button">🌿　看看窗景</button>`;
  const posture = root.querySelector('.posture'), avatarButton = root.querySelector('.avatar'), leashButton = root.querySelector('.leashes'), dogViewButton = root.querySelector('.dog-view'), tvButton = root.querySelector('.tv'), windowButton = root.querySelector('.window'), seatButton = root.querySelector('.seat-confirm'), hint = root.querySelector('.hint');
  let leashesEnabled = false;
  const setLeashesEnabled = value => {
    leashesEnabled = Boolean(value) && avatarButton.getAttribute('aria-pressed') === 'true';
    leashButton.setAttribute('aria-pressed', String(leashesEnabled));
    leashButton.textContent = leashesEnabled ? '🐕　收起雙牽繩' : '🐕　開啟雙牽繩';
    leashButton.hidden = !active || avatarButton.getAttribute('aria-pressed') !== 'true';
    onLeashesToggle?.(leashesEnabled);
  };
  leashButton.hidden = true;
  leashButton.addEventListener('click', () => setLeashesEnabled(!leashesEnabled));
  let hintTimer = null;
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
  function windowPoint(o) { return { x:o.x0+(o.x1-o.x0)*0.27, y:(o.y0+o.y1)/2, height:((o.sill??90)+(o.top??220))/2 }; }
  function syncButtons(point) {
    const tv = point && nearest(point, tvs(), f => f), win = point && nearest(point, windows(), windowPoint);
    tvButton.hidden = !active || !tv || (mode !== 'tv' && tv.distance > 240);
    windowButton.hidden = !active || !win || (mode !== 'window' && win.distance > 240);
    tvButton.textContent = mode === 'tv' ? '↩　退出電視視角' : '📺　坐下看電視';
    windowButton.textContent = mode === 'window' ? '↩　退出窗景視角' : '🌿　看看窗景';
  }
  let tvSeat=null;
  function restoreMode() {
    tvSeat=null;
    if (previousPose) {
      if (lastPoint) { lastPoint.x = previousPose.x; lastPoint.y = previousPose.y; }
      yaw = previousPose.yaw; pitch = targetPitch = previousPose.pitch;
      crouched = previousCrouched;
      posture.textContent = crouched ? '↥ 站起　C' : '↧ 蹲下　C';
      onPose?.({ ...previousPose, tvMode:false });
    }
    mode = null; previousPose = null; syncDogViewButton();
  }
  function manual(pose) {
    if (seated) { standUp(); }
    seatCandidate = null; seatButton.hidden = true;
    restoreMode();
    if (pose) { yaw = pose.yaw; pitch = targetPitch = pose.pitch; }
  }
  let seatCandidate = null;
  function offerSeat(item) { onManual?.(); seatCandidate = item; seatButton.hidden = !active || !!seated; seatButton.textContent = `🪑　坐下：${item.name || '座位'}`; }
  function standUp() {
    if (!seated) return;
    const old = seated; seated = null; seatButton.hidden = true; seatCandidate = null;
    if (lastPoint) { lastPoint.x = old.safeX; lastPoint.y = old.safeY; }
    yaw = targetYaw = old.yaw; pitch = targetPitch = old.safePitch; crouched = old.safeCrouched;
    posture.hidden = false; posture.textContent = crouched ? '↥ 站起　C' : '↧ 蹲下　C'; onPose?.({yaw,pitch,tvMode:false});
  }
  function sit(item = seatCandidate) {
    if (!item || seated) return;
    setDogView(false);
    const p = seatPose(item, originX, originY, lastPoint);
    if (!p || !lastPoint) return;
    // Stand over the shoes just in front of the seat. The previous approach
    // point can be a long way sideways from the seated hips.
    seated = {...p, item, safeX:lastPoint.x, safeY:lastPoint.y, safeYaw:yaw, safePitch:pitch, safeCrouched:crouched}; seatCandidate = null; seatButton.hidden = true; syncDogViewButton();
    if (lastPoint) { lastPoint.x=p.x; lastPoint.y=p.y; }
    yaw=targetYaw=p.yaw; pitch=targetPitch=0; crouched=false; posture.hidden=true;
    onPose?.({yaw,pitch,tvMode:false});
  }
  function showHint(message) {
    hint.textContent = message; hint.hidden = false;
    clearTimeout(hintTimer); hintTimer = setTimeout(() => { hint.hidden = true; }, 1800);
  }
  seatButton.addEventListener('click', () => {
    if(seated)standUp();
    else if(seatCandidate&&onSeatApproach?.(seatCandidate)){seatCandidate=null;seatButton.hidden=true;}
    else sit();
  });
  posture.addEventListener('click', () => { if (seated) { standUp(); return; } seatCandidate=null; seatButton.hidden=true; restoreMode(); crouched = !crouched; posture.textContent = crouched ? '↥ 站起　C' : '↧ 蹲下　C'; });
  function setMode(name, point) {
    if (mode === name) {
      restoreMode();
      return;
    }
    const candidate = name === 'tv' ? nearest(point, tvs(), f => f) : nearest(point, windows(), windowPoint);
    if (!candidate || candidate.distance > 240) return;
    if (seated) standUp();
    setDogView(false);
    seatCandidate=null; seatButton.hidden=true;
    onManual?.();
    if (!mode) { previousPose = { yaw, pitch, x:point.x, y:point.y }; previousCrouched = crouched; }
    tvSeat=null;
    mode = name;
    syncDogViewButton();
    if (name === 'tv') { crouched = true; posture.textContent = '↥ 站起　C'; }
    else { crouched = false; posture.textContent = '↧ 蹲下　C'; }
    let destination;
    if (name === 'tv') {
      const screen = candidate.item;
      const distanceFromScreen = 230;
      tvSeat=seats.tvSeat?.(getFurniture?.(),screen);
      destination = tvSeat ?? { x:screen.x + screen.nx * distanceFromScreen, y:screen.y + screen.ny * distanceFromScreen };
    } else {
      // Window lies on its segment; stand 80 cm into the room (positive Y side here).
      destination = { x:candidate.point.x, y:candidate.point.y + 80 };
    }
    point.x=destination.x; point.y=destination.y;
    targetYaw = angleTo(point, candidate.point);
    targetPitch = Math.atan2(candidate.point.height - (crouched ? 100 : 160), Math.hypot(candidate.point.x-point.x, candidate.point.y-point.y));
    if (name === 'tv' && avatarButton.getAttribute('aria-pressed') === 'true') targetPitch = -14 * Math.PI / 180;
  }
  function clearChase() {
    const brain = getDogBrain?.();
    for (const id of chased) brain?.clearChaseTarget?.(id) ?? brain?.setChaseTarget?.(id, null);
    chased.clear();
    companions.reset();
  }
  function syncDogViewButton() { dogViewButton.hidden = !active || avatarButton.getAttribute('aria-pressed') === 'true' || !!mode || !!seated; }
  function setDogView(enabled) {
    dogView = !!enabled;
    dogViewButton.setAttribute('aria-pressed', String(dogView));
    dogViewButton.textContent = dogView ? '🐕 退出狗狗視角' : '🐕 狗狗視角';
  }
  function canDogView() { return active && avatarButton.getAttribute('aria-pressed') !== 'true' && !mode && !seated; }
  function canWatchTV() { const found = lastPoint && nearest(lastPoint, tvs(), f => f); return !!lastPoint && (mode === 'tv' || !!found && found.distance <= 240); }
  function toggleTV() { if (lastPoint) setMode('tv', lastPoint); }
  dogViewButton.addEventListener('click', () => setDogView(!dogView));
  function reset() { setLeashesEnabled(false); restoreMode(); seated = null; seatCandidate = null; seatButton.hidden = true; hint.hidden = true; clearTimeout(hintTimer); posture.hidden=false; crouched = false; setDogView(false); pitch = targetPitch = 0; clearChase(); posture.textContent = '↧ 蹲下　C'; avatarButton.setAttribute('aria-pressed','false'); avatarButton.textContent = '👤　第三人稱　V'; leashButton.hidden = true; syncDogViewButton(); onAvatarToggle?.(false); }
  function setActive(value) {
    active = !!value;
    if (active) { if (!root.isConnected) host.append(root); syncDogViewButton(); }
    else { reset(); root.remove(); }
  }
  function setAvatarEnabled(enabled) {
    enabled = !!enabled;
    avatarButton.setAttribute('aria-pressed', String(enabled));
    avatarButton.textContent = enabled ? '👤　第一人稱　V' : '👤　第三人稱　V';
    if (!enabled) setLeashesEnabled(false);
    leashButton.hidden = !active || !enabled;
    if (enabled) setDogView(false);
    syncDogViewButton();
    if (mode === 'tv' && lastPoint) {
      if (enabled) targetPitch = -14 * Math.PI / 180;
      else { const found = nearest(lastPoint, tvs(), f => f); if (found) targetPitch = Math.atan2(found.point.height - 100, found.distance); }
    }
    onAvatarToggle?.(enabled);
  }
  avatarButton.addEventListener('click', () => setAvatarEnabled(avatarButton.getAttribute('aria-pressed') !== 'true'));
  tvButton.addEventListener('click', () => { if (lastPoint) setMode('tv', lastPoint); });
  windowButton.addEventListener('click', () => { if (lastPoint) setMode('window', lastPoint); });
  const companions = walkingCompanions();
  let lastPoint = null;
  function keydown(e) { if (!active || e.repeat || e.target.closest?.('input,textarea,select')) return; if (e.key.toLowerCase() === 'c') { e.preventDefault(); posture.click(); } else if (e.key.toLowerCase() === 'v') { e.preventDefault(); avatarButton.click(); } }
  window.addEventListener('keydown', keydown, true);
  function update(point, playerYaw, dt = 0) {
    if (!active || !point) return;
    lastPoint = point;
    if (seated && distance(point, seated) > 1) { const moved={x:point.x,y:point.y}; standUp(); point.x=moved.x; point.y=moved.y; }
    if (seated) { point.x=seated.x; point.y=seated.y; yaw=seated.yaw; pitch=0; seatButton.hidden=false; seatButton.textContent='↥　起身'; syncButtons(point); onPose?.({yaw,pitch,tvMode:false}); return; }
    if (mode) {
      const list = mode === 'tv' ? tvs() : windows(), getPoint = mode === 'tv' ? f => f : windowPoint;
      const found = nearest(point, list, getPoint);
      if (!found || found.distance > 300) manual();
      else { targetYaw = angleTo(point, found.point); targetPitch = Math.atan2(found.point.height - (crouched ? 100 : 160), found.distance); }
    }
    let desiredYaw = mode ? targetYaw : playerYaw;
    let delta = Math.atan2(Math.sin(desiredYaw-yaw), Math.cos(desiredYaw-yaw));
    yaw += delta * (1 - Math.exp(-Math.max(0, dt) * (mode ? 5 : 16)));
    pitch += (targetPitch-pitch) * (1 - Math.exp(-Math.max(0, dt) * 5));
    if (mode) onPose?.({ yaw, pitch, tvMode:mode === 'tv', avatarEnabled:avatarButton.getAttribute('aria-pressed') === 'true' });
    else yaw = playerYaw;
    syncButtons(point);
    const brain = getDogBrain?.(), dogs = brain?.poses || [];
    if (!brain) { chased.clear(); companions.reset(); return; }
    companions.update(point, playerYaw, dt);
    const nearby = new Set();
    const guidedDogId = getDogGuideId?.();
    for (const dog of dogs) if (distance(point, dog) < 210) {
      if (brain.respondingToOwner || dog.id === guidedDogId || brain.isPlaying?.(dog.id)) continue;
      // In the living room the greeting and fetch controller handles settling.
      // Explicit leashes opt into following here as well.
      if(!leashesEnabled&&point.x>=640&&point.x<=920&&point.y>=75&&point.y<=370)continue;
      nearby.add(dog.id);
      brain.setChaseTarget?.(dog.id, companions.target(dog, dogs, brain));
    }
    for (const id of chased) if (id !== guidedDogId && !nearby.has(id)) brain.clearChaseTarget?.(id) ?? brain.setChaseTarget?.(id,null);
    chased = nearby;
  }
  return { update, reset, setActive, setAvatarEnabled, setCrouched(value) { if (seated) standUp(); crouched=Boolean(value); posture.textContent=crouched?'↥ 站起　C':'↧ 蹲下　C'; }, toggleDogView:() => { if (canDogView()) setDogView(!dogView); }, canDogView, toggleTV, canWatchTV, tvTarget:()=>tvs()[0], offerSeat, sit, showHint, clearSeatCandidate:() => { seatCandidate=null; seatButton.hidden=true; }, height:() => dogView ? 30 : seated ? seated.height + 90 : crouched ? 100 : 160, seatOffset:() => seated?.seatOffset ?? tvSeat?.seatOffset ?? 0, seatSafePoint:() => seated ? {x:seated.safeX,y:seated.safeY} : null, seatItemId:() => seated?.item?.id ?? tvSeat?.id, seatArms:() => seated?.arms ?? null, manual, isCrouched:() => crouched, isSeated:() => !!seated || mode === 'tv', isFurnitureSeated:() => !!seated, avatarEnabled:() => avatarButton.getAttribute('aria-pressed') === 'true', dogViewEnabled:() => dogView };
}
