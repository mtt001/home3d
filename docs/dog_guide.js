// FPV dog-led room tours. The dog brain keeps ownership of dog navigation;
// this controller only selects a target and reports a safe trailing point.
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function createDogGuide({ host, model, getFurniture, getDogBrain, onTarget, onCancel }) {
  const root = document.createElement('div');
  root.className = 'dog-guide';
  root.setAttribute('aria-label', '狗狗帶路');
  root.innerHTML = `<style>
    .dog-guide{position:absolute;z-index:44;right:14px;top:160px;max-width:min(330px,calc(100% - 28px));color:#fff;font:14px -apple-system,BlinkMacSystemFont,"PingFang TC",sans-serif;pointer-events:none}
    .dog-guide[hidden]{display:none}.dog-guide button{border:1px solid #ffffff55;border-radius:12px;padding:9px 12px;background:#102235ed;color:inherit;font:inherit;touch-action:manipulation;pointer-events:auto;box-shadow:0 5px 20px #0004}.dog-guide .toggle{border-radius:999px}.dog-guide .guide-body{position:absolute;right:0;top:48px;width:min(320px,calc(100vw - 28px));max-height:min(460px,calc(100dvh - 300px));overflow:auto;padding:12px;border-radius:14px;background:#102235ed;box-shadow:0 5px 20px #0004;pointer-events:auto}.dog-guide .guide-body[hidden]{display:none}.dog-guide .row{display:flex;flex-wrap:wrap;gap:7px;margin-top:8px}.dog-guide button[aria-pressed=true]{background:#38745f}.dog-guide [data-status]{margin-top:8px;color:#d5e5ef}.dog-guide .cancel{background:#713f43}
    @media(max-width:699px){.dog-guide{right:12px;top:12px;max-width:150px}.dog-guide .guide-body{top:48px;width:min(310px,calc(100vw - 28px))}.dog-guide button{padding:10px 11px;font-size:13px}}
  </style><button class="toggle" type="button" aria-expanded="false">🐕 帶路</button><div class="guide-body" hidden><strong>選狗狗和目的房間</strong><div class="row dogs"></div><div class="row rooms"></div><div class="row"><button class="cancel" type="button">取消帶路</button></div><div data-status role="status" aria-live="polite">選擇狗狗與房間</div></div>`;
  const toggle = root.querySelector('.toggle'), body = root.querySelector('.guide-body');
  const dogsEl = root.querySelector('.dogs'), roomsEl = root.querySelector('.rooms'), status = root.querySelector('[data-status]');
  const dogs = () => (getFurniture?.() || []).filter(item => item.category === 'dog' && item.visible !== false);
  const rooms = () => (model.rooms || []).map(room => ({ room, point: room.points?.length ? {
    x: room.points.reduce((sum, p) => sum + p[0], 0) / room.points.length,
    y: room.points.reduce((sum, p) => sum + p[1], 0) / room.points.length,
  } : null })).filter(entry => entry.point);
  let selectedDog = null, destination = null, phase = 'idle', stalled = 0, lastPosition = null, retryAt = 0, elapsed = 0, waitElapsed = 0, recoveries = 0;
  function draw() {
    dogsEl.replaceChildren();
    for (const dog of dogs()) {
      const button = document.createElement('button'); button.type = 'button';
      button.textContent = dog.name || (/狗-2|sala|sarah/i.test(`${dog.id} ${dog.name}`) ? '莎拉' : '瑪吉');
      button.setAttribute('aria-pressed', String(selectedDog === dog.id));
      button.addEventListener('click', () => { if (destination && selectedDog !== dog.id) cancel(); selectedDog = dog.id; draw(); }); dogsEl.append(button);
    }
    roomsEl.replaceChildren();
    for (const entry of rooms()) {
      const button = document.createElement('button'); button.type = 'button'; button.textContent = entry.room.name || '房間';
      button.addEventListener('click', () => start(entry)); roomsEl.append(button);
    }
  }
  function clearTarget() {
    const brain = getDogBrain?.();
    if (brain?.clearGuideTarget) brain.clearGuideTarget(selectedDog);
    else { brain?.clearChaseTarget?.(selectedDog); brain?.setChaseTarget?.(selectedDog, null); }
  }
  function cancel() {
    if (selectedDog) { clearTarget(); getDogBrain?.()?.resumeDog?.(selectedDog); }
    selectedDog = null; destination = null; phase = 'idle'; stalled = elapsed = 0; lastPosition = null;
    onCancel?.(); status.textContent = '選狗狗和目的房間'; draw();
  }
  function start(entry) {
    if (!selectedDog) { status.textContent = '請先選擇瑪吉或莎拉'; return; }
    const item = dogs().find(dog => dog.id === selectedDog);
    if (!item) { status.textContent = '找不到這隻狗，請重新選擇'; return; }
    const brain = getDogBrain?.();
    const goal = brain?.findRoomGoal?.(selectedDog, entry.room.points) || entry.point;
    if (brain?.findRoomGoal && !goal) { status.textContent = '這間房目前沒有可達的帶路路線'; return; }
    brain?.resumeDog?.(selectedDog);
    destination = goal; phase = 'leading'; stalled = elapsed = waitElapsed = recoveries = 0; lastPosition = null;
    if (brain?.setGuideTarget) brain.setGuideTarget(selectedDog, destination);
    else brain?.setChaseTarget?.(selectedDog, destination);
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
        phase = 'rejoining'; waitElapsed = 0; clearTarget(); getDogBrain?.()?.pauseDog?.(selectedDog); onTarget?.(pose);
        status.textContent = `${item.name || '狗狗'}已到達，正在等你會合`;
      } else if (stalled > 7) {
        phase = 'rejoining'; waitElapsed = 0; clearTarget(); getDogBrain?.()?.pauseDog?.(selectedDog); onTarget?.(pose);
        status.textContent = '路線受阻，狗狗先停下並回來會合';
      } else if (elapsed >= retryAt) {
        const heading = Number.isFinite(pose.heading) ? pose.heading : item.angle || 0;
        const follow = { x: pose.x - Math.cos(heading) * 82, y: pose.y - Math.sin(heading) * 82 };
        onTarget?.(follow); retryAt = elapsed + .55;
      }
    } else if (phase === 'rejoining') {
      if (distance(pose, player) < 115) {
        phase = 'waiting'; status.textContent = '已重新會合，狗狗正在安全等候';
      } else {
        waitElapsed += Math.max(0, Math.min(.25, dt));
        if (waitElapsed > 12) {
          if (recoveries++ === 0) {
            getDogBrain?.()?.resumeDog?.(selectedDog);
            const brain = getDogBrain?.();
            if (brain?.setGuideTarget) brain.setGuideTarget(selectedDog, destination);
            else brain?.setChaseTarget?.(selectedDog, destination);
            phase = 'leading'; stalled = elapsed = 0; lastPosition = null;
            status.textContent = '等待超時，已重新規劃帶路；若仍受阻可取消';
          } else {
            getDogBrain?.()?.resumeDog?.(selectedDog); clearTarget(); destination = null; phase = 'idle';
            onCancel?.(); status.textContent = '重試仍無法會合，已安全停止；可重新選房或取消';
          }
        } else if (waitElapsed >= retryAt) {
          onTarget?.(pose); retryAt = waitElapsed + 1;
        }
      }
    }
    return phase;
  }
  toggle.addEventListener('click', () => { body.hidden = !body.hidden; toggle.setAttribute('aria-expanded', String(!body.hidden)); });
  root.querySelector('.cancel').addEventListener('click', cancel);
  host.append(root); draw(); root.hidden = true;
  return { setActive(value) { root.hidden = !value; if (!value) cancel(); else draw(); }, update, cancel, get guidedDogId() { return selectedDog; } };
}
