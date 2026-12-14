// Versioned, serverless sharing for the existing furniture JSON layout.
export const SHARE_VERSION = 1;
export const MAX_FRAGMENT_LENGTH = 1800;
const KEYS = new Set(['id','category','name','x','y','w','d','h','elev','angle','visible','source','load','style','text','wallMount','basinStyle','coat','faucet','mirrorH','mirrorW','mirrorY','trim']);
const STRINGS = new Set(['id','category','name','source','load','style','text','basinStyle','coat','trim']);
const BOOLEANS = new Set(['visible','wallMount','faucet']);
const NUMBERS = new Set(['x','y','w','d','h','elev','angle','mirrorH','mirrorW','mirrorY']);

export function validateLayout(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || value.version !== SHARE_VERSION || !Array.isArray(value.furniture) || value.furniture.length > 1000) throw new Error('分享資料版本或家具清單無效');
  if (Object.keys(value).some(key => !['version','furniture'].includes(key))) throw new Error('分享資料含未知欄位');
  const ids = new Set();
  const furniture = value.furniture.map((item, index) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error(`第 ${index + 1} 件家具格式無效`);
    for (const key of Object.keys(item)) if (!KEYS.has(key)) throw new Error(`第 ${index + 1} 件家具含未知欄位：${key}`);
    for (const key of ['id','category','name','x','y','w','d','h']) if (!(key in item)) throw new Error(`第 ${index + 1} 件家具缺少欄位：${key}`);
    if (typeof item.id !== 'string' || !item.id || ids.has(item.id)) throw new Error(`第 ${index + 1} 件家具識別碼無效或重複`);
    ids.add(item.id);
    if (typeof item.category !== 'string' || !item.category || typeof item.name !== 'string' || !item.name) throw new Error(`第 ${index + 1} 件家具分類或名稱無效`);
    for (const key of STRINGS) if (key in item && typeof item[key] !== 'string') throw new Error(`第 ${index + 1} 件家具欄位 ${key} 必須是文字`);
    for (const key of BOOLEANS) if (key in item && typeof item[key] !== 'boolean') throw new Error(`第 ${index + 1} 件家具欄位 ${key} 必須是布林值`);
    for (const key of NUMBERS) if (key in item && (!Number.isFinite(item[key]) || Math.abs(item[key]) > 100000)) throw new Error(`第 ${index + 1} 件家具欄位 ${key} 數值無效`);
    for (const key of ['w','d','h']) if (!(item[key] > 0)) throw new Error(`第 ${index + 1} 件家具尺寸必須大於零`);
    return {...item};
  });
  return {version:SHARE_VERSION, furniture};
}

const toBase64Url = text => btoa(unescape(encodeURIComponent(text))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const fromBase64Url = value => decodeURIComponent(escape(atob(value.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(value.length/4)*4,'='))));
export function encodeLayout(furniture) { return `#layout=${toBase64Url(JSON.stringify(validateLayout({version:SHARE_VERSION,furniture})))}`; }
export function decodeLayout(hash) {
  const match = /^#layout=([A-Za-z0-9_-]+)$/.exec(hash || '');
  if (!match) throw new Error('找不到有效的分享版面');
  let parsed;
  try { parsed = JSON.parse(fromBase64Url(match[1])); } catch { throw new Error('分享資料無法解析'); }
  return validateLayout(parsed);
}
export function makeShareUrl(href, furniture) { return `${href.split('#')[0]}${encodeLayout(furniture)}`; }
