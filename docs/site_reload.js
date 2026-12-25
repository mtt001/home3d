// Reload button: fetches the latest build and reloads bypassing caches.
// Also lights a dot on the button when a newer build is live.
const button = document.getElementById('siteReload');
// Full screen hides the page header and its reload button (owner 12/22, iPad), so
// the stage carries its own. It stays available during activities as well.
const stage = document.getElementById('stage');
const inside = stage && document.createElement('button');
if (inside) {
  inside.type = 'button'; inside.id = 'stageReload'; inside.className = 'siteReload'; inside.textContent = '⟳';
  inside.title = '重新載入最新版'; inside.setAttribute('aria-label', '重新載入最新版');
  stage.append(inside);
  // Also when the header is simply scrolled out of sight.
  if (button && globalThis.IntersectionObserver) new IntersectionObserver(entries =>
    stage.toggleAttribute('data-headerless', !entries[entries.length - 1].isIntersecting)).observe(button);
}
const buttons = [button, inside].filter(Boolean);
const readSha = () => fetch(`build.json?t=${Date.now()}`, { cache: 'no-store' })
  .then(r => (r.ok ? r.json() : null)).then(b => String(b?.sha || '').trim()).catch(() => '');
// Without a query: the build of the page on screen (asset_sw.js answers from its saved copy).
let loadedSha = '';
fetch('build.json', { cache: 'no-store' }).then(r => (r.ok ? r.json() : null))
  .then(b => { loadedSha = String(b?.sha || '').trim(); }).catch(() => {});

async function checkForUpdate() {
  const sha = await readSha();
  const newer = !!(sha && loadedSha && sha !== loadedSha);
  for (const b of buttons) {
    b.classList.toggle('has-update', newer);
    b.title = newer ? `有新版 v${sha.slice(0, 7)}，點一下更新` : '重新載入最新版';
  }
  return sha;
}

async function reloadLatest() {
  if (reloadLatest.started) return;
  reloadLatest.started = true;
  for (const b of buttons) b.classList.add('spinning');
  const sha = await readSha();
  // No network: keep the saved copy, it is all there is.
  if (!sha) { location.reload(); return; }
  const url = new URL(location.href);
  url.searchParams.set('v', sha ? sha.slice(0, 7) : String(Date.now()));
  // All but the list of which build each open tab belongs to (asset_sw.js): the other tabs still need it.
  if ('caches' in window) { try { for (const k of await caches.keys()) if (k !== 'home3d-pins') await caches.delete(k); } catch {} }
  // Refresh every same-origin script/style in the HTTP cache too; ?v= only busts the HTML.
  const assets = new Set(performance.getEntriesByType('resource').map(r => r.name)
    .filter(n => n.startsWith(location.origin) && /\.(m?js|css)(\?|$)/.test(n)));
  await Promise.allSettled([...assets].map(n => fetch(n, { cache: 'reload' })));
  location.replace(url.toString());
}

for (const b of buttons) b.addEventListener('click', event => {
  event.preventDefault();
  event.stopPropagation();
  reloadLatest();
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkForUpdate(); });
setInterval(() => { if (!document.hidden) checkForUpdate(); }, 5 * 60 * 1000);
