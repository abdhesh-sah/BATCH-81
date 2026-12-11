// Live editable student datasheet profiles layered onto static students.json.
import { getState, setState } from '../state.js';
import { applyProfileOverrides, byRoll } from '../utils/students.js';
import { assertUploadSize, compressImage, MAX_UPLOAD_BYTES } from '../utils/imageCompress.js';
import { idbGetAll, idbPut } from './idb.js';
import { friendlyStorageError, getClient, REMOTE } from './supabase.js';

const COLS = 'roll,user_id,bench,specialization,project,lab_partner,favorite_tool,quote,linkedin,avatar_url,updated_at';
const isMissingTable = (e) => e?.code === 'PGRST205' || e?.code === '42P01' || /could not find the table|does not exist/i.test(e?.message || '');

let loaded = false;
const subs = new Set();
const emit = () => subs.forEach((fn) => fn());
export const onProfilesChange = (fn) => (subs.add(fn), () => subs.delete(fn));

export async function loadProfiles(force = false) {
  if (loaded && !force) return;
  try {
    let rows = [];
    if (REMOTE) {
      const client = await getClient();
      const { data, error } = await client.from('student_profiles').select(COLS);
      if (error) {
        if (!isMissingTable(error)) throw error;
      } else {
        rows = data || [];
      }
    } else {
      rows = await idbGetAll('profiles');
    }
    applyProfileOverrides(rows);
    const u = getState().user;
    if (u?.roll) {
      setState({ user: { ...u, student: byRoll(u.roll) || u.student } });
    }
    loaded = true;
    emit();
  } catch {
    loaded = true;
  }
}

export async function uploadAvatarPhoto(file, roll) {
  const compressed = await compressImage(file, { maxDim: 640, quality: 0.86, maxUploadBytes: MAX_UPLOAD_BYTES });
  assertUploadSize(compressed.blob, MAX_UPLOAD_BYTES);
  if (!REMOTE) return compressed.dataUrl;
  const client = await getClient();
  const path = `${roll}/avatars/${crypto.randomUUID?.() || Date.now()}.${compressed.ext}`;
  const { error: upErr } = await client.storage.from('batch-photos').upload(path, compressed.blob, {
    contentType: compressed.mimeType,
    upsert: true,
  });
  if (upErr) {
    throw new Error(friendlyStorageError(upErr, MAX_UPLOAD_BYTES, 'Could not upload avatar photo.'));
  }
  const { data } = client.storage.from('batch-photos').getPublicUrl(path);
  return data.publicUrl;
}

export async function saveMyProfile(patch) {
  const user = getState().user;
  const roll = user?.roll || patch.roll;
  if (!roll) throw new Error('Sign in with your ACEM student account to edit your datasheet.');

  const row = {
    roll: roll.toUpperCase(),
    bench: patch.bench ? Number(patch.bench) : null,
    specialization: String(patch.specialization || '').trim().slice(0, 120),
    project: String(patch.project || '').trim().slice(0, 160),
    lab_partner: String(patch.labPartner || '').trim().slice(0, 80),
    favorite_tool: String(patch.favoriteTool || '').trim().slice(0, 80),
    quote: String(patch.quote || '').trim().slice(0, 280),
    linkedin: String(patch.linkedin || '').trim().slice(0, 200),
    avatar_url: String(patch.avatarUrl || '').trim().slice(0, 500),
    updated_at: new Date().toISOString(),
  };

  if (REMOTE) {
    const client = await getClient();
    const { data, error } = await client
      .from('student_profiles')
      .upsert({ ...row, user_id: user.id }, { onConflict: 'roll' })
      .select(COLS)
      .single();
    if (error) {
      if (isMissingTable(error)) throw new Error('Profile editing table is not set up yet. Re-run supabase/schema.sql in Supabase.');
      throw new Error(error.message || 'Could not save profile.');
    }
    applyProfileOverrides([data, ...(await fetchAllSafe(client, roll))]);
  } else {
    await idbPut('profiles', { id: row.roll, ...row });
    const all = await idbGetAll('profiles');
    applyProfileOverrides(all);
  }

  if (user?.roll) {
    setState({ user: { ...user, student: byRoll(user.roll) || user.student } });
  }
  emit();
}

async function fetchAllSafe(client, excludeRoll) {
  try {
    const { data } = await client.from('student_profiles').select(COLS).neq('roll', excludeRoll);
    return data || [];
  } catch {
    return [];
  }
}
