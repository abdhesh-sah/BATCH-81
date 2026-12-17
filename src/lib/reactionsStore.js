// Unified reactions (heart likes & personal bookmarks) across Wall, Photos, and Notes.
// Syncs with Supabase public.reactions when signed in; persists locally in localStorage immediately.
import { getState } from '../state.js';
import { getClient, REMOTE } from './supabase.js';

const LOCAL_KEY = 'ACEM-2081-reactions-v1';
const isMissingTable = (e) => e?.code === 'PGRST205' || e?.code === '42P01' || /could not find the table|does not exist/i.test(e?.message || '');

let localMap = readLocal(); // { hearts: string[], bookmarks: string[] } where key = `${type}:${id}`
let remoteCounts = new Map(); // `${type}:${id}` -> count
let remoteMine = new Set(); // `${type}:${id}:${kind}`
let loaded = false;

const subs = new Set();
const emit = () => subs.forEach((fn) => fn());
export const onReactionsChange = (fn) => (subs.add(fn), () => subs.delete(fn));

function readLocal() {
  try {
    const parsed = JSON.parse(localStorage.getItem(LOCAL_KEY) || '{}');
    return {
      hearts: new Set(Array.isArray(parsed.hearts) ? parsed.hearts : []),
      bookmarks: new Set(Array.isArray(parsed.bookmarks) ? parsed.bookmarks : []),
    };
  } catch {
    return { hearts: new Set(), bookmarks: new Set() };
  }
}

function writeLocal() {
  try {
    localStorage.setItem(
      LOCAL_KEY,
      JSON.stringify({ hearts: [...localMap.hearts], bookmarks: [...localMap.bookmarks] })
    );
  } catch { /* ignore */ }
}

const keyOf = (type, id) => `${type}:${id}`;

export async function loadReactions(force = false) {
  if (!REMOTE) { loaded = true; return; }
  if (loaded && !force) return;
  try {
    const client = await getClient();
    const myId = getState().user?.id ?? null;
    const { data, error } = await client
      .from('reactions')
      .select('user_id,target_type,target_id,kind')
      .limit(2000);
    if (error) {
      if (isMissingTable(error)) { loaded = true; return; }
      throw error;
    }
    const counts = new Map();
    const mine = new Set();
    for (const r of data || []) {
      const k = keyOf(r.target_type, r.target_id);
      if (r.kind === 'heart') counts.set(k, (counts.get(k) || 0) + 1);
      if (myId && r.user_id === myId) mine.add(`${k}:${r.kind}`);
    }
    remoteCounts = counts;
    remoteMine = mine;
    loaded = true;
    emit();
  } catch {
    loaded = true;
  }
}

export function isReacted(type, id, kind = 'heart') {
  const k = keyOf(type, id);
  const user = getState().user;
  if (REMOTE && user) return remoteMine.has(`${k}:${kind}`);
  return kind === 'bookmark' ? localMap.bookmarks.has(k) : localMap.hearts.has(k);
}

export function reactionCount(type, id, baseCount = 0) {
  const k = keyOf(type, id);
  if (REMOTE && loaded && remoteCounts.size > 0) {
    return baseCount + (remoteCounts.get(k) || 0);
  }
  return baseCount + (localMap.hearts.has(k) ? 1 : 0);
}

export function bookmarkedIds(type) {
  const prefix = `${type}:`;
  const user = getState().user;
  const ids = new Set();
  if (REMOTE && user) {
    for (const entry of remoteMine) {
      if (entry.startsWith(prefix) && entry.endsWith(':bookmark')) {
        ids.add(entry.slice(prefix.length, -':bookmark'.length));
      }
    }
    return ids;
  }
  for (const entry of localMap.bookmarks) {
    if (entry.startsWith(prefix)) ids.add(entry.slice(prefix.length));
  }
  return ids;
}

export async function toggleReaction(type, id, kind = 'heart') {
  const k = keyOf(type, id);
  const user = getState().user;

  if (REMOTE && user) {
    const mk = `${k}:${kind}`;
    const active = remoteMine.has(mk);
    const prevCount = remoteCounts.get(k);
    if (active) {
      remoteMine.delete(mk);
      if (kind === 'heart') remoteCounts.set(k, Math.max(0, (prevCount || 1) - 1));
    } else {
      remoteMine.add(mk);
      if (kind === 'heart') remoteCounts.set(k, (prevCount || 0) + 1);
    }
    emit();
    let failed = false;
    try {
      const client = await getClient();
      const res = active
        ? await client.from('reactions').delete().match({ user_id: user.id, target_type: type, target_id: String(id), kind })
        : await client.from('reactions').upsert(
            { user_id: user.id, target_type: type, target_id: String(id), kind },
            { onConflict: 'user_id,target_type,target_id,kind', ignoreDuplicates: true }
          );
      if (res?.error) throw res.error;
    } catch (err) {
      failed = true;
      console.warn('Could not sync reaction; reverting optimistic state:', err?.message || err);
      if (active) remoteMine.add(mk);
      else remoteMine.delete(mk);
      if (kind === 'heart') {
        if (prevCount === undefined) remoteCounts.delete(k);
        else remoteCounts.set(k, prevCount);
      }
      emit();
      if (/daily reaction limit reached/i.test(err?.message || '')) {
        throw new Error('Daily reaction limit reached (200). Try again tomorrow.');
      }
    }
    return failed ? active : !active;
  }

  const targetSet = kind === 'bookmark' ? localMap.bookmarks : localMap.hearts;
  const active = targetSet.has(k);
  if (active) targetSet.delete(k);
  else targetSet.add(k);
  writeLocal();
  emit();
  return !active;
}
