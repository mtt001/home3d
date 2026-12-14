// Keep native coarse-pointer behavior shared with simulator touch emulation.
export function coarseQueryMatches(query, matchMedia, asTouch) {
  return query.split(',').some(branch => {
    const hasCoarse = /\(\s*any-pointer\s*:\s*coarse\s*\)/i.test(branch);
    if (!hasCoarse || !asTouch) return matchMedia(branch.trim()).matches;
    const rest = branch.replace(/\s*and\s*\(\s*any-pointer\s*:\s*coarse\s*\)/i, '')
      .replace(/\(\s*any-pointer\s*:\s*coarse\s*\)/i, '').trim();
    return !rest || matchMedia(rest).matches;
  });
}

export function coarseParityCSS(rules, mode = 'root') {
  let output = '';
  for (const rule of rules) {
    if (rule.type === 1) {
      if (mode !== 'touch') continue;
      const selectors = rule.selectorText.split(',').map(s => `html.as-touch ${s.trim()}`).join(',');
      output += `${selectors}{${rule.style.cssText}}`;
    } else if (rule.type === 4) {
      if (mode === 'touch') output += rule.cssText;
    } else if (rule.cssRules && !/keyframes/i.test(rule.cssText.slice(0, 30))) {
      const body = coarseParityCSS(rule.cssRules, mode);
      if (body) output += `${rule.cssText.slice(0, rule.cssText.indexOf('{'))}{${body}}`;
    }
    if (rule.type === 4 && mode !== 'touch') for (const branch of rule.conditionText.split(',')) {
      if (!/\(\s*any-pointer\s*:\s*coarse\s*\)/i.test(branch)) continue;
      const rest = branch.replace(/\s*and\s*\(\s*any-pointer\s*:\s*coarse\s*\)/i, '')
        .replace(/\(\s*any-pointer\s*:\s*coarse\s*\)/i, '').trim();
      const body = coarseParityCSS(rule.cssRules, 'touch');
      output += rest ? `@media ${rest}{${body}}` : body;
    }
  }
  return output;
}

export function isCoarseQuery(query = '(any-pointer: coarse)') {
  return window.home3dCoarseQuery?.(query) ?? matchMedia(query).matches;
}

export function installTouchParity(doc = document, win = window) {
  const root = doc.documentElement;
  const params = new URLSearchParams(win.location.search);
  const emulated = params.get('device') === 'ipad13' || /Home3DMac/.test(win.navigator.userAgent);
  if (emulated) root.classList.add('as-touch');
  const matches = query => coarseQueryMatches(query, win.matchMedia.bind(win), root.classList.contains('as-touch'));
  win.home3dCoarseQuery = matches;
  win.home3dIsCoarse = () => matches('(any-pointer: coarse)');

  const processed = new WeakMap();
  const sync = style => {
    if (style.tagName !== 'STYLE' || 'coarseParityCopy' in style.dataset) return;
    const source = style.textContent;
    if (processed.get(style) === source) return;
    processed.set(style, source);
    let parity = style.nextElementSibling;
    if (!parity?.dataset.coarseParityCopy) {
      parity = doc.createElement('style'); parity.dataset.coarseParityCopy = '';
      style.after(parity);
    }
    try { parity.textContent = coarseParityCSS(style.sheet.cssRules); }
    catch { parity.textContent = ''; }
  };
  const scan = node => {
    if (node.nodeType !== 1) return;
    if (node.tagName === 'STYLE') sync(node);
    node.querySelectorAll?.('style').forEach(sync);
  };
  doc.querySelectorAll('style').forEach(sync);
  new win.MutationObserver(records => records.forEach(({target, addedNodes}) => {
    if (target.nodeType === 1 && target.tagName === 'STYLE') sync(target);
    addedNodes?.forEach(scan);
  })).observe(doc.documentElement, {subtree:true, childList:true, characterData:true});
  return matches;
}
