// Retries reads only. POST/PATCH/DELETE (every RPC, sign-in, move and chat) is sent exactly once.
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const report = (method, input, reason) => {
  // Path only: query strings, headers and tokens are never logged.
  let path = '';
  try { path = new URL(input.url || input, 'http://x').pathname; } catch { /* ignore */ }
  console.warn('[net]', method, path, reason);
};

export async function retryFetch(input, init = {}) {
  const method = (init.method || input.method || 'GET').toUpperCase();
  const safe = method === 'GET' || method === 'HEAD';
  for (let attempt = 0; ; attempt++) {
    const abort = new AbortController();
    const cancel = () => abort.abort();
    init.signal?.addEventListener('abort', cancel, { once: true });
    if (init.signal?.aborted) cancel();
    const timer = safe ? setTimeout(cancel, 12000) : null;
    try {
      const res = await fetch(input, safe ? { ...init, signal: abort.signal } : init);
      if (!res.ok) report(method, input, res.status);
      if (!safe || attempt >= 2 || ![502, 503, 504].includes(res.status)) return res;
    } catch (e) {
      report(method, input, e.name);
      if (!safe || attempt >= 2 || init.signal?.aborted) throw e;
    } finally {
      clearTimeout(timer);
      init.signal?.removeEventListener('abort', cancel);
    }
    await wait(500 * 3 ** attempt + Math.random() * 250);
  }
}
