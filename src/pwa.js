export let installPrompt = null;
const announce = () => dispatchEvent(new Event('installchange'));
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; announce(); });
addEventListener('appinstalled', () => { installPrompt = null; announce(); });
export async function install() {
  const p = installPrompt;
  if (!p) return;
  installPrompt = null; announce();
  await p.prompt();
}

// ---- Updates. This is the only place a Service Worker is registered. ----
let reg = null, latest = null, checkedAt = 0, checking = false;
const asked = new WeakSet(); // each waiting worker is asked to activate once

// Never reload during a match, a lobby, or while the player is typing.
const busy = () => /^\/(room|practice)/.test(location.pathname) || /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName);

async function check() {
  if (checking || !navigator.onLine || Date.now() - checkedAt < 30000) return;
  checking = true; checkedAt = Date.now();
  try {
    const res = await fetch('/version.json', { cache: 'no-store', signal: AbortSignal.timeout?.(8000) });
    if (res.ok) latest = (await res.json()).version || latest;
  } catch { /* unreachable: keep running the current version */ }
  try {
    reg ||= await navigator.serviceWorker?.register('/sw.js', { scope: '/', updateViaCache: 'none' });
    await reg?.update();
  } catch (e) { console.warn('[update] service worker check failed:', e.name); }
  checking = false;
  apply();
}

function apply() {
  if (checking || busy() || !navigator.onLine) return;
  const waiting = reg?.waiting;
  if (waiting && !asked.has(waiting)) { asked.add(waiting); waiting.postMessage({ type: 'SKIP_WAITING' }); return; }
  if (!latest || latest === __BUILD_ID__) return;
  // Let a new worker finish installing or activating before reloading.
  if (reg?.installing || reg?.active?.state === 'activating') return;
  try {
    // One automatic reload per deployed version, so a bad deployment cannot loop.
    if (sessionStorage.getItem('reloadedFor') === latest) return;
    sessionStorage.setItem('reloadedFor', latest);
  } catch { return; }
  location.reload();
}

if (import.meta.env.PROD) {
  check();
  setInterval(apply, 3000); // local check only, no network
  setInterval(() => document.visibilityState === 'visible' && check(), 15 * 60 * 1000);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check());
  addEventListener('online', () => { checkedAt = 0; check(); });
}
