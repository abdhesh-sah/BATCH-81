// One data layer for The Wall and classmate memoirs.
//  - Login mode (Supabase keys present): shared database — public + batch-only read, members-only write, optional photo polaroids.
//  - Local mode (no keys): saved in this browser only.
import { getState } from '../state.js';
import {
  extractStoragePath,
  placeholderPhotoUrl,
  removeStorageFileIfUnused,
  tryResolveSignedUrl,
} from './storageHelpers.js';
import { getClient, REMOTE } from './supabase.js';

const KEY = 'ACEM-2081-wall-v2';
const COLS_EXT = 'id,user_id,author_roll,to_roll,body,tone,photo_url,visibility,created_at';
const COLS_BASE = 'id,user_id,author_roll,to_roll,body,tone,created_at';

let cache = [];
let status = REMOTE ? 'idle' : 'ready'; // idle | loading | ready | error
let error = '';
let loadSeq = 0;
const subs = new Set();
const emit = () => subs.forEach((fn) => fn());

export const onWallChange = (fn) => (subs.add(fn), () => subs.delete(fn));
export const wallStatus = () => ({ status, error, remote: REMOTE });
export const wallPosts = () => cache;
export const memoirsTo = (roll) => cache.filter((p) => p.toRoll === roll);

const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const fromRow = (r, myId, resolvedPhotoUrl = null) => ({
  id: r.id,
  body: r.body,
  tone: r.tone ?? 0,
  toRoll: r.to_roll || null,
  authorRoll: r.author_roll,
  authorName: null,
  rawPhotoUrl: r.photo_url || null,
  photoStoragePath: extractStoragePath(r.photo_url),
  photoUrl: resolvedPhotoUrl ?? r.photo_url ?? null,
  visibility: r.visibility || 'public',
  at: r.created_at,
  mine: r.user_id === myId,
});

async function hydratePostRow(client, r, myId) {
  if (!REMOTE || !r.photo_url) return fromRow(r, myId, r.photo_url || null);
  const storagePath = extractStoragePath(r.photo_url);
  if (!storagePath) return fromRow(r, myId, r.photo_url);
  const signed = await tryResolveSignedUrl(client, storagePath);
  return fromRow(r, myId, signed || placeholderPhotoUrl('Photo unavailable'));
}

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
  if (!force && (status === 'loading' || status === 'ready')) return;
  const seq = ++loadSeq;
  status = 'loading'; error = ''; emit();
  try {
    const client = await getClient();
    let res = await client.from('wall_posts').select(COLS_EXT).order('created_at', { ascending: false }).limit(500);
    if (res.error && isMissingCol(res.error)) {
      res = await client.from('wall_posts').select(COLS_BASE).order('created_at', { ascending: false }).limit(500);
    }
    if (res.error) throw res.error;
    const myId = getState().user?.id ?? null;
    const hydrated = await Promise.all((res.data || []).map((r) => hydratePostRow(client, r, myId)));
    if (seq !== loadSeq) return;
    cache = hydrated;
    status = 'ready';
  } catch (e) {
    if (seq !== loadSeq) return;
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
  const p = await hydratePostRow(client, res.data, user.id);
  cache = [p, ...cache]; emit(); return p;
}

export async function updatePost(id, patch) {
  const existing = cache.find((p) => p.id === id);
  if (!existing) throw new Error('Wall post not found.');

  const body = patch.body !== undefined ? String(patch.body || '').trim() : existing.body;
  if (!body) throw new Error('Write something first.');
  if (body.length > 400) throw new Error('Please keep it under 400 characters.');

  const tone = patch.tone !== undefined ? Number(patch.tone) || 0 : existing.tone;
  const toRoll = patch.toRoll !== undefined ? (patch.toRoll || null) : existing.toRoll;
  const vis = (patch.visibility ?? existing.visibility) === 'batch' ? 'batch' : 'public';
  const nextRawPhotoUrl = patch.photoUrl !== undefined ? (patch.photoUrl || null) : (existing.rawPhotoUrl ?? existing.photoUrl ?? null);

  if (!REMOTE) {
    const next = { ...existing, body, tone, toRoll, visibility: vis, photoUrl: nextRawPhotoUrl, rawPhotoUrl: nextRawPhotoUrl };
    cache = cache.map((p) => (p.id === id ? next : p));
    writeLocal(cache);
    emit();
    return next;
  }

  const user = getState().user;
  if (!user) throw new Error('Please sign in first.');
  const client = await getClient();
  const payload = { body, tone, to_roll: toRoll, visibility: vis, photo_url: nextRawPhotoUrl };
  const res = await client.from('wall_posts').update(payload).eq('id', id).select(COLS_EXT);
  if (res.error) throw new Error(friendlyDb(res.error));
  if (!res.data || res.data.length === 0) throw new Error('Not allowed to update this post (0 rows affected).');

  const updated = await hydratePostRow(client, res.data[0], user.id);
  cache = cache.map((p) => (p.id === id ? updated : p));
  emit();

  if (existing.rawPhotoUrl && extractStoragePath(existing.rawPhotoUrl) !== extractStoragePath(nextRawPhotoUrl)) {
    await removeStorageFileIfUnused(client, existing.rawPhotoUrl, existing.authorRoll, { excludeWallPostId: id });
  }
  return updated;
}

export async function removePost(id) {
  if (!REMOTE) { cache = cache.filter((p) => p.id !== id); writeLocal(cache); emit(); return; }
  const existing = cache.find((p) => p.id === id);
  const client = await getClient();
  const { data, error: e } = await client.from('wall_posts').delete().eq('id', id).select('id,author_roll,photo_url');
  if (e) throw new Error(friendlyDb(e));
  if (!data || data.length === 0) throw new Error('Not allowed to delete this post (0 rows affected).');

  cache = cache.filter((p) => p.id !== id); emit();

  const row = data[0];
  const photoRef = row?.photo_url || existing?.rawPhotoUrl;
  const ownerRoll = row?.author_roll || existing?.authorRoll;
  if (photoRef && extractStoragePath(photoRef)) {
    await removeStorageFileIfUnused(client, photoRef, ownerRoll, { excludeWallPostId: id });
  }
}
