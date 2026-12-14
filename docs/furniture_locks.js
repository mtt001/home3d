export const FURNITURE_LOCKS_KEY = 'home3d-furniture-locks-v1';
export const FURNITURE_ID_COUNTER_KEY = 'home3d-furniture-id-counter-v1';

export function createFurnitureLocks(storage, key = FURNITURE_LOCKS_KEY) {
  let locked = new Set();
  try {
    const saved = JSON.parse(storage.getItem(key) || '[]');
    if (Array.isArray(saved)) locked = new Set(saved.filter(id => typeof id === 'string'));
  } catch {}
  const persist = () => { try { storage.setItem(key, JSON.stringify([...locked])); } catch {} };
  return {
    isLocked(id) { return locked.has(id); },
    reconcile(ids) { const valid = new Set(ids); const next = new Set([...locked].filter(id => valid.has(id))); if (next.size !== locked.size) { locked = next; persist(); } },
    reconcileItems(previous, replacement) {
      const identity = item => `${item.id}\u0000${item.category}\u0000${item.name}`;
      const oldItems = new Map(previous.map(item => [item.id, identity(item)]));
      const nextItems = new Map(replacement.map(item => [item.id, identity(item)]));
      const next = new Set([...locked].filter(id => oldItems.has(id) && oldItems.get(id) === nextItems.get(id)));
      if (next.size !== locked.size) { locked = next; persist(); }
    },
    toggle(id) { if (locked.has(id)) locked.delete(id); else locked.add(id); persist(); return locked.has(id); },
    remove(id) { if (locked.delete(id)) persist(); },
    get ids() { return [...locked]; }
  };
}

export function createFurnitureIdAllocator(storage, initial = 1) {
  let high = initial;
  try { high = Math.max(high, Number(storage.getItem(FURNITURE_ID_COUNTER_KEY)) || 1); } catch {}
  const allocate = () => {
    const id = `new-${high++}`;
    try { storage.setItem(FURNITURE_ID_COUNTER_KEY, String(high)); } catch {}
    return id;
  };
  allocate.reserve = ids => {
    for (const id of ids) { const match = /^new-(\d+)$/.exec(id); if (match) high = Math.max(high, Number(match[1]) + 1); }
    try { storage.setItem(FURNITURE_ID_COUNTER_KEY, String(high)); } catch {}
  };
  return allocate;
}
