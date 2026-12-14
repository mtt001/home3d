// Emulate coarse media features only for the explicit simulator devices.
const coarseFeature = /\(\s*any-pointer\s*:\s*coarse\s*\)/gi;

export function coarseMediaQuery(query, asTouch) {
  return asTouch ? query.replace(coarseFeature, '(min-width:0px)') : query;
}

export function touchCSS(text, asTouch = document.documentElement.classList.contains('as-touch')) {
  return coarseMediaQuery(text, asTouch);
}

export function isCoarseQuery(query = '(any-pointer: coarse)') {
  return matchMedia(coarseMediaQuery(query, document.documentElement.classList.contains('as-touch'))).matches;
}

export function installTouchParity(doc = document, win = window) {
  const params = new URLSearchParams(win.location.search);
  if (params.get('device') === 'ipad13' || /Home3DMac/.test(win.navigator.userAgent)) {
    doc.documentElement.classList.add('as-touch');
  }
}
