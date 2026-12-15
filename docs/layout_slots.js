export const LAYOUT_SLOT_COUNT = 3;
export const LAYOUT_SLOTS_KEY = 'home3d-layout-slots-v1';

const FIELD_LABEL = {id:'編號',category:'品項',name:'名稱',x:'位置 X',y:'位置 Y',w:'寬度',d:'深度',h:'高度',elev:'離地高度',angle:'旋轉',visible:'顯示狀態',source:'來源',load:'載入資料',style:'樣式',text:'文字',wallMount:'壁掛',basinStyle:'洗臉盆樣式',coat:'毛色',faucet:'水龍頭',mirrorH:'鏡面高度',mirrorW:'鏡面寬度',mirrorY:'鏡面位置',trim:'飾條'};
const fieldLabel = key => FIELD_LABEL[key] || String(key);
const invalid = message => { throw new Error(message); };
const FURNITURE_KEYS = new Set(['id','category','name','x','y','w','d','h','elev','angle','visible','source','load','style','text','wallMount','basinStyle','coat','faucet','mirrorH','mirrorW','mirrorY','trim']);
const STRING_KEYS = new Set(['id','category','name','source','load','style','text','basinStyle','coat','trim']);
const BOOLEAN_KEYS = new Set(['visible','wallMount','faucet']);
const NUMBER_KEYS = new Set(['x','y','w','d','h','elev','angle','mirrorH','mirrorW','mirrorY']);

function safeTree(value, depth = 0) {
  if (depth > 12) invalid('資料巢狀層級過深');
  if (value === null || typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    if (value.length > 500 || /[<>"'`&\u0000-\u001f\u007f]/u.test(value)) invalid('文字欄位格式不安全');
    return value;
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || Math.abs(value) > 100000) invalid('數值欄位無效');
    return value;
  }
  if (Array.isArray(value)) {
    if (value.length > 5000) invalid('家具資料過多');
    return value.map(entry => safeTree(entry, depth + 1));
  }
  if (typeof value !== 'object' || Object.getPrototypeOf(value) !== Object.prototype) invalid('家具資料格式無效');
  const entries = Object.entries(value);
  if (entries.length > 200) invalid('家具屬性過多');
  const result = {};
  for (const [key, entry] of entries) {
    if (!/^[\p{L}\p{N}_-]{1,80}$/u.test(key) || ['__proto__', 'prototype', 'constructor'].includes(key)) invalid('家具屬性名稱無效');
    if (entry === undefined) continue;
    result[key] = safeTree(entry, depth + 1);
  }
  return result;
}

export function validateFurniture(items, allowedCategories = null) {
  if (!Array.isArray(items) || items.length > 1000) invalid('家具配置格式無效');
  const ids = new Set();
  return items.map(item => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) invalid('家具資料格式無效');
    const copy = safeTree(item);
    if (Object.hasOwn(copy, 'color')) {
      if (typeof copy.color !== 'string' || !/^#[\da-f]{6}$/i.test(copy.color)) invalid('家具色彩欄位無效');
      delete copy.color;
    }
    for (const key of Object.keys(copy)) if (!FURNITURE_KEYS.has(key)) invalid(`家具屬性不受支援：${fieldLabel(key)}`);
    for (const key of STRING_KEYS) if (key in copy && typeof copy[key] !== 'string') invalid(`家具「${fieldLabel(key)}」欄位無效`);
    for (const key of BOOLEAN_KEYS) if (key in copy && typeof copy[key] !== 'boolean') invalid(`家具「${fieldLabel(key)}」欄位無效`);
    for (const key of NUMBER_KEYS) if (key in copy && typeof copy[key] !== 'number') invalid(`家具「${fieldLabel(key)}」欄位無效`);
    if (typeof copy.id !== 'string' || copy.id.length > 80 || !/^[^<>"'&]+$/u.test(copy.id) || ids.has(copy.id)) invalid('家具編號無效或重複');
    ids.add(copy.id);
    if (typeof copy.category !== 'string' || !/^[a-z][a-z0-9_-]{0,39}$/i.test(copy.category) ||
        (allowedCategories && !allowedCategories.has(copy.category))) invalid('家具種類不受支援');
    if (typeof copy.name !== 'string' || !copy.name.trim() || copy.name.length > 120 || !/^[^<>"'&]+$/u.test(copy.name)) invalid('家具名稱無效');
    for (const key of ['x', 'y', 'w', 'd', 'h']) {
      if (typeof copy[key] !== 'number' || !Number.isFinite(copy[key]) || (['w', 'd', 'h'].includes(key) && copy[key] <= 0)) invalid(`家具「${fieldLabel(key)}」欄位無效`);
    }
    for (const key of ['angle', 'elev']) if (key in copy && (typeof copy[key] !== 'number' || !Number.isFinite(copy[key]))) invalid(`家具「${fieldLabel(key)}」欄位無效`);
    if ('visible' in copy && typeof copy.visible !== 'boolean') invalid('家具顯示狀態無效');
    const generated = /^new-(\d+)$/.exec(copy.id);
    if (generated && (!Number.isSafeInteger(Number(generated[1])) || Number(generated[1]) >= Number.MAX_SAFE_INTEGER)) invalid('家具編號數值超出範圍');
    return copy;
  });
}

function validateSlots(data, allowedCategories = null) {
  if (!Array.isArray(data) || data.length !== LAYOUT_SLOT_COUNT) invalid('儲存格資料格式無效');
  return data.map(slot => {
    if (slot === null) return null;
    if (!slot || typeof slot !== 'object' || Array.isArray(slot) || typeof slot.name !== 'string' ||
        Object.keys(slot).some(key => !['name','savedAt','furniture'].includes(key)) || Object.keys(slot).length !== 3 ||
        slot.name.length > 32 || !/^[^<>"'&\u0000-\u001f\u007f]+$/u.test(slot.name.trim()) || !slot.name.trim() ||
        typeof slot.savedAt !== 'string' || !Number.isFinite(Date.parse(slot.savedAt))) invalid('儲存方案欄位無效');
    return {name: slot.name.trim(), savedAt: new Date(slot.savedAt).toISOString(), furniture: validateFurniture(slot.furniture, allowedCategories)};
  });
}

export function createLayoutSlotStore(storage, key = LAYOUT_SLOTS_KEY, allowedCategories = null) {
  function read() {
    const raw = storage.getItem(key);
    if (raw === null) return Array(LAYOUT_SLOT_COUNT).fill(null);
    return validateSlots(JSON.parse(raw), allowedCategories);
  }
  function write(index, slot) {
    if (!Number.isInteger(index) || index < 0 || index >= LAYOUT_SLOT_COUNT) invalid('儲存格位置無效');
    const slots = read();
    slots[index] = slot === null ? null : validateSlots([slot, null, null], allowedCategories)[0];
    storage.setItem(key, JSON.stringify(slots));
    return slots;
  }
  function save(index, name, furniture, savedAt = new Date().toISOString()) {
    if (typeof name !== 'string' || name.length > 32 || !name.trim() || !/^[^<>"'&\u0000-\u001f\u007f]+$/u.test(name.trim())) invalid('請輸入有效名稱（最多 32 字）');
    const serializable = JSON.parse(JSON.stringify(furniture));
    return write(index, {name:name.trim(), savedAt, furniture:validateFurniture(serializable, allowedCategories)});
  }
  return {read, write, save};
}
