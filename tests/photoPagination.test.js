import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  photoRows: [],
  journeyPhotoIds: [],
  ranges: [],
  includedIds: [],
  invalidatedPaths: [],
  signCount: 0,
  client: {},
}));

vi.mock('../src/state.js', () => ({ getState: () => ({ user: null }) }));
vi.mock('../src/utils/imageCompress.js', () => ({
  assertUploadSize: vi.fn(),
  compressImage: vi.fn(),
  MAX_UPLOAD_BYTES: 1,
}));
vi.mock('../src/utils/students.js', () => ({
  byRoll: () => mocks.student,
  students: [{ id: 1, name: 'Student One', roll: 'ACE081BEI001', dept: 'BEI', gallery: [] }],
}));
vi.mock('../src/lib/idb.js', () => ({
  idbDelete: vi.fn(),
  idbGetAll: vi.fn(async () => []),
  idbPut: vi.fn(),
}));
vi.mock('../src/lib/journeyPhotoStore.js', () => ({ evictJourneyPhotoByPhotoId: vi.fn() }));
vi.mock('../src/lib/storageHelpers.js', () => ({
  assertOwnedFolder: vi.fn(),
  deletePhoto: vi.fn(),
  extractStoragePath: (value) => {
    if (typeof value !== 'string') return null;
    if (value.includes('/batch-photos/')) return value.replace(/^.*\/batch-photos\//, '');
    return /^ACE081(?:BCT|BEI|BCE|BEL)\d{3}\//i.test(value) ? value : null;
  },
  invalidateSignedUrl: (path) => mocks.invalidatedPaths.push(path),
  placeholderPhotoUrl: () => 'placeholder:',
  tryResolveSignedUrl: vi.fn(async (_client, path) => `https://signed.test/${path}?v=${++mocks.signCount}`),
}));
vi.mock('../src/lib/supabase.js', () => ({
  friendlyStorageError: (_error, _size, fallback) => fallback,
  getClient: vi.fn(async () => mocks.client),
  REMOTE: true,
}));

function photoRow(id, storagePath = null) {
  return {
    id,
    user_id: null,
    owner_roll: 'ACE081BEI001',
    subject_roll: null,
    storage_path: storagePath,
    url: storagePath ? `https://project.test/storage/v1/object/public/batch-photos/${storagePath}` : `https://photos.test/${id}.jpg`,
    album_id: 'orientation-2081',
    tag: 'Campus',
    year: '2081',
    dept: 'BEI',
    title: id,
    caption: '',
    visibility: 'public',
    width: 10,
    height: 10,
    size_bytes: 10,
    created_at: id,
  };
}

beforeEach(() => {
  vi.resetModules();
  mocks.photoRows = Array.from({ length: 1001 }, (_, index) => photoRow(`photo-${index}`));
  mocks.photoRows[0] = photoRow('photo-0', 'ACE081BEI001/album/photo-0.jpg');
  mocks.journeyPhotoIds = ['journey-only'];
  mocks.ranges = [];
  mocks.includedIds = [];
  mocks.invalidatedPaths = [];
  mocks.signCount = 0;
  mocks.client.from = (table) => {
    if (table === 'journey_photos') {
      return { select: async () => ({ data: mocks.journeyPhotoIds.map((photo_id) => ({ photo_id })), error: null }) };
    }
    return {
      select() { return this; },
      order() { return this; },
      range: async (start, end) => {
        mocks.ranges.push([start, end]);
        return { data: mocks.photoRows.slice(start, end + 1), error: null };
      },
      in: async (_column, ids) => {
        mocks.includedIds.push(...ids);
        return { data: ids.includes('journey-only') ? [photoRow('journey-only')] : [], error: null };
      },
    };
  };
});

afterEach(() => {
  vi.useRealTimers();
});

describe('photo metadata loading', () => {
  it('loads every 500-row page and includes journey-referenced photos beyond those pages', async () => {
    const { allPhotos, livePhotoCount, loadPhotos } = await import('../src/lib/photoStore.js');

    await loadPhotos(true);

    expect(mocks.ranges).toEqual([[0, 499], [500, 999], [1000, 1499]]);
    expect(mocks.includedIds).toContain('journey-only');
    expect(livePhotoCount()).toBe(1002);
    expect(allPhotos().some((photo) => photo.id === 'journey-only')).toBe(true);
  });

  it('refreshes a failed photo link once using its storage path', async () => {
    const { allPhotos, loadPhotos, refreshPhotoLink } = await import('../src/lib/photoStore.js');
    const path = 'ACE081BEI001/album/photo-0.jpg';
    await loadPhotos(true);
    const previousUrl = allPhotos().find((photo) => photo.id === 'photo-0').src;

    const refreshedUrl = await refreshPhotoLink(path);

    expect(refreshedUrl).not.toBe(previousUrl);
    expect(mocks.invalidatedPaths).toEqual([path]);
    expect(allPhotos().find((photo) => photo.id === 'photo-0').src).toBe(refreshedUrl);
  });

  it('refreshes cached photo links when they reach 50 minutes old, without repeating', async () => {
    vi.useFakeTimers();
    const startedAt = new Date('2026-01-01T00:00:00Z');
    vi.setSystemTime(startedAt);
    const { loadPhotos, refreshPhotoLinksIfExpired } = await import('../src/lib/photoStore.js');
    await loadPhotos(true);

    vi.setSystemTime(startedAt.getTime() + 50 * 60 * 1000 - 1);
    expect(await refreshPhotoLinksIfExpired()).toBe(false);

    vi.setSystemTime(startedAt.getTime() + 50 * 60 * 1000);
    expect(await refreshPhotoLinksIfExpired()).toBe(true);
    expect(await refreshPhotoLinksIfExpired()).toBe(false);
    expect(mocks.invalidatedPaths).toEqual(['ACE081BEI001/album/photo-0.jpg']);
  });
});
