// Pass in your existing Supabase client. The bucket is private, so public URLs no longer work.
const BUCKET = 'batch-photos';
const SIGNED_URL_TTL_SECONDS = 3600;
const CACHE_TTL_MS = 50 * 60 * 1000; // refresh 10 min before 1-hour expiry
const SIGNED_URL_BATCH_SIZE = 100;

export function configuredProjectHost(supabaseUrl = import.meta.env?.VITE_SUPABASE_URL) {
  const raw = String(supabaseUrl || '').trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (
      parsed.protocol !== 'https:' ||
      !parsed.hostname ||
      parsed.username ||
      parsed.password ||
      parsed.port ||
      parsed.search ||
      parsed.hash ||
      (parsed.pathname !== '/' && parsed.pathname !== '')
    ) {
      return null;
    }
    return parsed.hostname.toLowerCase();
  } catch {
    return null;
  }
}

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

export function isAllowedBatchPhotoUrl(raw, expectedRoll, allowLocalData = false) {
  const value = String(raw || '').trim();
  if (!value) return true;
  if (allowLocalData && /^data:image\/(?:jpeg|png|webp|gif);base64,/i.test(value)) return true;

  const projectHost = configuredProjectHost();
  if (!projectHost) return false;

  const roll = String(expectedRoll || '').trim().toUpperCase();
  if (!/^ACE081(?:BCT|BEI|BCE|BEL)\d{3}$/.test(roll)) return false;

  try {
    const url = new URL(value);
    if (
      url.protocol !== 'https:' ||
      url.hostname.toLowerCase() !== projectHost ||
      url.username ||
      url.password ||
      url.port ||
      url.hash
    ) {
      return false;
    }

    const match = /^\/storage\/v1\/object\/(?:public|sign)\/batch-photos\/([^/]+)\/(.+)$/.exec(url.pathname);
    if (!match || decodeURIComponent(match[1]).toUpperCase() !== roll) return false;

    const objectSegments = match[2].split('/').map((segment) => decodeURIComponent(segment));
    return objectSegments.every((segment) => /^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(segment));
  } catch {
    return false;
  }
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

/** Resolve cached or newly signed URLs in batches; failed paths map to null independently. */
export async function resolveSignedUrls(supabase, pathsOrUrls) {
  const paths = [...new Set((pathsOrUrls || []).map(extractStoragePath).filter(Boolean))];
  const resolved = new Map();
  if (!supabase || paths.length === 0) return resolved;

  const waiting = new Map();
  const missing = [];
  for (const path of paths) {
    const hit = signedUrlCache.get(path);
    if (hit && hit.expiresAt > Date.now()) {
      resolved.set(path, hit.url);
      continue;
    }
    const inflight = pendingSigns.get(path);
    if (inflight) waiting.set(path, Promise.resolve(inflight).catch(() => null));
    else missing.push(path);
  }

  for (let offset = 0; offset < missing.length; offset += SIGNED_URL_BATCH_SIZE) {
    const batch = missing.slice(offset, offset + SIGNED_URL_BATCH_SIZE);
    const batchPromise = (async () => {
      const signedByPath = new Map();
      try {
        const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(batch, SIGNED_URL_TTL_SECONDS);
        if (error) return signedByPath;
        for (const entry of data || []) {
          if (!entry.path || entry.error || !entry.signedUrl) continue;
          signedUrlCache.set(entry.path, { url: entry.signedUrl, expiresAt: Date.now() + CACHE_TTL_MS });
          signedByPath.set(entry.path, entry.signedUrl);
        }
      } catch {
        return signedByPath;
      }
      return signedByPath;
    })();

    for (const path of batch) {
      const pathPromise = batchPromise.then((signedByPath) => signedByPath.get(path) || null);
      waiting.set(path, pathPromise);
      pendingSigns.set(path, pathPromise);
      pathPromise.finally(() => {
        if (pendingSigns.get(path) === pathPromise) pendingSigns.delete(path);
      });
    }
  }

  await Promise.all([...waiting].map(async ([path, promise]) => {
    resolved.set(path, await promise);
  }));
  return resolved;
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

async function removeStorageObjectBestEffort(supabase, storagePath, context = 'storage cleanup') {
  try {
    const { data, error } = await supabase.storage.from(BUCKET).remove([storagePath]);
    invalidateSignedUrl(storagePath);
    if (error) {
      console.warn(`${context} failed for "${storagePath}":`, error);
      return false;
    }
    if (!data || data.length === 0) {
      console.warn(`${context} returned empty data (nothing deleted) for "${storagePath}".`);
      return false;
    }
    return true;
  } catch (err) {
    invalidateSignedUrl(storagePath);
    console.warn(`${context} threw for "${storagePath}":`, err);
    return false;
  }
}

/**
 * Check whether any wall_posts or student_profiles row (optionally excluding IDs)
 * still references a storagePath.
 */
export async function isStoragePathReferencedOutsidePhotos(
  supabase,
  storagePath,
  { excludeWallPostId = null, excludeProfileRoll = null } = {}
) {
  if (!storagePath || !supabase) return false;
  const escapedPath = storagePath.replace(/[\\%_]/g, (c) => `\\${c}`);

  let wallQuery = supabase.from('wall_posts').select('id').ilike('photo_url', `%/${BUCKET}/${escapedPath}%`).limit(1);
  if (excludeWallPostId) wallQuery = wallQuery.neq('id', excludeWallPostId);
  const wallRes = await wallQuery;
  if (wallRes.error) throw wallRes.error;
  if (wallRes.data?.length) return true;

  let profQuery = supabase.from('student_profiles').select('roll').ilike('avatar_url', `%/${BUCKET}/${escapedPath}%`).limit(1);
  if (excludeProfileRoll) profQuery = profQuery.neq('roll', excludeProfileRoll.toUpperCase());
  const profRes = await profQuery;
  if (profRes.error) throw profRes.error;
  return Boolean(profRes.data?.length);
}

// Deletes the row, then best-effort removes its file. Works for the owner and for admin.
export async function deletePhoto(supabase, photo) {
  const storagePath = photo?.storage_path || photo?.storagePath || extractStoragePath(photo?.url || photo?.src);
  const ownerRoll = photo?.owner_roll || photo?.ownerRoll;
  if (!storagePath) throw new Error('Missing storage path for photo.');
  assertOwnedFolder(storagePath, ownerRoll);

  const row = await supabase.from('photos').delete().eq('id', photo.id).select('id');
  if (row.error) throw row.error;
  if (!row.data || row.data.length === 0) throw new Error('Not allowed to delete this photo');

  await removeStorageObjectBestEffort(supabase, storagePath, 'Storage file removal after photo delete');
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

  let photosQuery = supabase.from('photos').select('id').eq('storage_path', storagePath).limit(1);
  if (excludePhotoId) photosQuery = photosQuery.neq('id', excludePhotoId);
  const photosRes = await photosQuery;
  if (photosRes.error) throw photosRes.error;
  if (photosRes.data?.length) return false;

  const usedElsewhere = await isStoragePathReferencedOutsidePhotos(supabase, storagePath, {
    excludeWallPostId,
    excludeProfileRoll,
  });
  if (usedElsewhere) return false;

  return removeStorageObjectBestEffort(supabase, storagePath, 'Unused storage file removal');
}

/** Placeholder SVG data URI for photos that cannot be signed (e.g. restricted or missing). */
export function placeholderPhotoUrl(label = 'Photo unavailable') {
  const safe = String(label || 'Photo unavailable').replace(/[<>&"']/g, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300"><rect width="400" height="300" fill="#edf3f9"/><rect x="150" y="92" width="100" height="76" rx="10" fill="none" stroke="#8aa3b8" stroke-width="4"/><circle cx="182" cy="120" r="9" fill="#8aa3b8"/><path d="M160 156l26-24 20 18 14-12 20 18" fill="none" stroke="#8aa3b8" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><text x="200" y="204" text-anchor="middle" fill="#5e768a" font-family="sans-serif" font-size="14" font-weight="600">${safe}</text></svg>`;
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
}
