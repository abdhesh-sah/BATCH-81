// One data layer for The Wall and classmate memoirs.
//  - Login mode (Supabase keys present): shared database — public + batch-only read, members-only write, optional photo polaroids.
//  - Local mode (no keys): saved in this browser only.
import { getState } from '../state.js';
import { getClient, REMOTE } from './supabase.js';

const KEY = 'ACEM-2081-wall-v2';
const COLS_EXT = 'id,user_id,author_roll,to_roll,body,tone,photo_url,visibility,created_at';
const COLS_BASE = 'id,user_id,author_roll,to_roll,body,tone,created_at';

let cache = [];
let status = REMOTE ? 'idle' : 'ready'; // idle | loading | ready | error
let error = '';
const subs = new Set();
const emit = () => subs.forEach((fn) => fn());

export const onWallChange = (fn) => (subs.add(fn), () => subs.delete(fn));
export const wallStatus = () => ({ status, error, remote: REMOTE });
export const wallPosts = () => cache;
export const memoirsTo = (roll) => cache.filter((p) => p.toRoll === roll);

const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const fromRow = (r, myId) => ({
  id: r.id,
  body: r.body,
  tone: r.tone ?? 0,
  toRoll: r.to_roll || null,
  authorRoll: r.author_roll,
  authorName: null,
  photoUrl: r.photo_url || null,
  visibility: r.visibility || 'public',
  at: r.created_at,
  mine: r.user_id === myId,
});

function readLocal() {
  try {
    return (JSON.parse(localStorage.getItem(KEY)) ?? []).map((p) => ({
      ...p,
      mine: true,
      authorRoll: p.authorRoll || null,
      photoUrl: p.photoUrl || null,
      visibility: p.visibility || 'public',
    }));
  } catch {
    return [];
  }
}
function writeLocal(list) {
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* storage full or blocked */ }
}

const isMissingTable = (e) => e?.code === 'PGRST205' || e?.code === '42P01' || /could not find the table|does not exist/i.test(e?.message || '');
const isMissingCol = (e) => e?.code === '42703' || e?.code === 'PGRST204' || /column .* does not exist|schema cache/i.test(e?.message || '');

const friendlyDb = (e) => {
  const m = e?.message || String(e);
  if (isMissingTable(e)) return 'The Wall database table is not set up yet. Run supabase/schema.sql in Supabase SQL Editor.';
  if (/daily post limit/i.test(m)) return 'Daily post limit reached (20). Please try again tomorrow.';
  if (/row-level security|permission denied/i.test(m)) return 'Not allowed. Try signing out and back in with your ACEM email.';
  if (/fetch|network/i.test(m)) return 'Could not reach the server. Check your connection and try again.';
  return m;
};

export async function loadWall(force = false) {
  if (!REMOTE) { cache = readLocal(); status = 'ready'; emit(); return; }
  if (status === 'loading' || (status === 'ready' && !force)) return;
  status = 'loading'; error = ''; emit();
  try {
    const client = await getClient();
    let res = await client.from('wall_posts').select(COLS_EXT).order('created_at', { ascending: false }).limit(500);
    if (res.error && isMissingCol(res.error)) {
      res = await client.from('wall_posts').select(COLS_BASE).order('created_at', { ascending: false }).limit(500);
    }
    if (res.error) throw res.error;
    const myId = getState().user?.id ?? null;
    cache = (res.data || []).map((r) => fromRow(r, myId));
    status = 'ready';
  } catch (e) {
    if (isMissingTable(e)) { cache = []; status = 'ready'; }
    else { status = 'error'; error = friendlyDb(e); }
  }
  emit();
}

export function resetWall() { cache = []; status = REMOTE ? 'idle' : 'ready'; error = ''; emit(); }

export async function addPost({ body, tone = 0, toRoll = null, authorName = '', photoUrl = null, visibility = 'public' }) {
  body = String(body || '').trim();
  if (!body) throw new Error('Write something first.');
  if (body.length > 400) throw new Error('Please keep it under 400 characters.');
  const vis = visibility === 'batch' ? 'batch' : 'public';

  if (!REMOTE) {
    const u = getState().user;
    const p = {
      id: uid(),
      body,
      tone,
      toRoll,
      authorName: u?.student?.name || String(authorName).trim().slice(0, 40) || 'Anonymous',
      authorRoll: u?.roll || null,
      photoUrl: photoUrl || null,
      visibility: vis,
      at: new Date().toISOString(),
      mine: true,
    };
    cache = [p, ...cache]; writeLocal(cache); emit(); return p;
  }
  const user = getState().user;
  if (!user) throw new Error('Please sign in first.');
  const client = await getClient();
  let res = await client
    .from('wall_posts')
    .insert({ body, tone, to_roll: toRoll, photo_url: photoUrl || null, visibility: vis })
    .select(COLS_EXT)
    .single();
  if (res.error && isMissingCol(res.error)) {
    res = await client.from('wall_posts').insert({ body, tone, to_roll: toRoll }).select(COLS_BASE).single();
  }
  if (res.error) throw new Error(friendlyDb(res.error));
  const p = fromRow(res.data, user.id);
  cache = [p, ...cache]; emit(); return p;
}

export async function removePost(id) {
  if (!REMOTE) { cache = cache.filter((p) => p.id !== id); writeLocal(cache); emit(); return; }
  const client = await getClient();
  const { error: e } = await client.from('wall_posts').delete().eq('id', id);
  if (e) throw new Error(friendlyDb(e));
  cache = cache.filter((p) => p.id !== id); emit();
}
