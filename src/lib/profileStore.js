// Live editable student datasheet profiles layered onto static students.json.
import { getState, setState } from '../state.js';
import { assertUploadSize, compressImage, MAX_UPLOAD_BYTES } from '../utils/imageCompress.js';
import { applyProfileOverrides, byRoll, safeUrl } from '../utils/students.js';
import { idbDelete, idbGetAll, idbPut } from './idb.js';
import {
  extractStoragePath,
  isAllowedBatchPhotoUrl,
  photoSrc,
  removeStorageFileIfUnused,
  tryResolveSignedUrl,
} from './storageHelpers.js';
import { friendlyStorageError, getClient, REMOTE } from './supabase.js';

const COLS = 'roll,user_id,bench,specialization,project,projects,lab_partner,favorite_tool,quote,linkedin,avatar_url,updated_at';
const isMissingTable = (e) => e?.code === 'PGRST205' || e?.code === '42P01' || /could not find the table|does not exist/i.test(e?.message || '');
const isMissingProjectsCol = (e) => e?.code === '42703' || e?.code === 'PGRST204' || /column.*projects.*does not exist|Could not find the 'projects' column/i.test(e?.message || '');

let loaded = false;
let loadSeq = 0;
const liveRows = new Map(); // uppercase roll -> hydrated profile row
const subs = new Set();
const emit = () => subs.forEach((fn) => fn());
export const onProfilesChange = (fn) => (subs.add(fn), () => subs.delete(fn));

export function sanitizeProjectItem(raw, roll = '') {
  if (!raw || typeof raw !== 'object') return null;
  const title = String(raw.title || '').trim().slice(0, 120);
  if (!title) return null;
  const rawPhoto = String(raw.rawPhotoUrl ?? raw.photoUrl ?? '').trim().slice(0, 500);
  const safePhoto = rawPhoto && isAllowedBatchPhotoUrl(rawPhoto, roll, !REMOTE) ? rawPhoto : '';
  const gh = String(raw.github || '').trim();
  const demo = String(raw.demo || '').trim();
  return {
    title,
    kind: String(raw.kind || 'Major Project').trim().slice(0, 40) || 'Major Project',
    context: String(raw.context || '').trim().slice(0, 60),
    summary: String(raw.summary || '').trim().slice(0, 400),
    tags: Array.isArray(raw.tags)
      ? raw.tags.map((t) => String(t).trim().slice(0, 32)).filter(Boolean).slice(0, 8)
      : [],
    github: gh ? (safeUrl(gh) || gh).slice(0, 240) : '',
    demo: demo ? (safeUrl(demo) || demo).slice(0, 240) : '',
    photoId: String(raw.photoId || '').trim().slice(0, 120),
    photoUrl: safePhoto,
  };
}

export function sanitizeProjects(list, roll = '') {
  if (!Array.isArray(list)) return [];
  return list.map((p) => sanitizeProjectItem(p, roll)).filter(Boolean).slice(0, 12);
}

async function hydrateProjects(client, projects, roll, isAuthenticated) {
  const clean = sanitizeProjects(projects, roll);
  return Promise.all(clean.map(async (proj) => {
    const rawPhotoUrl = proj.photoUrl || '';
    const storagePath = extractStoragePath(rawPhotoUrl);
    let resolvedPhotoUrl = rawPhotoUrl;
    if (REMOTE && storagePath) {
      if (!isAuthenticated) {
        resolvedPhotoUrl = '';
      } else {
        const signed = await tryResolveSignedUrl(client, storagePath);
        resolvedPhotoUrl = signed || '';
      }
    }
    return {
      ...proj,
      rawPhotoUrl,
      resolvedPhotoUrl,
    };
  }));
}

async function hydrateProfileRow(client, row, isAuthenticated) {
  const roll = String(row.roll || '').toUpperCase();
  const rawAvatarUrl = isAllowedBatchPhotoUrl(row.avatar_url, roll, !REMOTE) ? row.avatar_url || '' : '';
  const storagePath = extractStoragePath(rawAvatarUrl);

  let resolvedAvatarUrl = rawAvatarUrl;
  if (REMOTE && storagePath) {
    if (!isAuthenticated) {
      resolvedAvatarUrl = '';
    } else {
      const signed = await tryResolveSignedUrl(client, storagePath);
      resolvedAvatarUrl = signed || '';
    }
  }

  const projects = await hydrateProjects(client, row.projects, roll, isAuthenticated);

  return {
    ...row,
    roll,
    projects,
    avatar_url: rawAvatarUrl,
    raw_avatar_url: rawAvatarUrl,
    resolved_avatar_url: resolvedAvatarUrl,
  };
}

export async function loadProfiles(force = false) {
  if (loaded && !force) return;
  const seq = ++loadSeq;
  try {
    let rows = [];
    if (REMOTE) {
      const client = await getClient();
      const { data, error } = await client.from('student_profiles').select(COLS);
      if (error) {
        if (!isMissingTable(error)) throw error;
      } else {
        const isAuthenticated = Boolean(getState().user);
        rows = await Promise.all((data || []).map((r) => hydrateProfileRow(client, r, isAuthenticated)));
      }
    } else {
      const localRows = await idbGetAll('profiles');
      rows = localRows.map((r) => ({
        ...r,
        projects: sanitizeProjects(r.projects, r.roll).map((p) => ({
          ...p,
          rawPhotoUrl: p.photoUrl,
          resolvedPhotoUrl: p.photoUrl,
        })),
      }));
    }
    if (seq !== loadSeq) return;
    liveRows.clear();
    for (const r of rows) liveRows.set(String(r.roll || '').toUpperCase(), r);
    applyProfileOverrides([...liveRows.values()]);
    const u = getState().user;
    if (u?.roll) {
      setState({ user: { ...u, student: byRoll(u.roll) || u.student } });
    }
    loaded = true;
    emit();
  } catch {
    if (seq === loadSeq) loaded = true;
  }
}

export async function uploadAvatarPhoto(file, roll) {
  const targetRoll = String(roll || '').trim().toUpperCase();
  if (!targetRoll) throw new Error('Student roll number is required for avatar upload.');
  const compressed = await compressImage(file, { maxDim: 640, quality: 0.86, maxUploadBytes: MAX_UPLOAD_BYTES });
  assertUploadSize(compressed.blob, MAX_UPLOAD_BYTES);
  if (!REMOTE) {
    return { publicUrl: compressed.dataUrl, signedUrl: compressed.dataUrl, storagePath: null };
  }

  const client = await getClient();
  const path = `${targetRoll}/avatars/${crypto.randomUUID?.() || Date.now()}.${compressed.ext}`;
  const { error: upErr } = await client.storage.from('batch-photos').upload(path, compressed.blob, {
    contentType: compressed.mimeType,
    upsert: false,
  });
  if (upErr) {
    throw new Error(friendlyStorageError(upErr, MAX_UPLOAD_BYTES, 'Could not upload avatar photo.'));
  }
  const { data } = client.storage.from('batch-photos').getPublicUrl(path);
  const signedUrl = await photoSrc(client, path);
  return { publicUrl: data.publicUrl, signedUrl, storagePath: path };
}

export async function uploadProjectPhoto(file, roll) {
  const targetRoll = String(roll || '').trim().toUpperCase();
  if (!targetRoll) throw new Error('Student roll number is required for project photo upload.');
  const compressed = await compressImage(file, { maxDim: 1280, quality: 0.84, maxUploadBytes: MAX_UPLOAD_BYTES });
  assertUploadSize(compressed.blob, MAX_UPLOAD_BYTES);
  if (!REMOTE) {
    return { publicUrl: compressed.dataUrl, signedUrl: compressed.dataUrl, storagePath: null };
  }

  const client = await getClient();
  const path = `${targetRoll}/projects/${crypto.randomUUID?.() || Date.now()}.${compressed.ext}`;
  const { error: upErr } = await client.storage.from('batch-photos').upload(path, compressed.blob, {
    contentType: compressed.mimeType,
    cacheControl: '31536000',
    upsert: false,
  });
  if (upErr) {
    throw new Error(friendlyStorageError(upErr, MAX_UPLOAD_BYTES, 'Could not upload project photo.'));
  }
  const { data } = client.storage.from('batch-photos').getPublicUrl(path);
  const signedUrl = await photoSrc(client, path);
  return { publicUrl: data.publicUrl, signedUrl, storagePath: path };
}

export async function cleanupUnusedProfileFile(fileUrl, roll) {
  if (!REMOTE || !fileUrl || !roll) return;
  try {
    const client = await getClient();
    const targetRoll = String(roll).trim().toUpperCase();
    await removeStorageFileIfUnused(client, fileUrl, targetRoll);
  } catch (cleanupErr) {
    console.warn('Could not clean up unused profile file:', cleanupErr);
  }
}

export const cleanupUnusedAvatar = cleanupUnusedProfileFile;

export async function saveProfile(patch) {
  const user = getState().user;
  const roll = String(patch.roll || user?.roll || '').trim().toUpperCase();
  if (!roll) throw new Error('Sign in with your ACEM student account to edit your datasheet.');
  if (REMOTE && !user) throw new Error('Please sign in first.');

  const prevRow = liveRows.get(roll) || null;
  const previousRawAvatar = prevRow?.raw_avatar_url ?? prevRow?.avatar_url ?? '';
  const nextRawAvatar = String(patch.avatarUrl || '').trim().slice(0, 500);
  const rawLinkedin = String(patch.linkedin || '').trim();
  const normalizedLinkedin = rawLinkedin ? (safeUrl(rawLinkedin) || rawLinkedin) : '';

  const previousProjectPaths = new Set(
    (prevRow?.projects || [])
      .map((p) => extractStoragePath(p.rawPhotoUrl || p.photoUrl))
      .filter(Boolean)
  );
  const nextProjects = patch.projects !== undefined
    ? sanitizeProjects(patch.projects, roll)
    : sanitizeProjects(prevRow?.projects || [], roll);
  const nextProjectPaths = new Set(
    nextProjects
      .map((p) => extractStoragePath(p.photoUrl))
      .filter(Boolean)
  );

  const row = {
    roll,
    bench: patch.bench ? Number(patch.bench) : null,
    specialization: String(patch.specialization || '').trim().slice(0, 120),
    project: String(patch.project || '').trim().slice(0, 160),
    projects: nextProjects,
    lab_partner: String(patch.labPartner || '').trim().slice(0, 80),
    favorite_tool: String(patch.favoriteTool || '').trim().slice(0, 80),
    quote: String(patch.quote || '').trim().slice(0, 280),
    linkedin: normalizedLinkedin.slice(0, 200),
    avatar_url: nextRawAvatar,
    updated_at: new Date().toISOString(),
  };

  if (REMOTE) {
    const client = await getClient();
    const existsRes = await client.from('student_profiles').select('roll').eq('roll', roll).maybeSingle();
    if (existsRes.error) {
      if (isMissingTable(existsRes.error)) throw new Error('Profile editing table is not set up yet. Re-run supabase/schema.sql in Supabase.');
      throw new Error(existsRes.error.message || 'Could not inspect profile.');
    }

    const query = existsRes.data
      ? client.from('student_profiles').update(row).eq('roll', roll).select(COLS)
      : client.from('student_profiles').insert(row).select(COLS);

    const { data, error } = await query;
    if (error) {
      if (isMissingProjectsCol(error)) {
        throw new Error('The "projects" column is missing on student_profiles. Run supabase/migrations/005_profile_projects.sql in Supabase SQL Editor.');
      }
      if (isMissingTable(error)) throw new Error('Profile editing table is not set up yet. Re-run supabase/schema.sql in Supabase.');
      throw new Error(error.message || 'Could not save profile.');
    }
    if (!data || data.length === 0) {
      throw new Error('Not allowed to save this profile (0 rows affected).');
    }

    const hydrated = await hydrateProfileRow(client, data[0], true);
    liveRows.set(roll, hydrated);
    applyProfileOverrides([...liveRows.values()]);

    if (previousRawAvatar && extractStoragePath(previousRawAvatar) !== extractStoragePath(nextRawAvatar)) {
      try {
        await removeStorageFileIfUnused(client, previousRawAvatar, roll, { excludeProfileRoll: roll });
      } catch (cleanupErr) {
        console.warn('Could not remove old avatar file after saving profile:', cleanupErr);
      }
    }

    for (const oldPath of previousProjectPaths) {
      if (!nextProjectPaths.has(oldPath)) {
        try {
          await removeStorageFileIfUnused(client, oldPath, roll, { excludeProfileRoll: roll });
        } catch (cleanupErr) {
          console.warn('Could not remove old project photo after saving profile:', cleanupErr);
        }
      }
    }
  } else {
    const localProjects = nextProjects.map((p) => ({
      ...p,
      rawPhotoUrl: p.photoUrl,
      resolvedPhotoUrl: p.photoUrl,
    }));
    const localRow = {
      id: row.roll,
      ...row,
      projects: localProjects,
      raw_avatar_url: nextRawAvatar,
      resolved_avatar_url: nextRawAvatar,
    };
    await idbPut('profiles', localRow);
    liveRows.set(roll, localRow);
    applyProfileOverrides([...liveRows.values()]);
  }

  if (user?.roll?.toUpperCase() === roll) {
    setState({ user: { ...user, student: byRoll(user.roll) || user.student } });
  }
  emit();
}

export const saveMyProfile = saveProfile;

export async function deleteProfileOverride(roll) {
  const targetRoll = String(roll || '').trim().toUpperCase();
  if (!targetRoll) throw new Error('Roll number is required.');

  if (!REMOTE) {
    await idbDelete('profiles', targetRoll);
    liveRows.delete(targetRoll);
    applyProfileOverrides([...liveRows.values()]);
    const u = getState().user;
    if (u?.roll?.toUpperCase() === targetRoll) {
      setState({ user: { ...u, student: byRoll(u.roll) || u.student } });
    }
    emit();
    return;
  }

  const client = await getClient();
  const { data, error } = await client
    .from('student_profiles')
    .delete()
    .eq('roll', targetRoll)
    .select('roll,avatar_url,projects');
  if (error) throw new Error(error.message || 'Could not reset profile.');
  if (!data || data.length === 0) {
    throw new Error('Not allowed to reset this profile or no saved profile exists (0 rows affected).');
  }

  liveRows.delete(targetRoll);
  applyProfileOverrides([...liveRows.values()]);
  const u = getState().user;
  if (u?.roll?.toUpperCase() === targetRoll) {
    setState({ user: { ...u, student: byRoll(u.roll) || u.student } });
  }
  emit();

  const deletedAvatar = data[0]?.avatar_url;
  if (deletedAvatar && extractStoragePath(deletedAvatar)) {
    try {
      await removeStorageFileIfUnused(client, deletedAvatar, targetRoll, { excludeProfileRoll: targetRoll });
    } catch (cleanupErr) {
      console.warn('Could not remove avatar file after resetting profile:', cleanupErr);
    }
  }
  for (const proj of data[0]?.projects || []) {
    const pUrl = proj?.photoUrl;
    if (pUrl && extractStoragePath(pUrl)) {
      try {
        await removeStorageFileIfUnused(client, pUrl, targetRoll, { excludeProfileRoll: targetRoll });
      } catch (cleanupErr) {
        console.warn('Could not remove project photo after resetting profile:', cleanupErr);
      }
    }
  }
}
