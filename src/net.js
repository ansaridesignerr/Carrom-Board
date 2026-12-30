import { createClient } from '@supabase/supabase-js';
import { retryFetch } from './retryFetch.js';
const url = import.meta.env.VITE_SUPABASE_URL, key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const supabase = url && key ? createClient(url, key, { global: { fetch: retryFetch } }) : null;

let pending;
export function ensureSession() {
  pending ||= (async () => {
    const { data, error } = await supabase.auth.getSession();
    if (data.session) return data.session;
    // A failed token refresh must not create a second guest and lose friends.
    if (error) throw error;
    const res = await supabase.auth.signInAnonymously();
    if (res.error) throw res.error;
    return res.data.session;
  })().finally(() => { pending = null; });
  return pending;
}
