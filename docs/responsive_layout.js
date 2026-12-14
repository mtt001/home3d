const $ = (selector, root = document) => root.querySelector(selector);

/** Reflow existing Home3D controls without cloning them or replacing listeners. */
export function installResponsiveLayout(doc = document) {
  const root = doc.documentElement;
  if (root.dataset.responsiveLayout === 'ready') return;
  const header = $('header', doc), nav = $('.tabs', doc), section = $('#t3d', doc);
  const card = $('#t3d > .card', doc), stage = $('#stage', doc), ctrl = $('.ctrl', doc), furn = $('#furnBox', doc);
  if (!header || !nav || !section || !card || !stage || !ctrl || !furn) return;
  root.dataset.responsiveLayout = 'ready';

  const shell = doc.createElement('div'); shell.className = 'layout-shell';
  const top = doc.createElement('div'); top.className = 'layout-top';
  const headRow = doc.createElement('div'); headRow.className = 'layout-head-row';
  const content = doc.createElement('div'); content.className = 'layout-content';
  const main = doc.createElement('main'); main.className = 'layout-main';
  header.parentNode.insertBefore(shell, header);
  headRow.append(header); shell.append(headRow, content); content.append(main);
  const title = $('h1', header); if (title) title.after(nav);
  const infoBody = $('.infoBody', header), description = $('.sub', header);
  if (infoBody && description) { description.classList.add('layout-description'); infoBody.prepend(description); }
  main.append(section);
  section.insertBefore(top, section.firstChild);

  const toolbar = doc.createElement('div'); toolbar.className = 'layout-toolbar'; toolbar.setAttribute('role', 'toolbar'); toolbar.setAttribute('aria-label', '3D 模型控制');
  const more = doc.createElement('details'); more.className = 'layout-more';
  const moreSummary = doc.createElement('summary'); moreSummary.textContent = '更多 ▾'; moreSummary.setAttribute('aria-label', '更多模型控制');
  const popover = doc.createElement('div'); popover.className = 'layout-popover';
  more.append(moreSummary, popover); top.append(toolbar, more);

  const action = (node, group, label, primary = false) => {
    if (!node) return;
    const holder = doc.createElement('span'); holder.className = `layout-action${primary ? ' is-primary' : ''}`;
    holder.dataset.group = group; holder.append(node); (primary ? toolbar : popover).append(holder);
    if (label) { node.dataset.layoutLabel = label; if (!node.getAttribute('aria-label')) node.setAttribute('aria-label', label); }
  };
  const wrap = (node, group, primary = false) => action(node, group, node.getAttribute('aria-label') || node.textContent.trim(), primary);
  const extract = (selector, group, primary = false) => {
    const node = $(selector, ctrl); if (!node) return;
    const control = node.matches('input,select') && node.closest('label') ? node.closest('label') : node;
    action(control, group, node.getAttribute('aria-label') || node.textContent.trim(), primary);
  };
  // Frequently used controls occupy the single compact row; secondary actions stay reachable above it.
  extract('#fUndo', 'edit', true); extract('#fReset', 'edit', true);
  extract('#wh', 'walls', true);
  extract('#lbl', 'display', true); extract('#furnAll', 'display', true); extract('#openAll', 'display', true);
  extract('#shadowToggle', 'render'); extract('#exteriorToggle', 'render'); extract('#btoon', 'render'); extract('#daylightToggle', 'render');
  extract('#weatherSeason', 'weather'); extract('#weatherRain', 'weather');
  for (const id of ['top','iso','bgarden','bplanter','bsite','bvr','bfpv']) {
    const node = $(`#${id}`, doc); if (node) action(node, 'views');
  }
  for (const id of ['fUndo','fReset','fClear','fExport','fShare','fImport']) {
    const node = $(`#${id}`, furn); if (!node) continue;
    const control = node.matches('input') && node.closest('label') ? node.closest('label') : node;
    action(control, id === 'fUndo' || id === 'fReset' ? 'edit' : 'furniture', node.getAttribute('aria-label') || node.textContent.trim(), id === 'fUndo' || id === 'fReset');
  }
  const voice = $('#voiceTour', doc);
  if (voice) {
    const details = $('.voice-tour', voice);
    if (details) { details.classList.add('layout-voice'); const summary = $('summary', details); if (summary) summary.textContent = '語音 ▾'; }
  }
  const instructions = $('.furn > .hint', furn);
  if (instructions && infoBody) { instructions.classList.add('layout-instructions'); infoBody.append(instructions); }
  const stageTools = $('.tools', stage);
  if (stageTools) {
    for (const id of ['bz_in','bz_out','bauto','bwindow','btower','binterior','bstreetCorner','bstreetShops','btv','bdogs','bfs','bar']) {
      const node = $(`#${id}`, stageTools); if (node) action(node, id === 'bfs' || id === 'bar' ? 'share' : 'views');
    }
  }
  // Preserve dynamic control additions by observing the original controls host.
  const observer = new MutationObserver(records => {
    for (const record of records) for (const node of record.addedNodes) {
      if (!(node instanceof Element) || node.closest('.layout-toolbar,.layout-popover')) continue;
      const candidates = node.matches?.('button,input,select,label') ? [node] : [...(node.querySelectorAll?.('button,input,select,label') || [])];
      for (const candidate of candidates) if (candidate.closest('.ctrl') && !candidate.closest('.layout-action')) action(candidate, 'dynamic');
    }
  });
  observer.observe(ctrl, {childList:true,subtree:true});
  ctrl.classList.add('layout-controls-source');

  const bar = doc.createElement('button'); bar.type = 'button'; bar.className = 'furn-toggle'; bar.setAttribute('aria-expanded','false');
  bar.innerHTML = '<span>家具</span><span class="furn-count" aria-live="polite">載入中</span><span aria-hidden="true">▾</span>';
  furn.parentNode.insertBefore(bar, furn);
  const updateCount = () => { const list = $('#furnList', furn); const n = list ? list.querySelectorAll(':scope > li[data-id]').length : 0; $('.furn-count', bar).textContent = `${n} 件`; };
  new MutationObserver(updateCount).observe($('#furnList', furn), {childList:true}); updateCount();
  bar.addEventListener('click', () => { const open = bar.getAttribute('aria-expanded') !== 'true'; bar.setAttribute('aria-expanded', String(open)); furn.classList.toggle('is-open', open); bar.lastElementChild.textContent = open ? '▴' : '▾'; });
  furn.classList.add('layout-furniture');
  for (const tabSection of doc.querySelectorAll('body > section')) if (tabSection !== section) main.append(tabSection);
  const refresh = () => root.classList.toggle('layout-wide', matchMedia('(min-width:700px)').matches);
  refresh(); addEventListener('resize', refresh, {passive:true});
}
