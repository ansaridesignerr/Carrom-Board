import { createClient } from '@supabase/supabase-js';
const url = import.meta.env.VITE_SUPABASE_URL, key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const supabase = url && key ? createClient(url, key) : null;

let pending;
export function ensureSession() {
  pending ||= (async () => {
    const { data } = await supabase.auth.getSession();
    if (data.session) return data.session;
    const res = await supabase.auth.signInAnonymously();
    if (res.error) throw res.error;
    return res.data.session;
  })().finally(() => { pending = null; });
  return pending;
}
