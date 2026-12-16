// Unified Photo Storage Architecture:
//   Layer 1: Static batch portraits & curated campus/gallery photos (students.json)
//   Layer 2: Remote Supabase Storage ('batch-photos') + public.photos metadata table
//   Layer 3: Local IndexedDB ('photos' store) when running without Supabase
import { getState } from '../state.js';
import { assertUploadSize, compressImage, MAX_UPLOAD_BYTES } from '../utils/imageCompress.js';
import { byRoll, students } from '../utils/students.js';
import { idbDelete, idbGetAll, idbPut } from './idb.js';
import {
  assertOwnedFolder,
  deletePhoto as deleteStoragePhoto,
  extractStoragePath,
  placeholderPhotoUrl,
  tryResolveSignedUrl,
} from './storageHelpers.js';
import { friendlyStorageError, getClient, REMOTE } from './supabase.js';

export const ALBUMS = [
  { id: 'orientation-2081', title: 'Orientation & First Hello', year: '2081', tag: 'Campus', badgeMode: 'dept', subtitle: 'Day one walks across ACEM corridors' },
  { id: 'courtyard-hangout', title: 'Campus Courtyard Hangout', year: '2081', tag: 'Campus', badgeMode: 'dept', subtitle: 'Between-lecture chats on the benches' },
  { id: 'canteen-debates', title: 'Canteen Samosa Debates', year: '2081', tag: 'Canteen', badgeMode: 'dept', subtitle: 'Tea cups, samosas, and loud ideas' },
  { id: 'basic-electronics-lab', title: 'Basic Electronics Lab', year: '2081', tag: 'Lab', badgeMode: 'tag', subtitle: 'First breadboards and multimeter readings' },
  { id: 'drawing-studio', title: 'Engineering Drawing Studio', year: '2081', tag: 'Lab', badgeMode: 'dept', subtitle: 'T-squares, drafters, and rolled sheets' },
  { id: 'welcome-night', title: 'Freshman Welcome Night', year: '2081', tag: 'Festival', badgeMode: 'tag', subtitle: 'Music, lights, and stage debuts' },
  { id: 'microcontroller-viva', title: 'Microcontroller Lab Viva', year: '2082', tag: 'Lab', badgeMode: 'dept', subtitle: 'Oscilloscopes and AVR pinout checks' },
  { id: 'pokhara-survey', title: 'Pokhara Survey Camp Day 3', year: '2082', tag: 'Trip', badgeMode: 'tag', subtitle: 'Total stations, hills, and morning mist' },
  { id: 'late-night-submit', title: 'Late night Project Submission', year: '2082', tag: 'Project', badgeMode: 'tag', subtitle: 'Midnight commits and debugging sprints' },
  { id: 'robotics-bench', title: 'Embedded & Robotics Bench', year: '2082', tag: 'Lab', badgeMode: 'tag', subtitle: 'Sensors, motors, and jumper wire tangles' },
  { id: 'sports-meet', title: 'Inter-Dept Sports Week', year: '2082', tag: 'Festival', badgeMode: 'tag', subtitle: 'Futsal finals and sideline cheers' },
  { id: 'cultural-fest', title: 'Batch 2081 Cultural Fest', year: '2082', tag: 'Festival', badgeMode: 'tag', subtitle: 'ACEM main gate, banners, and crew' },
  { id: 'signal-lab', title: 'Oscilloscope & Signal Lab', year: '2083', tag: 'Lab', badgeMode: 'dept', subtitle: 'Waveforms, filters, and lab partners' },
  { id: 'studio-blueprints', title: 'Studio 301 Blueprints', year: '2083', tag: 'Project', badgeMode: 'dept', subtitle: 'Structural drafts and AutoCAD models' },
  { id: 'high-voltage-bay', title: 'High-Voltage Bay 108', year: '2083', tag: 'Lab', badgeMode: 'dept', subtitle: 'Transformers, relays, and three-phase rigs' },
  { id: 'pre-exam-cram', title: 'Pre-exam cramming session', year: '2083', tag: 'Exam', badgeMode: 'dept', subtitle: 'Stairwell notes and last-hour formulas' },
  { id: 'hackathon-build', title: '24-Hour Hackathon Build', year: '2083', tag: 'Project', badgeMode: 'tag', subtitle: 'Coffee flasks and prototype demos' },
  { id: 'monsoon-tea', title: 'Monsoon Tea Runs', year: '2083', tag: 'Canteen', badgeMode: 'dept', subtitle: 'Rainy afternoons outside Block C' },
  { id: 'field-tour', title: 'Industrial Field Tour', year: '2084', tag: 'Trip', badgeMode: 'tag', subtitle: 'Site helmets, buses, and group snapshots' },
  { id: 'minor-demos', title: 'Minor Project Demos', year: '2084', tag: 'Project', badgeMode: 'tag', subtitle: 'Working hardware on the demo table' },
  { id: 'capstone-expo', title: 'Final Year Project Expo', year: '2084', tag: 'Project', badgeMode: 'dept', subtitle: 'Posters, prototypes, and proud smiles' },
  { id: 'final-viva', title: 'Final Viva Defense', year: '2084', tag: 'Exam', badgeMode: 'dept', subtitle: 'Formal shirts and external examiners' },
  { id: 'batch-portraits', title: 'Batch 2081 Portraits', year: '2085', tag: 'Campus', badgeMode: 'dept', subtitle: 'Familiar faces from every bench' },
  { id: 'farewell-hug', title: 'Farewell Day Group Hug', year: '2085', tag: 'Farewell', badgeMode: 'dept', subtitle: 'Signed tees and promises to stay in touch' },
];

export const YEAR_META = {
  '2081': { label: '2081 · Freshman Year', sub: 'Orientation, first labs, and courtyard mornings' },
  '2082': { label: '2082 · Second Year', sub: 'Survey camps, cultural fest, and late-night submissions' },
  '2083': { label: '2083 · Third Year', sub: 'Hackathons, oscilloscopes, and pre-exam sprints' },
  '2084': { label: '2084 · Fourth Year', sub: 'Field tours, project expos, and final viva defense' },
  '2085': { label: '2085 · Graduation & Farewell', sub: 'Batch portraits, signed shirts, and forever memories' },
};

export const TAG_LIST = ['all', 'Campus', 'Lab', 'Trip', 'Festival', 'Project', 'Canteen', 'Exam', 'Farewell'];

const FEATURED_BY_SRC = {
  'images/abx1.jpg': { albumId: 'courtyard-hangout', title: 'Campus Courtyard Hangout', badge: 'Campus' },
  'images/abx2.jpeg': { albumId: 'late-night-submit', title: 'Late night Project Submission', badge: 'Lab' },
  'images/abx3.jpeg': { albumId: 'canteen-debates', title: 'Canteen Samosa Debates', badge: 'Canteen' },
  'images/abx4.jpg': { albumId: 'farewell-hug', title: 'Farewell Day Group Hug', badge: 'Farewell' },
  'images/abx5.jpeg': { albumId: 'cultural-fest', title: 'Batch 2081 Cultural Fest', badge: 'Festival' },
  'images/abx6.jpeg': { albumId: 'microcontroller-viva', title: 'Microcontroller Lab Viva', badge: 'Lab' },
};

const COLS = 'id,user_id,owner_roll,subject_roll,storage_path,url,album_id,tag,year,dept,title,caption,visibility,width,height,size_bytes,created_at';
const isMissingTable = (e) => e?.code === 'PGRST205' || e?.code === '42P01' || /could not find the table|does not exist/i.test(e?.message || '');

let livePhotos = [];
let staticCache = null;
let status = REMOTE ? 'idle' : 'ready';
let error = '';
let loadSeq = 0;
const subs = new Set();
const emit = () => subs.forEach((fn) => fn());

export const onPhotosChange = (fn) => (subs.add(fn), () => subs.delete(fn));
export const photoStatus = () => ({ status, error, remote: REMOTE });

function hashStr(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function albumById(id) {
  return ALBUMS.find((a) => a.id === id) || ALBUMS[1];
}

function buildStaticPhoto(src, student, photoIdx) {
  const featured = FEATURED_BY_SRC[src];
  if (featured) {
    const album = albumById(featured.albumId);
    return {
      id: `static:${student.roll}:${photoIdx}`,
      src,
      student,
      ownerRoll: student.roll,
      subjectRoll: student.roll,
      album,
      tag: album.tag,
      year: album.year,
      dept: student.dept,
      badge: featured.badge,
      title: featured.title,
      caption: album.subtitle,
      visibility: 'public',
      featured: true,
      source: 'static',
      mine: false,
      storagePath: null,
      createdAt: null,
    };
  }
  const h = hashStr(`${student.roll}:${photoIdx}:${src}`);
  const album = ALBUMS[h % ALBUMS.length];
  return {
    id: `static:${student.roll}:${photoIdx}`,
    src,
    student,
    ownerRoll: student.roll,
    subjectRoll: student.roll,
    album,
    tag: album.tag,
    year: album.year,
    dept: student.dept,
    badge: album.badgeMode === 'tag' ? album.tag : student.dept,
    title: photoIdx === 0 && student.project ? student.project : album.title,
    caption: '',
    visibility: 'public',
    featured: false,
    source: 'static',
    mine: false,
    storagePath: null,
    createdAt: null,
  };
}

function ensureStaticPhotos() {
  if (staticCache) return staticCache;
  const items = [];
  for (const s of students) {
    (s.gallery || []).forEach((src, idx) => {
      items.push(buildStaticPhoto(src, s, idx));
    });
  }
  staticCache = items;
  return staticCache;
}

function fromRow(r, myId, resolvedSrc = null) {
  const owner = byRoll(r.owner_roll) || null;
  const subject = r.subject_roll ? byRoll(r.subject_roll) : null;
  const student = subject || owner || students[0];
  const album = albumById(r.album_id);
  return {
    id: r.id,
    src: resolvedSrc || r.dataUrl || r.url,
    url: r.url || null,
    student,
    ownerStudent: owner,
    ownerRoll: r.owner_roll || 'LOCAL',
    subjectRoll: r.subject_roll || null,
    album,
    tag: r.tag || album.tag,
    year: r.year || album.year,
    dept: r.dept || student.dept,
    badge: r.visibility === 'batch' ? 'Batch Only' : (r.tag || album.tag),
    title: r.title,
    caption: r.caption || '',
    visibility: r.visibility || 'public',
    featured: true,
    source: REMOTE ? 'remote' : 'local',
    mine: REMOTE ? r.user_id === myId : true,
    storagePath: r.storage_path || extractStoragePath(r.url) || null,
    width: r.width || null,
    height: r.height || null,
    sizeBytes: r.size_bytes || null,
    createdAt: r.created_at || r.createdAt,
  };
}

async function hydratePhotoRow(client, r, myId) {
  if (!REMOTE || r.dataUrl) return fromRow(r, myId, r.dataUrl);
  const storagePath = r.storage_path || extractStoragePath(r.url);
  let resolvedSrc = r.url || '';
  if (storagePath) {
    const signed = await tryResolveSignedUrl(client, storagePath);
    resolvedSrc = signed || placeholderPhotoUrl('Photo unavailable');
  }
  return fromRow(r, myId, resolvedSrc);
}

export function allPhotos() {
  return [...livePhotos, ...ensureStaticPhotos()];
}

export function livePhotoCount() {
  return livePhotos.length;
}

/** Combined gallery URLs + photo records for one student (static + live tagged/uploaded). */
export function photosForStudent(student) {
  if (!student) return [];
  const roll = student.roll.toUpperCase();
  const live = livePhotos.filter(
    (p) => (p.subjectRoll || '').toUpperCase() === roll || (p.ownerRoll || '').toUpperCase() === roll
  );
  const staticList = (student.gallery || []).map((src, i) => buildStaticPhoto(src, student, i));
  return [...live, ...staticList];
}

export async function loadPhotos(force = false) {
  if (!REMOTE) {
    const rows = await idbGetAll('photos');
    rows.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    livePhotos = rows.map((r) => fromRow(r, null));
    status = 'ready';
    emit();
    return;
  }
  if (!force && (status === 'loading' || status === 'ready')) return;
  const seq = ++loadSeq;
  status = 'loading';
  error = '';
  emit();
  try {
    const client = await getClient();
    const { data, error: e } = await client
      .from('photos')
      .select(COLS)
      .order('created_at', { ascending: false })
      .limit(500);
    if (e) throw e;
    const myId = getState().user?.id ?? null;
    const hydrated = await Promise.all((data || []).map((r) => hydratePhotoRow(client, r, myId)));
    if (seq !== loadSeq) return;
    livePhotos = hydrated;
    status = 'ready';
  } catch (e) {
    if (seq !== loadSeq) return;
    if (isMissingTable(e)) {
      livePhotos = [];
      status = 'ready';
    } else {
      status = 'error';
      error = e?.message || 'Could not load uploaded photos.';
    }
  }
  emit();
}

export async function uploadPhoto({
  file,
  title,
  caption = '',
  albumId = 'courtyard-hangout',
  tag = '',
  year = '',
  subjectRoll = null,
  visibility = 'public',
}) {
  const user = getState().user;
  if (REMOTE && !user) throw new Error('Please sign in to upload photos.');

  const cleanTitle = String(title || '').trim();
  if (!cleanTitle) throw new Error('Give this memory photo a short title.');
  if (cleanTitle.length > 120) throw new Error('Title must be under 120 characters.');

  const album = albumById(albumId);
  const resolvedTag = tag || album.tag;
  const resolvedYear = year || album.year;
  const subj = subjectRoll ? byRoll(subjectRoll) : null;
  const ownerRoll = user?.roll || subj?.roll || 'ACE081BEI004';
  const ownerStudent = byRoll(ownerRoll);
  const dept = subj?.dept || ownerStudent?.dept || 'BEI';

  const compressed = await compressImage(file, { maxDim: 1600, quality: 0.84, maxUploadBytes: MAX_UPLOAD_BYTES });
  assertUploadSize(compressed.blob, MAX_UPLOAD_BYTES);

  if (!REMOTE) {
    const id = `local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    const record = {
      id,
      owner_roll: ownerRoll,
      subject_roll: subj?.roll || null,
      dataUrl: compressed.dataUrl,
      album_id: album.id,
      tag: resolvedTag,
      year: resolvedYear,
      dept,
      title: cleanTitle,
      caption: String(caption || '').trim().slice(0, 300),
      visibility: visibility === 'batch' ? 'batch' : 'public',
      width: compressed.width,
      height: compressed.height,
      size_bytes: compressed.sizeBytes,
      createdAt: new Date().toISOString(),
    };
    await idbPut('photos', record);
    const photo = fromRow(record, null);
    livePhotos = [photo, ...livePhotos];
    emit();
    return photo;
  }

  const client = await getClient();
  const storagePath = `${user.roll}/${album.id}/${crypto.randomUUID?.() || Date.now()}.${compressed.ext}`;

  const { error: upErr } = await client.storage.from('batch-photos').upload(storagePath, compressed.blob, {
    contentType: compressed.mimeType,
    cacheControl: '31536000',
    upsert: false,
  });
  if (upErr) {
    throw new Error(friendlyStorageError(upErr, MAX_UPLOAD_BYTES, 'Photo upload failed.'));
  }

  const { data: pub } = client.storage.from('batch-photos').getPublicUrl(storagePath);
  const rowPayload = {
    owner_roll: user.roll,
    subject_roll: subj?.roll || null,
    storage_path: storagePath,
    url: pub.publicUrl,
    album_id: album.id,
    tag: resolvedTag,
    year: resolvedYear,
    dept,
    title: cleanTitle,
    caption: String(caption || '').trim().slice(0, 300),
    visibility: visibility === 'batch' ? 'batch' : 'public',
    width: compressed.width || null,
    height: compressed.height || null,
    size_bytes: compressed.sizeBytes || null,
  };

  const { data, error: dbErr } = await client.from('photos').insert(rowPayload).select(COLS).single();
  if (dbErr) {
    // Clean up orphaned file in storage if metadata insert fails
    try {
      assertOwnedFolder(storagePath, user.roll);
      const { data: rmData, error: rmErr } = await client.storage.from('batch-photos').remove([storagePath]);
      if (rmErr) console.warn('Orphaned photo storage cleanup failed:', storagePath, rmErr);
      else if (!rmData || rmData.length === 0) console.warn('Orphaned photo storage cleanup returned empty data:', storagePath);
    } catch (cleanupErr) {
      console.warn('Orphaned photo storage cleanup threw:', storagePath, cleanupErr);
    }
    if (isMissingTable(dbErr)) throw new Error('Photos table is not set up yet. Run supabase/schema.sql in Supabase.');
    throw new Error(dbErr.message || 'Could not save photo metadata.');
  }

  const photo = await hydratePhotoRow(client, data, user.id);
  livePhotos = [photo, ...livePhotos];
  emit();
  return photo;
}

export async function updatePhoto(id, patch) {
  const existing = livePhotos.find((p) => p.id === id);
  if (!existing || existing.source === 'static') throw new Error('Photo not found.');

  const cleanTitle = patch.title !== undefined ? String(patch.title).trim() : existing.title;
  if (!cleanTitle) throw new Error('Give this memory photo a short title.');
  if (cleanTitle.length > 120) throw new Error('Title must be under 120 characters.');

  const album = albumById(patch.albumId ?? existing.album.id);
  const tag = patch.tag !== undefined ? (patch.tag || album.tag) : existing.tag;
  const year = patch.year !== undefined ? (patch.year || album.year) : album.year;
  const subj = patch.subjectRoll !== undefined
    ? (patch.subjectRoll ? byRoll(patch.subjectRoll) : null)
    : (existing.subjectRoll ? byRoll(existing.subjectRoll) : null);
  const ownerStudent = byRoll(existing.ownerRoll);
  const dept = subj?.dept || ownerStudent?.dept || existing.dept || 'BEI';
  const visibility = (patch.visibility ?? existing.visibility) === 'batch' ? 'batch' : 'public';
  const caption = patch.caption !== undefined ? String(patch.caption || '').trim().slice(0, 300) : existing.caption;

  if (!REMOTE) {
    const rows = await idbGetAll('photos');
    const raw = rows.find((r) => r.id === id);
    if (!raw) throw new Error('Photo not found.');
    const nextRecord = {
      ...raw,
      subject_roll: subj?.roll || null,
      album_id: album.id,
      tag,
      year,
      dept,
      title: cleanTitle,
      caption,
      visibility,
    };
    await idbPut('photos', nextRecord);
    const updated = fromRow(nextRecord, null);
    livePhotos = livePhotos.map((p) => (p.id === id ? updated : p));
    emit();
    return updated;
  }

  const user = getState().user;
  if (!user) throw new Error('Please sign in first.');
  const client = await getClient();
  const payload = {
    subject_roll: subj?.roll || null,
    album_id: album.id,
    tag,
    year,
    dept,
    title: cleanTitle,
    caption,
    visibility,
  };
  const { data, error: dbErr } = await client.from('photos').update(payload).eq('id', id).select(COLS);
  if (dbErr) throw new Error(dbErr.message || 'Could not update photo.');
  if (!data || data.length === 0) throw new Error('Not allowed to update this photo (0 rows affected).');

  const updated = await hydratePhotoRow(client, data[0], user.id);
  livePhotos = livePhotos.map((p) => (p.id === id ? updated : p));
  emit();
  return updated;
}

export function evictPhotoCache(photoIds = []) {
  const ids = new Set(photoIds);
  if (!ids.size) return;
  const before = livePhotos.length;
  livePhotos = livePhotos.filter((p) => !ids.has(p.id));
  if (livePhotos.length !== before) emit();
}

export function syncPhotoVisibilityCache(photoIds = [], visibility = 'public') {
  const ids = new Set(photoIds);
  if (!ids.size) return;
  const vis = visibility === 'batch' ? 'batch' : 'public';
  let changed = false;
  livePhotos = livePhotos.map((p) => {
    if (!ids.has(p.id)) return p;
    changed = true;
    return { ...p, visibility: vis, badge: vis === 'batch' ? 'Batch Only' : p.tag };
  });
  if (changed) emit();
}

export async function deletePhoto(photo) {
  if (!photo || photo.source === 'static') return;
  if (!REMOTE) {
    await idbDelete('photos', photo.id);
    livePhotos = livePhotos.filter((p) => p.id !== photo.id);
    emit();
    return;
  }
  const client = await getClient();
  const storagePath = photo.storagePath || photo.storage_path || extractStoragePath(photo.url || photo.src);
  await deleteStoragePhoto(client, {
    id: photo.id,
    storage_path: storagePath,
    owner_roll: photo.ownerRoll || photo.owner_roll,
    url: photo.url || photo.src,
  });
  livePhotos = livePhotos.filter((p) => p.id !== photo.id);
  emit();
}
