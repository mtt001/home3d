const IGNORED_KEYS = new Set(['id', 'color']);
const LABELS = {
  category:'品項', name:'名稱', x:'位置 X', y:'位置 Y', w:'寬度', d:'深度', h:'高度',
  elev:'離地高度', angle:'旋轉', visible:'顯示狀態', source:'來源', load:'載入資料',
  style:'樣式', text:'文字', wallMount:'壁掛', basinStyle:'洗臉盆樣式', coat:'毛色',
  faucet:'水龍頭', mirrorH:'鏡面高度', mirrorW:'鏡面寬度', mirrorY:'鏡面位置', trim:'飾條'
};

const stable = value => value && typeof value === 'object'
  ? Array.isArray(value) ? `[${value.map(stable).join(',')}]`
    : `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${stable(value[key])}`).join(',')}}`
  : JSON.stringify(value);
const angleDelta = (a, b) => {
  const turn = Math.PI * 2;
  return Math.abs(((a - b + Math.PI) % turn + turn) % turn - Math.PI);
};
const fmt = value => Number(value.toFixed(1)).toString();

function detailsFor(before, after) {
  const details = [];
  const replacement = before.category !== after.category || before.name !== after.name;
  if (replacement) details.push(`替換：${before.name} → ${after.name}`);
  const dx = after.x - before.x, dy = after.y - before.y;
  const distance = Math.hypot(dx, dy);
  if (distance > 1e-8) details.push(`移動 ${fmt(distance)} cm`);
  const radians = angleDelta(before.angle ?? 0, after.angle ?? 0);
  if (radians > 1e-8) details.push(`旋轉 ${fmt(radians * 180 / Math.PI)}°`);
  const beforeVisible = before.visible !== false, afterVisible = after.visible !== false;
  if (beforeVisible !== afterVisible) details.push(afterVisible ? '改為顯示' : '改為隱藏');

  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  for (const key of [...keys].sort()) {
    if (IGNORED_KEYS.has(key) || ['category','name','x','y','angle','visible'].includes(key)) continue;
    if (stable(before[key]) === stable(after[key])) continue;
    const label = LABELS[key] || key;
    const hasBefore = Object.hasOwn(before, key), hasAfter = Object.hasOwn(after, key);
    if (hasBefore && hasAfter) details.push(`${label}：${String(before[key])} → ${String(after[key])}`);
    else if (hasAfter) details.push(`${label}：新增 ${String(after[key])}`);
    else details.push(`${label}：移除 ${String(before[key])}`);
  }
  return details;
}

export function compareFurniture(current, plan) {
  const currentById = new Map(current.map(item => [item.id, item]));
  const planById = new Map(plan.map(item => [item.id, item]));
  const differences = [];
  for (const item of current) if (!planById.has(item.id)) {
    differences.push({id:item.id, name:item.name, kind:'removed', details:['從目前配置移除']});
  }
  for (const item of plan) {
    const before = currentById.get(item.id);
    if (!before) differences.push({id:item.id, name:item.name, kind:'added', details:['加入方案']});
    else {
      const details = detailsFor(before, item);
      if (details.length) differences.push({id:item.id, name:item.name, kind:'changed', details});
    }
  }
  return differences;
}
