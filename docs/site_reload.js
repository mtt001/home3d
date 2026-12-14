// Reload button: fetches the latest build and reloads bypassing caches.
// Also lights a dot on the button when a newer build is live.
const button = document.getElementById('siteReload');
const readSha = () => fetch(`build.json?t=${Date.now()}`, { cache: 'no-store' })
  .then(r => (r.ok ? r.json() : null)).then(b => String(b?.sha || '').trim()).catch(() => '');
let loadedSha = '';
readSha().then(sha => { loadedSha = sha; });

async function checkForUpdate() {
  const sha = await readSha();
  const newer = !!(sha && loadedSha && sha !== loadedSha);
  button?.classList.toggle('has-update', newer);
  if (button) button.title = newer ? `有新版 v${sha.slice(0, 7)}，點一下更新` : '重新載入最新版';
  return sha;
}

async function reloadLatest() {
  button?.classList.add('spinning');
  const sha = await readSha();
  const url = new URL(location.href);
  url.searchParams.set('v', sha ? sha.slice(0, 7) : String(Date.now()));
  if ('caches' in window) { try { for (const k of await caches.keys()) await caches.delete(k); } catch {} }
  // Refresh every same-origin script/style in the HTTP cache too; ?v= only busts the HTML.
  const assets = new Set(performance.getEntriesByType('resource').map(r => r.name)
    .filter(n => n.startsWith(location.origin) && /\.(m?js|css)(\?|$)/.test(n)));
  await Promise.allSettled([...assets].map(n => fetch(n, { cache: 'reload' })));
  location.replace(url.toString());
}

button?.addEventListener('click', reloadLatest);
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkForUpdate(); });
setInterval(() => { if (!document.hidden) checkForUpdate(); }, 5 * 60 * 1000);
