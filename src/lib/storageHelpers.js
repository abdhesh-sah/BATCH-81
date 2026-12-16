// Pass in your existing Supabase client. The bucket is private, so public URLs no longer work.
const BUCKET = 'batch-photos';
const SIGNED_URL_TTL_SECONDS = 3600;
const CACHE_TTL_MS = 50 * 60 * 1000; // refresh 10 min before 1-hour expiry

const signedUrlCache = new Map(); // storagePath -> { url, expiresAt }
const pendingSigns = new Map();   // storagePath -> Promise<string>

/** Extract the object path inside "batch-photos" from a raw path or legacy public/signed URL. */
export function extractStoragePath(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || /^(?:data:|blob:)/i.test(trimmed)) return null;

  // Already a bare storage path like ACE081BEI004/avatars/uuid.webp
  if (/^ACE081(?:BCT|BEI|BCE|BEL)\d{3}\/.+/i.test(trimmed) && !/^https?:\/\//i.test(trimmed)) {
    return trimmed.replace(/^\/+/, '');
  }

  const marker = `/${BUCKET}/`;
  const idx = trimmed.indexOf(marker);
  if (idx === -1) return null;

  let rest = trimmed.slice(idx + marker.length);
  const qIdx = rest.indexOf('?');
  if (qIdx !== -1) rest = rest.slice(0, qIdx);
  const hIdx = rest.indexOf('#');
  if (hIdx !== -1) rest = rest.slice(0, hIdx);
  rest = rest.replace(/^\/+/, '');
  try {
    rest = decodeURIComponent(rest);
  } catch {
    /* keep raw segment if malformed percent-encoding */
  }
  return rest || null;
}

/** Return the uppercase roll folder prefix (first path segment) for a storage path. */
export function folderRollOfPath(storagePath) {
  const clean = extractStoragePath(storagePath) || String(storagePath || '').trim().replace(/^\/+/, '');
  const slash = clean.indexOf('/');
  if (slash <= 0) return null;
  return clean.slice(0, slash).toUpperCase();
}

/** Require that a storage path lives inside the expected student's roll folder before deletion. */
export function assertOwnedFolder(storagePath, expectedRoll) {
  const folderRoll = folderRollOfPath(storagePath);
  const ownerRoll = String(expectedRoll || '').trim().toUpperCase();
  if (!folderRoll || !ownerRoll || folderRoll !== ownerRoll) {
    throw new Error(`Refusing to remove file outside ${ownerRoll || 'owner'}'s folder.`);
  }
}

// Temporary link (1 hour) for showing a photo. Use photos.storage_path, not photos.url.
export async function photoSrc(supabase, storagePath) {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(storagePath, SIGNED_URL_TTL_SECONDS);
  if (error) throw error;
  return data.signedUrl;
}

/** Cached signed URL lookup accepting either a storagePath or legacy full URL. */
export async function resolveSignedUrl(supabase, pathOrUrl) {
  const path = extractStoragePath(pathOrUrl);
  if (!path || !supabase) return null;

  const hit = signedUrlCache.get(path);
  if (hit && hit.expiresAt > Date.now()) return hit.url;

  let inflight = pendingSigns.get(path);
  if (!inflight) {
    inflight = photoSrc(supabase, path)
      .then((signedUrl) => {
        signedUrlCache.set(path, { url: signedUrl, expiresAt: Date.now() + CACHE_TTL_MS });
        return signedUrl;
      })
      .finally(() => {
        pendingSigns.delete(path);
      });
    pendingSigns.set(path, inflight);
  }
  return inflight;
}

/** Safe version of resolveSignedUrl that returns null instead of throwing when anon/RLS blocks signing. */
export async function tryResolveSignedUrl(supabase, pathOrUrl) {
  try {
    return await resolveSignedUrl(supabase, pathOrUrl);
  } catch {
    return null;
  }
}

export function invalidateSignedUrl(pathOrUrl) {
  const path = extractStoragePath(pathOrUrl);
  if (path) signedUrlCache.delete(path);
}

// Deletes the file, then its row. Works for the owner and for admin.
export async function deletePhoto(supabase, photo) {
  const storagePath = photo?.storage_path || photo?.storagePath || extractStoragePath(photo?.url || photo?.src);
  const ownerRoll = photo?.owner_roll || photo?.ownerRoll;
  if (!storagePath) throw new Error('Missing storage path for photo.');
  assertOwnedFolder(storagePath, ownerRoll);

  const file = await supabase.storage.from(BUCKET).remove([storagePath]);
  if (file.error) throw file.error;
  invalidateSignedUrl(storagePath);

  const row = await supabase.from('photos').delete().eq('id', photo.id).select('id');
  if (row.error) throw row.error;
  if (!row.data || row.data.length === 0) throw new Error('Not allowed to delete this photo');
}

/**
 * Remove a storage file only if its folder matches expectedRoll and no other row
 * in photos, wall_posts, or student_profiles still references it.
 */
export async function removeStorageFileIfUnused(
  supabase,
  pathOrUrl,
  expectedRoll,
  { excludePhotoId = null, excludeWallPostId = null, excludeProfileRoll = null } = {}
) {
  const storagePath = extractStoragePath(pathOrUrl);
  if (!storagePath || !supabase) return false;

  assertOwnedFolder(storagePath, expectedRoll);

  const escapedPath = storagePath.replace(/[\\%_]/g, (c) => `\\${c}`);

  let photosQuery = supabase.from('photos').select('id').eq('storage_path', storagePath).limit(1);
  if (excludePhotoId) photosQuery = photosQuery.neq('id', excludePhotoId);
  const photosRes = await photosQuery;
  if (photosRes.error) throw photosRes.error;
  if (photosRes.data?.length) return false;

  let wallQuery = supabase.from('wall_posts').select('id').ilike('photo_url', `%/${BUCKET}/${escapedPath}%`).limit(1);
  if (excludeWallPostId) wallQuery = wallQuery.neq('id', excludeWallPostId);
  const wallRes = await wallQuery;
  if (wallRes.error) throw wallRes.error;
  if (wallRes.data?.length) return false;

  let profQuery = supabase.from('student_profiles').select('roll').ilike('avatar_url', `%/${BUCKET}/${escapedPath}%`).limit(1);
  if (excludeProfileRoll) profQuery = profQuery.neq('roll', excludeProfileRoll.toUpperCase());
  const profRes = await profQuery;
  if (profRes.error) throw profRes.error;
  if (profRes.data?.length) return false;

  const { error: rmErr } = await supabase.storage.from(BUCKET).remove([storagePath]);
  if (rmErr) throw rmErr;
  invalidateSignedUrl(storagePath);
  return true;
}

/** Placeholder SVG data URI for photos that cannot be signed (e.g. restricted or missing). */
export function placeholderPhotoUrl(label = 'Photo unavailable') {
  const safe = String(label || 'Photo unavailable').replace(/[<>&"']/g, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300"><rect width="400" height="300" fill="#edf3f9"/><rect x="150" y="92" width="100" height="76" rx="10" fill="none" stroke="#8aa3b8" stroke-width="4"/><circle cx="182" cy="120" r="9" fill="#8aa3b8"/><path d="M160 156l26-24 20 18 14-12 20 18" fill="none" stroke="#8aa3b8" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><text x="200" y="204" text-anchor="middle" fill="#5e768a" font-family="sans-serif" font-size="14" font-weight="600">${safe}</text></svg>`;
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
}
