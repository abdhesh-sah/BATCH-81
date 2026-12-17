// One data layer for The Wall and classmate memoirs.
//  - Login mode (Supabase keys present): shared database — public + batch-only read, members-only write, optional photo polaroids.
//  - Local mode (no keys): saved in this browser only.
import { getState } from '../state.js';
import { evictPhotoCache, syncPhotoVisibilityCache } from './photoStore.js';
import {
  deletePhoto,
  extractStoragePath,
  folderRollOfPath,
  isAllowedBatchPhotoUrl,
  isStoragePathReferencedOutsidePhotos,
  placeholderPhotoUrl,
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
const fromRow = (r, myId, resolvedPhotoUrl = null) => {
  const photoUrl = isAllowedBatchPhotoUrl(r.photo_url, r.author_roll) ? r.photo_url || null : null;
  return {
    id: r.id,
    body: r.body,
    tone: r.tone ?? 0,
    toRoll: r.to_roll || null,
    authorRoll: r.author_roll,
    authorName: null,
    rawPhotoUrl: photoUrl,
    photoStoragePath: extractStoragePath(photoUrl),
    photoUrl: resolvedPhotoUrl ?? photoUrl,
    visibility: r.visibility || 'batch',
    at: r.created_at,
    mine: r.user_id === myId,
  };
};

async function hydratePostRow(client, r, myId) {
  if (!REMOTE || !isAllowedBatchPhotoUrl(r.photo_url, r.author_roll) || !r.photo_url) return fromRow(r, myId);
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
      visibility: p.visibility || 'batch',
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

export async function addPost({ body, tone = 0, toRoll = null, authorName = '', photoUrl = null, visibility = 'batch' }) {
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
  if (res.error) throw new Error(friendlyDb(res.error));
  const p = await hydratePostRow(client, res.data, user.id);
  cache = [p, ...cache]; emit(); return p;
}

async function findAuthorOwnedLinkedPhotos(client, photoUrl, authorRoll) {
  const storagePath = extractStoragePath(photoUrl);
  const expectedRoll = String(authorRoll || '').trim().toUpperCase();
  if (!storagePath || !expectedRoll) return { storagePath: null, rows: [] };
  if (folderRollOfPath(storagePath) !== expectedRoll) {
    return { storagePath, rows: [] };
  }
  const { data, error: photoErr } = await client
    .from('photos')
    .select('id,owner_roll,storage_path,url,visibility')
    .eq('storage_path', storagePath);
  if (photoErr) throw photoErr;
  const rows = (data || []).filter(
    (r) =>
      folderRollOfPath(r.storage_path) === expectedRoll &&
      String(r.owner_roll || '').trim().toUpperCase() === expectedRoll
  );
  return { storagePath, rows };
}

async function rollbackPhotosVisibility(client, prevRows) {
  for (const row of prevRows) {
    try {
      await client.from('photos').update({ visibility: row.visibility }).eq('id', row.id);
    } catch (rbErr) {
      console.warn('Could not roll back photo visibility:', row.id, rbErr);
    }
  }
}

async function deleteLinkedWallPhotoIfUnused(client, photoUrl, authorRoll, wallPostId) {
  try {
    const { storagePath, rows } = await findAuthorOwnedLinkedPhotos(client, photoUrl, authorRoll);
    if (!storagePath || !rows.length) return;
    const usedElsewhere = await isStoragePathReferencedOutsidePhotos(client, storagePath, {
      excludeWallPostId: wallPostId,
    });
    if (usedElsewhere) return;

    const deletedIds = [];
    for (const row of rows) {
      await deletePhoto(client, row);
      deletedIds.push(row.id);
    }
    evictPhotoCache(deletedIds);
  } catch (cleanupErr) {
    console.warn('Linked wall photo cleanup failed:', cleanupErr);
  }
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

  const oldStoragePath = extractStoragePath(existing.rawPhotoUrl);
  const nextStoragePath = extractStoragePath(nextRawPhotoUrl);
  const visChanged = vis !== existing.visibility;
  let linkedPhotos = [];
  if (visChanged && nextRawPhotoUrl && nextStoragePath) {
    const found = await findAuthorOwnedLinkedPhotos(client, nextRawPhotoUrl, existing.authorRoll);
    linkedPhotos = found.rows;
  }

  const idsToSync = linkedPhotos.filter((r) => r.visibility !== vis).map((r) => r.id);
  let res;

  if (idsToSync.length && vis === 'batch') {
    const { data: phData, error: phErr } = await client
      .from('photos')
      .update({ visibility: vis })
      .in('id', idsToSync)
      .select('id');
    if (phErr || !phData || phData.length !== idsToSync.length) {
      await rollbackPhotosVisibility(client, linkedPhotos);
      throw new Error(friendlyDb(phErr || new Error('Could not update linked photo visibility.')));
    }

    res = await client.from('wall_posts').update(payload).eq('id', id).select(COLS_EXT);
    if (res.error || !res.data || res.data.length === 0) {
      await rollbackPhotosVisibility(client, linkedPhotos);
      if (res.error) throw new Error(friendlyDb(res.error));
      throw new Error('Not allowed to update this post (0 rows affected).');
    }
    syncPhotoVisibilityCache(idsToSync, vis);
  } else {
    res = await client.from('wall_posts').update(payload).eq('id', id).select(COLS_EXT);
    if (res.error) throw new Error(friendlyDb(res.error));
    if (!res.data || res.data.length === 0) throw new Error('Not allowed to update this post (0 rows affected).');

    if (idsToSync.length) {
      const { data: phData, error: phErr } = await client
        .from('photos')
        .update({ visibility: vis })
        .in('id', idsToSync)
        .select('id');
      if (phErr || !phData || phData.length !== idsToSync.length) {
        await client.from('wall_posts').update({ visibility: existing.visibility }).eq('id', id);
        await rollbackPhotosVisibility(client, linkedPhotos);
        throw new Error(friendlyDb(phErr || new Error('Could not update linked photo visibility.')));
      }
      syncPhotoVisibilityCache(idsToSync, vis);
    }
  }

  const updated = await hydratePostRow(client, res.data[0], user.id);
  cache = cache.map((p) => (p.id === id ? updated : p));
  emit();

  if (oldStoragePath && oldStoragePath !== nextStoragePath) {
    await deleteLinkedWallPhotoIfUnused(client, existing.rawPhotoUrl, existing.authorRoll, id);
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
    await deleteLinkedWallPhotoIfUnused(client, photoRef, ownerRoll, id);
  }
}
