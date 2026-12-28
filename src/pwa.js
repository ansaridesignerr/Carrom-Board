import { registerSW } from 'virtual:pwa-register';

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

const update = registerSW({
  onNeedRefresh() {
    // Wait until the player is out of a room before reloading.
    const apply = () => { if (!/^\/(room|practice)/.test(location.pathname)) { clearInterval(timer); update(true); } };
    const timer = setInterval(apply, 3000);
    apply();
  },
  onRegisteredSW(_url, reg) {
    if (!reg) return;
    const check = () => navigator.onLine && reg.update().catch(() => {});
    setInterval(check, 15 * 60 * 1000);
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check());
  },
});
