// 配置鎖定 (Layout Lock). Owner 2026-12-21: dragging to change the indoor view kept moving furniture.
// Locked (the default): a drag on furniture orbits the camera like empty space; a tap still selects,
// and the panel buttons still edit. 「編輯配置」 turns dragging back on and is remembered per device.
export const LAYOUT_LOCK_KEY = 'home3d.layoutLock.v1';

export function createLayoutLock(storage = (()=>{try{return globalThis.localStorage;}catch{return null;}})()) {
  let locked = true;
  try { locked = storage?.getItem(LAYOUT_LOCK_KEY) !== 'edit'; } catch {}
  const listeners = new Set();
  const api = {
    get locked() { return locked; },
    set(value) {
      locked = !!value;
      try { storage?.setItem(LAYOUT_LOCK_KEY, locked ? 'lock' : 'edit'); } catch {}
      for (const fn of listeners) fn(locked);
      return locked;
    },
    toggle() { return api.set(!locked); },
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
  return api;
}

export function lockLabel(locked) {
  return locked
    ? { text: '🔒 配置鎖定', title: '配置鎖定（Layout Lock）：拖曳只轉動視角，不會移動家具。按一下改為「編輯配置」' }
    : { text: '🔓 編輯配置', title: '編輯配置：拖曳家具會移動它。按一下恢復「配置鎖定」' };
}
