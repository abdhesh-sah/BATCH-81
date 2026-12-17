// Supabase is optional. Without keys the site runs in "local mode" (browser-only Wall).
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY;

export const REMOTE = Boolean(url && key);
export const GOOGLE_LOGIN = REMOTE && import.meta.env.VITE_GOOGLE_LOGIN === 'true';
export const TURNSTILE_SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY || '';

let clientPromise;
/** Lazy-loads the Supabase SDK so local mode doesn't ship it. */
export function getClient() {
  if (!REMOTE) return Promise.resolve(null);
  clientPromise ??= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } })
  );
  return clientPromise;
}

export function friendlyStorageError(err, maxBytes = 5 * 1024 * 1024, fallback = 'File upload failed.') {
  const m = err?.message || '';
  if (/bucket not found/i.test(m)) {
    return 'Storage bucket "batch-photos" does not exist yet in Supabase. Run supabase/schema.sql in Supabase SQL Editor (or create a private bucket named "batch-photos" in Storage).';
  }
  if (/row-level security|permission|unauthorized/i.test(m)) {
    return 'Storage upload policy blocked this upload. Add INSERT policy for authenticated users on bucket "batch-photos" in Supabase Storage -> Policies.';
  }
  if (/payload too large|maximum allowed size|file size|exceeded.*size|413/i.test(m) || err?.statusCode === '413') {
    const mb = (maxBytes / (1024 * 1024)).toFixed(0);
    return `File exceeds the ${mb} MB Supabase Storage upload limit.`;
  }
  return m || fallback;
}
