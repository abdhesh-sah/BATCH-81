// Admin-chosen Public photos for The Journey milestones (Supabase-backed; local mode shows placeholders).
import { getState } from '../state.js';
import { getClient, REMOTE } from './supabase.js';

const COLS = 'milestone_id,photo_id,updated_at';
const isMissingTable = (e) => e?.code === 'PGRST205' || e?.code === '42P01' || /could not find the table|does not exist/i.test(e?.message || '');

let mappings = new Map(); // milestoneId ('2081'..'2085') -> photoId
let status = REMOTE ? 'idle' : 'ready';
let error = '';
let loadSeq = 0;
const subs = new Set();
const emit = () => subs.forEach((fn) => fn());

export const onJourneyPhotosChange = (fn) => (subs.add(fn), () => subs.delete(fn));
export const journeyPhotoId = (milestoneId) => mappings.get(String(milestoneId)) || null;
export const journeyPhotoStatus = () => ({ status, error, remote: REMOTE });

/** Pure helper: resolve the photo for a milestone, returning null in local mode or when hidden from logged-out visitors. */
export function resolveMilestonePhoto(milestone, photos, { remote = REMOTE, user = null, map = mappings } = {}) {
  if (!remote || !milestone) return null;
  const photoId = map.get(String(milestone.id ?? milestone.year));
  if (!photoId) return null;
  const photo = (photos || []).find((p) => p.source !== 'static' && p.id === photoId);
  if (!photo) return null;
  if (!user && photo.visibility !== 'public') return null;
  return photo;
}

/** Pure helper: only Public uploaded photos from the milestone's year can be selected. */
export function selectableJourneyPhotos(milestoneYear, photos) {
  return (photos || []).filter(
    (p) => p.source !== 'static' && p.year === String(milestoneYear) && p.visibility === 'public'
  );
}

export async function loadJourneyPhotos(force = false) {
  if (!REMOTE) {
    mappings = new Map();
    status = 'ready';
    error = '';
    emit();
    return;
  }
  if (!force && (status === 'loading' || status === 'ready')) return;
  const seq = ++loadSeq;
  status = 'loading';
  error = '';
  try {
    const client = await getClient();
    const { data, error: loadError } = await client.from('journey_photos').select(COLS);
    if (loadError) throw loadError;
    if (seq !== loadSeq) return;
    const next = new Map();
    for (const row of data || []) {
      if (row.milestone_id && row.photo_id) next.set(String(row.milestone_id), row.photo_id);
    }
    mappings = next;
    status = 'ready';
    error = '';
  } catch (e) {
    if (seq !== loadSeq) return;
    if (isMissingTable(e)) {
      mappings = new Map();
      status = 'ready';
      error = '';
    } else {
      status = 'error';
      error = e?.message || 'Could not load Journey photos.';
    }
  }
  emit();
}

export async function setJourneyPhoto(milestoneId, photoId) {
  if (!REMOTE) throw new Error('Journey photos require Supabase mode.');
  const user = getState().user;
  if (!user?.isAdmin) throw new Error('Only admins can change Journey photos.');
  if (!photoId) throw new Error('Choose a photo first.');

  const key = String(milestoneId);
  const client = await getClient();
  const { data, error } = await client
    .from('journey_photos')
    .upsert({ milestone_id: key, photo_id: photoId }, { onConflict: 'milestone_id' })
    .select(COLS)
    .single();
  if (error) throw new Error(error.message || 'Could not save Journey photo.');

  mappings.set(key, data.photo_id);
  emit();
  return data;
}

export async function removeJourneyPhoto(milestoneId) {
  if (!REMOTE) throw new Error('Journey photos require Supabase mode.');
  const user = getState().user;
  if (!user?.isAdmin) throw new Error('Only admins can remove Journey photos.');

  const key = String(milestoneId);
  const client = await getClient();
  const { data, error } = await client
    .from('journey_photos')
    .delete()
    .eq('milestone_id', key)
    .select('milestone_id');
  if (error) throw new Error(error.message || 'Could not remove Journey photo.');
  if (!data || data.length === 0) throw new Error('Not allowed to remove this Journey photo.');

  mappings.delete(key);
  emit();
}

export function evictJourneyPhotoByPhotoId(photoId) {
  if (!photoId) return;
  let changed = false;
  for (const [mId, pId] of mappings.entries()) {
    if (pId === photoId) {
      mappings.delete(mId);
      changed = true;
    }
  }
  if (changed) emit();
}
