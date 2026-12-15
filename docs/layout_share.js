// Versioned, model-relative serverless sharing for furniture layouts.
export const SHARE_VERSION = 2;
export const MAX_FRAGMENT_LENGTH = 1800;
const KEYS = new Set(['id','category','name','x','y','w','d','h','elev','angle','visible','source','load','style','text','wallMount','basinStyle','coat','faucet','mirrorH','mirrorW','mirrorY','trim']);
const FIELD_LABEL = {id:'編號',category:'品項',name:'名稱',x:'位置 X',y:'位置 Y',w:'寬度',d:'深度',h:'高度',elev:'離地高度',angle:'旋轉',visible:'顯示狀態',source:'來源',load:'載入資料',style:'樣式',text:'文字',wallMount:'壁掛',basinStyle:'洗臉盆樣式',coat:'毛色',faucet:'水龍頭',mirrorH:'鏡面高度',mirrorW:'鏡面寬度',mirrorY:'鏡面位置',trim:'飾條'};
const fieldLabel = key => FIELD_LABEL[key] || String(key);
const STRINGS = new Set(['id','category','name','source','load','style','text','basinStyle','coat','trim']);
const BOOLEANS = new Set(['visible','wallMount','faucet']);
const NUMBERS = new Set(['x','y','w','d','h','elev','angle','mirrorH','mirrorW','mirrorY']);
const FORBIDDEN_KEYS = new Set(['__proto__','prototype','constructor']);
const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const canonical = value => Array.isArray(value) ? `[${value.map(canonical).join(',')}]` : value && typeof value === 'object'
  ? `{${Object.keys(value).sort().map(k => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}` : JSON.stringify(value);

function inspectKeys(value, allowed, label) {
  for (const key of Object.keys(value)) {
    if (FORBIDDEN_KEYS.has(key)) throw new Error(`${label}含禁止的原型欄位`);
    if (!allowed.has(key)) throw new Error(`${label}含未知欄位：${fieldLabel(key)}`);
  }
}

function safeString(value, label) {
  if (typeof value !== 'string' || /[<>"'`&\u0000-\u001f\u007f]/u.test(value)) throw new Error(`${label}含不安全文字`);
}

function validateFurniture(value, categories) {
  if (!Array.isArray(value) || value.length > 1000) throw new Error('家具清單無效');
  const ids = new Set();
  return value.map((item, index) => {
    const label = `第 ${index + 1} 件家具`;
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error(`${label}格式無效`);
    inspectKeys(item, KEYS, label);
    for (const key of ['id','category','name','x','y','w','d','h']) if (!hasOwn(item,key)) throw new Error(`${label}缺少欄位：${fieldLabel(key)}`);
    for (const key of STRINGS) if (hasOwn(item,key)) safeString(item[key], `${label}${fieldLabel(key)}欄位`);
    if (!item.id || ids.has(item.id)) throw new Error(`${label}編號無效或重複`);
    ids.add(item.id);
    if (!categories.has(item.category)) throw new Error(`${label}分類未知`);
    for (const key of BOOLEANS) if (hasOwn(item,key) && typeof item[key] !== 'boolean') throw new Error(`${label}${fieldLabel(key)}欄位必須是布林值`);
    for (const key of NUMBERS) if (hasOwn(item,key) && (!Number.isFinite(item[key]) || Math.abs(item[key]) > 100000)) throw new Error(`${label}${fieldLabel(key)}欄位數值無效`);
    for (const key of ['w','d','h']) if (!(item[key] > 0)) throw new Error(`${label}尺寸必須大於零`);
    return {...item};
  });
}

function fingerprint(value) {
  let hash = 0xcbf29ce484222325n;
  for (const byte of new TextEncoder().encode(canonical(value))) {
    hash ^= BigInt(byte);
    hash = BigInt.asUintN(64, hash * 0x100000001b3n);
  }
  return hash.toString(16).padStart(16,'0');
}

function baselineInfo(baseline, modelVersion, categories) {
  if (typeof modelVersion !== 'string' || !modelVersion) throw new Error('模型版本無效');
  const furniture = validateFurniture(baseline, categories);
  return {furniture, modelVersion, fingerprint:fingerprint({modelVersion,furniture})};
}

export function validateLayout(value, baseline, modelVersion, categoryList) {
  const categories = new Set(categoryList || []);
  const base = baselineInfo(baseline, modelVersion, categories);
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('分享資料格式無效');
  inspectKeys(value, new Set(['version','modelVersion','fingerprint','deleted','upserted','order']), '分享資料');
  if (value.version !== SHARE_VERSION || value.modelVersion !== base.modelVersion || value.fingerprint !== base.fingerprint) throw new Error('分享版面版本或家具基準不符');
  if (!Array.isArray(value.deleted) || !Array.isArray(value.upserted) || value.deleted.length > 1000 || value.upserted.length > 1000) throw new Error('分享差異清單無效');
  const baseMap = new Map(base.furniture.map(item => [item.id,item]));
  const deleted = new Set();
  for (const id of value.deleted) {
    safeString(id, '刪除編號');
    if (!baseMap.has(id) || deleted.has(id)) throw new Error('分享刪除清單含未知或重複編號');
    deleted.add(id);
  }
  const resultMap = new Map([...baseMap].filter(([id]) => !deleted.has(id)));
  const changedIds = new Set();
  for (const item of validateFurniture(value.upserted, categories)) {
    if (changedIds.has(item.id)) throw new Error('分享更新清單含重複編號');
    if (deleted.has(item.id)) throw new Error('分享差異不能同時刪除並更新同一家具');
    changedIds.add(item.id);
    resultMap.set(item.id,item);
  }
  let order = [...baseMap.keys()].filter(id => !deleted.has(id));
  for (const item of value.upserted) if (!baseMap.has(item.id)) order.push(item.id);
  if (hasOwn(value,'order')) {
    if (!Array.isArray(value.order) || value.order.length !== resultMap.size) throw new Error('分享順序清單無效');
    const ordered = new Set();
    for (const id of value.order) {
      safeString(id,'順序編號');
      if (!resultMap.has(id) || ordered.has(id)) throw new Error('分享順序清單含未知或重複編號');
      ordered.add(id);
    }
    order = value.order;
  }
  return {version:value.version, modelVersion:base.modelVersion, furniture:order.map(id => resultMap.get(id))};
}

const toBase64Url = text => btoa(unescape(encodeURIComponent(text))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const fromBase64Url = value => decodeURIComponent(escape(atob(value.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(value.length/4)*4,'='))));

export function encodeLayout(furniture, baseline, modelVersion, categoryList) {
  const categories = new Set(categoryList || []), base = baselineInfo(baseline,modelVersion,categories);
  const current = validateFurniture(furniture,categories), baseMap = new Map(base.furniture.map(item => [item.id,item]));
  const currentMap = new Map(current.map(item => [item.id,item]));
  const deleted = [...baseMap.keys()].filter(id => !currentMap.has(id));
  const upserted = current.filter(item => !baseMap.has(item.id) || canonical(item) !== canonical(baseMap.get(item.id)));
  const naturalOrder = [...baseMap.keys()].filter(id => currentMap.has(id)).concat(current.filter(item => !baseMap.has(item.id)).map(item => item.id));
  const payload = {version:SHARE_VERSION,modelVersion,fingerprint:base.fingerprint,deleted,upserted};
  if (current.some((item,index) => item.id !== naturalOrder[index]) || current.length !== naturalOrder.length) payload.order = current.map(item => item.id);
  return `#layout=${toBase64Url(JSON.stringify(payload))}`;
}

export function decodeLayout(hash, baseline, modelVersion, categoryList) {
  if (typeof hash !== 'string' || hash.length > MAX_FRAGMENT_LENGTH) throw new Error('分享連結過長');
  const match = /^#layout=([A-Za-z0-9_-]+)$/.exec(hash || '');
  if (!match) throw new Error('找不到有效的分享版面');
  let parsed;
  try { parsed = JSON.parse(fromBase64Url(match[1])); } catch { throw new Error('分享資料無法解析'); }
  return validateLayout(parsed,baseline,modelVersion,categoryList);
}
export function makeShareUrl(href, furniture, baseline, modelVersion, categoryList) {
  return `${href.split('#')[0]}${encodeLayout(furniture,baseline,modelVersion,categoryList)}`;
}
