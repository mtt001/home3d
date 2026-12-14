// FPV dog-led room tours. The dog brain keeps ownership of dog navigation;
// this controller only selects a target and reports a safe trailing point.
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function createDogGuide({ host, model, getFurniture, getDogBrain, onTarget, onCancel }) {
  const root = document.createElement('section');
  root.className = 'dog-guide';
  root.setAttribute('aria-label', '狗狗帶路');
  root.innerHTML = `<style>
    .dog-guide{position:absolute;z-index:42;left:14px;top:14px;max-width:min(330px,calc(100% - 28px));padding:12px;border-radius:14px;background:#102235ed;color:#fff;font:14px -apple-system,BlinkMacSystemFont,"PingFang TC",sans-serif;box-shadow:0 5px 20px #0004}
    .dog-guide[hidden]{display:none}.dog-guide .row{display:flex;flex-wrap:wrap;gap:7px;margin-top:8px}.dog-guide button{border:1px solid #ffffff55;border-radius:12px;padding:8px 11px;background:#ffffff18;color:inherit;font:inherit;touch-action:manipulation}.dog-guide button[aria-pressed=true]{background:#38745f}.dog-guide [data-status]{margin-top:8px;color:#d5e5ef}.dog-guide .cancel{background:#713f43}
    @media(max-width:600px){.dog-guide{left:10px;top:10px;padding:9px;font-size:13px}.dog-guide button{padding:9px 10px}}
  </style><strong>🐕 狗狗帶路</strong><div class="row dogs"></div><div class="row rooms"></div><div class="row"><button class="cancel" type="button">取消帶路</button></div><div data-status role="status" aria-live="polite">選狗狗和目的房間</div>`;
  const dogsEl = root.querySelector('.dogs'), roomsEl = root.querySelector('.rooms'), status = root.querySelector('[data-status]');
  const dogs = () => (getFurniture?.() || []).filter(item => item.category === 'dog' && item.visible !== false);
  const rooms = () => (model.rooms || []).map(room => ({ room, point: room.points?.length ? {
    x: room.points.reduce((sum, p) => sum + p[0], 0) / room.points.length,
    y: room.points.reduce((sum, p) => sum + p[1], 0) / room.points.length,
  } : null })).filter(entry => entry.point);
  let selectedDog = null, destination = null, phase = 'idle', stalled = 0, lastPosition = null, retryAt = 0, elapsed = 0;
  function draw() {
    dogsEl.replaceChildren();
    for (const dog of dogs()) {
      const button = document.createElement('button'); button.type = 'button';
      button.textContent = dog.name || (/狗-2|sala|sarah/i.test(`${dog.id} ${dog.name}`) ? '莎拉' : '瑪吉');
      button.setAttribute('aria-pressed', String(selectedDog === dog.id));
      button.addEventListener('click', () => { selectedDog = dog.id; draw(); }); dogsEl.append(button);
    }
    roomsEl.replaceChildren();
    for (const entry of rooms()) {
      const button = document.createElement('button'); button.type = 'button'; button.textContent = entry.room.name || '房間';
      button.addEventListener('click', () => start(entry)); roomsEl.append(button);
    }
  }
  function clearTarget() { const brain = getDogBrain?.(); brain?.clearChaseTarget?.(selectedDog); brain?.setChaseTarget?.(selectedDog, null); }
  function cancel() {
    if (selectedDog) { clearTarget(); getDogBrain?.()?.resumeDog?.(selectedDog); }
    selectedDog = null; destination = null; phase = 'idle'; stalled = elapsed = 0; lastPosition = null;
    onCancel?.(); status.textContent = '選狗狗和目的房間'; draw();
  }
  function start(entry) {
    if (!selectedDog) { status.textContent = '請先選擇瑪吉或莎拉'; return; }
    const item = dogs().find(dog => dog.id === selectedDog);
    if (!item) { status.textContent = '找不到這隻狗，請重新選擇'; return; }
    getDogBrain?.()?.resumeDog?.(selectedDog);
    destination = entry.point; phase = 'leading'; stalled = elapsed = 0; lastPosition = null;
    getDogBrain?.()?.setChaseTarget?.(selectedDog, destination);
    onTarget?.(destination);
    status.textContent = `${item.name || '狗狗'}正帶路前往${entry.room.name || '房間'}`;
    draw();
  }
  function update(player, dt = 0) {
    if (!destination || !selectedDog || !player) return null;
    const pose = getDogBrain?.()?.poses?.find(dog => dog.id === selectedDog);
    const item = dogs().find(dog => dog.id === selectedDog);
    if (!pose || !item) { cancel(); status.textContent = '狗狗目前無法帶路'; return null; }
    elapsed += Math.max(0, Math.min(.25, dt));
    if (phase === 'leading') {
      const moved = !lastPosition || distance(lastPosition, pose) > 2;
      stalled = moved ? 0 : stalled + Math.max(0, Math.min(.25, dt)); lastPosition = { x:pose.x, y:pose.y };
      if (distance(pose, destination) < 42) {
        phase = 'rejoining'; clearTarget(); getDogBrain?.()?.pauseDog?.(selectedDog); onTarget?.(pose);
        status.textContent = `${item.name || '狗狗'}已到達，正在等你會合`;
      } else if (stalled > 7) {
        phase = 'rejoining'; clearTarget(); getDogBrain?.()?.pauseDog?.(selectedDog); onTarget?.(pose);
        status.textContent = '路線受阻，狗狗先停下並回來會合';
      } else if (elapsed >= retryAt) {
        const heading = Number.isFinite(pose.heading) ? pose.heading : item.angle || 0;
        const follow = { x: pose.x - Math.cos(heading) * 82, y: pose.y - Math.sin(heading) * 82 };
        onTarget?.(follow); retryAt = elapsed + .55;
      }
    } else if (phase === 'rejoining') {
      if (distance(pose, player) < 115) {
        phase = 'waiting'; status.textContent = '已重新會合，狗狗正在安全等候';
      }
    }
    return phase;
  }
  root.querySelector('.cancel').addEventListener('click', cancel);
  host.append(root); draw(); root.hidden = true;
  return { setActive(value) { root.hidden = !value; if (!value) cancel(); else draw(); }, update, cancel };
}
