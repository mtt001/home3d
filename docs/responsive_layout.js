const $ = (selector, root = document) => root.querySelector(selector);
export const WIDE_LAYOUT_QUERY = '(min-width: 900px)';

/** Only wide layouts reflow nodes. Every move has a comment anchor for exact restoration. */
export function installResponsiveLayout(doc = document, win = window) {
  const media = win.matchMedia(WIDE_LAYOUT_QUERY);
  const header = $('header', doc), nav = $('.tabs', doc), section = $('#t3d', doc);
  const stage = $('#stage', doc), ctrl = $('.ctrl', doc), furn = $('#furnBox', doc);
  const infoBody = $('.infoBody', doc), description = $('.sub', doc), voice = $('#voiceTour', doc);
  const voiceDetails = $('.voice-tour', voice);
  if (!header || !nav || !section || !stage || !ctrl || !furn || !infoBody || !voice) return;

  const home = doc.createElement('div'); home.className = 'home3d-wide-controls';
  home.setAttribute('role', 'toolbar'); home.setAttribute('aria-label', '3D 模型控制');
  const more = doc.createElement('details'); more.className = 'home3d-more';
  const summary = doc.createElement('summary'); summary.textContent = '更多 ▾';
  summary.setAttribute('aria-label', '更多模型控制');
  const popup = doc.createElement('div'); popup.className = 'home3d-more-popup';
  more.append(summary, popup); home.append(more);
  const furnitureHeading = doc.createElement('button');
  furnitureHeading.type = 'button'; furnitureHeading.className = 'home3d-furniture-heading';
  furnitureHeading.innerHTML = '<span>家具</span><span class="home3d-furniture-count" aria-live="polite">載入中</span><span aria-hidden="true">↓</span>';

  const anchors = new Map();
  let controlsObserver = null, listObserver = null;
  const positionPopup = () => {
    if (!more.open) return;
    const rect = more.getBoundingClientRect(), margin = 8, viewportHeight = win.visualViewport?.height || win.innerHeight;
    const width = Math.min(440, win.innerWidth - margin * 2);
    const above = Math.max(0, rect.top - margin - 4), below = Math.max(0, viewportHeight - rect.bottom - margin - 4);
    const placeAbove = above >= Math.min(popup.scrollHeight || 300, 300) || above > below;
    popup.style.maxHeight = `${Math.max(80, Math.min(placeAbove ? above : below, viewportHeight - margin * 2))}px`;
    popup.style.top = placeAbove ? 'auto' : `${rect.bottom + 4}px`;
    popup.style.bottom = placeAbove ? `${Math.max(margin, viewportHeight - rect.top + 4)}px` : 'auto';
    popup.style.left = `${Math.max(margin, Math.min(rect.right - width, win.innerWidth - width - margin))}px`;
  };
  more.addEventListener('toggle', positionPopup);
  win.addEventListener('resize', positionPopup, {passive:true});
  voiceDetails?.addEventListener('toggle', positionPopup);
  doc.addEventListener('click', event => {
    if (!more.open) return;
    if (!more.contains(event.target) || event.target.closest?.('#pathsToggle,#solarToggle,#top,#iso,#bgarden,#bplanter,#bsite,#bvr')) more.open = false;
  });
  doc.addEventListener('keydown', event => {
    if (event.key === 'Escape' && more.open) { more.open = false; summary.focus(); }
  });
  doc.addEventListener('scroll', event => {
    if (more.open && (event.target === doc || event.target === doc.documentElement || event.target === doc.body)) more.open = false;
  }, true);
  const move = (node, destination) => {
    if (!node || anchors.has(node)) return;
    const marker = doc.createComment(`home3d-return:${node.id || node.className || node.tagName}`);
    node.parentNode.insertBefore(marker, node); anchors.set(node, marker); destination.append(node);
  };
  const restore = () => {
    for (const [node, marker] of [...anchors].reverse()) {
      if (marker.parentNode) marker.parentNode.insertBefore(node, marker);
      marker.remove();
    }
    anchors.clear(); home.remove(); furnitureHeading.remove();
    doc.documentElement.classList.remove('home3d-wide');
    ctrl.classList.remove('home3d-controls-source');
    controlsObserver?.disconnect(); listObserver?.disconnect();
    more.open = false;
  };

  const popupIds = ['pathsToggle','solarToggle','weatherSeason','weatherRain','top','iso','bgarden','bplanter','bsite','bvr'];
  const primaryIds = ['shadowToggle','coreToggle','exteriorToggle','btoon','daylightToggle','fUndo','fRedo','fReset'];
  function applyWide() {
    if (doc.documentElement.classList.contains('home3d-wide')) return;
    doc.documentElement.classList.add('home3d-wide');
    move(nav, header);
    header.insertBefore(nav, $('#siteRelease', header));
    if (description) move(description, infoBody);
    const infoInstructions = $('.furn > .hint', furn);
    if (infoInstructions) move(infoInstructions, infoBody);
    const furnitureDescription = $('#furnBox > .frow .dim', furn)?.closest('.frow');
    if (furnitureDescription) move(furnitureDescription, infoBody);
    move(voice, popup);
    for (const id of primaryIds) {
      const node = $(`#${id}`, doc); if (node) move(node.matches('button') ? node : node.closest('label'), home);
    }
    const wallLabel = $('#wh', doc)?.closest('label'); if (wallLabel) move(wallLabel, home);
    for (const id of ['lbl','furnAll','openAll']) {
      const label = $(`#${id}`, doc)?.closest('label'); if (label) move(label, home);
    }
    for (const id of popupIds) {
      const node = $(`#${id}`, doc); if (node) move(node.matches('input,select') ? node.closest('label') : node, popup);
    }
    const share = $('#fShare', furn); if (share) move(share, home);
    stage.after(home);
    home.after(furnitureHeading);
    const list = $('#furnList', furn);
    const updateCount = () => {
      const count = list?.querySelectorAll(':scope > li[data-id]').length || 0;
      $('.home3d-furniture-count', furnitureHeading).textContent = `${count} 件`;
    };
    updateCount();
    if (list) { listObserver = new MutationObserver(updateCount); listObserver.observe(list, {childList:true}); }
    furnitureHeading.onclick = () => furn.scrollIntoView({behavior:'smooth',block:'start'});
    ctrl.classList.add('home3d-controls-source');
    home.append(more);
    controlsObserver = new MutationObserver(records => {
      for (const record of records) for (const node of record.addedNodes) {
        if (!(node instanceof Element) || node.closest('.home3d-wide-controls,.home3d-more-popup')) continue;
        const controls = node.matches('button,input,select,label') ? [node] : [...(node.querySelectorAll?.('button,input,select,label') || [])];
        for (const control of controls) if (control.closest('.ctrl')) move(control.matches('input,select') ? control.closest('label') || control : control, popup);
      }
    });
    controlsObserver.observe(ctrl, {childList:true,subtree:true});
  }
  const update = () => media.matches ? applyWide() : restore();
  media.addEventListener('change', update);
  update();
}
